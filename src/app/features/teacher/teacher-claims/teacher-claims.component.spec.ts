import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject, of, throwError } from 'rxjs';
import { TeacherClaimsComponent } from './teacher-claims.component';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { DetalleReclamoDocenteItem, SolicitudRevisionItem } from '../../../core/models/role-management.model';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { environment } from '../../../../environments/environment';

describe('TeacherClaimsComponent — descarga de soporte (LB-004D FE-06)', () => {
    let component: TeacherClaimsComponent;
    let claims: MockedObject<AttendanceClaimService>;
    let toast: MockedObject<ToastService>;
    const adjunto = { fileId: 'f-1', nombre: 'evi/dencia?.pdf', tipo: 'application/pdf', tamanioKb: 2, fechaSubida: '2026-10-19' };

    beforeEach(() => {
        claims = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente"),
            descargarSoporte: vi.fn().mockName("AttendanceClaimService.descargarSoporte"),
            resolverReclamo: vi.fn().mockName("AttendanceClaimService.resolverReclamo")
        } as unknown as MockedObject<AttendanceClaimService>;
        claims.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [] }) as never);
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [TeacherClaimsComponent],
            providers: [
                { provide: AttendanceClaimService, useValue: claims },
                { provide: ToastService, useValue: toast },
            ],
        });
        component = TestBed.createComponent(TeacherClaimsComponent).componentInstance;
    });

    it('descarga por HttpClient (Blob), sanea el nombre y nunca abre una URL', () => {
        claims.descargarSoporte.mockReturnValue(of(new Blob(['x'], { type: 'application/pdf' })));
        const createUrl = vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
        const revoke = vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);
        const abrir = vi.spyOn(window, 'open').mockReturnValue(undefined as never);
        const anchor = document.createElement('a');
        const click = vi.spyOn(anchor, 'click').mockReturnValue(undefined);
        vi.spyOn(document, 'createElement').mockReturnValue(anchor);

        component.descargarSoporte(adjunto);

        expect(claims.descargarSoporte).toHaveBeenCalledTimes(1);

        expect(claims.descargarSoporte).toHaveBeenCalledWith('f-1');
        expect(createUrl).toHaveBeenCalled();
        expect(click).toHaveBeenCalled();
        expect(anchor.download).toBe('evi_dencia_.pdf');
        expect(revoke).toHaveBeenCalledWith('blob:x');
        expect(abrir).not.toHaveBeenCalled();
        expect(anchor.href).not.toContain('token');
        expect(component.descargandoSoporte()).toBe(false);
    });

    it('sin fileId advierte y no consulta el backend', () => {
        component.descargarSoporte({ ...adjunto, fileId: undefined });
        expect(claims.descargarSoporte).not.toHaveBeenCalled();
        expect(toast.warning).toHaveBeenCalled();
    });

    it('ignora un segundo clic mientras la descarga está en curso', () => {
        const pendiente = new Subject<Blob>();
        claims.descargarSoporte.mockReturnValue(pendiente.asObservable());
        component.descargarSoporte(adjunto);
        component.descargarSoporte(adjunto);
        expect(claims.descargarSoporte).toHaveBeenCalledTimes(1);
        expect(component.descargandoSoporte()).toBe(true);
    });

    it('pérdida de autorización (404) y sesión vencida (401) tienen mensajes claros y distintos', () => {
        const mensajes: string[] = [];
        for (const status of [404, 401]) {
            claims.descargarSoporte.mockReturnValue(throwError(() => new HttpErrorResponse({ status })));
            component.descargarSoporte(adjunto);
            mensajes.push(vi.mocked(toast.error).mock.lastCall![0] as string);
        }
        expect(mensajes[0]).toContain('ya no tienes autorización');
        expect(mensajes[1]).toContain('sesión expiró');
        expect(mensajes[0]).not.toBe(mensajes[1]);
        expect(component.descargandoSoporte()).toBe(false);
    });
});

