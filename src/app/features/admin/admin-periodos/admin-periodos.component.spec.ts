import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminPeriodosComponent } from './admin-periodos.component';
import { environment } from '../../../../environments/environment';
import { PeriodoAcademicoItem } from '../../../core/models/role-management.model';
import { By } from '@angular/platform-browser';
import { AcademicPeriodsTabComponent } from '../../coordinator/coordinator-study-plans/components/academic-periods-tab.component';
import { ToastService } from '../../../shared/components/toast/toast.component';

const URL_PERIODOS_PAGINA = `${environment.apiUrl}/coordinador/periodos-academicos/paginados`;
/** PAG-SERVIDOR lote 4: la tabla de administración pide su página al servidor sin filtro de estado. */
const esTabla = (r: HttpRequest<unknown>) => r.url === URL_PERIODOS_PAGINA && !r.params.has('estado');
const paginaDe = (elementos: unknown[], totalElementos = elementos.length) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos, totalPaginas: 1,
});

describe('AdminPeriodosComponent', () => {
    let fixture: ComponentFixture<AdminPeriodosComponent>;
    let component: AdminPeriodosComponent;
    let http: HttpTestingController;
    let toastSpy: MockedObject<ToastService>;

    const mockPeriodos: PeriodoAcademicoItem[] = [
        {
            id: 'per-2026-2',
            codigo: '2026-2',
            nombre: 'Período 2026-2',
            fechaInicio: '2026-08-01',
            fechaFin: '2026-12-15',
            estado: 'ACTIVO',
            esActual: true,
        },
    ];

    beforeEach(() => {
        toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [AdminPeriodosComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toastSpy }],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AdminPeriodosComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        http.match(`${environment.apiUrl}/coordinador/planes-estudio`).forEach((req) => req.flush({ exitoso: true, datos: [] }));
        http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
        http.expectNone(esTabla);
        fixture.detectChanges();
    });

    afterEach(() => {
        http.verify();
    });

    it('carga la página de períodos de la institución desde el servidor', () => {
        expect(component.listado.filas()).toHaveLength(1);
        expect(component.listado.total()).toBe(1);
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('1 Períodos');
    });

    it('PAG-SERVIDOR lote 4: cambiar de página pide esa página al servidor', () => {
        component.listado.irAPagina(2);
        const req = http.expectOne(esTabla);
        expect(req.request.params.get('pagina')).toBe('2');
        expect(req.request.params.get('tamano')).toBe('15');
        req.flush(paginaDe(mockPeriodos, 16));
        expect(component.listado.total()).toBe(16);
    });

    it('HU096/HU097: crea y modifica por el endpoint del administrador y recarga', () => {
        const datos = { nombre: '2027-1', fechaInicio: '2027-02-01', fechaFin: '2027-06-30' };
        component.guardarPeriodo({ modo: 'CREAR', datos });
        const postReq = http.expectOne(`${environment.apiUrl}/admin/periodos-academicos`);
        expect(postReq.request.method).toBe('POST');
        expect(postReq.request.body).toEqual(datos);
        postReq.flush({ exitoso: true, mensajeUsuario: 'Periodo academico registrado(a) exitosamente.', datos: null });
        http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
        expect(toastSpy.success).toHaveBeenCalledWith('Periodo academico registrado(a) exitosamente.');

        component.guardarPeriodo({ modo: 'EDITAR', id: 'per-2026-2', datos });
        const putReq = http.expectOne(`${environment.apiUrl}/admin/periodos-academicos/per-2026-2`);
        expect(putReq.request.method).toBe('PUT');
        putReq.flush({ exitoso: true, datos: null });
        http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
    });

    it('DEC-065: el dialogo permanece abierto y muestra el mensaje del backend si guardar falla', () => {
        const tab = fixture.debugElement.query(By.directive(AcademicPeriodsTabComponent)).componentInstance as AcademicPeriodsTabComponent;
        tab.abrirCrear();
        component.guardarPeriodo({ modo: 'CREAR', datos: { nombre: '2026-2', fechaInicio: '2026-01-01', fechaFin: '2026-06-01' } });
        expect(component.guardando()).toBe(true);
        http
            .expectOne(`${environment.apiUrl}/admin/periodos-academicos`)
            .flush({ exitoso: false, message: 'Ya existe un periodo con ese nombre.' }, { status: 409, statusText: 'Conflict' });
        expect(component.guardando()).toBe(false);
        expect(component.errorGuardado()).toBe('Ya existe un periodo con ese nombre.');
        expect(tab.mostrarModal()).toBe(true);
        http.expectNone(esTabla);
    });

    it('DEC-065: respuesta exitoso=false sin excepcion HTTP deja el dialogo abierto con el mensaje', () => {
        const tab = fixture.debugElement.query(By.directive(AcademicPeriodsTabComponent)).componentInstance as AcademicPeriodsTabComponent;
        tab.abrirCrear();
        component.guardarPeriodo({ modo: 'CREAR', datos: { nombre: '2026-2', fechaInicio: '2026-01-01', fechaFin: '2026-06-01' } });
        http.expectOne(`${environment.apiUrl}/admin/periodos-academicos`).flush({ exitoso: false, mensajeUsuario: 'Dato invalido.' });
        expect(component.errorGuardado()).toBe('Dato invalido.');
        expect(tab.mostrarModal()).toBe(true);

        component.guardarPeriodo({ modo: 'CREAR', datos: { nombre: '2026-2', fechaInicio: '2026-01-01', fechaFin: '2026-06-01' } });
        http.expectOne(`${environment.apiUrl}/admin/periodos-academicos`).flush({ exitoso: false });
        expect(component.errorGuardado()).toBe('No se pudo guardar el período académico.');
    });

    it('DEC-065: cierra el dialogo y recarga solo tras la respuesta exitosa', () => {
        const tab = fixture.debugElement.query(By.directive(AcademicPeriodsTabComponent)).componentInstance as AcademicPeriodsTabComponent;
        tab.abrirCrear();
        component.guardarPeriodo({ modo: 'CREAR', datos: { nombre: '2027-1', fechaInicio: '2027-01-01', fechaFin: '2027-06-01' } });
        expect(tab.mostrarModal()).toBe(true);
        http.expectOne(`${environment.apiUrl}/admin/periodos-academicos`).flush({ exitoso: true, datos: null });
        expect(tab.mostrarModal()).toBe(false);
        expect(toastSpy.success).toHaveBeenCalledWith('Período académico guardado.');
        http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
    });

    it('HU098: elimina tras confirmar en el dialogo, no elimina si cancela y muestra el rechazo si tiene grupos', () => {
        component.eliminarPeriodo(mockPeriodos[0]);
        expect(component.periodoPorEliminar()).toBe(mockPeriodos[0]);
        component.cancelarEliminacion();
        http.expectNone(`${environment.apiUrl}/admin/periodos-academicos/per-2026-2`);
        expect(component.periodoPorEliminar()).toBeNull();

        component.eliminarPeriodo(mockPeriodos[0]);
        component.confirmarEliminacion();
        const okReq = http.expectOne(`${environment.apiUrl}/admin/periodos-academicos/per-2026-2`);
        expect(okReq.request.method).toBe('DELETE');
        okReq.flush({ exitoso: true, datos: null });
        http.expectOne(esTabla).flush(paginaDe([]));
        expect(toastSpy.success).toHaveBeenCalledWith('Período 2026-2 eliminado.');

        component.eliminarPeriodo(mockPeriodos[0]);
        component.confirmarEliminacion();
        http
            .expectOne(`${environment.apiUrl}/admin/periodos-academicos/per-2026-2`)
            .flush({ exitoso: false }, { status: 409, statusText: 'Conflict' });
        expect(toastSpy.error).toHaveBeenCalled();
    });

    it('F-ADM-007: la eliminacion pide confirmacion con un alertdialog y nunca usa window.confirm', () => {
        const nativo = vi.spyOn(window, 'confirm').mockReturnValue(undefined as never);
        component.eliminarPeriodo(mockPeriodos[0]);
        fixture.detectChanges();
        const dialogo = (fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]');
        expect(dialogo?.textContent).toContain('2026-2');
        expect(nativo).not.toHaveBeenCalled();
    });

    describe('DEC-081: días de receso al crear el período', () => {
        const datos = { nombre: '2027-1', fechaInicio: '2027-02-01', fechaFin: '2027-05-24' };
        const recesos = [
            { fecha: '2027-03-24', motivo: 'Miércoles Santo' },
            { fecha: '2027-03-25', motivo: 'Jueves Santo' },
        ];
        const urlRecesos = `${environment.apiUrl}/admin/periodos-academicos/per-nuevo/recesos`;

        function crearPeriodoConRecesos(): void {
            component.guardarPeriodo({ modo: 'CREAR', datos, recesos });
            http.expectOne(`${environment.apiUrl}/admin/periodos-academicos`).flush({ exitoso: true, datos: { id: 'per-nuevo', nombre: '2027-1' } });
            http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
        }

        it('crea primero el período y luego registra cada día en orden, con un solo resumen si todos salen bien', () => {
            crearPeriodoConRecesos();
            expect(toastSpy.success).not.toHaveBeenCalled();

            const primero = http.expectOne(urlRecesos);
            expect(primero.request.method).toBe('POST');
            expect(primero.request.body).toEqual(recesos[0]);
            http.expectNone(urlRecesos); // el segundo espera al primero
            primero.flush({ exitoso: true, datos: null, mensajeUsuario: 'Se registró el receso del 24/03/2027; se cancelaron 0 clases.' }, { status: 201, statusText: 'Created' });

            const segundo = http.expectOne(urlRecesos);
            expect(segundo.request.body).toEqual(recesos[1]);
            segundo.flush({ exitoso: true, datos: null, mensajeUsuario: 'Se registró el receso del 25/03/2027; se cancelaron 0 clases.' }, { status: 201, statusText: 'Created' });

            expect(toastSpy.success).toHaveBeenCalledTimes(1);

            expect(toastSpy.success).toHaveBeenCalledWith('Período creado y días de receso registrados.');
            expect(toastSpy.warning).not.toHaveBeenCalled();
            expect(component.resultadosRecesos()).toEqual([]);
        });

        it('si un día falla muestra su mensaje del backend, conserva el período y registra los demás días', () => {
            crearPeriodoConRecesos();
            http.expectOne(urlRecesos).flush({ code: 'REC_005', message: 'Ese día ya es festivo.' }, { status: 409, statusText: 'Conflict' });
            http.expectOne(urlRecesos).flush({ exitoso: true, datos: null, mensajeUsuario: 'Se registró el receso del 25/03/2027; se cancelaron 0 clases.' }, { status: 201, statusText: 'Created' });
            fixture.detectChanges();

            expect(toastSpy.success).not.toHaveBeenCalled();
            expect(toastSpy.warning).toHaveBeenCalledTimes(1);
            expect(toastSpy.warning).toHaveBeenCalledWith('El período se creó, pero algunos días de receso no se registraron.');
            const resultados = component.resultadosRecesos();
            expect(resultados.map((r) => [r.fecha, r.exitoso, r.mensaje])).toEqual([
                ['2027-03-24', false, 'Ese día ya es festivo.'],
                ['2027-03-25', true, 'Se registró el receso del 25/03/2027; se cancelaron 0 clases.'],
            ]);
            const filas = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="resultado-receso-fila"]');
            expect(filas.length).toBe(2);
            expect(filas[0].textContent).toContain('24/03/2027');
            expect(filas[0].textContent).toContain('Ese día ya es festivo.');

            (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-testid="cerrar-resultado-recesos"]')?.click();
            fixture.detectChanges();
            expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="resultado-recesos"]')).toBeNull();
        });

        it('un día con exitoso=false usa el mensaje del backend o el respaldo del catálogo', () => {
            crearPeriodoConRecesos();
            http.expectOne(urlRecesos).flush({ exitoso: false, datos: null, mensajeUsuario: 'No se pudo.' });
            http.expectOne(urlRecesos).flush({ exitoso: false, datos: null });
            expect(component.resultadosRecesos().map((r) => r.mensaje)).toEqual(['No se pudo.', 'No se pudo registrar el día de receso.']);
        });

        it('sin días agregados conserva el flujo anterior (un solo mensaje del período y sin llamadas de receso)', () => {
            component.guardarPeriodo({ modo: 'CREAR', datos, recesos: [] });
            http.expectOne(`${environment.apiUrl}/admin/periodos-academicos`).flush({ exitoso: true, datos: { id: 'per-nuevo' }, mensajeUsuario: 'Creado.' });
            http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
            expect(toastSpy.success).toHaveBeenCalledTimes(1);
            expect(toastSpy.success).toHaveBeenCalledWith('Creado.');
        });

        it('al editar no registra días pendientes aunque lleguen en el evento', () => {
            component.guardarPeriodo({ modo: 'EDITAR', id: 'per-2026-2', datos, recesos });
            http.expectOne(`${environment.apiUrl}/admin/periodos-academicos/per-2026-2`).flush({ exitoso: true, datos: null });
            http.expectOne(esTabla).flush(paginaDe(mockPeriodos));
            expect(toastSpy.success).toHaveBeenCalledTimes(1);
            expect(toastSpy.success).toHaveBeenCalledWith('Período académico guardado.');
        });
    });

    it('carga con error muestra el mensaje', () => {
        component.cargarPeriodos();
        http.expectOne(esTabla).flush(null, { status: 500, statusText: 'Error' });
        expect(toastSpy.error).toHaveBeenCalled();
    });
});
