import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { DeanDirectorioComponent } from './dean-directorio.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';

const API = environment.apiUrl;
const DOCENTES = `${API}/decano/docentes`;
const ESTUDIANTES = `${API}/decano/estudiantes`;
const ESTRUCTURA = `${API}/decano/estructura`;

const docente = {
    idDocente: 'd-1', numeroIdentificacion: '43000111', nombreCompleto: 'María Rostagno', correo: null, activo: true,
    programas: 'Ingeniería de Sistemas', totalProgramas: 1, totalGrupos: 2,
};
const estudiante = {
    idEstudiante: 'est-1', numeroIdentificacion: '1017000111', nombreCompleto: 'Ana Ruiz', correo: 'ana@uco.edu.co', activo: true,
    programas: 'Ingeniería de Sistemas', totalGrupos: 2,
};

describe('DeanDirectorioComponent interacciones de la vista', () => {
    let http: HttpTestingController;
    let fixture: ComponentFixture<DeanDirectorioComponent>;

    function crear(entidad: string): void {
        const toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [DeanDirectorioComponent],
            providers: [provideRouter([]), provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toast }],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanDirectorioComponent);
        fixture.componentRef.setInput('entidad', entidad);
        fixture.detectChanges();
    }

    const el = () => fixture.nativeElement as HTMLElement;

    function cargarDocentes(): void {
        http.expectOne((r) => r.url === DOCENTES).flush({ exitoso: true, datos: [docente], total: 1 });
        http.expectOne(ESTRUCTURA).flush({ exitoso: true, datos: [{ id: 'f-1', nombre: 'Ingeniería', programas: [{ id: 'p-1', nombre: 'Sistemas', planes: [] }] }] });
        fixture.detectChanges();
    }

    afterEach(() => http?.match(() => true));

    it('el buscador escribe la busqueda y Enter consulta al servidor', () => {
        crear('docentes');
        cargarDocentes();
        const input = el().querySelector('input[aria-label="Buscar docente"]') as HTMLInputElement;
        input.value = 'rosta';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(fixture.componentInstance.busqueda()).toBe('rosta');
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
        const req = http.expectOne((r) => r.url === DOCENTES);
        expect(req.request.params.get('busqueda')).toBe('rosta');
        req.flush({ exitoso: true, datos: [docente], total: 1 });
    });

    it('los selectores de programa y estado de docentes filtran en el servidor', () => {
        crear('docentes');
        cargarDocentes();
        (el().querySelector('[data-testid="filtros-toggle"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        const programa = el().querySelector('select[aria-label="Programa"]') as HTMLSelectElement;
        programa.value = 'p-1';
        programa.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(http.expectOne((r) => r.url === DOCENTES).request.params.get('idPrograma')).toBe('p-1');
        const estado = el().querySelector('select[aria-label="Estado"]') as HTMLSelectElement;
        estado.value = 'ACTIVO';
        estado.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(http.expectOne((r) => r.url === DOCENTES).request.params.get('estaActivo')).toBe('true');
        expect(fixture.componentInstance.filtrosActivos()).toBe(2);
    });

    it('la paginacion cambia de pagina y de tamano', () => {
        crear('docentes');
        cargarDocentes();
        const paginacion = fixture.debugElement.query((d) => d.componentInstance instanceof PaginationComponent).componentInstance as PaginationComponent;
        paginacion.pageChange.emit(2);
        const p = http.expectOne((r) => r.url === DOCENTES);
        expect(p.request.params.get('pagina')).toBe('2');
        p.flush({ exitoso: true, datos: [docente], total: 40 });
        paginacion.pageSizeChange.emit(30);
        const t = http.expectOne((r) => r.url === DOCENTES);
        expect(t.request.params.get('tamano')).toBe('30');
        t.flush({ exitoso: true, datos: [docente], total: 40 });
    });

    it('en estudiantes el boton Ver ficha consulta la ficha y la muestra', () => {
        crear('estudiantes');
        http.expectOne((r) => r.url === ESTUDIANTES).flush({ exitoso: true, datos: [estudiante], total: 1 });
        fixture.detectChanges();
        const boton = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Ver ficha')) as HTMLButtonElement;
        boton.click();
        const ficha = http.expectOne((r) => r.url.includes('/decano/estudiantes/est-1'));
        ficha.flush({
            exitoso: true,
            datos: { idEstudiante: 'est-1', tipoIdentificacion: 'CC', numeroIdentificacion: '1017000111', nombreCompleto: 'Ana Ruiz', correo: null, activo: true, matriculas: [] },
        });
        http.match((r) => r.url.includes('historial')).forEach((r) => r.flush({ message: 'x' }, { status: 500, statusText: 'Error' }));
        fixture.detectChanges();
        expect(el().querySelector('[aria-label="Ficha del estudiante"]')).not.toBeNull();
        const cerrar = Array.from(el().querySelectorAll('[aria-label="Ficha del estudiante"] button')).find((b) => b.textContent?.trim() === 'Cerrar') as HTMLButtonElement;
        cerrar.click();
        fixture.detectChanges();
        expect(el().querySelector('[aria-label="Ficha del estudiante"]')).toBeNull();
    });
});
