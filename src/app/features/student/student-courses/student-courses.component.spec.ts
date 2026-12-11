import type { MockedObject } from "vitest";
import { CursoMatriculaQr } from '../../../core/models/matricula-qr.model';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { HttpErrorResponse, HttpRequest, withXhr } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { StudentCoursesComponent } from './student-courses.component';
import { apiHttpError } from '../../../core/testing/api-error.fixture';
import { MatriculaQrService } from '../../../core/services/matricula-qr.service';
import { StudentManagementService } from '../../../core/services/student-management.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { AuthService } from '../../../core/services/auth.service';
import { SessionTimeZoneService } from '../../../core/services/session-timezone.service';
import { CourseService } from '../../../core/services/course.service';
import { SessionService } from '../../../core/services/session.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { SOPORTE_MAX_BYTES } from '../../../core/files/soporte-file.validator';
import { MateriaEstudianteItem, ResumenMateriasEstudiante, SesionMateriaDetalle } from '../../../core/models/role-management.model';
import { ASIGNATURA_ID, GRUPO_2_ID, GRUPO_ID, crearMateria, crearSesion, } from '../../../core/testing/student-portal.fixtures';
import { provideHttpClient } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../environments/environment';
import { ConsultasTransversalesService } from '../../../core/services/consultas-transversales.service';
import { CategoriaJustificacionItem } from '../../../core/models/consultas-transversales.model';

/** Indicadores del tablero tal como los entrega el backend (calculados en la base). */
const RESUMEN: ResumenMateriasEstudiante = { totalMaterias: 3, materiasEnRiesgo: 2, totalHorasFalta: 4.5, totalCreditos: 9 };

/** La peticion de sesiones de una asignatura (con o sin `pagina`, `tamano` y `grupoId`). */
const esSesiones = (asignatura: string) => (r: HttpRequest<unknown>) => r.method === 'GET' && r.url === `${environment.apiUrl}/estudiante/materias/${asignatura}/sesiones`;

const CATEGORIAS: CategoriaJustificacionItem[] = [
    { id: 'c-1', codigo: 'MED', nombre: 'Médico / Salud', descripcion: 'Enfermedad o cita médica.' },
    { id: 'c-2', codigo: 'OTR', nombre: 'Otro', descripcion: null },
];
const consultasStub = { getCategoriasJustificacion: () => of({ exitoso: true, datos: CATEGORIAS }) };

function archivo(name: string, size: number, type: string): File {
    const file = new File([new Uint8Array(Math.min(size, 8))], name, { type });
    Object.defineProperty(file, 'size', { value: size });
    return file;
}

function evento(file: File | null): {
    event: Event;
    input: HTMLInputElement;
} {
    const input = { files: file ? [file] : [], value: 'C:\\fakepath\\x' } as unknown as HTMLInputElement;
    return { event: { target: input } as unknown as Event, input };
}

/** PAG-SERVIDOR lote 1: cuerpo de GET /estudiante/materias/paginadas (una sola página). */
const paginaApi = <T>(elementos: T[]) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 12, totalElementos: elementos.length, totalPaginas: 1,
});
const esPaginaMaterias = (r: {
    url: string;
}) => r.url.endsWith('/estudiante/materias/paginadas');

