import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CoordinatorSubjectsComponent } from './coordinator-subjects.component';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { CourseService } from '../../../core/services/course.service';
import { CoordinatorIndicatorsService } from '../../../core/services/coordinator-indicators.service';
import { CoordinatorProgramService } from '../../../core/services/coordinator-program.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { TablaDatosComponent } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { ErrorCargaComponent } from '../../../shared/components/error-carga/error-carga.component';

const pagina = <T,>(elementos: T[], total = elementos.length) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / 15)),
}) as never;

const curso = { id: 'crs-1', code: 'IS-401', name: 'Arquitectura', section: 'G1', schedule: 'Mar 10:00', room: 'A', enrolledStudentsCount: 3, cupoMaximo: 35, docenteName: 'x', colorCategory: 'emerald' };
const asig = { id: 'a1', planEstudioId: 'plan-1', codigo: 'IS-1', nombre: 'Arq', semestre: 7, creditos: 4, horasSemanales: 4, area: 'S', componente: 'Obligatoria', codigoCaracter: 'OBL', nombreCaracter: 'Obligatoria', compartida: true, nombrePrograma: 'Sistemas', inpPlanEstudio: '2024' };
const inscrito = { id: 'm1', idEstudiante: 'e1', documento: '1', nombreCompleto: 'Valentina Ríos', correo: 'v@uco.edu.co', codigoEstado: 'A', nombreEstado: 'activo' };

