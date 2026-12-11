import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { DeanPeriodosComponent } from './dean-periodos.component';
import { TablaDatosComponent } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { environment } from '../../../../environments/environment';
import { PeriodoAcademicoItem } from '../../../core/models/role-management.model';

const URL = `${environment.apiUrl}/coordinador/periodos-academicos/paginados`;
const pag = (elementos: unknown[], total = elementos.length) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / 15)),
});

describe('DeanPeriodosComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<DeanPeriodosComponent>;
    let component: DeanPeriodosComponent;
    let http: HttpTestingController;
    let router: MockedObject<Router>;

    const periodo = (estado: string, i: number): PeriodoAcademicoItem => ({
        id: `p-${i}`, codigo: `2026-${i}`, nombre: `Periodo ${i}`, fechaInicio: '2026-01-15', fechaFin: '2026-06-15', estado, esActual: false,
    }) as PeriodoAcademicoItem;

    const pedir = (): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === URL);

    beforeEach(() => {
        router = { navigate: vi.fn() } as unknown as MockedObject<Router>;
        TestBed.configureTestingModule({
            imports: [DeanPeriodosComponent],
            providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: Router, useValue: router }],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanPeriodosComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('«Mi facultad» navega al panel del decano', () => {
        pedir().flush(pag([]));
        fixture.detectChanges();
        const boton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Mi facultad'))!;
        boton.click();
        expect(router.navigate).toHaveBeenCalledWith(['/app/decano/mi-facultad']);
    });

    it('con períodos de varios estados pinta una insignia por estado y la tabla pagina en el servidor', () => {
        pedir().flush(pag([periodo('ACTIVO', 1), periodo('PLANEACION', 2), periodo('CERRADO', 3)], 40));
        fixture.detectChanges();
        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(texto).toContain('ACTIVO');
        expect(texto).toContain('PLANEACION');
        expect(texto).toContain('CERRADO');

        const tabla = fixture.debugElement.query(By.directive(TablaDatosComponent));
        tabla.triggerEventHandler('paginaChange', 2);
        const r2 = pedir();
        expect(r2.request.params.get('pagina')).toBe('2');
        r2.flush(pag([periodo('ACTIVO', 4)], 40));
        fixture.detectChanges();

        tabla.triggerEventHandler('tamanoPaginaChange', 30);
        const r3 = pedir();
        expect(r3.request.params.get('tamano')).toBe('30');
        expect(r3.request.params.get('pagina')).toBe('1');
        r3.flush(pag([]));
    });

    it('escribir en el buscador consulta al servidor tras la espera y, ante un error, muestra el mensaje y Reintentar recarga', async () => {
        vi.useFakeTimers();
        try {
            pedir().flush(pag([periodo('ACTIVO', 1)]));
            fixture.detectChanges();
            const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[aria-label="Buscar período académico"]')!;
            input.value = '2026';
            input.dispatchEvent(new Event('input'));
            expect(component.filtroTexto()).toBe('2026');
            await vi.advanceTimersByTimeAsync(300);
            const rb = pedir();
            expect(rb.request.params.get('busqueda')).toBe('2026');
            rb.flush({ message: 'caído' }, { status: 500, statusText: 'Error' });
            fixture.detectChanges();

            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('[role="alert"]')?.textContent).toContain('No fue posible cargar');
            expect(component.errorPeriodos()).toBeTruthy();
            Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Reintentar'))!.click();
            pedir().flush(pag([periodo('ACTIVO', 1)]));
            fixture.detectChanges();
            expect(component.errorPeriodos()).toBeNull();
            expect(el.querySelector('[role="alert"]')).toBeNull();
        } finally {
            vi.useRealTimers();
        }
    });
});