describe('StudentCoursesComponent — soporte y radicación (LB-004D FE-01..FE-05)', () => {
    let component: StudentCoursesComponent;
    let claims: MockedObject<AttendanceClaimService>;
    let toast: MockedObject<ToastService>;

    beforeEach(() => {
        claims = {
            subirSoporte: vi.fn().mockName("AttendanceClaimService.subirSoporte"),
            crearReclamo: vi.fn().mockName("AttendanceClaimService.crearReclamo"),
            getSesionesPorMateria: vi.fn().mockName("AttendanceClaimService.getSesionesPorMateria"),
            invalidarSesionesMateria: vi.fn().mockName("AttendanceClaimService.invalidarSesionesMateria"),
            eliminarReclamo: vi.fn().mockName("AttendanceClaimService.eliminarReclamo"),
            getConfiguracionReclamos: vi.fn().mockName("AttendanceClaimService.getConfiguracionReclamos")
        } as unknown as MockedObject<AttendanceClaimService>;
        claims.getSesionesPorMateria.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
        claims.getConfiguracionReclamos.mockReturnValue(of({
            exitoso: true,
            datos: {
                maximoSoportes: 3,
                tamanioMaximoBytes: 5242880,
                tiposPermitidos: ['application/pdf', 'image/jpeg', 'image/png'],
                limiteSubidasPorMinuto: 10,
                diasLimiteJustificacion: 5,
            },
        }) as never);
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;

        TestBed.configureTestingModule({
            imports: [StudentCoursesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: AttendanceClaimService, useValue: claims },
                { provide: ToastService, useValue: toast },
                { provide: StudentManagementService, useValue: { getMaterias: () => of({ exitoso: true, datos: [] }), getMateriasPagina: () => of(paginaApi([])), getResumenMaterias: () => of({ exitoso: true, datos: null }) } },
                { provide: AuthService, useValue: { currentUser: () => ({ id: 'u-1', name: 'Ana', email: 'ana@uco.edu.co' }) } },
                { provide: CourseService, useValue: {} },
                { provide: SessionService, useValue: {} },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: ConsultasTransversalesService, useValue: consultasStub },
            ],
        });
        component = TestBed.createComponent(StudentCoursesComponent).componentInstance;
        component.selectedMateria.set(crearMateria({ codigo: 'MAT1', nombre: 'Mate', grupo: 'G1' }));
        component.sesionReclamar.set(crearSesion({ id: 's-1', numeroSesion: 3, fecha: '2026-10-19', estadoAsistencia: 'AUSENTE', reclamable: true }));
    });

    it('FE-01/02: rechaza un tipo no permitido y un archivo > 5 MiB sin llamar al backend', () => {
        component.onFileSelected(evento(archivo('virus.exe', 10, 'application/x-msdownload')).event);
        expect(claims.subirSoporte).not.toHaveBeenCalled();
        expect(component.errorSoporte()).toContain('Formato no permitido');

        component.onFileSelected(evento(archivo('grande.pdf', SOPORTE_MAX_BYTES + 1, 'application/pdf')).event);
        expect(claims.subirSoporte).not.toHaveBeenCalled();
        expect(component.errorSoporte()).toContain('5 MB');
        expect(component.archivoAdjunto()).toBeNull();
        expect(toast.error).toHaveBeenCalledTimes(2);
    });

    it('FE-03: sube un soporte válido, guarda el fileId y limpia el input para poder reelegir el mismo archivo', () => {
        claims.subirSoporte.mockReturnValue(of({ exitoso: true, datos: { fileId: 'f-1', nombre: 'a.pdf', url: '/api/v1/archivos/f-1', tamanio: 2048 } }) as never);
        const { event, input } = evento(archivo('a.pdf', 2048, 'application/pdf'));
        component.onFileSelected(event);

        expect(claims.subirSoporte).toHaveBeenCalledTimes(1);
        expect(input.value).toBe('');
        expect(component.archivoAdjunto()?.fileId).toBe('f-1');
        expect(component.archivoAdjunto()?.urlSimulada).toBe('/api/v1/archivos/f-1');
        expect(component.subiendoSoporte()).toBe(false);
        expect(component.errorSoporte()).toBeNull();
    });

    it('UTC: la fecha de adjunción se presenta como día civil de la zona seleccionada, no como día UTC (cerca de medianoche)', () => {
        claims.subirSoporte.mockReturnValue(of({ exitoso: true, datos: { fileId: 'f-9', nombre: 'a.pdf', url: '/u', tamanio: 10 } }) as never);
        TestBed.inject(SessionTimeZoneService).setManualTimeZone('America/Bogota');
        vi.useFakeTimers();
        try {
            // 22:30 del 20-oct en Bogotá (UTC-5) = 03:30 UTC del 21-oct.
            vi.setSystemTime(new Date('2026-10-21T03:30:00Z'));
            component.onFileSelected(evento(archivo('a.pdf', 10, 'application/pdf')).event);
        }
        finally {
            vi.useRealTimers();
        }

        expect(component.archivoAdjunto()?.fechaSubida).toBe('2026-10-20');
    });

    it('mientras sube, ignora una segunda selección y bloquea la radicación', () => {
        const pendiente = new Subject<never>();
        claims.subirSoporte.mockReturnValue(pendiente.asObservable() as never);
        component.onFileSelected(evento(archivo('a.pdf', 10, 'application/pdf')).event);
        component.onFileSelected(evento(archivo('b.pdf', 10, 'application/pdf')).event);
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

        expect(component.subiendoSoporte()).toBe(true);
        expect(claims.subirSoporte).toHaveBeenCalledTimes(1);
        expect(claims.crearReclamo).not.toHaveBeenCalled();
    });

    it('quitar el adjunto durante la subida cancela la petición en vuelo', () => {
        const pendiente = new Subject<never>();
        claims.subirSoporte.mockReturnValue(pendiente.asObservable() as never);
        component.onFileSelected(evento(archivo('a.pdf', 10, 'application/pdf')).event);
        expect(pendiente.observed).toBe(true);
        component.removerAdjunto();

        expect(pendiente.observed).toBe(false);
        expect(component.subiendoSoporte()).toBe(false);
        expect(component.archivoAdjunto()).toBeNull();
    });

    it('FE-04: mensajes distintos para sesión vencida, malware/validación, red y servicio caído', () => {
        const mensajes = new Set<string>();
        for (const status of [401, 400, 0, 503]) {
            claims.subirSoporte.mockReturnValue(throwError(() => new HttpErrorResponse({
                status,
                error: status === 400 ? { timestamp: 't', status, error: 'Bad Request', code: 'VALIDATION_ERROR', message: 'El archivo fue rechazado: se detecto una firma de malware conocida.', path: '/x', correlationId: null } : null,
            })));
            component.onFileSelected(evento(archivo('a.pdf', 10, 'application/pdf')).event);
            mensajes.add(component.errorSoporte() ?? '');
        }
        expect(mensajes.size).toBe(4);
        expect([...mensajes].some((m) => m.includes('rechazado'))).toBe(true);
        expect(component.archivoAdjunto()).toBeNull();
    });

    it('FE-05: radica con el soporte fileId y no duplica el envío mientras está en curso', () => {
        claims.subirSoporte.mockReturnValue(of({ exitoso: true, datos: { fileId: 'f-1', nombre: 'a.pdf', url: '/api/v1/archivos/f-1', tamanio: 10 } }) as never);
        component.onFileSelected(evento(archivo('a.pdf', 10, 'application/pdf')).event);
        const respuesta = new Subject<never>();
        claims.crearReclamo.mockReturnValue(respuesta.asObservable() as never);
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

        expect(claims.crearReclamo).toHaveBeenCalledTimes(1);
        expect(vi.mocked(claims.crearReclamo).mock.lastCall![0].soporteAdjunto?.fileId).toBe('f-1');
        expect(component.enviandoReclamo()).toBe(true);
        respuesta.next({ exitoso: true } as never);
        respuesta.complete();
        expect(component.enviandoReclamo()).toBe(false);
    });

    const tomaAusente = {
        idToma: 'd1d2d3d4-0000-4000-8000-0000000000a2', numero: 2, horaPuntoControl: '09:00', estado: 'AUSENTE' as const,
        reclamable: true, idSolicitudRevision: null, estadoSolicitudRevision: null, resultadoAprobacion: null,
    };

    it('PC: una sesion PARCIAL sin tomas se radica por sesion y no inventa un estado original', () => {
        claims.crearReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'ok' }) as never);
        component.sesionReclamar.set(crearSesion({ id: 's-2', estadoAsistencia: 'PARCIAL', reclamable: true }));
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'llegue tarde a la segunda toma' });

        expect(claims.crearReclamo).toHaveBeenCalledTimes(1);
        expect(vi.mocked(claims.crearReclamo).mock.lastCall![0].sesionId).toBe('s-2');
        expect(vi.mocked(claims.crearReclamo).mock.lastCall![0].idToma).toBeNull();
        expect(vi.mocked(claims.crearReclamo).mock.lastCall![0].estadoOriginal).toBeUndefined();
    });

    it('PC: reclamar una toma abre el formulario con esa toma y radica con su tomaId', () => {
        claims.crearReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'ok' }) as never);
        const sesion = crearSesion({ id: 's-2', estadoAsistencia: 'PARCIAL', reclamable: true, tomas: [tomaAusente] });
        component.iniciarReclamoToma({ sesion, toma: tomaAusente });
        expect(component.vistaActual()).toBe('RECLAMO');
        expect(component.tomaReclamar()?.idToma).toBe(tomaAusente.idToma);

        component.enviarReclamo({ categoria: 'Otro', justificacion: 'llegue tarde a la segunda toma' });
        const solicitud = vi.mocked(claims.crearReclamo).mock.lastCall![0];
        expect(solicitud.sesionId).toBe('s-2');
        expect(solicitud.idToma).toBe(tomaAusente.idToma);
        expect(solicitud.numeroToma).toBe(2);
        expect(solicitud.estadoOriginal).toBe('AUSENTE');
    });

    it('PC: una toma no reclamable no abre el formulario', () => {
        const sesion = crearSesion({ id: 's-2', estadoAsistencia: 'PARCIAL', reclamable: true });
        component.iniciarReclamoToma({ sesion, toma: { ...tomaAusente, reclamable: false } });
        expect(component.vistaActual()).not.toBe('RECLAMO');
        expect(component.tomaReclamar()).toBeNull();
    });

    it('PC: ERR_TOMA_NO_RECLAMABLE y ERR_RECLAMO_TOMA_DUPLICADO muestran el mensaje del backend junto al formulario y refrescan la sesión', () => {
        const sesion = crearSesion({ id: 's-2', estadoAsistencia: 'PARCIAL', reclamable: true, tomas: [tomaAusente] });
        for (const codigo of ['ERR_TOMA_NO_RECLAMABLE', 'ERR_RECLAMO_TOMA_DUPLICADO']) {
            claims.crearReclamo.mockReturnValue(throwError(() => apiHttpError(409, 'La toma ya no se puede reclamar.', codigo)) as never);
            claims.getSesionesPorMateria.mockClear();
            component.iniciarReclamoToma({ sesion, toma: tomaAusente });
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            expect(component.errorEnvio()).toBe('La toma ya no se puede reclamar.');
            expect(component.vistaActual()).toBe('RECLAMO');
            expect(claims.getSesionesPorMateria).toHaveBeenCalled();
        }
    });

    it('una sesion NO_DISPONIBLE nunca se radica aunque llegue marcada como reclamable', () => {
        component.sesionReclamar.set(crearSesion({ id: 's-3', estadoAsistencia: 'NO_DISPONIBLE', reclamable: true }));
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
        expect(claims.crearReclamo).not.toHaveBeenCalled();
    });

    it('FE-05: radica sin soporte porque el soporte es opcional', () => {
        claims.crearReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'ok' }) as never);
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'sin archivo' });

        expect(claims.subirSoporte).not.toHaveBeenCalled();
        expect(vi.mocked(claims.crearReclamo).mock.lastCall![0].soporteAdjunto).toBeUndefined();
    });

    describe('idempotencia de la radicación (P0-DUP)', () => {
        const intentoDe = (llamada: number): string | undefined => vi.mocked(claims.crearReclamo).mock.calls[llamada][1];

        it('cinco clics consecutivos mientras la petición está en curso emiten una sola radicación', () => {
            claims.crearReclamo.mockReturnValue(new Subject<never>().asObservable() as never);
            for (let i = 0; i < 5; i++)
                component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

            expect(claims.crearReclamo).toHaveBeenCalledTimes(1);
            expect(intentoDe(0)).toMatch(/^[0-9a-f-]{36}$/);
        });

        it('un reintento tras timeout del mismo contenido reutiliza la misma correlación y refresca las sesiones', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 0 })));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            expect(component.enviandoReclamo()).toBe(false);
            expect(claims.getSesionesPorMateria).toHaveBeenCalledTimes(1);

            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            expect(claims.crearReclamo).toHaveBeenCalledTimes(2);
            expect(intentoDe(1)).toBe(intentoDe(0));
        });

        it('un 400 no refresca sesiones, pero conserva la correlación mientras el contenido no cambie', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400 })));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

            expect(claims.getSesionesPorMateria).not.toHaveBeenCalled();
            expect(intentoDe(1)).toBe(intentoDe(0));
        });

        const envelope = (status: number, code: string) => ({
            timestamp: '2026-11-07T00:00:00Z', status, error: 'Error', code, message: '', path: '/api/v1/asistencias/revisiones', correlationId: null,
        });
        const plazoVencido = () => new HttpErrorResponse({
            status: 409,
            error: { ...envelope(409, 'ERR_PLAZO_JUSTIFICACION_VENCIDO'), message: 'El plazo para justificar esta inasistencia venció el 9 de noviembre.' },
        });

        it('409 de plazo vencido: expone el message del backend junto al boton y reactiva el envio', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => plazoVencido()));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

            expect(component.errorEnvio()).toBe('El plazo para justificar esta inasistencia venció el 9 de noviembre.');
            expect(component.enviandoReclamo()).toBe(false);
            expect(toast.error).not.toHaveBeenCalled();
            expect(claims.getSesionesPorMateria).not.toHaveBeenCalled();
        });

        it('el error de plazo se limpia al reintentar', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => plazoVencido()));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            claims.crearReclamo.mockReturnValue(new Subject<never>().asObservable() as never);
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            expect(component.errorEnvio()).toBeNull();
        });

        it('500 ERR_CONFIGURACION_PLAZO_JUSTIFICACION: error generico del backend por toast, sin error de plazo', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({
                status: 500,
                error: { ...envelope(500, 'ERR_CONFIGURACION_PLAZO_JUSTIFICACION'), message: 'No fue posible verificar el plazo de justificación.' },
            })));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

            expect(component.errorEnvio()).toBeNull();
            expect(toast.error).toHaveBeenCalledTimes(1);
        });

        it('un contenido distinto es una solicitud nueva y usa otra correlación', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo A' });
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo B' });

            expect(intentoDe(1)).not.toBe(intentoDe(0));
        });

        it('tras una radicación exitosa la siguiente solicitud legítima usa una correlación nueva', () => {
            claims.crearReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'ok' }) as never);
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
            component.sesionReclamar.set(crearSesion({ id: 's-1', numeroSesion: 3, fecha: '2026-10-19', estadoAsistencia: 'AUSENTE', reclamable: true }));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

            expect(claims.crearReclamo).toHaveBeenCalledTimes(2);
            expect(intentoDe(1)).not.toBe(intentoDe(0));
        });

        it('el error libera el bloqueo para que el estudiante pueda reintentar', () => {
            claims.crearReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503 })));
            component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

            expect(component.enviandoReclamo()).toBe(false);
        });
    });

    it('un 404 al radicar con soporte descarta el adjunto y pide adjuntarlo de nuevo', () => {
        claims.subirSoporte.mockReturnValue(of({ exitoso: true, datos: { fileId: 'f-1', nombre: 'a.pdf', url: '/u', tamanio: 10 } }) as never);
        component.onFileSelected(evento(archivo('a.pdf', 10, 'application/pdf')).event);
        claims.crearReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 404 })));
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });

        expect(component.archivoAdjunto()).toBeNull();
        expect(component.errorSoporte()).toContain('ya no está disponible');
        expect(component.enviandoReclamo()).toBe(false);
    });

    describe('CULM-001 D.2 — soporte múltiple y estado individual por archivo (HU015, HU014)', () => {
        it('carga la configuración de reclamos al iniciar', () => {
            component.ngOnInit();
            expect(claims.getConfiguracionReclamos).toHaveBeenCalled();
            expect(component.configuracionReclamos()?.maximoSoportes).toBe(3);
        });

        it('si la configuración de reclamos falla se informa el error y se reintenta al abrir la radicación', () => {
            claims.getConfiguracionReclamos.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'No se pudo consultar la configuración.' } })));
            component.ngOnInit();
            expect(component.configuracionReclamos()).toBeNull();
            expect(toast.error).toHaveBeenCalledWith('No se pudo consultar la configuración.');

            claims.getConfiguracionReclamos.mockClear();
            claims.getConfiguracionReclamos.mockReturnValue(of({ exitoso: true, datos: { maximoSoportes: 2, tamanioMaximoBytes: 1024, tiposPermitidos: [], limiteSubidasPorMinuto: 1, diasLimiteJustificacion: 5 } }) as never);
            component.iniciarReclamo(crearSesion({ id: 's-2', numeroSesion: 4, fecha: '2026-10-20', estadoAsistencia: 'AUSENTE', reclamable: true }));
            expect(claims.getConfiguracionReclamos).toHaveBeenCalledTimes(1);
            expect(component.configuracionReclamos()?.maximoSoportes).toBe(2);
        });

        it('con la configuración ya cargada no se vuelve a pedir al abrir la radicación', () => {
            component.ngOnInit();
            claims.getConfiguracionReclamos.mockClear();
            component.iniciarReclamo(crearSesion({ id: 's-2', numeroSesion: 4, fecha: '2026-10-20', estadoAsistencia: 'AUSENTE', reclamable: true }));
            expect(claims.getConfiguracionReclamos).not.toHaveBeenCalled();
        });

        it('mantiene el estado individual de subida: si el segundo archivo es rechazado por antivirus o 429, no afecta al primero', () => {
            claims.subirSoporte.mockReturnValueOnce(of({ exitoso: true, datos: { fileId: 'f-1', nombre: 'a.pdf', url: '/api/v1/archivos/f-1', tamanio: 1024 } }) as never).mockReturnValueOnce(throwError(() => new HttpErrorResponse({
                status: 400,
                error: { message: 'El archivo contiene malware según ClamAV.' },
            })) as never);

            component.onFileSelected(evento(archivo('a.pdf', 1024, 'application/pdf')).event);
            component.onFileSelected(evento(archivo('b.pdf', 2048, 'application/pdf')).event);

            const adjuntos = component.archivosAdjuntos();
            expect(adjuntos).toHaveLength(2);
            expect(adjuntos[0].estado).toBe('LISTO');
            expect(adjuntos[0].fileId).toBe('f-1');
            expect(adjuntos[1].estado).toBe('RECHAZADO');
            expect(adjuntos[1].error).toContain('malware');
        });

        it('enviarReclamo envía únicamente los fileIds de archivos con estado LISTO', () => {
            claims.crearReclamo.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Reclamo enviado.' }) as never);
            component.selectedMateria.set({ id: 'mat-1', nombre: 'Materia 1', docente: 'Docente 1' } as never);
            component.sesionReclamar.set({ id: 'ses-1', numeroSesion: 1, fecha: '2026-10-10', horario: '10:00', estadoAsistencia: 'AUSENTE', reclamable: true, tema: 'Tema' } as never);

            component.archivosAdjuntos.set([
                { fileId: 'f-valido-1', nombre: 'valido1.pdf', estado: 'LISTO', tipo: 'application/pdf', tamanioKb: 10, fechaSubida: '2026-10-10' },
                { fileId: undefined, nombre: 'rechazado.exe', estado: 'RECHAZADO', error: 'Infectado', tipo: 'application/pdf', tamanioKb: 10, fechaSubida: '2026-10-10' },
            ]);

            component.enviarReclamo({ categoria: 'Médico', justificacion: 'Justificación médica' });

            expect(claims.crearReclamo).toHaveBeenCalledTimes(1);
            const peticion = vi.mocked(claims.crearReclamo).mock.lastCall![0];
            expect(peticion.soporteArchivoIds).toEqual(['f-valido-1']);
            expect(peticion.soporteArchivoIds).not.toContain('rechazado.exe');
        });

        it('removerAdjunto con índice remueve ese archivo específico', () => {
            component.archivosAdjuntos.set([
                { fileId: 'f-1', nombre: '1.pdf', estado: 'LISTO', tipo: 'application/pdf', tamanioKb: 10, fechaSubida: '2026-10-10' },
                { fileId: 'f-2', nombre: '2.pdf', estado: 'LISTO', tipo: 'application/pdf', tamanioKb: 20, fechaSubida: '2026-10-10' },
            ]);

            component.removerAdjunto(0);
            expect(component.archivosAdjuntos()).toHaveLength(1);
            expect(component.archivosAdjuntos()[0].fileId).toBe('f-2');
        });
    });
});

