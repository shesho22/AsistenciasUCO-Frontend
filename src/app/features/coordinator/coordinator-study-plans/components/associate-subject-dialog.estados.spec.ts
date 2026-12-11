import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AssociateSubjectDialogComponent } from './associate-subject-dialog.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { environment } from '../../../../../environments/environment';
import { PlanEstudioItem } from '../../../../core/models/role-management.model';
import { paginaApi, porUrl } from '../../../../core/testing/pagina-api';

describe('AssociateSubjectDialogComponent interacciones del formulario', () => {
    let fixture: ComponentFixture<AssociateSubjectDialogComponent>;
    let component: AssociateSubjectDialogComponent;
    let http: HttpTestingController;

    const base = `${environment.apiUrl}/coordinador`;
    const urlAsociables = `${base}/planes-estudio/plan-1/asignaturas-asociables`;
    const plan: PlanEstudioItem = {
        id: 'plan-1', codigo: 'INP-2024', nombre: 'Plan 2024', anioVigencia: 2024, programa: 'Sistemas', facultad: '',
        totalCreditos: null, totalSemestres: 3, totalAsignaturas: null, estado: 'VIGENTE', descripcion: '',
    };
    const asociable = (id: string, codigo: string) => ({
        idAsignatura: id, codigo, nombre: `Asignatura ${codigo}`, credito: 3, nombreArea: 'Software', nombreComponente: 'Específica', planes: '',
    });
    const el = () => fixture.nativeElement as HTMLElement;

    function abrir(total = 2): void {
        TestBed.configureTestingModule({ imports: [AssociateSubjectDialogComponent], providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AssociateSubjectDialogComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('plan', plan);
        fixture.componentRef.setInput('abierto', true);
        fixture.detectChanges();
        http.expectOne(`${base}/caracteres-asignatura`).flush({ exitoso: true, datos: [{ codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }] });
        http.expectOne(porUrl(urlAsociables)).flush(paginaApi([asociable('a-1', 'SOF-1'), asociable('a-2', 'SOF-2')], 1, 5, total));
        fixture.detectChanges();
    }

    afterEach(() => {
        vi.useRealTimers();
        http?.match(() => true);
    });

    it('elegir asignatura, semestre y carácter en el formulario habilita Asociar y lo envía al servidor', () => {
        abrir();
        const radios = el().querySelectorAll<HTMLInputElement>('input[type="radio"]');
        radios[1].click();
        radios[1].dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(component.seleccionada()?.idAsignatura).toBe('a-2');

        const [semestre, caracter] = Array.from(el().querySelectorAll<HTMLSelectElement>('select'));
        semestre.value = semestre.options[2].value;
        semestre.dispatchEvent(new Event('change'));
        caracter.value = 'OBL';
        caracter.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(component.semestre()).toBe(2);
        expect(component.codigoCaracter()).toBe('OBL');
        expect(component.puedeAsociar()).toBe(true);

        let asociada = 0;
        component.asociada.subscribe(() => asociada++);
        const asociar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Asociar') as HTMLButtonElement;
        asociar.click();
        const req = http.expectOne(`${base}/planes-estudio/plan-1/asignaturas-asociadas`);
        expect(req.request.body).toEqual({ idAsignatura: 'a-2', semestreNumero: 2, codigoCaracter: 'OBL' });
        req.flush({ exitoso: true, datos: null }, { status: 201, statusText: 'Created' });
        expect(asociada).toBe(1);
    });

    it('escribir en el buscador consulta con el texto tras la espera', async () => {
        vi.useFakeTimers();
        abrir();
        const input = el().querySelector('input[type="search"]') as HTMLInputElement;
        input.value = 'pruebas';
        input.dispatchEvent(new Event('input'));
        expect(component.busqueda()).toBe('pruebas');
        await vi.advanceTimersByTimeAsync(300);
        const req = http.expectOne(porUrl(urlAsociables));
        expect(req.request.params.get('busqueda')).toBe('pruebas');
        req.flush(paginaApi([asociable('a-1', 'SOF-1')], 1, 5, 1));
    });

    it('el paginador pide la pagina elegida al servidor', () => {
        abrir(12);
        const paginador = fixture.debugElement.query((d) => d.componentInstance instanceof PaginationComponent).componentInstance as PaginationComponent;
        paginador.pageChange.emit(3);
        const req = http.expectOne(porUrl(urlAsociables));
        expect(req.request.params.get('pagina')).toBe('3');
        req.flush(paginaApi([asociable('a-9', 'SOF-9')], 3, 5, 12));
        expect(component.pagina()).toBe(3);
    });

    it('cerrar el modal y Cancelar emiten cerrado', () => {
        abrir();
        let cerrados = 0;
        component.cerrado.subscribe(() => cerrados++);
        const modal = fixture.debugElement.query((d) => d.componentInstance instanceof ModalComponent && d.name === 'app-modal').componentInstance as ModalComponent;
        modal.closed.emit();
        expect(cerrados).toBe(1);
        const cancelar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancelar') as HTMLButtonElement;
        cancelar.click();
        expect(cerrados).toBe(2);
    });

    it('si la búsqueda falla muestra el mensaje y deja la lista vacía', () => {
        TestBed.configureTestingModule({ imports: [AssociateSubjectDialogComponent], providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AssociateSubjectDialogComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('plan', plan);
        fixture.componentRef.setInput('abierto', true);
        fixture.detectChanges();
        http.expectOne(`${base}/caracteres-asignatura`).flush({ message: 'Catálogo no disponible' }, { status: 500, statusText: 'Error' });
        http.expectOne(porUrl(urlAsociables)).flush({ message: 'Búsqueda no disponible' }, { status: 500, statusText: 'Error' });
        fixture.detectChanges();
        expect(component.resultados()).toEqual([]);
        expect(el().querySelector('[role="alert"]')).not.toBeNull();
    });
});
