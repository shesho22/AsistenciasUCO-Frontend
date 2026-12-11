import type { MockedObject } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { CoordinatorGroupsComponent } from './coordinator-groups.component';
import { CourseService } from '../../../core/services/course.service';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { Course } from '../../../core/models/course.model';

describe('CoordinatorGroupsComponent (listado y formulario desde el DOM)', () => {
  let fixture: ComponentFixture<CoordinatorGroupsComponent>;
  let component: CoordinatorGroupsComponent;
  let courses: MockedObject<CourseService>;
  let toast: MockedObject<ToastService>;
  const el = () => fixture.nativeElement as HTMLElement;

  const grupo: Course = {
    id: 'g1', code: '1', name: 'Arquitectura', section: 'Grupo 1', schedule: 'Lunes 08:00-10:00',
    franjas: [{ dia: 'LU', nombreDia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' }], asignaturaId: 'asig-1',
    docenteId: 'doc-1', enrolledStudentsCount: 10, cupoMaximo: 35, colorCategory: 'emerald', esResponsable: true,
  };
  const pagina = (elementos: Course[], total = elementos.length) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / 15)),
  });

  async function resolverDefers(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      for (const b of await fixture.getDeferBlocks()) await b.render(DeferBlockState.Complete);
    }
    fixture.detectChanges();
    await fixture.whenStable();
  }
  function poner(selector: string, valor: string, evento = 'input'): void {
    const c = el().querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    c.value = valor;
    c.dispatchEvent(new Event(evento));
  }
  const botonTexto = (t: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(t)) as HTMLButtonElement;

  beforeEach(async () => {
    courses = {
      getCoordinatorCoursesPage: vi.fn().mockReturnValue(of(pagina([grupo], 40))),
      crearGrupo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Grupo creado' })),
      actualizarGrupo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Grupo actualizado' })),
      previsualizarHorarioGrupo: vi.fn().mockReturnValue(of({ exitoso: false, mensajeUsuario: 'Sin calendario' })),
    } as unknown as MockedObject<CourseService>;
    const coordinator = {
      getPlanesEstudio: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ id: 'plan-1' }] })),
      getAsignaturasPorPlan: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ id: 'asig-1', codigo: 'IS-1', nombre: 'Arquitectura', horasSemanales: 4 }] })),
      getDocentesPrograma: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ idDocente: 'doc-1', nombreCompleto: 'Ana Pérez' }] })),
      getPeriodosAcademicos: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ id: 'per-1', nombre: '2026-2', estado: 'ACTIVO' }] })),
    } as unknown as MockedObject<CoordinatorManagementService>;
    toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
    await TestBed.configureTestingModule({
      imports: [CoordinatorGroupsComponent],
      providers: [
        { provide: CourseService, useValue: courses },
        { provide: CoordinatorManagementService, useValue: coordinator },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(CoordinatorGroupsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('el buscador (con retardo) y el selector de período recargan el listado con el filtro', async () => {
    vi.useFakeTimers();
    try {
      courses.getCoordinatorCoursesPage.mockClear();
      poner('[data-testid="buscar-grupo"]', 'arqui');
      await vi.advanceTimersByTimeAsync(400);
      expect(courses.getCoordinatorCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ busqueda: 'arqui', pagina: 1 }));

      poner('[data-testid="selector-periodo"]', 'per-1', 'change');
      expect(courses.getCoordinatorCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ idPeriodo: 'per-1' }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('la paginación del pie pide la página siguiente y el nuevo tamaño', () => {
    courses.getCoordinatorCoursesPage.mockClear();
    (el().querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    expect(courses.getCoordinatorCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
    fixture.detectChanges();
    const tamano = el().querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement;
    const otro = Array.from(tamano.options).find((o) => o.value !== tamano.value)!;
    tamano.value = otro.value;
    tamano.dispatchEvent(new Event('change'));
    expect(courses.getCoordinatorCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ tamano: Number(otro.value), pagina: 1 }));
  });

  it('Nuevo grupo: llenar el formulario, agregar franja, calcular sesiones, guardar y volver al listado', async () => {
    (el().querySelector('[data-testid="nuevo-grupo"]') as HTMLButtonElement).click();
    await resolverDefers();

    poner('select[name="idAsignatura"]', 'asig-1', 'change');
    poner('input[name="codigo"]', '3');
    poner('input[name="nombre"]', 'Grupo Tres');
    poner('select[name="idDocente"]', 'doc-1', 'change');
    (el().querySelector('[data-testid="agregar-franja"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    const dia = el().querySelectorAll<HTMLSelectElement>('app-franjas-editor select')[1];
    dia.value = 'MI';
    dia.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.form.franjas).toHaveLength(2);
    expect(component.form.franjas[1].dia).toBe('MI');
    expect(el().querySelector('[data-testid="horas-materia"]')?.textContent).toContain('4 h por semana');

    (el().querySelector('[data-testid="calcular-sesiones"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(courses.previsualizarHorarioGrupo).toHaveBeenCalledTimes(1);
    expect(el().querySelector('[data-testid="error-previsualizacion"]')?.textContent).toContain('Sin calendario');

    (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(courses.crearGrupo).toHaveBeenCalledWith(expect.objectContaining({ codigo: 3, nombre: 'Grupo Tres', idDocente: 'doc-1', idAsignatura: 'asig-1', idPeriodoAcademico: 'per-1' }));
    expect(toast.success).toHaveBeenCalledWith('Grupo creado');
    fixture.detectChanges();
    expect(component.vista()).toBe('LISTA');
  });

  it('Editar abre el formulario con el cupo y Guardar lo envía; Cancelar regresa al listado', async () => {
    botonTexto('Editar').click();
    await resolverDefers();
    expect(component.modo()).toBe('EDITAR');
    poner('input[name="cupoMaximo"]', '40');
    (el().querySelector('form') as HTMLFormElement).dispatchEvent(new Event('submit'));
    expect(courses.actualizarGrupo).toHaveBeenCalledWith('g1', expect.objectContaining({ cupoMaximo: 40, idDocente: 'doc-1' }));
    fixture.detectChanges();

    botonTexto('Editar').click();
    await resolverDefers();
    botonTexto('Cancelar').click();
    fixture.detectChanges();
    expect(component.vista()).toBe('LISTA');
  });
});