describe('StudentCoursesComponent', () => {
    let fixture: ComponentFixture<StudentCoursesComponent>;
    let component: StudentCoursesComponent;
    let studentServiceSpy: MockedObject<StudentManagementService>;
    let claimServiceSpy: MockedObject<AttendanceClaimService>;
    let authServiceSpy: MockedObject<AuthService>;
    let routerSpy: MockedObject<Router>;
    let toastSpy: MockedObject<ToastService>;
    let matriculaQrSpy: MockedObject<MatriculaQrService>;

    const mockMaterias: MateriaEstudianteItem[] = [crearMateria({ nombre: 'Arquitectura de Software' })];

    const mockSesiones: SesionMateriaDetalle[] = [
        crearSesion({ id: 'ses-1', numeroSesion: 1, tema: 'Clean Architecture', estadoAsistencia: 'AUSENTE', reclamable: true, reclamoId: 'rec-1' }),
    ];

    beforeEach(async () => {
        studentServiceSpy = {
            getMaterias: vi.fn().mockName("StudentManagementService.getMaterias"),
            getMateriasPagina: vi.fn().mockName("StudentManagementService.getMateriasPagina"),
            getResumenMaterias: vi.fn().mockName("StudentManagementService.getResumenMaterias"),
            invalidarCacheMaterias: vi.fn().mockName("StudentManagementService.invalidarCacheMaterias")
        } as unknown as MockedObject<StudentManagementService>;
        claimServiceSpy = {
            getSesionesPorMateria: vi.fn().mockName("AttendanceClaimService.getSesionesPorMateria"),
            invalidarSesionesMateria: vi.fn().mockName("AttendanceClaimService.invalidarSesionesMateria"),
            crearReclamo: vi.fn().mockName("AttendanceClaimService.crearReclamo"),
            eliminarReclamo: vi.fn().mockName("AttendanceClaimService.eliminarReclamo"),
            subirSoporte: vi.fn().mockName("AttendanceClaimService.subirSoporte"),
            getConfiguracionReclamos: vi.fn().mockName("AttendanceClaimService.getConfiguracionReclamos")
        } as unknown as MockedObject<AttendanceClaimService>;
        claimServiceSpy.getConfiguracionReclamos.mockReturnValue(of({
            exitoso: true,
            datos: {
                maximoSoportes: 3,
                tamanioMaximoBytes: 5242880,
                tiposPermitidos: ['application/pdf'],
                limiteSubidasPorMinuto: 10,
                diasLimiteJustificacion: 5,
            },
        }) as never);
        authServiceSpy = {
            currentUser: vi.fn().mockName("AuthService.currentUser")
        } as never;
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        routerSpy.navigate.mockResolvedValue(true);
        toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        matriculaQrSpy = {
            matricularAutenticado: vi.fn().mockName("MatriculaQrService.matricularAutenticado"),
            validarComoEstudiante: vi.fn().mockName("MatriculaQrService.validarComoEstudiante")
        } as unknown as MockedObject<MatriculaQrService>;
        studentServiceSpy.getMaterias.mockReturnValue(of({ exitoso: true, datos: mockMaterias }));
        studentServiceSpy.getMateriasPagina.mockReturnValue(of(paginaApi(mockMaterias)));
        studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: true, datos: RESUMEN }));
        claimServiceSpy.getSesionesPorMateria.mockReturnValue(of({ exitoso: true, datos: mockSesiones, total: mockSesiones.length }));

        await TestBed.configureTestingModule({
            imports: [StudentCoursesComponent],
            providers: [
                { provide: StudentManagementService, useValue: studentServiceSpy },
                { provide: AttendanceClaimService, useValue: claimServiceSpy },
                { provide: AuthService, useValue: authServiceSpy },
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
                { provide: MatriculaQrService, useValue: matriculaQrSpy },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: { get: () => null } } } },
                { provide: ConsultasTransversalesService, useValue: consultasStub },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(StudentCoursesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('debe inicializarse y cargar materias del estudiante', () => {
        expect(component).toBeTruthy();
        expect(component.materias()).toHaveLength(1);
    });

    it('PAG-SERVIDOR lote 1: la búsqueda espera 300 ms y pide la primera página al servidor con el texto recortado', async () => {
        vi.useFakeTimers();
        studentServiceSpy.getMateriasPagina.mockClear();
        component.buscarMaterias('  arq ');
        await vi.advanceTimersByTimeAsync(299);
        expect(studentServiceSpy.getMateriasPagina).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(studentServiceSpy.getMateriasPagina).toHaveBeenCalledTimes(1);
        expect(studentServiceSpy.getMateriasPagina).toHaveBeenCalledWith(expect.objectContaining({ busqueda: 'arq', pagina: 1 }));

        studentServiceSpy.getMateriasPagina.mockClear();
        component.buscarMaterias('   ');
        await vi.advanceTimersByTimeAsync(300);
        expect(studentServiceSpy.getMateriasPagina).toHaveBeenCalledTimes(1);
        expect(studentServiceSpy.getMateriasPagina).toHaveBeenCalledWith(expect.objectContaining({ busqueda: null }));
    });

    describe('resumen del tablero calculado por el backend (CIERRE-W2B)', () => {
        it('lo carga junto con las materias y lo expone tal cual, sin sumar ni contar en el cliente', () => {
            expect(studentServiceSpy.getResumenMaterias).toHaveBeenCalledTimes(1);
            expect(component.resumen()).toEqual(RESUMEN);
            const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
            expect(texto).toContain('Materias Inscritas');
            expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="resumen-total-materias"]')?.textContent?.trim()).toBe('3');
            expect(texto).toContain('2');
            expect(texto).toContain('4 h 30 min');
        });

        it('si la consulta falla queda en null: las tarjetas dicen "No disponible", nunca cero', () => {
            studentServiceSpy.getResumenMaterias.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
            component.cargarMaterias();
            fixture.detectChanges();

            expect(component.resumen()).toBeNull();
            const raiz = fixture.nativeElement as HTMLElement;
            expect(raiz.querySelector('[data-testid="materias-no-disponible"]')).not.toBeNull();
            expect(raiz.querySelector('[data-testid="riesgo-no-disponible"]')).not.toBeNull();
            expect(raiz.querySelector('[data-testid="horas-falta-no-disponible"]')).not.toBeNull();
        });

        it('con exitoso=false o sin umbrales (riesgo nulo) tampoco inventa cifras', () => {
            studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: false, datos: null }));
            component.cargarMaterias();
            expect(component.resumen()).toBeNull();

            studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: true, datos: { ...RESUMEN, materiasEnRiesgo: null } }));
            component.cargarMaterias();
            fixture.detectChanges();
            expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="riesgo-no-disponible"]')).not.toBeNull();
            expect(component.resumen()?.totalMaterias).toBe(3);
        });

        it('reintentar la lista vuelve a pedir tambien el resumen', () => {
            studentServiceSpy.getResumenMaterias.mockClear();
            component.cargarMaterias();
            expect(studentServiceSpy.getResumenMaterias).toHaveBeenCalledTimes(1);
        });
    });

    it('HU005/HU016: carga los motivos de justificación del catálogo y los muestra en el detalle', async () => {
        expect(component.categoriasJustificacion()).toEqual(CATEGORIAS);
        component.verDetalleCompleto(mockMaterias[0]);
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        const motivos = fixture.nativeElement.querySelector('[data-testid="motivos-justificacion"]') as HTMLElement;
        expect(motivos, 'bloque de motivos').not.toBeNull();
        expect(motivos.textContent).toContain('Médico / Salud');
        expect(motivos.textContent).toContain('Enfermedad o cita médica.');
    });

    it('HU005: si el catálogo falla, queda vacío (sin lista fija de respaldo)', () => {
        const consultas = TestBed.inject(ConsultasTransversalesService) as unknown as typeof consultasStub;
        vi.spyOn(consultas, 'getCategoriasJustificacion').mockReturnValue(throwError(() => new Error('x')) as never);
        component.cargarCategoriasJustificacion();
        expect(component.categoriasJustificacion()).toEqual([]);
    });

    it('F-EST-S18: el catalogo de motivos se pide una sola vez por visita, aunque se abra el detalle y los motivos', () => {
        const espia = vi.spyOn(consultasStub, 'getCategoriasJustificacion');
        const otro = TestBed.createComponent(StudentCoursesComponent);
        otro.detectChanges();
        otro.componentInstance.verDetalleCompleto(mockMaterias[0]);
        otro.detectChanges();
        otro.componentInstance.volverALista();
        otro.componentInstance.verDetalleCompleto(mockMaterias[0]);
        otro.detectChanges();

        expect(espia).toHaveBeenCalledTimes(1);
    });

    it('permite ver detalle completo de sesiones y regresar a la lista', () => {
        component.verDetalleCompleto(mockMaterias[0]);
        expect(component.vistaActual()).toBe('DETALLE');
        expect(component.selectedMateria()?.id).toBe(ASIGNATURA_ID);
        expect(claimServiceSpy.getSesionesPorMateria).toHaveBeenCalledWith(ASIGNATURA_ID, { pagina: 1, tamano: 15, grupoId: mockMaterias[0].idGrupo });
        expect(component.sesiones()).toHaveLength(1);
        expect(component.totalSesiones()).toBe(1);
        component.volverALista();
        expect(component.vistaActual()).toBe('LISTA');
        expect(component.selectedMateria()).toBeNull();
        expect(component.totalSesiones()).toBe(0);
    });

    describe('sesiones ordenadas, filtradas y paginadas en el servidor (CIERRE-W2B)', () => {
        const pagina = (n: number) => vi.mocked(claimServiceSpy.getSesionesPorMateria).mock.lastCall![1]?.pagina === n;

        it('muestra la pagina tal como llega (sin reordenar) y el total real del backend', () => {
            const desordenadas = [
                crearSesion({ id: 'z', numeroSesion: 9, tema: 'Tercera por numero' }),
                crearSesion({ id: 'y', numeroSesion: 1, tema: 'Primera por numero' }),
            ];
            claimServiceSpy.getSesionesPorMateria.mockReturnValue(of({ exitoso: true, datos: desordenadas, total: 25 }));

            component.verDetalleCompleto(mockMaterias[0]);

            expect(component.sesiones().map((x) => x.id)).toEqual(['z', 'y']);
            expect(component.totalSesiones()).toBe(25);
        });

        it('cambiar de pagina pide esa pagina al backend con el mismo tamano y grupo', () => {
            component.verDetalleCompleto(mockMaterias[0]);
            component.cambiarPaginaSesiones(3);

            expect(component.paginaSesiones()).toBe(3);
            expect(claimServiceSpy.getSesionesPorMateria).toHaveBeenCalledWith(ASIGNATURA_ID, { pagina: 3, tamano: 15, grupoId: mockMaterias[0].idGrupo });
        });

        it('cambiar el tamano vuelve a la pagina 1 y lo pide al backend', () => {
            component.verDetalleCompleto(mockMaterias[0]);
            component.cambiarPaginaSesiones(4);
            component.cambiarTamanoSesiones(30);

            expect(component.tamanoSesiones()).toBe(30);
            expect(component.paginaSesiones()).toBe(1);
            expect(claimServiceSpy.getSesionesPorMateria).toHaveBeenCalledWith(ASIGNATURA_ID, { pagina: 1, tamano: 30, grupoId: mockMaterias[0].idGrupo });
        });

        it('ver otro detalle reinicia la pagina en 1', () => {
            component.verDetalleCompleto(mockMaterias[0]);
            component.cambiarPaginaSesiones(5);
            component.volverALista();
            component.verDetalleCompleto(mockMaterias[0]);

            expect(pagina(1)).toBe(true);
        });

        it('una pagina fuera de rango (se cancelo una sesion) vuelve a pedir la ultima que existe', () => {
            claimServiceSpy.getSesionesPorMateria.mockImplementation(((_id: string, p: {
                pagina: number;
            }) => of(p.pagina > 2 ? { exitoso: true, datos: [], total: 20 } : { exitoso: true, datos: mockSesiones, total: 20 })) as never);
            component.verDetalleCompleto(mockMaterias[0]);
            component.cambiarPaginaSesiones(5);

            expect(component.paginaSesiones()).toBe(2);
            expect(component.sesiones()).toHaveLength(1);
            expect(component.totalSesiones()).toBe(20);
        });

        it('un error HTTP no se presenta como "0 sesiones": deja error y total en cero', () => {
            claimServiceSpy.getSesionesPorMateria.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
            component.verDetalleCompleto(mockMaterias[0]);

            expect(component.sesionesError()).not.toBeNull();
            expect(component.sesiones()).toEqual([]);
            expect(component.totalSesiones()).toBe(0);
        });

        it('un grupo sin sesiones devuelve lista vacia y total cero sin error', () => {
            claimServiceSpy.getSesionesPorMateria.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
            component.verDetalleCompleto(mockMaterias[0]);

            expect(component.sesionesError()).toBeNull();
            expect(component.totalSesiones()).toBe(0);
        });
    });

    it('permite iniciar y enviar un reclamo con éxito', () => {
        component.selectedMateria.set(mockMaterias[0]);
        component.iniciarReclamo(mockSesiones[0]);
        expect(component.vistaActual()).toBe('RECLAMO');
        expect(component.sesionReclamar()?.id).toBe('ses-1');
        claimServiceSpy.crearReclamo.mockReturnValue(of<never>({ exitoso: true, mensajeUsuario: 'Reclamo radicado.' } as never));
        component.enviarReclamo({ categoria: 'Médico / Salud', justificacion: 'Estuve incapacitado por gripa fuerte.' });
        expect(claimServiceSpy.crearReclamo).toHaveBeenCalled();
        expect(toastSpy.success).toHaveBeenCalledWith('Reclamo radicado.');
        expect(component.vistaActual()).toBe('DETALLE');
    });

    it('A2-F-01 retirar un reclamo llama a eliminarReclamo(id), muestra el mensaje del backend y recarga las sesiones', () => {
        component.selectedMateria.set(mockMaterias[0]);
        claimServiceSpy.eliminarReclamo.mockReturnValue(of({ exitoso: true, mensaje: 'La solicitud de revisión fue retirada.' }));
        claimServiceSpy.getSesionesPorMateria.mockClear();
        component.retirarReclamo(mockSesiones[0]);
        expect(claimServiceSpy.eliminarReclamo).toHaveBeenCalledTimes(1);
        expect(claimServiceSpy.eliminarReclamo).toHaveBeenCalledWith('rec-1');
        expect(toastSpy.success).toHaveBeenCalledWith('La solicitud de revisión fue retirada.');
        expect(claimServiceSpy.getSesionesPorMateria).toHaveBeenCalled();
    });

    it('A2-F-01 un error al retirar muestra el message del backend', () => {
        component.selectedMateria.set(mockMaterias[0]);
        claimServiceSpy.eliminarReclamo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { message: 'Solo se puede retirar una solicitud de revisión pendiente.' } })));
        component.retirarReclamo(mockSesiones[0]);
        expect(toastSpy.error).toHaveBeenCalledWith('Solo se puede retirar una solicitud de revisión pendiente.');
    });

    it('B2-F-17 "Registrar asistencia con PIN" abre la ventana emergente del PIN sin salir de Mis Materias (F-EST-005, F-EST-017)', () => {
        component.irARegistroConPin();
        expect(component.modalAsistenciaPinVisible()).toBe(true);
        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('HU176: registrar con PIN recarga las sesiones solo si hay una materia abierta en el detalle', () => {
        const cargar = vi.spyOn(component, 'cargarSesiones').mockReturnValue(undefined);
        component.alRegistrarAsistenciaConPin();
        expect(cargar).not.toHaveBeenCalled();

        component.selectedMateria.set(mockMaterias[0]);
        component.vistaActual.set('DETALLE');
        component.alRegistrarAsistenciaConPin();
        expect(cargar).toHaveBeenCalledTimes(1);
        expect(cargar).toHaveBeenCalledWith(mockMaterias[0]);
    });

    it('HU176B: registra la matrícula con el PIN de 6 dígitos usando el servicio de matrícula por QR', () => {
        matriculaQrSpy.matricularAutenticado.mockReturnValue(of({ idGrupo: 'g-1' }));
        component.abrirModalMatriculaGrupo();
        expect(component.modalMatriculaGrupoVisible()).toBe(true);
        component.enviarMatriculaPorCodigo('482913');
        expect(matriculaQrSpy.matricularAutenticado).toHaveBeenCalledTimes(1);
        expect(matriculaQrSpy.matricularAutenticado).toHaveBeenCalledWith({ pin: '482913' });
        expect(toastSpy.success).toHaveBeenCalled();
        expect(component.modalMatriculaGrupoVisible()).toBe(false);
    });

    it('HU176B: un PIN que no tiene 6 dígitos (p. ej. el id del grupo) no llega al backend', () => {
        component.enviarMatriculaPorCodigo('GRP-101');
        component.enviarMatriculaPorCodigo('');
        expect(matriculaQrSpy.matricularAutenticado).not.toHaveBeenCalled();
        expect(toastSpy.error).toHaveBeenCalledTimes(2);
    });

    it('HU176B: un error del backend se muestra tal cual y el modal sigue abierto', () => {
        matriculaQrSpy.matricularAutenticado.mockReturnValue(throwError(() => apiHttpError(403, 'Solo desde la red Wi-Fi del campus.')));
        component.abrirModalMatriculaGrupo();
        component.enviarMatriculaPorCodigo('482913');
        expect(toastSpy.error).toHaveBeenCalledWith('Solo desde la red Wi-Fi del campus.');
        expect(component.errorMatriculaGrupo()).toBe('Solo desde la red Wi-Fi del campus.');
        expect(component.modalMatriculaGrupoVisible()).toBe(true);
        expect(component.procesandoMatriculaGrupo()).toBe(false);
    });

    it('DEC-078: con MQR_008 pide los programas del grupo compartido y reenvía la matrícula con el programa elegido', () => {
        matriculaQrSpy.matricularAutenticado.mockReturnValue(throwError(() => apiHttpError(409, 'Elige el programa al que perteneces.', 'MQR_008')));
        matriculaQrSpy.validarComoEstudiante.mockReturnValue(of({ programasElegibles: [{ idPrograma: 'prg-a', nombre: 'Administración' }] } as unknown as CursoMatriculaQr));
        component.abrirModalMatriculaGrupo();
        component.enviarMatriculaPorCodigo('482913');

        expect(matriculaQrSpy.validarComoEstudiante).toHaveBeenCalledTimes(1);

        expect(matriculaQrSpy.validarComoEstudiante).toHaveBeenCalledWith({ pin: '482913' });
        expect(component.programasMatriculaGrupo()).toEqual([{ idPrograma: 'prg-a', nombre: 'Administración' }]);
        expect(component.errorMatriculaGrupo()).toBe('Elige el programa al que perteneces.');

        matriculaQrSpy.matricularAutenticado.mockReturnValue(of({ idGrupo: 'g-1' }));
        component.enviarMatriculaPorCodigo({ pin: '482913', idPrograma: 'prg-a' });
        expect(matriculaQrSpy.matricularAutenticado).toHaveBeenCalledWith({ pin: '482913' }, 'prg-a');
        expect(component.programasMatriculaGrupo()).toEqual([]);
    });

    it('DEC-078: con MQR_008 usa programasElegibles del error y no llama a validar', () => {
        const base = apiHttpError(409, 'Elige el programa.', 'MQR_008');
        const err = new HttpErrorResponse({
            status: 409,
            error: { ...base.error, programasElegibles: [{ idPrograma: 'prg-a', nombre: 'Administración' }, { nada: 1 }] },
        });
        matriculaQrSpy.matricularAutenticado.mockReturnValue(throwError(() => err));
        component.enviarMatriculaPorCodigo('482913');

        expect(matriculaQrSpy.validarComoEstudiante).not.toHaveBeenCalled();
        expect(component.programasMatriculaGrupo()).toEqual([{ idPrograma: 'prg-a', nombre: 'Administración' }]);
    });

    it('EST_010: un estudiante sin programa comun con el grupo ve el mensaje del backend en el modal y no se le piden programas', () => {
        const mensaje = 'El estudiante no pertenece a ningún programa de este grupo.';
        matriculaQrSpy.matricularAutenticado.mockReturnValue(throwError(() => apiHttpError(409, mensaje, 'EST_010')));
        component.abrirModalMatriculaGrupo();
        component.enviarMatriculaPorCodigo('482913');

        expect(component.errorMatriculaGrupo()).toBe(mensaje);
        expect(component.modalMatriculaGrupoVisible()).toBe(true);
        expect(component.programasMatriculaGrupo()).toEqual([]);
        expect(matriculaQrSpy.validarComoEstudiante).not.toHaveBeenCalled();
    });

    it('DEC-078: otro rechazo distinto de MQR_008 no pide los programas', () => {
        matriculaQrSpy.matricularAutenticado.mockReturnValue(throwError(() => apiHttpError(409, 'Ya estás matriculado.', 'MQR_004')));
        component.enviarMatriculaPorCodigo('482913');
        expect(matriculaQrSpy.validarComoEstudiante).not.toHaveBeenCalled();
    });

    it('MQR_001: un PIN inexistente (404) muestra el mensaje del backend dentro del modal y se limpia al reintentar o cerrar', async () => {
        matriculaQrSpy.matricularAutenticado.mockReturnValue(throwError(() => apiHttpError(404, 'El código de matrícula no es válido o ya no está disponible. Solicítale al docente uno nuevo.')));
        component.abrirModalMatriculaGrupo();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        component.enviarMatriculaPorCodigo('000000');
        fixture.detectChanges();

        const alerta = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="matricula-error"]');
        expect(alerta?.textContent).toContain('El código de matrícula no es válido');
        expect(component.modalMatriculaGrupoVisible()).toBe(true);

        matriculaQrSpy.matricularAutenticado.mockReturnValue(of({ idGrupo: 'g-1' }));
        component.enviarMatriculaPorCodigo('482913');
        expect(component.errorMatriculaGrupo()).toBeNull();

        component.errorMatriculaGrupo.set('x');
        component.cerrarModalMatriculaGrupo();
        expect(component.errorMatriculaGrupo()).toBeNull();
    });

    it('un PIN con formato inválido se informa dentro del modal sin llamar al backend', () => {
        component.enviarMatriculaPorCodigo('12');
        expect(matriculaQrSpy.matricularAutenticado).not.toHaveBeenCalled();
        expect(component.errorMatriculaGrupo()).toBeTruthy();
    });

    it('F-EST-012: enviarMatriculaPorCodigo con objeto token llama a matricularAutenticado({ token })', () => {
        matriculaQrSpy.matricularAutenticado.mockReturnValue(of({ idGrupo: 'g-1' }));
        component.abrirModalMatriculaGrupo();
        component.enviarMatriculaPorCodigo({ token: 'tok-123' });
        expect(matriculaQrSpy.matricularAutenticado).toHaveBeenCalledWith({ token: 'tok-123' });
        expect(toastSpy.success).toHaveBeenCalled();
    });
});

