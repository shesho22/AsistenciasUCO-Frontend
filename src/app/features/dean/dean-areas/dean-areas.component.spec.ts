import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { DeanAreasComponent } from './dean-areas.component';
import { environment } from '../../../../environments/environment';

const URL_AREAS_PAGINA = `${environment.apiUrl}/admin/areas/paginadas`;
const paginaAreas = (elementos: unknown[], numeroPagina = 1, tamanoPagina = 15, totalElementos = elementos.length) => ({
    exitoso: true,
    elementos,
    numeroPagina,
    tamanoPagina,
    totalElementos,
    totalPaginas: Math.max(1, Math.ceil(totalElementos / tamanoPagina)),
});
const esperarPaginaAreas = (http: HttpTestingController): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === URL_AREAS_PAGINA);

describe('DeanAreasComponent', () => {
    let fixture: ComponentFixture<DeanAreasComponent>;
    let component: DeanAreasComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;

        TestBed.configureTestingModule({
            imports: [DeanAreasComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
            ],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanAreasComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        const req = esperarPaginaAreas(http);
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.get('tamano')).toBe('15');
        expect(req.request.params.has('busqueda')).toBe(false);
        req.flush(paginaAreas([
            { id: 'area-1', codigo: 'AREA-SOFT', nombre: 'Ingeniería de Software', activa: true },
            { id: 'area-2', codigo: 'AREA-MAT', nombre: 'Matemáticas', activa: true },
        ]));
        fixture.detectChanges();
    });

    afterEach(() => {
        http.verify();
    });

    it('H-76: mientras la consulta no responde muestra «Cargando…» y no un 0', () => {
        const otro = TestBed.createComponent(DeanAreasComponent);
        otro.detectChanges();

        const el = otro.nativeElement as HTMLElement;
        expect(otro.componentInstance.areasTotal()).toBe('Cargando…');
        expect(el.querySelector('[data-testid="areas-cargando"]')).not.toBeNull();
        expect(el.textContent).not.toContain('0 Áreas');
        expect(el.textContent).not.toContain('No se encontraron áreas de conocimiento.');

        esperarPaginaAreas(http).flush(paginaAreas([]));
        otro.detectChanges();
        expect(otro.componentInstance.areasTotal()).toBe('0');
        expect(el.querySelector('[data-testid="areas-cargando"]')).toBeNull();
        expect(el.textContent).toContain('0 Áreas');
    });

    it('carga las áreas y busca en el servidor tras 300 ms, sin cambiar el total del catálogo', async () => {
        vi.useFakeTimers();
        expect(component.areas()).toHaveLength(2);
        expect(component.areasTotal()).toBe('2');

        component.filtroTexto.set('Software');
        component.busqueda$.next();
        await vi.advanceTimersByTimeAsync(300);
        const req = esperarPaginaAreas(http);
        expect(req.request.params.get('busqueda')).toBe('Software');
        expect(req.request.params.get('pagina')).toBe('1');
        req.flush(paginaAreas([{ id: 'area-1', codigo: 'AREA-SOFT', nombre: 'Ingeniería de Software', activa: true }]));
        expect(component.areas()).toHaveLength(1);
        expect(component.totalFiltradas()).toBe(1);
        expect(component.areasTotal()).toBe('2');
    });

    it('bloque E: lista las áreas en una tabla con una fila por área, código, nombre y estado', () => {
        const el = fixture.nativeElement as HTMLElement;
        const filas = el.querySelectorAll('app-tabla-datos tbody tr[data-testid="area-fila"]');
        expect(filas).toHaveLength(2);
        expect(filas[0].textContent).toContain('AREA-SOFT');
        expect(filas[0].textContent).toContain('Ingeniería de Software');
        expect(filas[0].querySelector('app-badge')?.textContent).toContain('ACTIVO');
    });

    it('bloque E: pide la página al servidor y vuelve a la página 1 al cambiar el tamaño', () => {
        component.irAPagina(2);
        const req2 = esperarPaginaAreas(http);
        expect(req2.request.params.get('pagina')).toBe('2');
        req2.flush(paginaAreas([{ id: 'a-16', codigo: 'A-16', nombre: 'Área 16', activa: true }], 2, 15, 17));
        fixture.detectChanges();
        const filas = () => (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="area-fila"]');
        expect(filas()).toHaveLength(1);
        expect(component.totalFiltradas()).toBe(17);
        component.cambiarTamano(30);
        const req3 = esperarPaginaAreas(http);
        expect(req3.request.params.get('pagina')).toBe('1');
        expect(req3.request.params.get('tamano')).toBe('30');
        req3.flush(paginaAreas([], 1, 30, 17));
        expect(component.pagina()).toBe(1);
    });

    it('bloque E: sin coincidencias la tabla muestra el mensaje vacío', async () => {
        vi.useFakeTimers();
        component.filtroTexto.set('zzz');
        component.busqueda$.next();
        await vi.advanceTimersByTimeAsync(300);
        esperarPaginaAreas(http).flush(paginaAreas([]));
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="tabla-datos-vacia"]')?.textContent).toContain('No se encontraron áreas de conocimiento.');
    });

    // HU020/HU140 descartadas (2026-11-06): sedes y espacios físicos no se piden; la pantalla no los consulta ni los muestra.
    it('no consulta sedes ni espacios físicos', () => {
        http.expectNone(`${environment.apiUrl}/admin/sedes`);
        http.expectNone(`${environment.apiUrl}/admin/espacios-fisicos`);
        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(text).not.toContain('Sedes');
        expect(text).not.toContain('Espacios Físicos');
    });

    it('CULM-001: ya no ofrece volver al resumen (las pestañas de Mi facultad lo reemplazan)', () => {
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Resumen de Facultad');
    });

    it('CULM-001: embebido en una pestaña oculta el título y conserva el contador y la lista', () => {
        expect((fixture.nativeElement as HTMLElement).querySelector('h1')).not.toBeNull();
        fixture.componentRef.setInput('embebido', true);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('h1')).toBeNull();
        expect(el.textContent).toContain('2 Áreas');
    });
});

// UX-09 / AUTH-04: un 403/500 de áreas no es «0».
describe('DeanAreasComponent con errores HTTP', () => {
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [DeanAreasComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: Router, useValue: { navigate: () => Promise.resolve(true) } }],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('áreas no disponibles se informan y el total muestra «—»', () => {
        const fixture = TestBed.createComponent(DeanAreasComponent);
        fixture.detectChanges();
        esperarPaginaAreas(http).flush({ exitoso: false, codigo: 'FORBIDDEN', mensajeUsuario: 'No autorizado.' }, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();

        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(fixture.componentInstance.areasTotal()).toBe('—');
        expect(text).toContain('No fue posible cargar las áreas.');
        expect(text).not.toContain('No se encontraron áreas de conocimiento.');
    });
});
