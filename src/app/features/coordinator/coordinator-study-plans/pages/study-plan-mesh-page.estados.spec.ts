import type { MockedObject } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { CoordinatorStudyPlanMeshPageComponent } from './study-plan-mesh-page.component';
import { StudyPlanMeshComponent } from '../components/study-plan-mesh.component';
import { AssociateSubjectDialogComponent } from '../components/associate-subject-dialog.component';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { environment } from '../../../../../environments/environment';
import { paginaApi, porUrl } from '../../../../core/testing/pagina-api';
import { PlanEstudioItem } from '../../../../core/models/role-management.model';

describe('CoordinatorStudyPlanMeshPageComponent salidas de la malla y estados', () => {
    let fixture: ComponentFixture<CoordinatorStudyPlanMeshPageComponent>;
    let component: CoordinatorStudyPlanMeshPageComponent;
    let http: HttpTestingController;
    let routerSpy: { navigate: ReturnType<typeof vi.fn> };
    let toastSpy: MockedObject<ToastService>;

    const plan: PlanEstudioItem = {
        id: 'PLAN-1', codigo: 'PLAN-1', nombre: 'Ingeniería', anioVigencia: 2024, programa: 'Ingeniería', facultad: 'FI',
        totalSemestres: 4, totalCreditos: 100, totalAsignaturas: 1, estado: 'VIGENTE', descripcion: 'Malla',
    };
    const vinculo = {
        idAsignatura: 'asig-1', codigo: 'SIS-101', nombre: 'Algoritmos I', credito: 4, nombreArea: 'Software',
        nombreComponente: 'Obligatoria', idPlanEstudio: 'PLAN-1', idSemestrePlanEstudio: 'sem-1', codigoSemestre: 'S1',
        codigoCaracter: 'OBL', nombreCaracter: 'Obligatoria', compartida: false,
    };
    const urlPlanes = `${environment.apiUrl}/coordinador/planes-estudio`;
    const urlMalla = `${urlPlanes}/PLAN-1/asignaturas`;

    function montar(planId: string, planes: PlanEstudioItem[], caracteresOk = true): void {
        routerSpy = { navigate: vi.fn().mockResolvedValue(true) };
        toastSpy = {
            success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn(),
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [CoordinatorStudyPlanMeshPageComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
                { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ planId }) } } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(CoordinatorStudyPlanMeshPageComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi(planes)));
        http.match(porUrl(`${urlPlanes}/${planId}/asignaturas`)).forEach((r) => r.flush(paginaApi([vinculo])));
        http.match(`${environment.apiUrl}/coordinador/caracteres-asignatura`).forEach((r) => {
            if (caracteresOk) r.flush({ exitoso: true, datos: [{ codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }] });
            else r.flush({ message: 'Sin catálogo' }, { status: 500, statusText: 'Error' });
        });
        fixture.detectChanges();
    }

    const malla = (): StudyPlanMeshComponent =>
        fixture.debugElement.query((d) => d.componentInstance instanceof StudyPlanMeshComponent && d.name === 'app-study-plan-mesh').componentInstance;

    function emitir(salida: string, valor?: unknown): void {
        (malla() as unknown as Record<string, { emit(v?: unknown): void }>)[salida].emit(valor);
        fixture.detectChanges();
    }

    async function resolverDefer(): Promise<void> {
        for (let i = 0; i < 2; i++) {
            const bloques = await fixture.getDeferBlocks();
            for (const b of bloques) await b.render(DeferBlockState.Complete);
            fixture.detectChanges();
        }
    }

    afterEach(() => {
        TestBed.resetTestingModule();
    });

    describe('con el plan cargado', () => {
        beforeEach(() => montar('PLAN-1', [plan]));

        it('cambiar filtros consulta de nuevo la malla con semestre, carácter y búsqueda', () => {
            emitir('filtrosChange', { busqueda: 'alg', semestre: 2, caracter: 'OBL' });
            const req = http.expectOne(porUrl(urlMalla));
            expect(req.request.params.get('busqueda')).toBe('alg');
            expect(req.request.params.get('semestre')).toBe('2');
            expect(req.request.params.get('caracter')).toBe('OBL');
            req.flush(paginaApi([vinculo]));
        });

        it('cambiar de página y de tamaño consulta al servidor y reintentar repite la consulta', () => {
            emitir('pageChange', 3);
            const p = http.expectOne(porUrl(urlMalla));
            expect(p.request.params.get('pagina')).toBe('3');
            p.flush(paginaApi([vinculo], 3, 15, 40));
            emitir('pageSizeChange', 30);
            const t = http.expectOne(porUrl(urlMalla));
            expect(t.request.params.get('tamano')).toBe('30');
            t.flush({ message: 'Fallo' }, { status: 500, statusText: 'Error' });
            emitir('reintentar');
            http.expectOne(porUrl(urlMalla)).flush(paginaApi([vinculo]));
            expect(component.listado.filas()).toHaveLength(1);
        });

        it('volver, crear y editar asignatura navegan con el plan', () => {
            emitir('back');
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
            emitir('createSubject');
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio', 'PLAN-1', 'asignaturas', 'nueva']);
            emitir('editSubject', { id: 'asig-1' });
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio', 'PLAN-1', 'asignaturas', 'asig-1', 'editar']);
        });

        it('agregar y quitar semestre piden al servidor y actualizan el total del plan', () => {
            emitir('addSemester');
            const alta = http.expectOne(`${urlPlanes}/PLAN-1/semestres`);
            expect(alta.request.method).toBe('POST');
            alta.flush({ exitoso: true, datos: null });
            expect(component.selectedPlan()?.totalSemestres).toBe(5);
            http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([{ ...plan, totalSemestres: 5 }])));
            emitir('removeSemester');
            const baja = http.expectOne((r) => r.method === 'DELETE' && r.url.startsWith(`${urlPlanes}/PLAN-1/semestres`));
            baja.flush({ exitoso: true, datos: null });
            expect(component.selectedPlan()?.totalSemestres).toBe(4);
            http.match(porUrl(urlPlanes)).forEach((r) => r.flush(paginaApi([plan])));
        });

        it('asociar abre el dialogo diferido y sus salidas lo cierran o recargan la malla', async () => {
            emitir('associateSubject');
            expect(component.dialogoAsociarAbierto()).toBe(true);
            await resolverDefer();
            http.match(() => true).forEach((r) => r.flush(r.request.url.includes('caracteres') ? { exitoso: true, datos: [] } : paginaApi([])));
            const dialogo = fixture.debugElement.query((d) => d.componentInstance instanceof AssociateSubjectDialogComponent && d.name === 'app-associate-subject-dialog');
            const instancia = dialogo.componentInstance as AssociateSubjectDialogComponent;
            instancia.cerrado.emit();
            expect(component.dialogoAsociarAbierto()).toBe(false);
            component.dialogoAsociarAbierto.set(true);
            fixture.detectChanges();
            await resolverDefer();
            instancia.asociada.emit();
            expect(toastSpy.success).toHaveBeenCalledWith('Asignatura asociada al plan.');
            expect(component.dialogoAsociarAbierto()).toBe(false);
            http.match(() => true).forEach((r) => r.flush(paginaApi([])));
        });

        it('el aviso por el limite de semestres se puede descartar con su boton', () => {
            component.planes.set([{ ...plan, totalSemestres: 10 }]);
            emitir('addSemester');
            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('[role="alert"]')?.textContent).toContain('máximo de 10 semestres');
            (el.querySelector('[role="alert"] button') as HTMLButtonElement).click();
            fixture.detectChanges();
            expect(el.querySelector('[role="alert"]')).toBeNull();
        });
    });

    describe('sin plan disponible', () => {
        it('un plan ajeno muestra el motivo y su boton vuelve a la lista', () => {
            montar('PLAN-1', []);
            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('[data-testid="plan-no-disponible"]')?.textContent).toContain('No se encontró el plan');
            (el.querySelector('button') as HTMLButtonElement).click();
            expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio']);
        });

        it('si el catalogo de caracteres falla se avisa con el mensaje del backend', () => {
            montar('PLAN-1', [plan], false);
            expect(toastSpy.error).toHaveBeenCalledWith('Sin catálogo');
        });
    });
});
