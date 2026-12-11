import { firstValueFrom } from 'rxjs';
import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { StudentClaimsComponent } from './student-claims.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { mockBackendInterceptor } from '../../../core/interceptors/mock-backend.interceptor';
import { AuthService } from '../../../core/services/auth.service';
import { mensajeUi } from '../../../core/messages/mensajes-ui';

const ENDPOINT = `${environment.apiUrl}/estudiante/reclamos`;

/** Forma real de `datos` de GET /estudiante/reclamos (mismos campos que el docente, sin datos del estudiante). */
const reclamoApi = {
    id: 'sol-1',
    nombre: 'RAD-1',
    fechaSolicitud: '2026-10-20',
    estadoSolicitud: 'PENDIENTE',
    justificacionSolicitud: 'Cita médica',
    justificacionRespuesta: '',
    sesionId: 'ses-1',
    sesionNumero: 3,
    fechaSesionUtc: '2026-10-19T15:30:45Z',
    procedenciaTemporalSesion: 'UTC_V2',
    grupoId: 'grp-1',
    grupoCodigo: 1,
    grupoNombre: 'Grupo 1',
    materiaId: 'mat-1',
    materiaCodigo: 'MAT-1',
    materiaNombre: 'Cálculo',
    soporteAdjunto: {
        fileId: 'file-1',
        nombre: 'incapacidad.pdf',
        tipo: 'application/pdf',
        tamanioBytes: 2048,
        fechaSubidaUtc: '2026-10-20T10:00:00Z',
        url: '/api/v1/archivos/file-1',
    },
};

