import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { DeanAsignaturasComponent } from './dean-asignaturas.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';

describe('DeanAsignaturasComponent interacciones de la vista', () => {
    const url = `${environment.apiUrl}/decano/asignaturas`;
    let http: HttpTestingController;
    let fixture: ComponentFixture<DeanAsignaturasComponent>;
    const el = () => fixture.nativeElement as HTMLElement;

    function crear(comoAdministrador: boolean): void {
        TestBed.configureTestingModule({
            imports: [DeanAsignaturasComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
                { provide: ActivatedRoute, useValue: { snapshot: { data: comoAdministrador ? { comoAdministrador: true } : {} } } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanAsignaturasComponent);
        fixture.detectChanges();
        http.match((r) => r.url === url || r.url.endsWith('/admin/asignaturas')).forEach((r) => r.flush({ exitoso: true, datos: [], total: 0 }));
        http.match(`${environment.apiUrl}/admin/facultades`).forEach((r) => r.flush({ exitoso: true, datos: [{ id: 'f-1', nombreFacultad: 'Ingeniería' }] }));
        fixture.detectChanges();
    }

    afterEach(() => http?.match(() => true));

    it('escribir en el buscador y presionar Enter consulta con ese texto', () => {
        crear(false);
        const input = el().querySelector('input[aria-label="Buscar asignatura"]') as HTMLInputElement;
        input.value = 'calculo';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(fixture.componentInstance.busqueda()).toBe('calculo');
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
        const req = http.expectOne((r) => r.url === url);
        expect(req.request.params.get('busqueda')).toBe('calculo');
        req.flush({ exitoso: true, datos: [], total: 0 });
    });

    it('el selector de estado filtra por activas o inactivas', () => {
        crear(false);
        const estado = el().querySelector('select[aria-label="Estado"]') as HTMLSelectElement;
        estado.value = 'INACTIVO';
        estado.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(fixture.componentInstance.estado()).toBe('INACTIVO');
        expect(http.expectOne((r) => r.url === url).request.params.get('estaActiva')).toBe('false');
    });

    it('el administrador filtra por facultad con su selector', () => {
        crear(true);
        const facultad = el().querySelector('select[aria-label="Facultad"]') as HTMLSelectElement;
        expect(facultad).not.toBeNull();
        facultad.value = 'f-1';
        facultad.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(fixture.componentInstance.idFacultad()).toBe('f-1');
        const req = http.expectOne((r) => r.url.endsWith('/asignaturas') && r.params.get('idFacultad') === 'f-1');
        req.flush({ exitoso: true, datos: [], total: 0 });
    });

    it('la paginacion cambia de pagina y tamano consultando al servidor', () => {
        crear(false);
        const paginacion = fixture.debugElement.query((d) => d.componentInstance instanceof PaginationComponent).componentInstance as PaginationComponent;
        paginacion.pageChange.emit(2);
        const p = http.expectOne((r) => r.url === url);
        expect(p.request.params.get('pagina')).toBe('2');
        p.flush({ exitoso: true, datos: [], total: 50 });
        paginacion.pageSizeChange.emit(30);
        const t = http.expectOne((r) => r.url === url);
        expect(t.request.params.get('tamano')).toBe('30');
        t.flush({ exitoso: true, datos: [], total: 50 });
    });
});