describe('CoordinatorSubjectsComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<CoordinatorSubjectsComponent>;
    let component: CoordinatorSubjectsComponent;
    let cursos: ReturnType<typeof vi.fn>;
    let asignaturas: ReturnType<typeof vi.fn>;
    let inscritos: ReturnType<typeof vi.fn>;
    const el = () => fixture.nativeElement as HTMLElement;

    beforeEach(async () => {
        cursos = vi.fn().mockReturnValue(of(pagina([curso], 40)));
        asignaturas = vi.fn().mockReturnValue(of(pagina([asig], 40)));
        inscritos = vi.fn().mockReturnValue(of(pagina([inscrito], 40)));
        await TestBed.configureTestingModule({
            imports: [CoordinatorSubjectsComponent],
            providers: [
                provideRouter([]),
                {
                    provide: CoordinatorManagementService,
                    useValue: {
                        getPlanesEstudio: vi.fn().mockReturnValue(of({ exitoso: true, datos: [], total: 2 })),
                        getAsignaturasPrograma: asignaturas,
                        getCaracteresAsignatura: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }] })),
                        getInscritosGrupoPagina: inscritos,
                        getPeriodosAcademicos: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ id: 'per-1', nombre: 'Período 2026-2', estado: 'ACTIVO' }, { id: 'per-0', nombre: 'Período 2026-1', estado: 'CERRADO' }] })),
                    },
                },
                { provide: CourseService, useValue: { getCoordinatorCoursesPage: cursos } },
                { provide: CoordinatorIndicatorsService, useValue: { consultarKpis: vi.fn().mockReturnValue(of({ exitoso: true, datos: { matriculadosActivos: 5, cupoTotal: 10, tasaAforo: 50, gruposActivos: 1 } })) } },
                { provide: CoordinatorProgramService, useValue: { cargar: vi.fn().mockReturnValue(of([])) } },
                { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
            ],
        }).compileComponents();
        fixture = TestBed.createComponent(CoordinatorSubjectsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('la búsqueda, el período y el carácter reconsultan en el servidor con el filtro elegido', () => {
        vi.useFakeTimers();
        try {
            const input = el().querySelector<HTMLInputElement>('input[aria-label="Buscar asignatura por código o nombre"]')!;
            cursos.mockClear();
            input.value = 'arq';
            input.dispatchEvent(new Event('input'));
            vi.advanceTimersByTime(300);
            expect(cursos).toHaveBeenLastCalledWith(expect.objectContaining({ busqueda: 'arq' }));

            const periodo = el().querySelector<HTMLSelectElement>('[data-testid="selector-periodo-materias"]')!;
            periodo.value = 'per-0';
            periodo.dispatchEvent(new Event('change'));
            expect(cursos).toHaveBeenLastCalledWith(expect.objectContaining({ idPeriodo: 'per-0' }));

            const caracter = el().querySelector<HTMLSelectElement>('select[aria-label="Filtrar asignaturas por tipo"]')!;
            caracter.value = 'OBL';
            caracter.dispatchEvent(new Event('change'));
            expect(cursos).toHaveBeenLastCalledWith(expect.objectContaining({ codigoCaracter: 'OBL' }));
            expect(asignaturas).toHaveBeenLastCalledWith(expect.objectContaining({ caracter: 'OBL' }));
        } finally {
            vi.useRealTimers();
        }
    });

    it('la tabla de grupos pagina en el servidor y un error muestra el bloque con Reintentar', () => {
        const tabla = fixture.debugElement.query(By.directive(TablaDatosComponent));
        tabla.triggerEventHandler('paginaChange', 2);
        expect(cursos).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
        fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('tamanoPaginaChange', 30);
        expect(cursos).toHaveBeenLastCalledWith(expect.objectContaining({ tamano: 30, pagina: 1 }));

        cursos.mockReturnValue(throwError(() => new Error('falla')));
        component.listado.buscar();
        fixture.detectChanges();
        const err = fixture.debugElement.query(By.directive(ErrorCargaComponent));
        expect(err).toBeTruthy();
        cursos.mockReturnValue(of(pagina([curso], 1)));
        err.triggerEventHandler('reintentar', undefined);
        fixture.detectChanges();
        expect(component.errorCarga()).toBeNull();
    });

    it('el catálogo curricular pagina en el servidor, enlaza la malla del plan y muestra el error con Reintentar', () => {
        el().querySelector<HTMLButtonElement>('[data-testid="subpestana-catalogo"]')!.click();
        fixture.detectChanges();
        const tabla = fixture.debugElement.query(By.directive(TablaDatosComponent));
        tabla.triggerEventHandler('paginaChange', 3);
        expect(asignaturas).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 3 }));
        fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('tamanoPaginaChange', 50);
        expect(asignaturas).toHaveBeenLastCalledWith(expect.objectContaining({ tamano: 50, pagina: 1 }));

        asignaturas.mockReturnValue(throwError(() => new Error('falla')));
        component.listadoAsignaturas.buscar();
        fixture.detectChanges();
        const err = fixture.debugElement.query(By.directive(ErrorCargaComponent));
        expect(err).toBeTruthy();
        asignaturas.mockReturnValue(of(pagina([asig], 1)));
        err.triggerEventHandler('reintentar', undefined);
        fixture.detectChanges();
        expect(component.errorCarga()).toBeNull();
    });

    it('la nómina del grupo se abre en el modal, pagina y cambia de tamaño, y se cierra', async () => {
        const boton = fixture.debugElement.query(By.css('[data-testid="ver-inscritos"]'));
        boton.triggerEventHandler('clicked', new MouseEvent('click'));
        fixture.detectChanges();
        for (let i = 0; i < 3; i++) {
            for (const b of await fixture.getDeferBlocks()) {
                await b.render(DeferBlockState.Complete);
            }
            fixture.detectChanges();
        }
        expect(inscritos).toHaveBeenCalledWith('crs-1', expect.objectContaining({ pagina: 1 }));
        expect(document.body.textContent).toContain('Valentina Ríos');

        const tablas = fixture.debugElement.queryAll(By.directive(TablaDatosComponent));
        const nomina = tablas[tablas.length - 1];
        nomina.triggerEventHandler('paginaChange', 2);
        expect(inscritos).toHaveBeenLastCalledWith('crs-1', expect.objectContaining({ pagina: 2 }));
        nomina.triggerEventHandler('tamanoPaginaChange', 30);
        expect(inscritos).toHaveBeenLastCalledWith('crs-1', expect.objectContaining({ tamano: 30 }));

        component.cerrarInscritos();
        expect(component.selectedCourse()).toBeNull();
    });
});
