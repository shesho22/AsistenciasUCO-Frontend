import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StudyPlanMeshComponent, FiltrosMalla } from './study-plan-mesh.component';
import { AsignaturaPlanItem, PlanEstudioItem } from '../../../../core/models/role-management.model';

describe('StudyPlanMeshComponent (acciones y filtros desde el DOM)', () => {
  let fixture: ComponentFixture<StudyPlanMeshComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  const plan: PlanEstudioItem = {
    id: 'plan-1', codigo: 'INP-2024', nombre: 'Plan 2024', anioVigencia: 2024, programa: 'Sistemas', facultad: '',
    totalCreditos: 160, totalSemestres: 4, totalAsignaturas: null, estado: 'VIGENTE', descripcion: '',
  };
  const asignatura = (id: string, extra: Partial<AsignaturaPlanItem> = {}): AsignaturaPlanItem => ({
    id, planEstudioId: 'plan-1', codigo: id, nombre: `Asignatura ${id}`, creditos: 3, semestre: 2, area: 'Software',
    componente: 'ESP', horasSemanales: 0, ...extra,
  });

  function montar(asignaturas: AsignaturaPlanItem[], inputs: Record<string, unknown> = {}): void {
    TestBed.configureTestingModule({ imports: [StudyPlanMeshComponent] });
    fixture = TestBed.createComponent(StudyPlanMeshComponent);
    fixture.componentRef.setInput('plan', plan);
    fixture.componentRef.setInput('asignaturas', asignaturas);
    fixture.componentRef.setInput('totalAsignaturas', 40);
    for (const [k, v] of Object.entries(inputs)) fixture.componentRef.setInput(k, v);
    fixture.detectChanges();
  }
  const botonTexto = (t: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(t)) as HTMLButtonElement;

  it('los botones de cabecera emiten volver, agregar y quitar semestre, asociar y crear asignatura', () => {
    montar([asignatura('A1')]);
    const c = fixture.componentInstance;
    const eventos: string[] = [];
    c.back.subscribe(() => eventos.push('back'));
    c.addSemester.subscribe(() => eventos.push('add'));
    c.removeSemester.subscribe(() => eventos.push('remove'));
    c.associateSubject.subscribe(() => eventos.push('asociar'));
    c.createSubject.subscribe(() => eventos.push('crear'));

    botonTexto('Volver a Planes de Estudio').click();
    botonTexto('+ Semestre').click();
    botonTexto('- Semestre Vacío').click();
    botonTexto('Asociar asignatura existente').click();
    botonTexto('Nueva asignatura').click();
    expect(eventos).toEqual(['back', 'add', 'remove', 'asociar', 'crear']);
  });

  it('las acciones de cada fila emiten editar, cambiar estado y quitar con la asignatura', () => {
    const a = asignatura('A1', { compartida: true, estaActivaAsignatura: false, nombreCaracter: 'Obligatoria', codigoCaracter: 'OBL' });
    montar([a]);
    const c = fixture.componentInstance;
    const editar = vi.fn(), estado = vi.fn(), quitar = vi.fn();
    c.editSubject.subscribe(editar);
    c.toggleEstadoSubject.subscribe(estado);
    c.removeSubject.subscribe(quitar);

    expect(el().textContent).toContain('Compartida');
    expect(el().textContent).toContain('Inactiva');
    (el().querySelector('button[aria-label="Modificar la asignatura Asignatura A1"]') as HTMLButtonElement).click();
    (el().querySelector('button[aria-label="Activar la asignatura Asignatura A1"]') as HTMLButtonElement).click();
    (el().querySelector('button[aria-label="Quitar del plan"]') as HTMLButtonElement).click();
    expect(editar).toHaveBeenCalledWith(a);
    expect(estado).toHaveBeenCalledWith(a);
    expect(quitar).toHaveBeenCalledWith(a);
  });

  it('con el estado bloqueado la acción de estado queda deshabilitada y marca aria-busy la asignatura en curso', () => {
    montar([asignatura('A1'), asignatura('A2')], { estadoBloqueado: true, idEstadoEnCurso: 'A2' });
    const botones = el().querySelectorAll<HTMLButtonElement>('button[data-accion="estado-asignatura"]');
    expect(Array.from(botones).every((b) => b.disabled)).toBe(true);
    expect(botones[0].getAttribute('aria-busy')).toBeNull();
    expect(botones[1].getAttribute('aria-busy')).toBe('true');
  });

  it('los controles de búsqueda, semestre y carácter emiten los filtros al contenedor', async () => {
    vi.useFakeTimers();
    try {
      montar([asignatura('A1')], { caracteres: [{ codigo: 'OPT', nombre: 'Optativa', orden: 2 }, { codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }] });
      const emitidos: FiltrosMalla[] = [];
      fixture.componentInstance.filtrosChange.subscribe((f) => emitidos.push(f));
      await fixture.whenStable();

      const semestre = el().querySelector('select[aria-label="Filtrar el plan de estudio por semestre"]') as HTMLSelectElement;
      semestre.value = '3';
      semestre.dispatchEvent(new Event('change'));
      const caracter = el().querySelector('select[aria-label="Filtrar el plan de estudio por carácter"]') as HTMLSelectElement;
      expect(Array.from(caracter.options).map((o) => o.value)).toEqual(['', 'OBL', 'OPT']);
      caracter.value = 'OPT';
      caracter.dispatchEvent(new Event('change'));
      const buscar = el().querySelector('input[aria-label="Buscar asignatura en el plan de estudio"]') as HTMLInputElement;
      buscar.value = ' redes ';
      buscar.dispatchEvent(new Event('input'));
      await vi.advanceTimersByTimeAsync(400);

      expect(emitidos).toEqual([
        { busqueda: '', semestre: 3, caracter: '' },
        { busqueda: '', semestre: 3, caracter: 'OPT' },
        { busqueda: 'redes', semestre: 3, caracter: 'OPT' },
      ]);
    } finally {
      vi.useRealTimers();
    }
  });
});