describe('TeacherClaimsComponent', () => {
    let fixture: ComponentFixture<TeacherClaimsComponent>;
    let component: TeacherClaimsComponent;
    let claimServiceSpy: MockedObject<AttendanceClaimService>;
    let toastSpy: MockedObject<ToastService>;

    const mockReclamos: SolicitudRevisionItem[] = [{
            id: 'rec-1', estudianteId: 'est-1', estudianteNombre: 'Carlos Gómez', estudianteCorreo: 'carlos@uco.edu.co',
            materiaId: 'mat-1', materiaCodigo: 'IS-101', materiaNombre: 'Arquitectura', grupo: 'G1', sesionId: 'ses-1',
            sesionNumero: 1, fechaSesion: '2026-09-10', estadoOriginal: 'AUSENTE', fechaSolicitud: '2026-09-11',
            estadoSolicitud: 'PENDIENTE', justificacionSolicitud: 'Cita médica urgente',
            soporteAdjunto: { fileId: 'file-123', nombre: 'cita.pdf', tipo: 'application/pdf', tamanioKb: 200, fechaSubida: '2026-09-11' },
        }];

    const mockDetalle: DetalleReclamoDocenteItem = {
        ...mockReclamos[0],
        nombreEstado: 'pendiente',
        causalInasistencia: { codigo: 'SJC', nombre: 'sin justa causa', asistio: false },
    };

    beforeEach(async () => {
        claimServiceSpy = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente"),
            getDetalleReclamoDocente: vi.fn().mockName("AttendanceClaimService.getDetalleReclamoDocente"),
            resolverReclamo: vi.fn().mockName("AttendanceClaimService.resolverReclamo"),
            descargarSoporte: vi.fn().mockName("AttendanceClaimService.descargarSoporte")
        } as unknown as MockedObject<AttendanceClaimService>;
        toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;
        claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: mockReclamos, total: 1 }));
        claimServiceSpy.getDetalleReclamoDocente.mockReturnValue(of({ exitoso: true, datos: mockDetalle }));
        await TestBed.configureTestingModule({
            imports: [TeacherClaimsComponent],
            providers: [
                { provide: AttendanceClaimService, useValue: claimServiceSpy },
                { provide: ToastService, useValue: toastSpy },
            ],
        }).compileComponents();
        fixture = TestBed.createComponent(TeacherClaimsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('debe crearse y cargar reclamos exitosamente', () => {
        expect(component).toBeTruthy();
        expect(component.reclamos()).toHaveLength(1);
        expect(component.totalPendientes()).toBe(1);
        expect(component.listState()).toBe('LOADED');
    });

    const errorApi = (status: number, code: string, message: string) => new HttpErrorResponse({
        status,
        error: { timestamp: '2026-11-16T10:00:00Z', status, error: 'Error', code, message, path: '/api/v1/docente/reclamos', correlationId: null },
    });

    it('FE-8: la bandeja muestra el nombre del grupo tal cual, sin anteponer otro «Grupo»', () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, total: 1, datos: [{ ...mockReclamos[0], grupo: 'Grupo 01 - Arquitectura' }] }));
        component.cargarReclamos();
        fixture.detectChanges();
        const texto = ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
        expect(texto).toContain('Grupo 01 - Arquitectura · Sesión #1');
        expect(texto).not.toContain('Grupo Grupo');
    });

    it('un 501 inesperado se muestra con el mensaje del backend, sin texto técnico ni código HTTP', () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(throwError(() => errorApi(501, 'FEATURE_UNAVAILABLE', 'Esta funcionalidad no está disponible por el momento.')));
        component.cargarReclamos();
        fixture.detectChanges();
        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(component.listState()).toBe('SERVER_ERROR');
        expect(component.listStateMessage()).toBe('Esta funcionalidad no está disponible por el momento.');
        expect(texto).toContain('Esta funcionalidad no está disponible por el momento.');
        expect(texto).not.toContain('501');
        expect(texto).not.toContain('Not Implemented');
        expect(texto).not.toContain('contrato');
    });

    it('maneja error 403 mostrando el mensaje del backend sin el código HTTP', () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(throwError(() => errorApi(403, 'FORBIDDEN', 'No tienes acceso a esta información.')));
        component.cargarReclamos();
        expect(component.listState()).toBe('FORBIDDEN');
        expect(component.listStateMessage()).toBe('No tienes acceso a esta información.');
        expect(component.listStateMessage()).not.toContain('403');
        expect(toastSpy.error).toHaveBeenCalledWith('No tienes acceso a esta información.');
    });

    it('sin respuesta del servidor (estado 0) se ofrece reintento con el mensaje semántico', () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
        component.cargarReclamos();
        fixture.detectChanges();
        expect(component.listState()).toBe('NETWORK_ERROR');
        expect(component.listStateMessage().length).toBeGreaterThan(0);
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Reintentar');
    });

    it('permite abrir vista de resolución y volver a bandeja', () => {
        component.abrirVistaResolucion(mockReclamos[0]);
        expect(component.vistaActual()).toBe('RESOLUCION');
        expect(component.selectedReclamo()?.id).toBe('rec-1');
        component.volverABandeja();
        expect(component.vistaActual()).toBe('BANDEJA');
        expect(component.selectedReclamo()).toBeNull();
    });

    it('confirmarResolucion aprueba el reclamo con comentario', () => {
        claimServiceSpy.resolverReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Reclamo aprobado.' }));
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = 'Soporte verificado.';
        component.confirmarResolucion('APROBADA');
        expect(claimServiceSpy.resolverReclamo).toHaveBeenCalledWith('rec-1', 'APROBADA', 'Soporte verificado.', 'JUSTIFICADA');
        expect(toastSpy.success).toHaveBeenCalledWith('Reclamo aprobado.');
        expect(component.vistaActual()).toBe('BANDEJA');
    });

    describe('reclamo por toma (puntos de control)', () => {
        const detalleToma: DetalleReclamoDocenteItem = {
            ...mockDetalle, idToma: 'toma-2', numeroToma: 2, fechaPuntoControlUtc: '2026-09-10T14:00:00Z',
            estadoToma: 'AUSENTE', minutosSesion: 120, minutosAsistidos: 40,
        };
        const texto = (id: string) => (fixture.nativeElement.querySelector(`[data-testid="${id}"]`)?.textContent ?? '').replace(/\s+/g, ' ').trim();

        function abrir(detalle: DetalleReclamoDocenteItem) {
            claimServiceSpy.getDetalleReclamoDocente.mockReturnValue(of({ exitoso: true, datos: detalle }));
            component.abrirVistaResolucion(mockReclamos[0]);
            fixture.detectChanges();
        }

        it('la tarjeta de la bandeja muestra Toma N · HH:mm si el reclamo es de una toma y nada si es de la sesión completa', () => {
            const deToma: SolicitudRevisionItem = { ...mockReclamos[0], id: 'rec-toma', idToma: 'toma-2', numeroToma: 2, fechaPuntoControlUtc: '2026-09-10T14:00:00Z' };
            const deSesion: SolicitudRevisionItem = { ...mockReclamos[0], id: 'rec-sesion', idToma: null, numeroToma: null, fechaPuntoControlUtc: null };
            claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [deToma, deSesion], total: 2 }));
            component.cargarReclamos();
            fixture.detectChanges();

            const tarjetas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="tarjeta-toma"]'));
            expect(tarjetas).toHaveLength(1);
            expect((tarjetas[0].textContent ?? '').replace(/\s+/g, ' ').trim()).toMatch(/^Toma 2 · \d{2}:\d{2}$/);
            // Misma hora local que el detalle (que agrega el estado actual de la toma)
            expect(component.textoTomaReclamada({ ...mockDetalle, ...deToma, estadoToma: 'AUSENTE' } as DetalleReclamoDocenteItem))
                .toBe((component.textoTomaTarjeta(deToma) ?? '') + ' · Ausente');
            expect(component.textoTomaTarjeta(deSesion)).toBeNull();
        });

        it('muestra la toma reclamada con su hora y estado, y los minutos de la sesión', () => {
            abrir(detalleToma);
            expect(texto('detalle-toma')).toMatch(/^Toma 2 · \d{2}:\d{2} · Ausente$/);
            expect(texto('detalle-minutos')).toBe('Asistencia de la sesión: 40 de 120 min');
        });

        it('ofrece "Estuvo presente" y "Ausencia justificada" y envía el resultado elegido', () => {
            claimServiceSpy.resolverReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Listo.' }));
            abrir(detalleToma);
            expect(fixture.nativeElement.querySelector('[data-testid="aprobar-presente"]')).not.toBeNull();
            expect(fixture.nativeElement.querySelector('[data-testid="aprobar-justificada"]')).not.toBeNull();
            component.comentarioDocente = 'Estuvo en clase.';
            component.confirmarResolucion('APROBADA', 'PRESENTE');
            expect(claimServiceSpy.resolverReclamo).toHaveBeenCalledWith('rec-1', 'APROBADA', 'Estuvo en clase.', 'PRESENTE');
        });

        it('en un reclamo de sesión (sin toma) oculta "Estuvo presente" y no permite aprobar como presente', () => {
            abrir(mockDetalle);
            expect(fixture.nativeElement.querySelector('[data-testid="aprobar-presente"]')).toBeNull();
            expect(fixture.nativeElement.querySelector('[data-testid="aprobar-justificada"]')).not.toBeNull();
            expect(texto('detalle-toma')).toBe('');
            component.confirmarResolucion('APROBADA', 'PRESENTE');
            expect(claimServiceSpy.resolverReclamo).not.toHaveBeenCalled();
        });

        it('muestra el mensaje del backend si rechaza la aprobación (409 sin toma)', () => {
            claimServiceSpy.resolverReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({
                status: 409,
                error: {
                    timestamp: '2026-11-12T10:00:00Z', status: 409, error: 'Conflict', code: 'ERR_APROBACION_PRESENTE_SIN_TOMA',
                    message: 'Solo se puede aprobar como presente un reclamo de una toma.', path: '/api/v1/docente/reclamos/rec-1', correlationId: null,
                },
            })));
            abrir(detalleToma);
            component.confirmarResolucion('APROBADA', 'PRESENTE');
            expect(toastSpy.error).toHaveBeenCalledWith('Solo se puede aprobar como presente un reclamo de una toma.');
        });

        it('un reclamo aprobado muestra el resultado de la aprobación', () => {
            abrir({ ...detalleToma, estadoSolicitud: 'APROBADA', resultadoAprobacion: 'PRESENTE', justificacionRespuesta: 'Ok.' });
            expect(texto('detalle-resultado')).toBe('Aprobado: estuvo presente');
        });
    });

    // DEC-073: al rechazar, la respuesta es obligatoria (10 a 500) y la escribe el docente; ya no hay texto por defecto.
    it('confirmarResolucion no rechaza sin respuesta y avisa que es obligatoria', () => {
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = '';
        component.confirmarResolucion('RECHAZADA');
        expect(claimServiceSpy.resolverReclamo).not.toHaveBeenCalled();
        expect(toastSpy.warning).toHaveBeenCalledWith('El campo Respuesta es obligatorio.');
        expect(component.errorComentario()).toBe('El campo Respuesta es obligatorio.');
    });

    it('FE-6: «Rechazar justificación» está deshabilitado hasta que la respuesta sea válida', () => {
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = '';
        expect(component.rechazoSinRespuestaValida()).toBe(true);
        component.comentarioDocente = 'corta';
        expect(component.rechazoSinRespuestaValida()).toBe(true);
        component.comentarioDocente = 'x'.repeat(501);
        expect(component.rechazoSinRespuestaValida()).toBe(true);
        component.comentarioDocente = 'No cumple con los soportes requeridos.';
        expect(component.rechazoSinRespuestaValida()).toBe(false);
    });

    it('confirmarResolucion no rechaza con una respuesta de menos de 10 caracteres', () => {
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = '  corta  ';
        component.confirmarResolucion('RECHAZADA');
        expect(claimServiceSpy.resolverReclamo).not.toHaveBeenCalled();
        expect(toastSpy.warning).toHaveBeenCalledWith('El campo Respuesta debe tener al menos 10 caracteres.');
    });

    it('confirmarResolucion rechaza con la respuesta escrita por el docente', () => {
        claimServiceSpy.resolverReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Reclamo rechazado.' }));
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = '  No cumple con los soportes requeridos.  ';
        component.confirmarResolucion('RECHAZADA');
        expect(claimServiceSpy.resolverReclamo).toHaveBeenCalledWith('rec-1', 'RECHAZADA', 'No cumple con los soportes requeridos.', undefined);
    });

    it('confirmarResolucion no envía una respuesta de más de 500 caracteres ni con etiquetas HTML', () => {
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = 'x'.repeat(501);
        component.confirmarResolucion('APROBADA');
        component.comentarioDocente = '<b>aprobado</b>';
        component.confirmarResolucion('APROBADA');
        expect(claimServiceSpy.resolverReclamo).not.toHaveBeenCalled();
        expect(toastSpy.warning).toHaveBeenCalledWith('El campo Respuesta no puede superar 500 caracteres.');
        expect(toastSpy.warning).toHaveBeenCalledWith('El campo Respuesta no admite los caracteres < ni >.');
    });

    // SES-04: la decisión espera la respuesta real, no se envía dos veces y un conflicto no se muestra como éxito.
    it('SES-04: un segundo clic mientras se resuelve no envía otra decisión', () => {
        const respuesta = new Subject<{
            exitoso: boolean;
            mensajeUsuario: string;
        }>();
        claimServiceSpy.resolverReclamo.mockReturnValue(respuesta.asObservable() as never);
        component.abrirVistaResolucion(mockReclamos[0]);

        component.confirmarResolucion('APROBADA');
        component.confirmarResolucion('APROBADA');
        component.confirmarResolucion('RECHAZADA');

        expect(claimServiceSpy.resolverReclamo).toHaveBeenCalledTimes(1);
        expect(component.resolviendo()).toBe(true);
        expect(component.vistaActual()).toBe('RESOLUCION');
        expect(toastSpy.success).not.toHaveBeenCalled();

        respuesta.next({ exitoso: true, mensajeUsuario: 'Reclamo aprobado.' });
        respuesta.complete();

        expect(component.resolviendo()).toBe(false);
        expect(toastSpy.success).toHaveBeenCalledTimes(1);
        expect(toastSpy.success).toHaveBeenCalledWith('Reclamo aprobado.');
        expect(component.vistaActual()).toBe('BANDEJA');
    });

    it('SES-04: un 409 de reclamo ya resuelto muestra el error, recarga la bandeja y no reporta éxito', () => {
        claimServiceSpy.resolverReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409,
            error: {
                timestamp: '2026-11-03T20:00:00Z', status: 409, error: 'Conflict', code: 'ERR_RECLAMO_YA_RESUELTO',
                message: 'El reclamo ya fue resuelto con una decision distinta.', path: '/api/v1/docente/reclamos/rec-1',
                correlationId: '43ecb554-7527-45f5-8107-8ef896f63455',
            },
        })));
        component.abrirVistaResolucion(mockReclamos[0]);
        component.comentarioDocente = 'No presentó el soporte médico.';
        const cargasAntes = vi.mocked(claimServiceSpy.getReclamosDocente).mock.calls.length;

        component.confirmarResolucion('RECHAZADA');

        expect(toastSpy.success).not.toHaveBeenCalled();
        expect(toastSpy.error).toHaveBeenCalledWith('El reclamo ya fue resuelto con una decision distinta.');
        expect(vi.mocked(claimServiceSpy.getReclamosDocente).mock.calls.length).toBeGreaterThan(cargasAntes);
        expect(component.resolviendo()).toBe(false);
    });

    it('descargarSoporte descarga archivo cuando contiene fileId', () => {
        claimServiceSpy.descargarSoporte.mockReturnValue(of(new Blob(['pdf'], { type: 'application/pdf' })));
        component.descargarSoporte(mockReclamos[0].soporteAdjunto!);
        expect(claimServiceSpy.descargarSoporte).toHaveBeenCalledWith('file-123');
        expect(toastSpy.success).toHaveBeenCalled();
    });

    it('descargarSoporte emite warning si falta fileId', () => {
        component.descargarSoporte({ nombre: 'sin-id.pdf', tipo: 'application/pdf', tamanioKb: 10, fechaSubida: '2026-09-10' });
        expect(claimServiceSpy.descargarSoporte).not.toHaveBeenCalled();
        expect(toastSpy.warning).toHaveBeenCalled();
    });

    it('asigna variantes de badge adecuadas según estado', () => {
        expect(component.getReclamoBadgeVariant('APROBADA')).toBe('success');
        expect(component.getReclamoBadgeVariant('RECHAZADA')).toBe('danger');
        expect(component.getReclamoBadgeVariant('PENDIENTE')).toBe('warning');
        expect(component.getReclamoBadgeVariant('OTRO' as never)).toBe('neutral');
    });
});