describe('StudentCoursesComponent — contrato real y estados de carga (HTTP)', () => {
    let fixture: ComponentFixture<StudentCoursesComponent>;
    let component: StudentCoursesComponent;
    let http: HttpTestingController;
    let toast: MockedObject<ToastService>;

    const MATERIAS_URL = `${environment.apiUrl}/estudiante/materias`;
    const materiaApi = (over: Record<string, unknown> = {}) => ({
        idAsignatura: ASIGNATURA_ID,
        nombreAsignatura: 'Arquitectura de Software',
        idGrupo: GRUPO_ID,
        nombreGrupo: 'Grupo 001 - Arq Software',
        ...over,
    });
    const sesionApi = (over: Record<string, unknown> = {}) => ({
        id: 'd1d2d3d4-0000-4000-8000-000000000001',
        nombre: 'Introducción',
        numero: 1,
        codigo: 'SES-01',
        numeroSemana: 1,
        idGrupo: GRUPO_ID,
        codigoGrupo: '001',
        nombreGrupo: 'Grupo 001 - Arq Software',
        fechaHoraInicio: '2026-10-19T13:00:00Z',
        fechaHoraFin: '2026-10-19T15:00:00Z',
        ...over,
    });

    const texto = () => fixture.nativeElement.textContent as string;
    const clickTexto = (contenido: string) => {
        const boton = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>)
            .find((b) => b.textContent?.includes(contenido));
        expect(boton, `boton "${contenido}"`).toBeDefined();
        boton!.click();
        fixture.detectChanges();
    };

    /** `resumen` = cuerpo de `GET /estudiante/materias/resumen`; sin el, la consulta falla y las tarjetas dicen "No disponible". */
    function cargar(materias: unknown[], resumen?: unknown): void {
        fixture = TestBed.createComponent(StudentCoursesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        const reqResumen = http.expectOne(`${MATERIAS_URL}/resumen`);
        if (resumen === undefined) {
            reqResumen.flush(null, { status: 500, statusText: 'err' });
        }
        else {
            reqResumen.flush({ exitoso: true, datos: resumen });
        }
        http.expectOne(esPaginaMaterias).flush(paginaApi(materias));
        http.expectOne(`${environment.apiUrl}/estudiante/horarios`).flush({ exitoso: true, datos: [], total: 0 });
        http.match((r) => r.url.includes('/configuracion/reclamos')).forEach((req) => req.flush({
            exitoso: true,
            datos: {
                maximoSoportes: 3,
                tamanioMaximoBytes: 5242880,
                tiposPermitidos: ['application/pdf'],
                limiteSubidasPorMinuto: 10,
                diasLimiteJustificacion: 5,
            },
        }));
        fixture.detectChanges();
    }

    beforeEach(async () => {
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;
        await TestBed.configureTestingModule({
            imports: [StudentCoursesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ToastService, useValue: toast },
                { provide: AuthService, useValue: { currentUser: () => ({ id: 'u-1', name: 'Ana', email: 'ana@uco.edu.co' }) } },
                { provide: CourseService, useValue: {} },
                { provide: SessionService, useValue: {} },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: ConsultasTransversalesService, useValue: consultasStub },
            ],
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('muestra la materia del contrato real con su grupo, sin NaN ni valores inventados', () => {
        cargar([materiaApi()]);

        expect(texto()).toContain('Arquitectura de Software');
        expect(texto()).toContain('Grupo 001 - Arq Software');
        expect(texto()).not.toContain('NaN');
        expect(texto()).not.toContain('undefined');
        expect(texto()).not.toContain('null');
        expect(fixture.nativeElement.querySelector('[data-testid="asistencia-no-disponible"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('[data-testid="riesgo-no-disponible"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('[data-testid="horas-falta-no-disponible"]')).not.toBeNull();
        expect(texto()).toContain('No informado');
    });

    it('Ver Detalle consulta /materias/{idAsignatura}/sesiones con el UUID y la URL nunca contiene undefined', async () => {
        cargar([materiaApi()]);
        clickTexto('Ver Detalle');
        await fixture.whenStable();
        fixture.detectChanges();

        const req = http.expectOne(esSesiones(ASIGNATURA_ID));
        expect(req.request.method).toBe('GET');
        expect(req.request.url).not.toContain('undefined');
        expect(req.request.url).not.toContain('null');
        req.flush({ exitoso: true, datos: [sesionApi()], total: 1 });
        fixture.detectChanges();

        expect(component.vistaActual()).toBe('DETALLE');
        expect(component.sesiones()).toHaveLength(1);
        expect(texto()).toContain('Introducción');
    });

    it('con varios grupos de la misma asignatura muestra una tarjeta por grupo y pide al backend las sesiones de ese grupo', () => {
        cargar([
            materiaApi(),
            materiaApi({ idGrupo: GRUPO_2_ID, nombreGrupo: 'Grupo 002 - Arq Software' }),
        ]);
        expect(component.materias()).toHaveLength(2);
        expect(fixture.nativeElement.querySelectorAll('[data-testid="materia-grupo"]')).toHaveLength(2);

        component.verDetalleCompleto(component.materias()[1]);
        const req = http.expectOne(esSesiones(ASIGNATURA_ID));
        expect(req.request.params.get('grupoId')).toBe(GRUPO_2_ID);
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.get('tamano')).toBe('15');
        // El backend ya entrega solo las del grupo pedido: el cliente muestra lo que llega, sin filtrar.
        req.flush({
            exitoso: true,
            total: 1,
            datos: [sesionApi({ id: 'd1d2d3d4-0000-4000-8000-0000000000a2', nombre: 'Sesión grupo 2', idGrupo: GRUPO_2_ID })],
        });

        expect(component.sesiones().map((s) => s.tema)).toEqual(['Sesión grupo 2']);
        expect(component.totalSesiones()).toBe(1);
    });

    it('CIERRE-W2B: el tablero muestra las cifras del backend y la paginacion pide cada pagina al servidor', async () => {
        cargar([materiaApi()], { totalMaterias: 1, materiasEnRiesgo: 1, totalHorasFalta: 3.5, totalCreditos: 3 });
        expect(fixture.nativeElement.querySelector('[data-testid="resumen-total-materias"]').textContent.trim()).toBe('1');
        expect(texto()).toContain('3 h 30 min');
        expect(fixture.nativeElement.querySelector('[data-testid="riesgo-no-disponible"]')).toBeNull();

        clickTexto('Ver Detalle');
        await fixture.whenStable();
        fixture.detectChanges();
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({
            exitoso: true,
            total: 23,
            datos: Array.from({ length: 10 }, (_, i) => sesionApi({ id: `d1d2d3d4-0000-4000-8000-0000000001${String(i).padStart(2, '0')}`, numero: i + 1 })),
        });
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="conteo-sesiones"]').textContent).toContain('23 sesiones');
        const botonSiguiente = fixture.nativeElement.querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement;
        botonSiguiente.click();

        const siguiente = http.expectOne(esSesiones(ASIGNATURA_ID));
        expect(siguiente.request.params.get('pagina')).toBe('2');
        siguiente.flush({ exitoso: true, total: 23, datos: [sesionApi({ id: 'd1d2d3d4-0000-4000-8000-0000000002ff', numero: 11 })] });
        expect(component.sesiones()).toHaveLength(1);
        expect(component.totalSesiones()).toBe(23);
    });

    it('una respuesta 200 con cero sesiones muestra estado vacio, sin error', async () => {
        cargar([materiaApi()]);
        clickTexto('Ver Detalle');
        await fixture.whenStable();
        fixture.detectChanges();
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
        fixture.detectChanges();

        expect(component.sesionesError()).toBeNull();
        expect(fixture.nativeElement.querySelector('[data-testid="sesiones-vacio"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('[data-testid="sesiones-error"]')).toBeNull();
    });

    const casosError: Array<[
        string,
        number,
        string
    ]> = [
        ['validacion 400 (INVALID_REQUEST)', 400, 'VALIDACION'],
        ['no autenticado 401', 401, 'AUTORIZACION'],
        ['prohibido 403', 403, 'AUTORIZACION'],
        ['fallo de servidor 500', 500, 'SERVIDOR'],
        ['red caida (status 0)', 0, 'RED'],
    ];
    for (const [nombre, status, kind] of casosError) {
        it(`un ${nombre} se muestra como error ${kind} y NO como "0 sesiones registradas"`, async () => {
            cargar([materiaApi()]);
            clickTexto('Ver Detalle');
            await fixture.whenStable();
            fixture.detectChanges();
            const req = http.expectOne(esSesiones(ASIGNATURA_ID));
            if (status === 0) {
                req.error(new ProgressEvent('error'));
            }
            else {
                req.flush(status === 400
                    ? { timestamp: 't', status: 400, error: 'Bad Request', code: 'INVALID_REQUEST', message: 'materiaId inválido', path: '/x', correlationId: null }
                    : null, { status, statusText: 'err' });
            }
            fixture.detectChanges();

            expect(component.sesionesError()?.kind).toBe(kind as never);
            expect(component.sesiones()).toEqual([]);
            expect(fixture.nativeElement.querySelector('[data-testid="sesiones-error"]')).not.toBeNull();
            expect(fixture.nativeElement.querySelector('[data-testid="sesiones-vacio"]')).toBeNull();
            expect(texto()).not.toContain('0 sesiones');
        });
    }

    it('Reintentar vuelve a consultar y recupera las sesiones', async () => {
        cargar([materiaApi()]);
        clickTexto('Ver Detalle');
        await fixture.whenStable();
        fixture.detectChanges();
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush(null, { status: 500, statusText: 'err' });
        fixture.detectChanges();

        clickTexto('Reintentar');
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi()], total: 1 });
        fixture.detectChanges();

        expect(component.sesionesError()).toBeNull();
        expect(component.sesiones()).toHaveLength(1);
    });

    it('una materia con identificador invalido jamas emite una peticion de sesiones', () => {
        cargar([materiaApi()]);
        component.verDetalleCompleto(crearMateria({ id: 'undefined' }));
        fixture.detectChanges();

        http.expectNone((r) => r.url.includes('/sesiones'));
        expect(component.sesionesError()?.kind).toBe('IDENTIFICADOR');
    });

    it('un fallo al cargar materias se muestra como error con reintento y no como "sin asignaturas"', () => {
        fixture = TestBed.createComponent(StudentCoursesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.expectOne(`${MATERIAS_URL}/resumen`).flush(null, { status: 500, statusText: 'err' });
        http.expectOne(`${environment.apiUrl}/estudiante/horarios`).flush({ exitoso: true, datos: [], total: 0 });
        http.expectOne(esPaginaMaterias).flush(null, { status: 500, statusText: 'err' });
        http.match((r) => r.url.includes('/configuracion/reclamos')).forEach((req) => req.flush({
            exitoso: true,
            datos: {
                maximoSoportes: 3,
                tamanioMaximoBytes: 5242880,
                tiposPermitidos: ['application/pdf'],
                limiteSubidasPorMinuto: 10,
                diasLimiteJustificacion: 5,
            },
        }));
        fixture.detectChanges();

        expect(component.materiasError()?.kind).toBe('SERVIDOR');
        expect(fixture.nativeElement.querySelector('[data-testid="materias-error"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('[data-testid="materias-vacio"]')).toBeNull();
    });

    it('sin estado autoritativo de asistencia no se puede iniciar un reclamo ni radicarlo', () => {
        cargar([materiaApi()]);
        component.verDetalleCompleto(component.materias()[0]);
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi()], total: 1 });
        fixture.detectChanges();

        expect(component.sesiones()[0].estadoAsistencia).toBe('NO_DISPONIBLE');
        expect(component.sesiones()[0].reclamable).toBe(false);
        component.iniciarReclamo(component.sesiones()[0]);
        expect(component.vistaActual()).toBe('DETALLE');
        expect(component.sesionReclamar()).toBeNull();
        expect(texto()).not.toContain('Radicar Reclamo');

        component.sesionReclamar.set(component.sesiones()[0]);
        component.enviarReclamo({ categoria: 'Otro', justificacion: 'motivo' });
        http.expectNone((r) => r.url.includes('/asistencias/revisiones'));
    });

    it('una ausencia confirmada y reclamable por el backend habilita Radicar Reclamo y abre el formulario', async () => {
        cargar([materiaApi()]);
        component.verDetalleCompleto(component.materias()[0]);
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({
            exitoso: true,
            datos: [sesionApi({ estadoAsistencia: 'AUSENTE', estadoSolicitudRevision: null, reclamable: true })],
            total: 1,
        });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(component.sesiones()[0].estadoAsistencia).toBe('AUSENTE');
        expect(texto()).toContain('Radicar Reclamo');
        component.iniciarReclamo(component.sesiones()[0]);
        expect(component.vistaActual()).toBe('RECLAMO');
        expect(component.sesionReclamar()?.id).toBe('d1d2d3d4-0000-4000-8000-000000000001');
    });

    it('una ausencia con solicitud ya radicada no abre un segundo formulario', async () => {
        cargar([materiaApi()]);
        component.verDetalleCompleto(component.materias()[0]);
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({
            exitoso: true,
            datos: [sesionApi({ estadoAsistencia: 'AUSENTE', estadoSolicitudRevision: 'pendiente', reclamable: false })],
            total: 1,
        });
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();

        expect(component.sesiones()[0].solicitudRevision).toBe('PENDIENTE');
        expect(texto()).not.toContain('Radicar Reclamo');
        expect(texto()).toContain('Solicitud de revisión: pendiente');
        component.iniciarReclamo(component.sesiones()[0]);
        expect(component.vistaActual()).toBe('DETALLE');
        expect(component.sesionReclamar()).toBeNull();
    });

    it('una sesion JUSTIFICADA o PRESENTE no ofrece reclamo aunque el backend enviara reclamable', () => {
        cargar([materiaApi()]);
        component.verDetalleCompleto(component.materias()[0]);
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({
            exitoso: true,
            datos: [
                sesionApi({ id: 'd1d2d3d4-0000-4000-8000-0000000000b1', estadoAsistencia: 'JUSTIFICADA', reclamable: true }),
                sesionApi({ id: 'd1d2d3d4-0000-4000-8000-0000000000b2', estadoAsistencia: 'PRESENTE', reclamable: true }),
            ],
            total: 2,
        });
        fixture.detectChanges();

        component.sesiones().forEach((sesion) => expect(sesion.reclamable).toBe(false));
        expect(texto()).not.toContain('Radicar Reclamo');
    });

    it('un estudiante no dispara ninguna peticion /coordinador/** ni /admin/** al cargar el portal', () => {
        cargar([materiaApi()]);
        component.verDetalleCompleto(component.materias()[0]);
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });

        http.expectNone((r) => r.url.includes('/coordinador/') || r.url.includes('/admin/') || r.url.includes('/decano/'));
        expect(component.materias()).toHaveLength(1);
    });
});

