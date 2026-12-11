import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { CoordinatorSubjectFormPageComponent } from './subject-form-page.component';
import { SubjectFormComponent } from '../components/subject-form.component';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { environment } from '../../../../../environments/environment';
import { paginaApi, porUrl } from '../../../../core/testing/pagina-api';
import { PlanEstudioItem } from '../../../../core/models/role-management.model';

describe('CoordinatorSubjectFormPageComponent estados y salidas del formulario', () => {
    let fixture: ComponentFixture<CoordinatorSubjectFormPageComponent>;
    let component: CoordinatorSubjectFormPageComponent;
    let http: HttpTestingController;
    let routerSpy: { navigate: ReturnType<typeof vi.fn> };
    let toastSpy: MockedObject<ToastService>;

    const plan: PlanEstudioItem = {
        id: 'PLAN-1', codigo: 'PLAN-1', nombre: 'Ingeniería', anioVigencia: 2024, programa: 'Ingeniería', facultad: 'FI',
        totalSemestres: 4, totalCreditos: 100, totalAsignaturas: 0, estado: 'VIGENTE', descripcion: 'Malla',
    };
    const api = environment.apiUrl;
    const urlPlanes = `${api}/coordinador/planes-estudio`;
    const urlAsignaturas = `${urlPlanes}/PLAN-1/asignaturas`;

    function montar(params: Record<string, string>): void {
        routerSpy = { navigate: vi.fn().mockResolvedValue(true) };
        toastSpy = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [CoordinatorSubjectFormPageComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
                { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap(params) } } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoordinatorSubjectFormPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    function responderCatalogos(): void {
        http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([plan])));
        http.match(porUrl(urlAsignaturas)).forEach((r) => r.flush(paginaApi([])));
        http.match(`${api}/coordinador/caracteres-asignatura`).forEach((r) => r.flush({ exitoso: true, datos: [{ codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }] }));
        http.match(`${api}/coordinador/componentes-formacion`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        http.match(`${api}/admin/areas`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        fixture.detectChanges();
    }

    afterEach(() => {
        http.match(() => true);
        TestBed.resetTestingModule();
    });

    it('si todas las cargas iniciales fallan avisa con un toast de error por cada una', () => {
        montar({ planId: 'PLAN-1' });
        const falla = { message: 'Servicio no disponible' };
        http.match(`${api}/coordinador/componentes-formacion`).forEach((r) => r.flush(falla, { status: 500, statusText: 'Error' }));
        http.match(`${api}/coordinador/caracteres-asignatura`).forEach((r) => r.flush(falla, { status: 500, statusText: 'Error' }));
        http.match(`${api}/admin/areas`).forEach((r) => r.flush(falla, { status: 500, statusText: 'Error' }));
        http.match(porUrl(urlPlanes)).forEach((r) => r.flush(falla, { status: 500, statusText: 'Error' }));
        http.match(porUrl(urlAsignaturas)).forEach((r) => r.flush(falla, { status: 500, statusText: 'Error' }));
        fixture.detectChanges();
        expect(toastSpy.error).toHaveBeenCalledTimes(5);
        expect(fixture.nativeElement.textContent).toContain('Cargando plan de estudio');
    });

    it('en modo crear el formulario emite guardar y cancelar hacia la pagina', () => {
        montar({ planId: 'PLAN-1' });
        responderCatalogos();
        const formulario = fixture.debugElement.query((d) => d.componentInstance instanceof SubjectFormComponent && d.name === 'app-subject-form').componentInstance as SubjectFormComponent;
        formulario.save.emit({ datos: { codigo: 'SIS-1', nombre: 'Algoritmos', creditos: 3, semestre: 1 } });
        const post = http.expectOne(urlAsignaturas);
        expect(post.request.method).toBe('POST');
        post.flush({ exitoso: true, datos: { id: 'a-1' } });
        expect(toastSpy.success).toHaveBeenCalled();
        formulario.cancelar.emit();
        expect(routerSpy.navigate).toHaveBeenLastCalledWith(['/app/coordinador/planes-estudio', 'PLAN-1', 'malla']);
    });

    it('en modo editar espera la asignatura y, si el PUT falla, muestra el error sin salir de la pagina', () => {
        montar({ planId: 'PLAN-1', asignaturaId: 'a-1' });
        http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([plan])));
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Cargando asignatura del plan');
        component.guardarAsignatura({ datos: { nombre: 'Nuevo nombre' } });
        const put = http.expectOne(`${urlAsignaturas}/a-1`);
        expect(put.request.method).toBe('PUT');
        put.flush({ message: 'Rechazada' }, { status: 409, statusText: 'Conflict' });
        expect(toastSpy.error).toHaveBeenCalled();
        expect(routerSpy.navigate).not.toHaveBeenCalled();
    });

    it('sin planId guardar no hace nada y volver lleva a la lista de planes', () => {
        montar({});
        component.guardarAsignatura({ datos: { nombre: 'X' } });
        http.expectNone((r) => r.method !== 'GET');
        component.volverAMalla();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
    });

    it('en modo editar, cuando llega la asignatura del plan se muestra el formulario con ella', () => {
        montar({ planId: 'PLAN-1', asignaturaId: 'a-1' });
        http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([plan])));
        http.match(porUrl(urlAsignaturas)).forEach((r) => r.flush(paginaApi([{
            idAsignatura: 'a-1', codigo: 'SIS-101', nombre: 'Algoritmos I', credito: 4, nombreArea: 'Software',
            nombreComponente: 'Específicas', idPlanEstudio: 'PLAN-1', idSemestrePlanEstudio: 's-1', codigoSemestre: 'S1',
            codigoCaracter: 'OBL', nombreCaracter: 'Obligatoria', compartida: false,
        }])));
        fixture.detectChanges();
        expect(component.selectedAsignatura()?.id).toBe('a-1');
        expect(fixture.debugElement.query((d) => d.componentInstance instanceof SubjectFormComponent && d.name === 'app-subject-form')).toBeTruthy();
    });
});
