import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { CoordinatorStudyPlanFormPageComponent } from './study-plan-form-page.component';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { environment } from '../../../../../environments/environment';
import { paginaApi, porUrl } from '../../../../core/testing/pagina-api';

describe('CoordinatorStudyPlanFormPageComponent', () => {
    let fixture: ComponentFixture<CoordinatorStudyPlanFormPageComponent>;
    let component: CoordinatorStudyPlanFormPageComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;
    let toastSpy: MockedObject<ToastService>;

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
            imports: [CoordinatorStudyPlanFormPageComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({}) } },
                },
            ],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoordinatorStudyPlanFormPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        http.match(porUrl(`${environment.apiUrl}/coordinador/planes-estudio`)).forEach((req) => req.flush(paginaApi([])));
        http.match(`${environment.apiUrl}/coordinador/periodos-academicos`).forEach((req) => req.flush({ exitoso: true, datos: [] }));
    });

    afterEach(() => {
        http.verify();
    });

    // Contrato real (GuardarPlanEstudioRequest): cuerpo { inp } y respuesta ApiDataResponse<Void> (datos null).
    it('HU079: inicia en modo CREAR y registra el plan enviando solo el INP', () => {
        expect(component.modo()).toBe('CREAR');

        component.guardarPlan(2027);

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ inp: 2027 });
        req.flush({ exitoso: true, mensajeUsuario: 'Plan creado.', datos: null });

        expect(toastSpy.success).toHaveBeenCalledWith('Plan creado.');
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
    });

    it('vuelve a la lista de planes al llamar volver()', () => {
        component.volver();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
    });

    it('guarda en modo EDITAR cuando effectivePlanId está presente', () => {
        fixture.componentRef.setInput('planId', 'plan-existente');
        fixture.detectChanges();
        expect(component.modo()).toBe('EDITAR');

        component.guardarPlan(2028);

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio/plan-existente`);
        expect(req.request.method).toBe('PUT');
        expect(req.request.body).toEqual({ inp: 2028 });
        req.flush({ exitoso: true, mensajeUsuario: 'Plan actualizado.', datos: null });

        expect(toastSpy.success).toHaveBeenCalled();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
    });

    it('muestra toast error cuando la creación o actualización de plan falla', () => {
        component.guardarPlan(2030);

        const req = http.expectOne(`${environment.apiUrl}/coordinador/planes-estudio`);
        req.flush({ error: 'Fallo' }, { status: 500, statusText: 'Internal Error' });

        expect(toastSpy.error).toHaveBeenCalled();
    });

    describe('H-58 plan que no es del programa del coordinador', () => {
        const urlPlanes = `${environment.apiUrl}/coordinador/planes-estudio`;
        const crearEnEdicion = () => {
            const nuevo = TestBed.createComponent(CoordinatorStudyPlanFormPageComponent);
            nuevo.componentRef.setInput('planId', 'plan-de-otro-programa');
            nuevo.detectChanges();
            return nuevo;
        };

        it('mientras la lista carga muestra Cargando', () => {
            const nuevo = crearEnEdicion();
            expect((nuevo.nativeElement as HTMLElement).textContent).toContain('Cargando información del plan');
            http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([])));
        });

        it('si el plan no está en su lista muestra que no se encontró y permite volver', () => {
            const nuevo = crearEnEdicion();
            http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([])));
            nuevo.detectChanges();

            const el = nuevo.nativeElement as HTMLElement;
            expect(el.querySelector('[data-testid="plan-no-disponible"]')?.textContent).toContain('No se encontró el plan de estudio');
            expect(el.textContent).not.toContain('Cargando información del plan');
            Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Volver'))!.click();
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
        });

        it('si la lista falla muestra el mensaje del backend', () => {
            const nuevo = crearEnEdicion();
            http.match(porUrl(urlPlanes)).forEach((r) => r.flush({ mensajeUsuario: 'Sin acceso a este plan.' }, { status: 403, statusText: 'Forbidden' }));
            nuevo.detectChanges();

            expect((nuevo.nativeElement as HTMLElement).querySelector('[data-testid="plan-no-disponible"]')?.textContent).toContain('Sin acceso a este plan.');
            expect(toastSpy.error).toHaveBeenCalledWith('Sin acceso a este plan.');
        });
    });
});
