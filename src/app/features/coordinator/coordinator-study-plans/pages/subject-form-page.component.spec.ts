import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { CoordinatorSubjectFormPageComponent } from './subject-form-page.component';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { environment } from '../../../../../environments/environment';
import { paginaApi, porUrl } from '../../../../core/testing/pagina-api';
import { PlanEstudioItem } from '../../../../core/models/role-management.model';

describe('CoordinatorSubjectFormPageComponent', () => {
    let fixture: ComponentFixture<CoordinatorSubjectFormPageComponent>;
    let component: CoordinatorSubjectFormPageComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;
    let toastSpy: MockedObject<ToastService>;

    const mockPlan: PlanEstudioItem = {
        id: 'PLAN-SIS-2024',
        codigo: 'PLAN-SIS-2024',
        nombre: 'Ingeniería de Sistemas',
        anioVigencia: 2024,
        programa: 'Ingeniería de Sistemas',
        facultad: 'Facultad de Ingeniería',
        totalSemestres: 10,
        totalCreditos: 160,
        totalAsignaturas: 1,
        estado: 'VIGENTE',
        descripcion: 'Malla curricular',
    };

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
            imports: [CoordinatorSubjectFormPageComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({ planId: 'PLAN-SIS-2024' }) } },
                },
            ],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoordinatorSubjectFormPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        http.match(porUrl(`${environment.apiUrl}/coordinador/planes-estudio`)).forEach((req) => req.flush(paginaApi([mockPlan])));
        http.match(`${environment.apiUrl}/coordinador/periodos-academicos`).forEach((req) => req.flush({ exitoso: true, datos: [] }));
        http
            .match(porUrl(`${environment.apiUrl}/coordinador/planes-estudio/PLAN-SIS-2024/asignaturas`))
            .forEach((req) => req.flush(paginaApi([])));
        http.match(`${environment.apiUrl}/coordinador/caracteres-asignatura`).forEach((req) => req.flush({ exitoso: true, datos: [{ codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }, { codigo: 'OPT', nombre: 'Optativa', orden: 2 }] }));
        http.match(`${environment.apiUrl}/coordinador/componentes-formacion`).forEach((req) => req.flush({ exitoso: true, datos: [{ idComponente: 'CMP-ESP', codigo: 'ESP', nombre: 'Específicas', totalAsignaturas: 0 }] }));
        http.match(`${environment.apiUrl}/admin/areas`).forEach((req) => req.flush({ exitoso: true, datos: [{ id: 'AR-1', codigo: 'ISW', nombre: 'Ingeniería de Software', activa: true }] }));
        fixture.detectChanges();
    });

    afterEach(() => {
        http.verify();
    });

    it('HU147/P5: carga componentes y áreas reales para el formulario', () => {
        expect(component.componentes().map((c) => c.codigo)).toEqual(['ESP']);
        expect(component.areas().map((a) => a.codigo)).toEqual(['ISW']);
    });

    it('P5: envía al backend semestreNumero, nombreArea y nombreComponente', () => {
        component.guardarAsignatura({
            datos: {
                codigo: 'SIS-301', nombre: 'Bases de Datos', creditos: 3, semestre: 4,
                area: 'Ingeniería de Software', componente: 'Específicas', codigoCaracter: 'OPT',
            },
        });

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio/PLAN-SIS-2024/asignaturas`);
        expect(req.request.body).toEqual({
            codigo: 'SIS-301', nombre: 'Bases de Datos', creditos: 3, semestreNumero: 4,
            nombreArea: 'Ingeniería de Software', nombreComponente: 'Específicas', codigoCaracter: 'OPT',
        });
        req.flush({ exitoso: true, datos: { id: 'asig-3' } });
    });

    it('guarda una nueva asignatura y regresa a la malla curricular del plan', () => {
        expect(component.modo()).toBe('CREAR');

        component.guardarAsignatura({
            datos: {
                codigo: 'SIS-201',
                nombre: 'Estructuras de Datos',
                creditos: 4,
                semestre: 2,
            },
        });

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio/PLAN-SIS-2024/asignaturas`);
        expect(req.request.method).toBe('POST');
        req.flush({
            exitoso: true,
            mensajeUsuario: 'Asignatura registrada.',
            datos: { id: 'asig-2', codigo: 'SIS-201', nombre: 'Estructuras de Datos' },
        });

        expect(toastSpy.success).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith([
            '/app/coordinador/planes-estudio',
            'PLAN-SIS-2024',
            'malla',
        ]);
    });

    it('vuelve a la malla al llamar volverAMalla()', () => {
        component.volverAMalla();
        expect(routerSpy.navigate).toHaveBeenCalledWith([
            '/app/coordinador/planes-estudio',
            'PLAN-SIS-2024',
            'malla',
        ]);
    });

    it('actualiza una asignatura existente en modo EDITAR', () => {
        fixture.componentRef.setInput('asignaturaId', 'asig-existente');
        fixture.detectChanges();
        expect(component.modo()).toBe('EDITAR');

        component.guardarAsignatura({
            id: 'asig-existente',
            datos: {
                nombre: 'Estructuras II',
            },
        });

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio/PLAN-SIS-2024/asignaturas/asig-existente`);
        expect(req.request.method).toBe('PUT');
        req.flush({
            exitoso: true,
            mensajeUsuario: 'Asignatura actualizada.',
            datos: { id: 'asig-existente', nombre: 'Estructuras II' },
        });

        expect(toastSpy.success).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith([
            '/app/coordinador/planes-estudio',
            'PLAN-SIS-2024',
            'malla',
        ]);
    });

    it('muestra toast error si la creación de asignatura falla', () => {
        component.guardarAsignatura({
            datos: { codigo: 'FAIL' },
        });

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio/PLAN-SIS-2024/asignaturas`);
        req.flush({ error: 'Error' }, { status: 400, statusText: 'Bad Request' });

        expect(toastSpy.error).toHaveBeenCalled();
    });
});