describe('StudentCoursesComponent — enlace desde Mis Alertas (CERT-CULM001)', () => {
    let fixture: ComponentFixture<StudentCoursesComponent>;
    let component: StudentCoursesComponent;
    let http: HttpTestingController;

    const MATERIAS_URL = `${environment.apiUrl}/estudiante/materias`;
    const OTRA_ASIGNATURA = 'e2f3a4b5-0000-0000-0000-000000000002';
    const materiaApi = (over: Record<string, unknown> = {}) => ({
        idAsignatura: ASIGNATURA_ID,
        nombreAsignatura: 'Arquitectura de Software',
        idGrupo: GRUPO_ID,
        nombreGrupo: 'Grupo 001 - Arq Software',
        ...over,
    });

    async function crear(queryParams: Record<string, string>, materias: unknown[]): Promise<void> {
        await TestBed.configureTestingModule({
            imports: [StudentCoursesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        warning: vi.fn().mockName("ToastService.warning"),
                        info: vi.fn().mockName("ToastService.info")
                    } },
                { provide: AuthService, useValue: { currentUser: () => ({ id: 'u-1', name: 'Ana', email: 'ana@uco.edu.co' }) } },
                { provide: CourseService, useValue: {} },
                { provide: SessionService, useValue: {} },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(queryParams) } } },
                { provide: ConsultasTransversalesService, useValue: consultasStub },
            ],
        }).compileComponents();
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(StudentCoursesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.expectOne(`${MATERIAS_URL}/resumen`).flush({ exitoso: true, datos: { totalMaterias: materias.length, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 0 } });
        http.expectOne(esPaginaMaterias).flush(paginaApi(materias));
        // El enlace a una materia la busca en la lista completa (puede no estar en la página visible).
        http.match(MATERIAS_URL).forEach((req) => req.flush({ exitoso: true, datos: materias, total: materias.length }));
        http.match(`${environment.apiUrl}/estudiante/horarios`).forEach((req) => req.flush({ exitoso: true, datos: [], total: 0 }));
        http.match((r) => r.url.includes('/configuracion/reclamos')).forEach((req) => req.flush({ exitoso: true, datos: null }));
        fixture.detectChanges();
    }

    afterEach(() => http.verify());

    it('DEC-078: con ?matricula y ?programa pide los programas del grupo y preselecciona el elegido en la página pública', async () => {
        const PROGRAMA = 'd1d2d3d4-0000-4000-8000-0000000000c1';
        await crear({ matricula: '482913', programa: PROGRAMA }, [materiaApi()]);

        const req = http.expectOne(`${environment.apiUrl}/estudiante/matricula-qr/validar`);
        expect(req.request.body).toEqual({ pin: '482913' });
        req.flush({ exitoso: true, datos: { programasElegibles: [{ idPrograma: PROGRAMA, nombre: 'Psicología' }] } });
        expect(component.programaPrecargado()).toBe(PROGRAMA);
        expect(component.programasMatriculaGrupo()).toEqual([{ idPrograma: PROGRAMA, nombre: 'Psicología' }]);
    });

    it('con ?materia y ?grupo abre el detalle de esa materia en ese grupo', async () => {
        await crear({ materia: ASIGNATURA_ID, grupo: GRUPO_2_ID }, [
            materiaApi(),
            materiaApi({ idGrupo: GRUPO_2_ID, nombreGrupo: 'Grupo 002 - Arq Software' }),
        ]);

        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
        expect(component.vistaActual()).toBe('DETALLE');
        expect(component.selectedMateria()?.idGrupo).toBe(GRUPO_2_ID);
    });

    it('con solo ?materia abre el primer grupo de esa materia', async () => {
        await crear({ materia: ASIGNATURA_ID }, [materiaApi({ idAsignatura: OTRA_ASIGNATURA, nombreAsignatura: 'Bases de Datos' }), materiaApi()]);

        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
        expect(component.selectedMateria()?.id).toBe(ASIGNATURA_ID);
        expect(component.selectedMateria()?.idGrupo).toBe(GRUPO_ID);
    });

    it('un grupo que no es del estudiante cae al grupo propio de esa materia', async () => {
        await crear({ materia: ASIGNATURA_ID, grupo: GRUPO_2_ID }, [materiaApi()]);

        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
        expect(component.selectedMateria()?.idGrupo).toBe(GRUPO_ID);
    });

    it('una materia que no es del estudiante o un identificador inválido dejan la lista', async () => {
        await crear({ materia: OTRA_ASIGNATURA }, [materiaApi()]);
        expect(component.vistaActual()).not.toBe('DETALLE');
        expect(component.selectedMateria()).toBeNull();
        http.expectNone((r) => r.url.endsWith('/sesiones'));

        TestBed.resetTestingModule();
        await crear({ materia: 'no-es-uuid', grupo: GRUPO_ID }, [materiaApi()]);
        expect(component.selectedMateria()).toBeNull();
        http.expectNone((r) => r.url.endsWith('/sesiones'));
    });

    describe('ATA D10: enlace a la radicación de una toma (?sesion&toma)', () => {
        const SESION_ID = 'a0000000-0000-4000-8000-000000000032';
        const OTRA_SESION_ID = 'a0000000-0000-4000-8000-000000000031';
        const TOMA_ID = 'b0000000-0000-4000-8000-000000000003';
        const tomaApi = (over: Record<string, unknown> = {}) => ({
            idToma: TOMA_ID, numero: 3, fechaPuntoControlUtc: '2026-11-18T20:21:24Z', estado: 'AUSENTE', reclamable: true, ...over,
        });
        const sesionApi = (id: string, tomas: unknown[]) => ({
            id, idGrupo: GRUPO_ID, numero: 32, fechaHoraInicioUtc: '2026-11-18T19:19:00Z', fechaHoraFinUtc: '2026-11-18T21:19:00Z',
            estadoAsistencia: 'PARCIAL', reclamable: true, plazoJustificacionVigente: true, tomas,
        });
        const enlace = { materia: ASIGNATURA_ID, grupo: GRUPO_ID, sesion: SESION_ID, toma: TOMA_ID };
        /** Abrir la radicación reintenta la configuración de reclamos si no se cargó (aquí llegó `null`). */
        const atenderConfiguracionReclamos = () => http.match((r) => r.url.includes('/configuracion/reclamos')).forEach((req) => req.flush({ exitoso: true, datos: null }));

        it('con la sesión en la primera página abre directo el formulario de esa toma', async () => {
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(SESION_ID, [tomaApi()])], total: 1 });

            expect(component.vistaActual()).toBe('RECLAMO');
            expect(component.sesionReclamar()?.id).toBe(SESION_ID);
            expect(component.tomaReclamar()?.idToma).toBe(TOMA_ID);
            http.expectNone((r) => r.url.endsWith('/sesiones'));
            atenderConfiguracionReclamos();
        });

        it('si la sesión no está en la página cargada la busca entre todas las del grupo, sin paginar', async () => {
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(OTRA_SESION_ID, [])], total: 40 });
            expect(component.vistaActual()).toBe('DETALLE');

            const todas = http.expectOne(esSesiones(ASIGNATURA_ID));
            expect(todas.request.params.has('pagina')).toBe(false);
            expect(todas.request.params.has('tamano')).toBe(false);
            expect(todas.request.params.get('grupoId')).toBe(GRUPO_ID);
            todas.flush({ exitoso: true, datos: [sesionApi(OTRA_SESION_ID, []), sesionApi(SESION_ID, [tomaApi()])], total: 2 });

            expect(component.vistaActual()).toBe('RECLAMO');
            expect(component.tomaReclamar()?.idToma).toBe(TOMA_ID);
            atenderConfiguracionReclamos();
        });

        it('una toma que ya no es reclamable deja al estudiante en el detalle', async () => {
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(SESION_ID, [tomaApi({ reclamable: false })])], total: 1 });

            expect(component.vistaActual()).toBe('DETALLE');
            expect(component.tomaReclamar()).toBeNull();
        });

        it('si la sesión no aparece en ningún lado o la búsqueda falla, queda el detalle', async () => {
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(OTRA_SESION_ID, [])], total: 1 });
            expect(component.vistaActual()).toBe('DETALLE');

            TestBed.resetTestingModule();
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ mensaje: 'falla' }, { status: 500, statusText: 'Error' });
            expect(component.vistaActual()).toBe('DETALLE');
        });

        it('si el estudiante sale del detalle antes de la búsqueda completa, no abre el formulario', async () => {
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
            component.volverALista();
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(SESION_ID, [tomaApi()])], total: 1 });

            expect(component.vistaActual()).not.toBe('RECLAMO');
            expect(component.tomaReclamar()).toBeNull();
        });

        it('identificadores inválidos de sesión o toma solo abren el detalle', async () => {
            await crear({ ...enlace, toma: 'no-es-uuid' }, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(SESION_ID, [tomaApi()])], total: 1 });
            expect(component.vistaActual()).toBe('DETALLE');
            http.expectNone((r) => r.url.endsWith('/sesiones'));
        });

        it('el enlace se usa una sola vez: recargar las sesiones no reabre el formulario', async () => {
            await crear(enlace, [materiaApi()]);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(SESION_ID, [tomaApi()])], total: 1 });
            atenderConfiguracionReclamos();
            component.volverADetalle();
            component.cargarSesiones(component.selectedMateria()!);
            http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [sesionApi(SESION_ID, [tomaApi()])], total: 1 });
            expect(component.vistaActual()).toBe('DETALLE');
        });
    });

    it('H-18 el enlace a una materia cancelada o retirada no abre el detalle operativo', async () => {
        await crear({ materia: ASIGNATURA_ID }, [materiaApi({ esMatriculaActiva: false, codigoEstadoMatricula: 'CI', nombreEstadoMatricula: 'Cancelada por inasistencia' })]);
        expect(component.selectedMateria()).toBeNull();
        http.expectNone((r) => r.url.endsWith('/sesiones'));
        component.verDetalleCompleto(component.materias()[0]);
        expect(component.selectedMateria()).toBeNull();
        http.expectNone((r) => r.url.endsWith('/sesiones'));
    });

    it('el enlace se usa una sola vez: recargar las materias no reabre el detalle', async () => {
        await crear({ materia: ASIGNATURA_ID }, [materiaApi()]);
        http.expectOne(esSesiones(ASIGNATURA_ID)).flush({ exitoso: true, datos: [], total: 0 });
        component.volverALista();

        component.cargarMaterias();
        http.expectOne(`${MATERIAS_URL}/resumen`).flush({ exitoso: true, datos: { totalMaterias: 1, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 0 } });
        http.expectOne(esPaginaMaterias).flush(paginaApi([materiaApi()]));
        http.match(`${environment.apiUrl}/estudiante/horarios`).forEach((req) => req.flush({ exitoso: true, datos: [], total: 0 }));

        expect(component.selectedMateria()).toBeNull();
        http.expectNone((r) => r.url.endsWith('/sesiones'));
    });
});