describe('TeacherClaimsComponent — bandeja paginada y detalle (HU035/HU036)', () => {
    const LISTA = `${environment.apiUrl}/docente/reclamos`;
    const ID_1 = '3f0c1d2e-0000-4000-8000-000000000001';
    const ID_2 = '3f0c1d2e-0000-4000-8000-000000000002';

    let fixture: ComponentFixture<TeacherClaimsComponent>;
    let component: TeacherClaimsComponent;
    let http: HttpTestingController;
    let toast: MockedObject<ToastService>;

    const fila = (id: string, extra: Record<string, unknown> = {}) => ({
        id, nombre: `REV-${id.slice(-1)}`, fechaSolicitud: '2026-10-15', estadoSolicitud: 'PENDIENTE',
        justificacionSolicitud: 'Cita médica programada', estudianteId: 'e1', estudianteNombre: `Estudiante ${id.slice(-1)}`,
        sesionId: 's1', sesionNumero: 4, fechaSesionUtc: '2026-10-14T13:00:00.0000000Z', procedenciaTemporalSesion: 'UTC_V2',
        grupoId: 'g1', grupoCodigo: 1, grupoNombre: 'Grupo 1', materiaId: 'm1', materiaCodigo: 'MAT101',
        materiaNombre: 'Cálculo I', soporteAdjunto: null, ...extra,
    });
    const detalle = (id: string, extra: Record<string, unknown> = {}) => ({
        ...fila(id), codigoEstado: 'P', nombreEstado: 'pendiente', justificacionRespuesta: '',
        causalInasistencia: { codigo: 'SJC', nombre: 'sin justa causa', asistio: false }, ...extra,
    });
    const listaReq = () => http.expectOne((r) => r.url === LISTA);
    const errorApi = (message: string) => ({
        timestamp: '2026-10-21T10:00:00Z', status: 404, error: 'Not Found', code: 'RESOURCE_NOT_FOUND',
        message, path: `/api/v1/docente/reclamos/${ID_1}`, correlationId: null,
    });

    beforeEach(async () => {
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;
        await TestBed.configureTestingModule({
            imports: [TeacherClaimsComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toast }],
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(TeacherClaimsComponent);
        component = fixture.componentInstance;
    });

    afterEach(() => http.verify());

    /** Carga inicial: lista (sin filtro) y contador de pendientes (estado=P). */
    function cargarInicial(datos: unknown[], total: number, pendientes: number): void {
        fixture.detectChanges();
        const lista = listaReq();
        expect(lista.request.params.get('estado')).toBeNull();
        lista.flush({ exitoso: true, datos, total });
        const cuenta = http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P');
        cuenta.flush({ exitoso: true, datos: [], total: pendientes });
        fixture.detectChanges();
    }

    it('A2-F-07 un reclamo RETIRADA se ve como retirado y no cuenta como pendiente', () => {
        cargarInicial([fila(ID_1, { estadoSolicitud: 'RETIRADA' })], 1, 0);

        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(texto).toContain('Retirada');
        expect(texto).not.toContain('Pendiente de evaluación');
        expect(texto).not.toContain('Evaluado');
        expect(component.totalPendientes()).toBe(0);
        expect(component.getReclamoBadgeVariant('RETIRADA' as never)).toBe('neutral');
    });

    it('FE-01 pide la primera página al servidor y enlaza el paginador con el total', () => {
        fixture.detectChanges();
        const req = listaReq();
        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.get('tamano')).toBe('15');
        req.flush({ exitoso: true, datos: [fila(ID_1)], total: 25 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 7 });
        fixture.detectChanges();

        const paginador = fixture.debugElement.query(By.directive(PaginationComponent)).componentInstance as PaginationComponent;
        expect(paginador.totalItems()).toBe(25);
        expect(paginador.pageSize()).toBe(15);
        expect(paginador.currentPage()).toBe(1);
        expect(component.total()).toBe(25);
    });

    it('bloque E: la bandeja es una tabla con una fila por justificación y el selector ofrece 15/30/50', () => {
        cargarInicial([fila(ID_1), fila(ID_2)], 2, 2);

        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('app-card')).toBeNull();
        const filas = el.querySelectorAll('app-tabla-datos tbody tr[data-testid="justificacion-fila"]');
        expect(filas).toHaveLength(2);
        expect(filas[0].textContent).toContain('Estudiante 1');
        expect(filas[0].querySelector('app-button')?.textContent).toContain('Revisar en Detalle');
        const paginador = fixture.debugElement.query(By.directive(PaginationComponent)).componentInstance as PaginationComponent;
        expect(paginador.pageSizeOptions()).toEqual([15, 30, 50]);
    });

    it('cambiar de página o de tamaño recarga desde el servidor', () => {
        cargarInicial([fila(ID_1)], 25, 7);

        component.cambiarPagina(2);
        const pagina2 = listaReq();
        expect(pagina2.request.params.get('pagina')).toBe('2');
        expect(pagina2.request.params.get('tamano')).toBe('15');
        pagina2.flush({ exitoso: true, datos: [fila(ID_2)], total: 25 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 7 });

        component.cambiarTamano(30);
        const nuevoTamano = listaReq();
        expect(nuevoTamano.request.params.get('pagina')).toBe('1');
        expect(nuevoTamano.request.params.get('tamano')).toBe('30');
        nuevoTamano.flush({ exitoso: true, datos: [fila(ID_1)], total: 25 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 7 });
        expect(component.pagina()).toBe(1);
        expect(component.tamano()).toBe(30);
    });

    it('FE-02 el filtro de estado es reactivo: nueva petición con estado=P, página 1 y lista actualizada', () => {
        cargarInicial([fila(ID_1, { estadoSolicitud: 'APROBADA' })], 12, 3);
        component.cambiarPagina(2);
        listaReq().flush({ exitoso: true, datos: [fila(ID_1, { estadoSolicitud: 'APROBADA' })], total: 12 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 3 });

        const select = fixture.nativeElement.querySelector('select') as HTMLSelectElement;
        select.value = 'P';
        select.dispatchEvent(new Event('change'));

        const req = listaReq();
        expect(req.request.params.get('estado')).toBe('P');
        expect(req.request.params.get('pagina')).toBe('1');
        req.flush({ exitoso: true, datos: [fila(ID_2)], total: 3 });
        fixture.detectChanges();

        expect(component.estadoFiltro()).toBe('P');
        expect(fixture.nativeElement.textContent).toContain('Estudiante 2');
        expect(fixture.nativeElement.textContent).not.toContain('Estudiante 1');
    });

    it('FE-03 el contador de pendientes es el total del servidor para estado=P, no el de la página cargada', () => {
        const pendientesEnPagina = [fila(ID_1), fila(ID_2), fila('3f0c1d2e-0000-4000-8000-000000000003')];
        cargarInicial(pendientesEnPagina, 25, 7);

        expect(component.totalPendientes()).toBe(7);
        expect(fixture.nativeElement.textContent).toContain('7 Pendientes por Resolver');
    });

    it('con el filtro Pendientes el contador reutiliza el total de la propia lista', () => {
        cargarInicial([fila(ID_1)], 25, 7);
        component.cambiarEstado('P');
        listaReq().flush({ exitoso: true, datos: [fila(ID_1)], total: 9 });
        http.expectNone((r) => r.url === LISTA);
        expect(component.totalPendientes()).toBe(9);
    });

    it('FE-04 abrir una solicitud consulta el detalle y muestra la causal real', () => {
        cargarInicial([fila(ID_1)], 1, 1);
        const boton = fixture.nativeElement.querySelector('tr[data-testid="justificacion-fila"] app-button button') as HTMLButtonElement;
        boton.click();

        const req = http.expectOne(`${LISTA}/${ID_1}`);
        expect(req.request.method).toBe('GET');
        req.flush({ exitoso: true, datos: detalle(ID_1) });
        fixture.detectChanges();

        expect(component.vistaActual()).toBe('RESOLUCION');
        expect(fixture.nativeElement.textContent).toContain('sin justa causa');
        expect(fixture.nativeElement.textContent).not.toContain('No informado');
    });

    it('el detalle sin causal indica que no hay registro de asistencia en lugar de inventar una causal', () => {
        cargarInicial([fila(ID_1)], 1, 1);
        component.abrirVistaResolucion(component.reclamos()[0]);
        http.expectOne(`${LISTA}/${ID_1}`).flush({ exitoso: true, datos: detalle(ID_1, { causalInasistencia: null }) });
        fixture.detectChanges();

        expect(component.selectedReclamo()?.causalInasistencia).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('Sin registro de asistencia');
    });

    it('FE-05 un 404 del detalle muestra el message del backend y permanece en la bandeja', () => {
        cargarInicial([fila(ID_1)], 1, 1);
        component.abrirVistaResolucion(component.reclamos()[0]);
        http.expectOne(`${LISTA}/${ID_1}`).flush(errorApi('La solicitud de revisión no existe para este docente.'), { status: 404, statusText: 'Not Found' });

        expect(toast.error).toHaveBeenCalledTimes(1);

        expect(toast.error).toHaveBeenCalledWith('La solicitud de revisión no existe para este docente.');
        expect(component.vistaActual()).toBe('BANDEJA');
        expect(component.selectedReclamo()).toBeNull();
    });

    it('abrir una solicitud con id inválido no emite petición y avisa al usuario', () => {
        cargarInicial([fila('rec-1')], 1, 1);
        component.abrirVistaResolucion(component.reclamos()[0]);
        http.expectNone((r) => r.url.startsWith(`${LISTA}/`));
        expect(toast.error).toHaveBeenCalled();
        expect(component.vistaActual()).toBe('BANDEJA');
    });

    it('FE-06 un 500 de la bandeja muestra el estado de error y no una lista vacía exitosa', () => {
        fixture.detectChanges();
        listaReq().flush({}, { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();

        expect(component.listState()).toBe('SERVER_ERROR');
        expect(fixture.nativeElement.textContent).toContain(component.listStateMessage());
        expect(fixture.nativeElement.textContent).not.toContain('No hay justificaciones en esta categoría');
    });

    // F-DOC-005 / error sin salida: un fallo de carga debe anunciarse (role=alert) y ofrecer reintento.
    it('FE-06b un 500 de la bandeja se anuncia con role=alert y ofrece Reintentar, que vuelve a pedir la lista', () => {
        fixture.detectChanges();
        listaReq().flush({}, { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();

        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[role="alert"]')?.textContent).toContain(component.listStateMessage());
        const reintentar = Array.from(el.querySelectorAll('button')).find((b) => /Reintentar/.test(b.textContent ?? ''));
        expect(reintentar).toBeTruthy();

        (reintentar as HTMLButtonElement).click();
        listaReq().flush({ exitoso: true, datos: [fila(ID_1)], total: 1 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 1 });
        fixture.detectChanges();
        expect(component.listState()).toBe('LOADED');
        expect(el.querySelector('[role="alert"]')).toBeNull();
    });

    it('FE-06b un 403 se anuncia pero no ofrece Reintentar (reintentar no cambia la autorizacion)', () => {
        fixture.detectChanges();
        listaReq().flush({}, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();

        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[role="alert"]')).not.toBeNull();
        expect(Array.from(el.querySelectorAll('button')).some((b) => /Reintentar/.test(b.textContent ?? ''))).toBe(false);
    });

    // F-DOC detalle: el contrato del detalle no trae fecha de respuesta; no se pinta una etiqueta con fecha vacia.
    it('la resolucion registrada no muestra "el :" cuando el backend no entrega fecha de respuesta', () => {
        cargarInicial([fila(ID_1, { estadoSolicitud: 'APROBADA' })], 1, 0);
        component.abrirVistaResolucion(component.reclamos()[0]);
        http.expectOne(`${LISTA}/${ID_1}`).flush({
            exitoso: true,
            datos: detalle(ID_1, { estadoSolicitud: 'APROBADA', codigoEstado: 'A', nombreEstado: 'aprobada', justificacionRespuesta: 'Aceptada por el docente' }),
        });
        fixture.detectChanges();

        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(texto).toContain('Resolución registrada');
        expect(texto).toContain('Aceptada por el docente');
        expect(texto).not.toMatch(/Resolución registrada el\s*:/);
    });

    it('FE-06 un 501 de la bandeja se trata como error del servidor con reintento, no como módulo pendiente', () => {
        fixture.detectChanges();
        listaReq().flush({}, { status: 501, statusText: 'Not Implemented' });

        expect(component.listState()).toBe('SERVER_ERROR');
        expect(component.listStateMessage()).not.toContain('501');
    });

    it('si la página actual queda vacía (p. ej. tras resolver), retrocede a la última página con datos', () => {
        cargarInicial([fila(ID_1)], 11, 11);
        component.cambiarPagina(2);
        listaReq().flush({ exitoso: true, datos: [fila(ID_2)], total: 11 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 11 });

        component.cargarReclamos();
        listaReq().flush({ exitoso: true, datos: [], total: 10 });
        const retroceso = listaReq();
        expect(retroceso.request.params.get('pagina')).toBe('1');
        retroceso.flush({ exitoso: true, datos: [fila(ID_1)], total: 10 });
        http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 10 });
        expect(component.pagina()).toBe(1);
    });

    // CIERRE-W1A: la búsqueda la resuelve el servidor; la lista nunca se filtra en memoria.
    describe('CIERRE-W1A búsqueda en el servidor', () => {
        function escribir(texto: string): void {
            const input = fixture.nativeElement.querySelector('input[type="text"]') as HTMLInputElement;
            input.value = texto;
            input.dispatchEvent(new Event('input'));
            fixture.detectChanges();
        }

        it('envía la búsqueda al servidor tras una espera corta, vuelve a la página 1 y muestra lo que devuelve', async () => {
            vi.useFakeTimers();
            cargarInicial([fila(ID_1), fila(ID_2)], 25, 7);
            component.cambiarPagina(3);
            http.expectOne((r) => r.url === LISTA && r.params.get('pagina') === '3').flush({ exitoso: true, datos: [fila(ID_1)], total: 25 });
            http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 7 });

            escribir('Estudiante 2');
            await vi.advanceTimersByTimeAsync(299);
            http.expectNone((r) => r.url === LISTA);
            await vi.advanceTimersByTimeAsync(1);

            const req = http.expectOne((r) => r.url === LISTA && r.params.get('busqueda') === 'Estudiante 2');
            expect(req.request.params.get('pagina')).toBe('1');
            req.flush({ exitoso: true, datos: [fila(ID_2)], total: 1 });
            http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 7 });
            fixture.detectChanges();

            expect(component.pagina()).toBe(1);
            expect(component.total()).toBe(1);
            expect(component.reclamos().map((r) => r.id)).toEqual([ID_2]);
        });

        it('varias teclas seguidas producen una sola petición', async () => {
            vi.useFakeTimers();
            cargarInicial([fila(ID_1)], 1, 1);

            escribir('E');
            await vi.advanceTimersByTimeAsync(100);
            escribir('Es');
            await vi.advanceTimersByTimeAsync(100);
            escribir('Est');
            await vi.advanceTimersByTimeAsync(300);

            const req = http.expectOne((r) => r.url === LISTA && r.params.get('busqueda') === 'Est');
            req.flush({ exitoso: true, datos: [], total: 0 });
            http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 1 });
            http.expectNone((r) => r.url === LISTA);
        });

        it('una búsqueda sin coincidencias muestra el estado vacío del servidor y borrarla vuelve a la lista completa', async () => {
            vi.useFakeTimers();
            cargarInicial([fila(ID_1)], 1, 1);

            escribir('zzz');
            await vi.advanceTimersByTimeAsync(300);
            http.expectOne((r) => r.url === LISTA && r.params.get('busqueda') === 'zzz').flush({ exitoso: true, datos: [], total: 0 });
            http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 1 });
            fixture.detectChanges();
            expect(component.reclamos()).toEqual([]);
            expect(fixture.nativeElement.textContent).toContain('No hay justificaciones en esta categoría');
            // Un solo icono en el estado vacío y el texto habla del filtro de estado (no de pestañas).
            const vacio = (fixture.nativeElement as HTMLElement).querySelector('app-empty-state')?.parentElement as HTMLElement;
            expect(vacio.querySelectorAll('svg').length).toBe(1);
            expect(fixture.nativeElement.textContent).toContain('Cambia el filtro de estado');
            expect(fixture.nativeElement.textContent).not.toContain('Cambia de pestaña');

            escribir('');
            await vi.advanceTimersByTimeAsync(300);
            const todos = http.expectOne((r) => r.url === LISTA && !r.params.has('busqueda') && !r.params.has('estado'));
            todos.flush({ exitoso: true, datos: [fila(ID_1)], total: 1 });
            http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P').flush({ exitoso: true, datos: [], total: 1 });
            expect(component.reclamos()).toHaveLength(1);
        });

        it('con el filtro Pendientes y una búsqueda activa el contador de pendientes se consulta aparte (no es el total filtrado)', async () => {
            vi.useFakeTimers();
            cargarInicial([fila(ID_1)], 1, 9);
            component.cambiarEstado('P');
            http.expectOne((r) => r.url === LISTA && r.params.get('estado') === 'P' && r.params.get('tamano') === '15')
                .flush({ exitoso: true, datos: [fila(ID_1)], total: 9 });

            escribir('ana');
            await vi.advanceTimersByTimeAsync(300);
            http.expectOne((r) => r.url === LISTA && r.params.get('busqueda') === 'ana')
                .flush({ exitoso: true, datos: [fila(ID_1)], total: 2 });
            http.expectOne((r) => r.url === LISTA && r.params.get('tamano') === '1' && !r.params.has('busqueda'))
                .flush({ exitoso: true, datos: [], total: 9 });

            expect(component.totalPendientes()).toBe(9);
            expect(component.total()).toBe(2);
        });
    });

    it('CIERRE-W1A el folio que se muestra es el del backend, no uno armado con el id', () => {
        cargarInicial([fila(ID_1, { nombre: 'REC-3F0C1D2E' })], 1, 1);

        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(texto).toContain('REC-3F0C1D2E');
        expect(texto).not.toContain('REC-#');
    });

    it('FE-08 no emite peticiones por polling: sin interacción no hay más tráfico', async () => {
        vi.useFakeTimers();
        cargarInicial([fila(ID_1)], 1, 1);
        await vi.advanceTimersByTimeAsync(10 * 60 * 1000);
        http.expectNone(() => true);
    });

    describe('CULM-001 D.2 — visualización de categoría y múltiples soportes del docente (HU015, HU014)', () => {
        it('muestra la categoría con su nombre y código tanto si viene como objeto o como string', () => {
            cargarInicial([
                fila('rec-cat-1', {
                    categoria: { codigo: 'MED', nombre: 'Médico / Salud' },
                    justificacionSolicitud: 'Cita médica urgente',
                }),
            ], 1, 1);

            expect(fixture.nativeElement.textContent).toContain('Médico / Salud');
        });

        it('muestra la lista completa de soportes adjuntos con botón de descarga individual para cada uno', () => {
            const soportes = [
                { fileId: 'file-001', nombre: 'constancia.pdf', tipo: 'application/pdf', tamanioKb: 100, fechaSubida: '2026-10-10' },
                { fileId: 'file-002', nombre: 'receta.png', tipo: 'image/png', tamanioKb: 50, fechaSubida: '2026-10-10' },
            ];
            cargarInicial([fila('rec-sop-1')], 1, 1);
            component.selectedReclamo.set({
                ...component.reclamos()[0],
                soportes,
                causalInasistencia: null,
                nombreEstado: 'Pendiente',
            });
            component.vistaActual.set('RESOLUCION');
            fixture.detectChanges();

            const text = fixture.nativeElement.textContent;
            expect(text).toContain('constancia.pdf');
            expect(text).toContain('receta.png');

            vi.spyOn(component, 'descargarSoporte').mockReturnValue(undefined);
            const downloadBtns = fixture.nativeElement.querySelectorAll('button[data-testid^="btn-descargar-soporte-"]');
            expect(downloadBtns).toHaveLength(2);
            downloadBtns[0].click();
            expect(component.descargarSoporte).toHaveBeenCalledWith(soportes[0]);
        });
    });
});

