import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { DeanPeriodosComponent } from './dean-periodos.component';
import { environment } from '../../../../environments/environment';
import { PeriodoAcademicoItem } from '../../../core/models/role-management.model';

const URL_PERIODOS_PAGINA = `${environment.apiUrl}/coordinador/periodos-academicos/paginados`;
const paginaPeriodos = (elementos: unknown[], numeroPagina = 1, tamanoPagina = 15, totalElementos = elementos.length) => ({
    exitoso: true,
    elementos,
    numeroPagina,
    tamanoPagina,
    totalElementos,
    totalPaginas: Math.max(1, Math.ceil(totalElementos / tamanoPagina)),
});
const esperarPaginaPeriodos = (http: HttpTestingController): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === URL_PERIODOS_PAGINA);

describe('DeanPeriodosComponent', () => {
    let fixture: ComponentFixture<DeanPeriodosComponent>;
    let component: DeanPeriodosComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;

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

        TestBed.configureTestingModule({
            imports: [DeanPeriodosComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
            ],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanPeriodosComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        http.match(`${environment.apiUrl}/coordinador/planes-estudio`).forEach((req) => req.flush({ exitoso: true, datos: [] }));
        const req = esperarPaginaPeriodos(http);
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.get('tamano')).toBe('15');
        expect(req.request.params.has('busqueda')).toBe(false);
        req.flush(paginaPeriodos(mockPeriodos));
        // La lista completa de períodos ya no se pide.
        http.expectNone(`${environment.apiUrl}/coordinador/periodos-academicos`);
        fixture.detectChanges();
    });

    afterEach(() => {
        http.verify();
    });

    it('carga la página de períodos y busca en el servidor tras 300 ms sin cambiar el total', async () => {
        vi.useFakeTimers();
        expect(component.periodos()).toHaveLength(1);
        expect(component.totalPeriodos()).toBe(1);
        component.filtroTexto.set('2026-2');
        component.busqueda$.next();
        await vi.advanceTimersByTimeAsync(300);
        const req = esperarPaginaPeriodos(http);
        expect(req.request.params.get('busqueda')).toBe('2026-2');
        expect(req.request.params.get('pagina')).toBe('1');
        req.flush(paginaPeriodos([]));
        expect(component.periodos()).toHaveLength(0);
        expect(component.totalFiltrados()).toBe(0);
        expect(component.totalPeriodos()).toBe(1);
    });

    it('bloque E: muestra los períodos en una tabla (una fila por período) con estado y marca de período en curso', () => {
        const el = fixture.nativeElement as HTMLElement;
        const filas = el.querySelectorAll('app-tabla-datos tbody tr[data-testid="periodo-fila"]');
        expect(filas).toHaveLength(1);
        expect(filas[0].textContent).toContain('2026-2');
        expect(filas[0].textContent).toContain('15/07/2026');
        expect(filas[0].textContent).toContain('30/11/2026');
        expect(filas[0].querySelector('[data-testid="periodo-en-curso"]')).not.toBeNull();
    });

    it('bloque E: pide la página al servidor y vuelve a la página 1 al cambiar el tamaño', () => {
        const muchos: PeriodoAcademicoItem[] = Array.from({ length: 2 }, (_, i) => ({
            id: `per-${i}`,
            codigo: `P-${i}`,
            nombre: `Período ${i}`,
            fechaInicio: '2015-01-15',
            fechaFin: '2015-06-15',
            estado: 'CERRADO',
            esActual: false,
        }));
        component.irAPagina(2);
        const req2 = esperarPaginaPeriodos(http);
        expect(req2.request.params.get('pagina')).toBe('2');
        req2.flush(paginaPeriodos(muchos, 2, 15, 17));
        fixture.detectChanges();
        const filas = () => (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="periodo-fila"]');
        expect(filas()).toHaveLength(2);
        expect(component.totalFiltrados()).toBe(17);
        component.cambiarTamano(30);
        const req3 = esperarPaginaPeriodos(http);
        expect(req3.request.params.get('pagina')).toBe('1');
        expect(req3.request.params.get('tamano')).toBe('30');
        req3.flush(paginaPeriodos([], 1, 30, 17));
        expect(component.pagina()).toBe(1);
    });
});


// UX-09 / AUTH-03: un 403 o 500 de períodos no es «0 períodos».
describe('DeanPeriodosComponent con errores HTTP', () => {
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [DeanPeriodosComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('muestra el error y permite reintentar en lugar de «No se encontraron períodos»', () => {
        const fixture = TestBed.createComponent(DeanPeriodosComponent);
        fixture.detectChanges();
        esperarPaginaPeriodos(http).flush({ exitoso: false, codigo: 'FORBIDDEN', mensajeUsuario: 'Acceso denegado.' }, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();

        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(fixture.componentInstance.errorPeriodos()).toBeTruthy();
        expect(text).toContain('No fue posible cargar los períodos académicos.');
        expect(text).not.toContain('No se encontraron períodos académicos registrados.');
        expect(text).not.toContain('0 Períodos');

        fixture.componentInstance.cargar();
        esperarPaginaPeriodos(http).flush(paginaPeriodos([]));
        fixture.detectChanges();
        expect(fixture.componentInstance.errorPeriodos()).toBeNull();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se encontraron períodos académicos registrados.');
    });
});
