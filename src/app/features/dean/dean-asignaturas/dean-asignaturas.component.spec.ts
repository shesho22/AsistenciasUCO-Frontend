import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { DeanAsignaturasComponent } from './dean-asignaturas.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { EscenarioListado, afirmarAutorizacionDenegadaSinReintento, afirmarFalloRecuperableConReintento, afirmarNoImplementadoSinReintento, } from '../../../shared/testing/listado-error.helper';

const ASIGNATURA = {
    idAsignatura: 'a-1', codigo: 'SIS-101', nombre: 'Cálculo Diferencial', creditos: 4, nombreArea: 'Ciencias',
    nombreComponente: 'Obligatorio', planes: 'Sistemas (Plan 20241); Software (Plan 20241)', totalPlanes: 2, activa: false,
};

function crear(comoAdministrador: boolean) {
    const toast = {
        success: vi.fn().mockName("ToastService.success"),
        error: vi.fn().mockName("ToastService.error"),
        info: vi.fn().mockName("ToastService.info"),
        warning: vi.fn().mockName("ToastService.warning")
    };
    TestBed.configureTestingModule({
        imports: [DeanAsignaturasComponent],
        providers: [
            provideHttpClient(withXhr()),
            provideHttpClientTesting(),
            { provide: ToastService, useValue: toast },
            { provide: ActivatedRoute, useValue: { snapshot: { data: comoAdministrador ? { comoAdministrador: true } : {} } } },
        ],
    });
    const http = TestBed.inject(HttpTestingController);
    const fixture = TestBed.createComponent(DeanAsignaturasComponent);
    fixture.detectChanges();
    return { fixture, component: fixture.componentInstance, http, toast };
}

describe('DeanAsignaturasComponent (HU143, decano)', () => {
    const url = `${environment.apiUrl}/decano/asignaturas`;

    it('busca en la facultad sin selector de facultad', () => {
        const { fixture, component, http } = crear(false);
        http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [ASIGNATURA], total: 1 });
        http.expectNone(`${environment.apiUrl}/admin/facultades`);
        fixture.detectChanges();

        const texto = fixture.nativeElement.textContent as string;
        expect(component.comoAdministrador).toBe(false);
        expect(texto).toContain('SIS-101');
        expect(texto).toContain('Inactiva');
        // B2NM: una asignatura puede estar en varios planes; se listan en lugar de un solo programa.
        expect(texto).toContain('Sistemas (Plan 20241); Software (Plan 20241)');
        expect(texto).toContain('2 planes');
        expect(texto).toContain('Asignaturas de los programas y planes de tu facultad.');
        expect((fixture.nativeElement as HTMLElement).querySelector('[aria-label="Facultad"]')).toBeNull();

        component.busqueda.set('cal');
        component.listado.buscar();
        expect(http.expectOne((r) => r.url === url).request.params.get('busqueda')).toBe('cal');
        component.onEstado('ACTIVO');
        expect(http.expectOne((r) => r.url === url).request.params.get('estaActiva')).toBe('true');
        http.verify();
    });

    it('sin resultados muestra el mensaje y un error se informa', () => {
        const { fixture, component, http, toast } = crear(false);
        http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [], total: 0 });
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No hay asignaturas que coincidan con la búsqueda.');

        component.listado.irAPagina(2);
        http.expectOne((r) => r.url === url).flush({ exitoso: false }, { status: 500, statusText: 'Server Error' });
        expect(toast.error).toHaveBeenCalled();
        http.verify();
    });
});

describe('DeanAsignaturasComponent (HU143, administrador)', () => {
    const url = `${environment.apiUrl}/admin/asignaturas`;

    it('busca en la institución y filtra por facultad', () => {
        const { fixture, component, http } = crear(true);
        http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [ASIGNATURA], total: 1 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: true, datos: [{ id: 'f-1', nombreFacultad: 'Ingeniería' }] });
        fixture.detectChanges();

        expect(component.facultades()).toEqual([{ id: 'f-1', nombre: 'Ingeniería' }]);
        expect(fixture.nativeElement.textContent).toContain('Asignaturas de todas las facultades de la institución.');

        component.onFacultad('f-1');
        const req = http.expectOne((r) => r.url === url);
        expect(req.request.params.get('idFacultad')).toBe('f-1');
        expect(req.request.params.get('pagina')).toBe('1');
        http.verify();
    });

    it('si las facultades fallan, el selector queda vacío', () => {
        const { component, http } = crear(true);
        http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [], total: 0 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: false }, { status: 500, statusText: 'Server Error' });
        expect(component.facultades()).toEqual([]);
        http.verify();
    });
});

describe('DeanAsignaturasComponent estados de error de carga', () => {
    const url = `${environment.apiUrl}/decano/asignaturas`;

    function escenario(): EscenarioListado {
        const { fixture, component, http } = crear(false);
        http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [], total: 0 });
        fixture.detectChanges();
        return {
            fixture, http,
            textoVacio: 'No hay asignaturas que coincidan con la búsqueda.',
            recargar: () => component.listado.irAPagina(2),
            coincide: (r) => r.url === url,
            responderExito: (req) => req.flush({ exitoso: true, datos: [], total: 0 }),
        };
    }

    afterEach(() => TestBed.inject(HttpTestingController).verify());

    it('un fallo recuperable muestra alerta con Reintentar y no el vacío', () => afirmarFalloRecuperableConReintento(escenario()));
    it('403 se anuncia como sin autorización, sin Reintentar', () => afirmarAutorizacionDenegadaSinReintento(escenario()));
    it('501 se anuncia como no disponible, sin Reintentar', () => afirmarNoImplementadoSinReintento(escenario()));
});