describe('StudentClaimsComponent (HU010/HU011: consulta del estudiante)', () => {
    let fixture: ComponentFixture<StudentClaimsComponent>;
    let component: StudentClaimsComponent;
    let http: HttpTestingController;
    let toastSpy: MockedObject<ToastService>;

    beforeEach(() => {
        toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [StudentClaimsComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toastSpy }],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(StudentClaimsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        const req = http.expectOne((r) => r.url === ENDPOINT);
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.get('tamano')).toBe('15');
        expect(req.request.params.has('estado')).toBe(false);
        req.flush({
            exitoso: true,
            total: 2,
            datos: [reclamoApi, { ...reclamoApi, id: 'sol-2', estadoSolicitud: 'APROBADA', justificacionRespuesta: 'Aprobada', soporteAdjunto: null }],
        });
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('bloque E: una tabla con una fila por solicitud, 15 por página y opciones 15/30/50', () => {
        const el = fixture.nativeElement as HTMLElement;
        const filas = el.querySelectorAll('app-tabla-datos tbody tr[data-testid^="reclamo-fila-"]');
        expect(filas.length).toBe(2);
        expect(filas[0].getAttribute('data-testid')).toBe('reclamo-fila-sol-1');
        expect(el.querySelector('app-card')).toBeNull();
        expect(filas[0].querySelector('[data-accion="retirar-reclamo"]')).not.toBeNull();
        expect(component.tamano()).toBe(15);
        const opciones = Array.from((el.querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement).options).map((o) => o.value);
        expect(opciones).toEqual(['15', '30', '50']);
    });

    it('bloque E: mientras carga muestra el esqueleto de la tabla y ninguna fila', () => {
        component.onPagina(2);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[data-testid="reclamos-cargando"]')).not.toBeNull();
        expect(el.querySelector('[data-testid="tabla-datos-esqueleto"]')).not.toBeNull();
        expect(el.querySelectorAll('tr[data-testid^="reclamo-fila-"]').length).toBe(0);
        http.expectOne((r) => r.url === ENDPOINT).flush({ exitoso: true, total: 0, datos: [] });
    });

    it('SC-01 lista mis solicitudes con estado, materia, sesión, respuesta y soporte', () => {
        const texto = fixture.nativeElement.textContent as string;
        expect(component.total()).toBe(2);
        expect(component.reclamos()).toHaveLength(2);
        expect(texto).toContain('Cálculo');
        expect(texto).toContain('Pendiente');
        expect(texto).toContain('Aprobada');
        expect(texto).toContain('Aprobada');
        expect(texto).toContain('incapacidad.pdf');
        expect(component.reclamos()[0].soporteAdjunto?.fileId).toBe('file-1');
    });

    it('PC: un reclamo por toma muestra la toma reclamada y el resultado de la aprobación', () => {
        component.reclamos.set([
            { ...component.reclamos()[1], id: 'sol-4', numeroToma: 2, fechaPuntoControlUtc: '2026-10-19T15:30:00Z', resultadoAprobacion: 'PRESENTE' },
            { ...component.reclamos()[1], id: 'sol-5', numeroToma: 1, fechaPuntoControlUtc: null, resultadoAprobacion: 'JUSTIFICADA' },
            { ...component.reclamos()[0], id: 'sol-6', numeroToma: 3, fechaPuntoControlUtc: null, resultadoAprobacion: null },
        ]);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const tomas = Array.from(el.querySelectorAll('[data-testid="reclamo-toma"]')).map((n) => n.textContent!.trim());
        expect(tomas[0]).toMatch(/^Toma 2 · \d{2}:\d{2}$/);
        expect(tomas[1]).toBe('Toma 1');
        expect(tomas[2]).toBe('Toma 3');
        const resultados = Array.from(el.querySelectorAll('[data-testid="reclamo-resultado"]')).map((n) => n.textContent!.trim());
        expect(resultados).toEqual(['Aprobado: estuvo presente', 'Aprobado: ausencia justificada']);
    });

    it('PC: un reclamo por sesión no muestra toma ni resultado', () => {
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[data-testid="reclamo-toma"]')).toBeNull();
        expect(el.querySelector('[data-testid="reclamo-resultado"]')).toBeNull();
    });

    it('FE-4: la tabla pasa a tarjetas en móvil y cada celda de datos lleva su rótulo', () => {
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('table.tabla-tarjetas')).not.toBeNull();
        const fila = el.querySelector('tbody tr[data-testid="reclamo-fila-sol-1"]') as HTMLElement;
        const rotulos = Array.from(fila.querySelectorAll('td[data-label]')).map((td) => td.getAttribute('data-label'));
        expect(rotulos).toEqual(['Materia', 'Sesión', 'Estado', 'Justificación y respuesta', 'Soportes']);
        expect(fila.querySelector('td.col-acciones [data-accion="retirar-reclamo"]')).not.toBeNull();
    });

    it('H-13 cada reclamo muestra su folio (el `nombre` que entrega el backend), sin componerlo en el cliente', () => {
        const el = fixture.nativeElement as HTMLElement;
        const folio = el.querySelector('[data-testid="reclamo-fila-sol-1"] [data-testid="reclamo-folio"]');
        expect(folio?.textContent?.trim()).toBe('RAD-1');

        component.reclamos.set([{ ...component.reclamos()[0], id: 'sol-9', folio: undefined }]);
        fixture.detectChanges();
        expect(el.querySelector('[data-testid="reclamo-fila-sol-9"] [data-testid="reclamo-folio"]')).toBeNull();
    });

    it('H-14 un reclamo RECHAZADA indica que la decisión es definitiva y la apelación externa; los demás estados no', () => {
        const base = component.reclamos()[0];
        component.reclamos.set([
            { ...base, id: 'sol-rech', estadoSolicitud: 'RECHAZADA', justificacionRespuesta: 'El motivo no corresponde a una justa causa.' },
            { ...base, id: 'sol-apr', estadoSolicitud: 'APROBADA' },
            { ...base, id: 'sol-pen', estadoSolicitud: 'PENDIENTE' },
        ]);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const aviso = (id: string) => el.querySelector(`[data-testid="reclamo-fila-${id}"] [data-testid="reclamo-decision-definitiva"]`);

        expect(aviso('sol-rech')?.textContent).toContain(mensajeUi('UI_STUDENT_CLAIMS_006'));
        expect(aviso('sol-rech')?.getAttribute('role')).toBe('note');
        expect(aviso('sol-apr')).toBeNull();
        expect(aviso('sol-pen')).toBeNull();
    });

    it('A2-F-07 un reclamo RETIRADA muestra la insignia "Retirada" y no ofrece retirarlo', () => {
        component.reclamos.set([{ ...component.reclamos()[0], id: 'sol-3', estadoSolicitud: 'RETIRADA' }]);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.textContent).toContain('Retirada');
        expect(el.querySelector('[data-accion="retirar-reclamo"]')).toBeNull();
    });

    it('A2-F-01 solo los reclamos PENDIENTE ofrecen Retirar; al retirar muestra el mensaje del backend y recarga', () => {
        const el = fixture.nativeElement as HTMLElement;
        const botones = el.querySelectorAll<HTMLButtonElement>('[data-accion="retirar-reclamo"]');
        expect(botones).toHaveLength(1);

        botones[0].click();
        fixture.detectChanges();
        http.expectNone(`${ENDPOINT}/sol-1`);
        expect(el.querySelector('[role="alertdialog"]')).not.toBeNull();
        component.confirmarRetiro();
        const del = http.expectOne(`${ENDPOINT}/sol-1`);
        expect(del.request.method).toBe('DELETE');
        del.flush({ exitoso: true, mensaje: 'La solicitud de revisión fue retirada.' });
        expect(toastSpy.success).toHaveBeenCalledWith('La solicitud de revisión fue retirada.');
        http.expectOne((r) => r.url === ENDPOINT && r.method === 'GET').flush({ exitoso: true, total: 0, datos: [] });
    });

    it('A2-F-01 un 409 al retirar muestra el message del backend y no recarga', () => {
        (fixture.nativeElement.querySelector('[data-accion="retirar-reclamo"]') as HTMLButtonElement).click();
        component.confirmarRetiro();
        http
            .expectOne(`${ENDPOINT}/sol-1`)
            .flush({ message: 'Solo se puede retirar una solicitud de revisión pendiente.' }, { status: 409, statusText: 'Conflict' });
        expect(toastSpy.error).toHaveBeenCalledWith('Solo se puede retirar una solicitud de revisión pendiente.');
    });

    it('FE-8: cancelar la confirmación no retira la solicitud', () => {
        (fixture.nativeElement.querySelector('[data-accion="retirar-reclamo"]') as HTMLButtonElement).click();
        expect(component.retiroPendiente()?.id).toBe('sol-1');
        component.retiroPendiente.set(null);
        component.confirmarRetiro();
        http.expectNone(`${ENDPOINT}/sol-1`);
    });

    it('SC-02 filtra por estado y reinicia la página', () => {
        component.pagina.set(3);
        component.onEstadoChange('RECHAZADA');
        const req = http.expectOne((r) => r.url === ENDPOINT);
        expect(req.request.params.get('estado')).toBe('RECHAZADA');
        expect(req.request.params.get('pagina')).toBe('1');
        req.flush({ exitoso: true, datos: [], total: 0 });
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No tienes solicitudes de revisión');

        component.onEstadoChange('TODOS');
        expect(http.expectOne((r) => r.url === ENDPOINT).request.params.has('estado')).toBe(false);
    });

    it('SC-03 paginación y tamaño', () => {
        component.onPagina(2);
        expect(http.expectOne((r) => r.url === ENDPOINT).request.params.get('pagina')).toBe('2');
        component.onTamano(30);
        const req = http.expectOne((r) => r.url === ENDPOINT);
        expect(req.request.params.get('tamano')).toBe('30');
        expect(req.request.params.get('pagina')).toBe('1');
    });

    it('SC-04 un error del backend (403) limpia la lista y muestra el mensaje', () => {
        component.onEstadoChange('PENDIENTE');
        http.expectOne((r) => r.url === ENDPOINT).flush({ exitoso: false }, { status: 403, statusText: 'Forbidden' });
        expect(component.reclamos()).toEqual([]);
        expect(component.total()).toBe(0);
        expect(toastSpy.error).toHaveBeenCalled();
    });

    // F-EST-S03 (patron de Mis Materias): un fallo de carga no puede mostrarse como lista vacia.
    describe('error de carga distinguible de la lista vacia', () => {
        const textoPantalla = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
        const alerta = () => (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');

        function fallarCarga(status: number): void {
            component.cargar();
            http.expectOne((r) => r.url === ENDPOINT).flush({ message: 'fallo' }, { status, statusText: 'Error' });
            fixture.detectChanges();
        }

        it('un 500 muestra una alerta con Reintentar y NO el texto de lista vacia', () => {
            fallarCarga(500);
            expect(alerta()).not.toBeNull();
            expect(textoPantalla()).toContain('Reintentar');
            expect(textoPantalla()).not.toContain('No tienes solicitudes de revisión');
        });

        it('Reintentar vuelve a pedir los reclamos y, si responde, pinta la lista y retira la alerta', () => {
            fallarCarga(0);
            const reintentar = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => /Reintentar/.test(b.textContent ?? '')) as HTMLButtonElement;
            reintentar.click();
            http.expectOne((r) => r.url === ENDPOINT).flush({ exitoso: true, total: 1, datos: [reclamoApi] });
            fixture.detectChanges();
            expect(alerta()).toBeNull();
            expect(textoPantalla()).toContain('Cálculo');
        });

        it('una respuesta 200 con cero elementos sigue mostrando el estado vacio, sin alerta', () => {
            component.cargar();
            http.expectOne((r) => r.url === ENDPOINT).flush({ exitoso: true, total: 0, datos: [] });
            fixture.detectChanges();
            expect(alerta()).toBeNull();
            expect(textoPantalla()).toContain('No tienes solicitudes de revisión');
        });
    });

    it('SC-05 descarga el soporte por el backend autenticado (GET /archivos/{fileId})', () => {
        const anchor = document.createElement('a');
        vi.spyOn(anchor, 'click').mockReturnValue(undefined);
        vi.spyOn(document, 'createElement').mockReturnValue(anchor);
        vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
        vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);

        component.descargarSoporte(component.reclamos()[0]);
        const req = http.expectOne(`${environment.apiUrl}/archivos/file-1`);
        expect(req.request.responseType).toBe('blob');
        req.flush(new Blob(['x']));

        expect(anchor.download).toBe('incapacidad.pdf');
        expect(anchor.click).toHaveBeenCalled();
        expect(toastSpy.success).toHaveBeenCalled();
    });

    it('SC-06 error al descargar muestra un mensaje y no rompe la vista', () => {
        component.descargarSoporte(component.reclamos()[0]);
        http.expectOne(`${environment.apiUrl}/archivos/file-1`).flush(new Blob(), { status: 404, statusText: 'Not Found' });
        expect(toastSpy.error).toHaveBeenCalled();
    });

    it('SC-07 sin soporte no hay descarga', () => {
        component.descargarSoporte(component.reclamos()[1]);
        http.expectNone((r) => r.url.includes('/archivos/'));
        expect(toastSpy.warning).toHaveBeenCalled();
    });

    describe('HU015: reclamo con varios soportes', () => {
        /** Forma real de `soportes` en GET /estudiante/reclamos; `soporteAdjunto` (deprecado) repite uno de ellos. */
        const soportesApi = [
            { fileId: 'file-1', nombre: 'incapacidad.pdf', tipoContenido: 'application/pdf', tamanioBytes: 2048 },
            { fileId: 'file-2', nombre: 'formula.png', tipoContenido: 'image/png', tamanioBytes: 4096 },
            { fileId: 'file-3', nombre: 'orden.jpg', tipoContenido: 'image/jpeg', tamanioBytes: 1024 },
        ];

        const botonesSoporte = (): HTMLButtonElement[] => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll<HTMLButtonElement>('[data-testid^="btn-descargar-soporte-"]'));

        beforeEach(() => {
            component.cargar();
            http.expectOne((r) => r.url === ENDPOINT).flush({
                exitoso: true,
                total: 3,
                datos: [
                    { ...reclamoApi, soportes: soportesApi },
                    { ...reclamoApi, id: 'sol-2' },
                    { ...reclamoApi, id: 'sol-3', soporteAdjunto: null, soportes: [] },
                ],
            });
            fixture.detectChanges();
        });

        it('SC-08 muestra un botón de descarga por cada soporte del reclamo', () => {
            const tarjetas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tr[data-testid^="reclamo-fila-"]'));
            const porTarjeta = tarjetas.map((t) => Array.from(t.querySelectorAll('[data-testid^="btn-descargar-soporte-"]')).map((b) => (b.textContent ?? '').trim()));
            expect(porTarjeta[0]).toEqual([
                'Descargar soporte: incapacidad.pdf',
                'Descargar soporte: formula.png',
                'Descargar soporte: orden.jpg',
            ]);
            // Reclamo anterior a la lista `soportes`: se sigue mostrando su único soporte.
            expect(porTarjeta[1]).toEqual(['Descargar soporte: incapacidad.pdf']);
            expect(porTarjeta[2]).toEqual([]);
        });

        it('SC-09 cada botón descarga su propio archivo (GET /archivos/{fileId})', () => {
            const boton = botonesSoporte()[2];
            const anchor = document.createElement('a');
            vi.spyOn(anchor, 'click').mockReturnValue(undefined);
            vi.spyOn(document, 'createElement').mockReturnValue(anchor);
            vi.spyOn(URL, 'createObjectURL').mockReturnValue('blob:x');
            vi.spyOn(URL, 'revokeObjectURL').mockReturnValue(undefined);

            boton.click();
            const req = http.expectOne(`${environment.apiUrl}/archivos/file-3`);
            expect(req.request.responseType).toBe('blob');
            req.flush(new Blob(['x']));

            expect(anchor.download).toBe('orden.jpg');
            expect(anchor.click).toHaveBeenCalled();
            expect(toastSpy.success).toHaveBeenCalled();
        });

        it('SC-10 mientras descarga un soporte, los demás botones quedan deshabilitados', () => {
            botonesSoporte()[0].click();
            fixture.detectChanges();
            expect(botonesSoporte().every((b) => b.disabled)).toBe(true);
            http.expectOne(`${environment.apiUrl}/archivos/file-1`).flush(new Blob(), { status: 404, statusText: 'Not Found' });
            fixture.detectChanges();
            expect(botonesSoporte().some((b) => b.disabled)).toBe(false);
        });
    });
});

describe('AttendanceClaimService.getReclamosEstudiante (modo mock)', () => {
    afterEach(() => {
        TestBed.inject(AuthService).setMockMode(false);
        localStorage.removeItem('USE_MOCKS');
    });

    it('SC-08 el interceptor mock responde la lista del estudiante con la forma del backend', async () => {
        TestBed.configureTestingModule({ providers: [provideHttpClient(withXhr(), withInterceptors([mockBackendInterceptor]))] });
        TestBed.inject(AuthService).setMockMode(true);

        const res = await firstValueFrom(TestBed.inject(AttendanceClaimService).getReclamosEstudiante({ pagina: 1, tamano: 10 }));
        expect(res.exitoso).toBe(true);
        expect(res.total).toBeGreaterThan(0);
        expect(res.datos[0].estadoSolicitud).toBeDefined();
    });

});