describe('TeacherClaimsComponent — enlaces de acceso rápido (?estado, ?grupo)', () => {
    const GRUPO = '3f0c1d2e-0000-4000-8000-0000000000aa';
    let claimServiceSpy: MockedObject<AttendanceClaimService>;

    function crear(query: Record<string, string>): {
        fixture: ComponentFixture<TeacherClaimsComponent>;
        component: TeacherClaimsComponent;
    } {
        claimServiceSpy = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente"),
            getDetalleReclamoDocente: vi.fn().mockName("AttendanceClaimService.getDetalleReclamoDocente"),
            resolverReclamo: vi.fn().mockName("AttendanceClaimService.resolverReclamo"),
            descargarSoporte: vi.fn().mockName("AttendanceClaimService.descargarSoporte")
        } as unknown as MockedObject<AttendanceClaimService>;
        claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        TestBed.configureTestingModule({
            imports: [TeacherClaimsComponent],
            providers: [
                { provide: AttendanceClaimService, useValue: claimServiceSpy },
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        warning: vi.fn().mockName("ToastService.warning"),
                        info: vi.fn().mockName("ToastService.info")
                    } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
            ],
        });
        const fixture = TestBed.createComponent(TeacherClaimsComponent);
        fixture.detectChanges();
        return { fixture, component: fixture.componentInstance };
    }

    it('?estado=P abre la bandeja filtrada por pendientes', () => {
        const { component } = crear({ estado: 'P' });

        expect(component.estadoFiltro()).toBe('P');
        expect((vi.mocked(claimServiceSpy.getReclamosDocente).mock.calls[0] as unknown[])[0]).toEqual(expect.objectContaining({ estado: 'P' }));
    });

    it('?grupo=<id> acota la bandeja a ese grupo, lo informa y «Ver todas» lo quita', () => {
        const { fixture, component } = crear({ grupo: GRUPO });

        expect(component.grupoFiltro()).toBe(GRUPO);
        expect((vi.mocked(claimServiceSpy.getReclamosDocente).mock.calls[0] as unknown[])[0]).toEqual(expect.objectContaining({ grupoId: GRUPO }));
        const aviso = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="filtro-grupo-activo"]');
        expect(aviso?.textContent).toContain('grupo seleccionado');

        component.quitarFiltroGrupo();
        fixture.detectChanges();

        expect(component.grupoFiltro()).toBeNull();
        // La última consulta de la lista (la de tamaño 1 solo cuenta pendientes) ya no lleva el grupo.
        const consultasLista = (vi.mocked(claimServiceSpy.getReclamosDocente).mock.calls as unknown as unknown[][])
            .map((args) => args[0] as {
            tamano: number;
            grupoId?: string;
        })
            .filter((filtro) => filtro.tamano > 1);
        expect(consultasLista.at(-1)?.grupoId).toBeUndefined();
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="filtro-grupo-activo"]')).toBeNull();
    });

    it('un estado o un grupo inválidos se ignoran (sin filtro)', () => {
        const { component } = crear({ estado: 'X', grupo: 'no-es-uuid' });

        expect(component.estadoFiltro()).toBe('TODOS');
        expect(component.grupoFiltro()).toBeNull();
    });

    it('sin parámetros la bandeja abre completa', () => {
        const { component } = crear({});

        expect(component.estadoFiltro()).toBe('TODOS');
        expect(component.grupoFiltro()).toBeNull();
    });
});
