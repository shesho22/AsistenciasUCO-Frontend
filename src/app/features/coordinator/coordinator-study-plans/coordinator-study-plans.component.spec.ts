import type { MockedObject } from "vitest";
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { CoordinatorStudyPlansComponent } from './coordinator-study-plans.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { PlanEstudioItem } from '../../../core/models/role-management.model';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';

describe('CoordinatorStudyPlansComponent', () => {
    let fixture: ComponentFixture<CoordinatorStudyPlansComponent>;
    let component: CoordinatorStudyPlansComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;
    let toastSpy: MockedObject<ToastService>;

    const mockPlanes: PlanEstudioItem[] = [
        {
            id: 'PLAN-SIS-2024',
            codigo: 'PLAN-SIS-2024',
            nombre: 'Plan Ingeniería de Sistemas 2024',
            anioVigencia: 2024,
            programa: 'Ingeniería de Sistemas',
            facultad: 'Facultad de Ingeniería',
            totalSemestres: 10,
            totalCreditos: 160,
            totalAsignaturas: 54,
            estado: 'VIGENTE',
            descripcion: 'Plan vigente por competencias',
        },
    ];

    const urlPlanes = `${environment.apiUrl}/coordinador/planes-estudio`;
    /** La lista de planes (sin el filtro `estaActivo` que usa el total de vigentes). */
    const listaPlanes = (req: HttpRequest<unknown>) => porUrl(urlPlanes)(req) && !req.params.has('estaActivo');
    const vigentesPlanes = (req: HttpRequest<unknown>) => porUrl(urlPlanes)(req) && req.params.get('estaActivo') === 'true';
    const vinculos = (req: HttpRequest<unknown>) => porUrl(`${environment.apiUrl}/coordinador/asignaturas`)(req);

    /** Responde las tres consultas de la carga: lista, total de vigentes y total de vínculos (los totales los da el servidor). */
    function responderCarga(planes: PlanEstudioItem[], totalLista: number, vigentes: number, vinculados: number): void {
        const lista = http.expectOne(listaPlanes);
        // PAG-SERVIDOR lote 4: la tabla pide solo su página (15), no todas las páginas de 100.
        expect(lista.request.params.get('pagina')).toBe('1');
        expect(lista.request.params.get('tamano')).toBe('15');
        lista.flush(paginaApi(planes, 1, 15, totalLista));
        http.expectOne(vigentesPlanes).flush(paginaApi([], 1, 1, vigentes));
        http.expectOne(vinculos).flush(paginaApi([], 1, 1, vinculados));
    }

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
            imports: [CoordinatorStudyPlansComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
            ],
        });

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoordinatorStudyPlansComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        http.match(`${environment.apiUrl}/coordinador/periodos-academicos`).forEach((req) => req.flush({ exitoso: true, datos: [] }));
        // Totales distintos de la longitud de la lista: la pantalla debe mostrar los del servidor
        responderCarga(mockPlanes, 7, 5, 120);
        fixture.detectChanges();
    });

    afterEach(() => {
        http.verify();
    });

    it('debe cargar el listado de planes de estudio y mostrar los totales del servidor', () => {
        expect(component).toBeTruthy();
        expect(component.listado.filas()).toHaveLength(1);
        expect(component.totalPlanes()).toBe(7);
        expect(component.totalVigentes()).toBe(5);
        expect(component.totalAsignaturasVinculadas()).toBe(120);
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('7 Planes');
    });

    it('navega a la ruta de creación de plan de estudio', () => {
        component.abrirCrearPlan();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio/nuevo']);
    });

    it('navega a la ruta de edición y malla de un plan de estudio', () => {
        component.abrirEditarPlan(mockPlanes[0]);
        expect(routerSpy.navigate).toHaveBeenCalledWith([
            '/app/coordinador/planes-estudio',
            'PLAN-SIS-2024',
            'editar',
        ]);

        component.verMallaCurricular(mockPlanes[0]);
        expect(routerSpy.navigate).toHaveBeenCalledWith([
            '/app/coordinador/planes-estudio',
            'PLAN-SIS-2024',
            'malla',
        ]);
    });

    it('navega a la vista independiente de períodos académicos', () => {
        component.irAPeriodos();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/programa/periodos']);
    });

    describe('H-57 activar o inactivar un plan pide confirmación', () => {
        const urlToggle = `${environment.apiUrl}/coordinador/planes-estudio/PLAN-SIS-2024/toggle-estado`;
        const dialogo = () => (fixture.nativeElement as HTMLElement).querySelector('[role="alertdialog"]');
        const botonDialogo = (texto: string) => Array.from(dialogo()!.querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;
        const resolverDiferidos = async () => {
            fixture.detectChanges();
            const deferBlocks = await fixture.getDeferBlocks();
            await Promise.all(deferBlocks.map((block) => block.render(DeferBlockState.Complete)));
            fixture.detectChanges();
        };

        it('inactivar abre el diálogo con el aviso de impacto y no llama al backend hasta confirmar', async () => {
            component.toggleEstadoPlan(mockPlanes[0]);
            await resolverDiferidos();

            http.expectNone(urlToggle);
            const texto = dialogo()?.textContent ?? '';
            expect(texto).toContain('Inactivar plan');
            expect(texto).toContain('Plan Ingeniería de Sistemas 2024');
            expect(texto).toContain('Dejará de contarse como plan vigente');

            botonDialogo('Inactivar plan').click();
            const patchReq = http.expectOne(urlToggle);
            expect(patchReq.request.method).toBe('PATCH');
            patchReq.flush({ exitoso: true, mensajeUsuario: 'Estado actualizado correctamente.' });

            responderCarga([{ ...mockPlanes[0], estado: 'INACTIVO' }], 7, 4, 120);

            expect(component.totalVigentes()).toBe(4);
            expect(toastSpy.success).toHaveBeenCalledWith('Estado actualizado correctamente.');
            expect(component.planACambiarEstado()).toBeNull();
        });

        it('activar un plan inactivo confirma sin estilo destructivo', async () => {
            component.toggleEstadoPlan({ ...mockPlanes[0], estado: 'INACTIVO' });
            await resolverDiferidos();

            expect(component.confirmacionEstado().inactivar).toBe(false);
            expect(dialogo()?.textContent).toContain('Activar plan');
            expect(dialogo()?.textContent).toContain('Volverá a contarse como plan vigente');
        });

        it('cancelar el diálogo no llama al backend', async () => {
            component.toggleEstadoPlan(mockPlanes[0]);
            await resolverDiferidos();

            botonDialogo('Cancelar').click();
            http.expectNone(urlToggle);
            expect(component.planACambiarEstado()).toBeNull();
        });

        it('confirmar sin plan pendiente no llama al backend', () => {
            component.confirmarCambioEstadoPlan();
            http.expectNone(urlToggle);
        });

        it('muestra error toast si alternar el estado del plan falla', async () => {
            component.toggleEstadoPlan(mockPlanes[0]);
            await resolverDiferidos();
            botonDialogo('Inactivar plan').click();

            http.expectOne(urlToggle).flush({ error: 'Error del servidor' }, { status: 500, statusText: 'Server Error' });

            expect(toastSpy.error).toHaveBeenCalled();
        });
    });

    it('muestra error toast si cargarPlanes falla', () => {
        component.cargarPlanes();
        const req = http.expectOne(listaPlanes);
        req.flush({ error: 'Fallo al cargar' }, { status: 500, statusText: 'Server Error' });
        http.expectOne(vigentesPlanes).flush(paginaApi([], 1, 1, 0));
        http.expectOne(vinculos).flush(paginaApi([], 1, 1, 0));

        expect(toastSpy.error).toHaveBeenCalled();
    });

    it('muestra error toast si fallan los totales de vigentes o de asignaturas vinculadas', () => {
        component.cargarPlanes();
        http.expectOne(listaPlanes).flush(paginaApi(mockPlanes));
        http.expectOne(vigentesPlanes).flush({ error: 'x' }, { status: 500, statusText: 'Server Error' });
        http.expectOne(vinculos).flush({ error: 'x' }, { status: 500, statusText: 'Server Error' });

        expect(toastSpy.error).toHaveBeenCalledTimes(2);
    });
});
