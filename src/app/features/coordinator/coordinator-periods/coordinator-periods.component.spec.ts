import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { CoordinatorPeriodsComponent } from './coordinator-periods.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { PeriodoAcademicoItem } from '../../../core/models/role-management.model';

const URL_PERIODOS_PAGINA = `${environment.apiUrl}/coordinador/periodos-academicos/paginados`;
/** PAG-SERVIDOR lote 4: la tabla pide su página al servidor (sin `estado`); la consulta de período activo lleva `estado=ACTIVO`. */
const esTabla = (r: HttpRequest<unknown>) => r.url === URL_PERIODOS_PAGINA && !r.params.has('estado');
const esActivo = (r: HttpRequest<unknown>) => r.url === URL_PERIODOS_PAGINA && r.params.get('estado') === 'ACTIVO';
const paginaDe = (elementos: unknown[], totalElementos = elementos.length) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos, totalPaginas: 1,
});

describe('CoordinatorPeriodsComponent', () => {
    let fixture: ComponentFixture<CoordinatorPeriodsComponent>;
    let component: CoordinatorPeriodsComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;
    let toastSpy: MockedObject<ToastService>;

    const mockPeriodos: PeriodoAcademicoItem[] = [
        {
            id: 'per-2026-2',
            codigo: '2026-2',
            nombre: 'Segundo Semestre 2026',
            fechaInicio: '2026-07-15',
            fechaFin: '2026-11-30',
            estado: 'ACTIVO',
            esActual: true,
        },
    ];

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;

        TestBed.configureTestingModule({
            imports: [CoordinatorPeriodsComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
            ],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoordinatorPeriodsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        http.match(`${environment.apiUrl}/coordinador/planes-estudio`).forEach((req) => req.flush({ exitoso: true, datos: [] }));
        http.expectOne(esTabla).flush(paginaDe(mockPeriodos, 3));
        // CIERRE-W2A: los activos los cuenta el servidor con el filtro `estado`, no la pantalla (página de un elemento)
        const activo = http.expectOne(esActivo);
        expect(activo.request.params.get('tamano')).toBe('1');
        activo.flush(paginaDe(mockPeriodos, 1));
        http.expectNone(`${environment.apiUrl}/coordinador/periodos-academicos`);
        fixture.detectChanges();
    });

    afterEach(() => {
        http.verify();
    });

    it('debe inicializarse y mostrar los períodos académicos y KPIs', () => {
        expect(component).toBeTruthy();
        expect(component.listado.filas()).toHaveLength(1);
        expect(component.periodoActual()?.codigo).toBe('2026-2');
    });

    it('los totales salen del servidor y no de contar las filas cargadas', () => {
        // La lista trae 1 fila, pero el servidor informa 3 períodos en total y 1 activo
        expect(component.listado.filas()).toHaveLength(1);
        expect(component.totalPeriodos()).toBe(3);
        expect(component.totalActivos()).toBe(1);
        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(texto).toContain('3 Períodos');
    });

    it('muestra toast error si cargarPeriodos falla', () => {
        component.cargarPeriodos();
        http.expectOne(esTabla).flush({ error: 'Network error' }, { status: 500, statusText: 'Server Error' });
        http.expectOne(esActivo).flush(paginaDe([]));

        expect(toastSpy.error).toHaveBeenCalled();
    });

    it('muestra toast error si falla el total de períodos activos', () => {
        component.cargarPeriodos();
        http.expectOne(esTabla).flush(paginaDe([]));
        http.expectOne(esActivo).flush({ error: 'x' }, { status: 500, statusText: 'Server Error' });

        expect(toastSpy.error).toHaveBeenCalled();
    });

    it('navega de regreso a planes de estudio', () => {
        component.irAPlanes();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
    });
});
