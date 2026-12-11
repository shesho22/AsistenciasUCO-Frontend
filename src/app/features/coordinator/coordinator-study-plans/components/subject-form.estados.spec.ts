import { ComponentFixture, TestBed } from '@angular/core/testing';
import { SubjectFormComponent } from './subject-form.component';
import { AreaConocimientoItem, AsignaturaPlanItem, CaracterAsignatura, PlanEstudioItem } from '../../../../core/models/role-management.model';
import { ComponenteFormacionItem } from '../../../../core/models/consultas-transversales.model';

describe('SubjectFormComponent (captura por el DOM)', () => {
  let fixture: ComponentFixture<SubjectFormComponent>;
  const el = () => fixture.nativeElement as HTMLElement;

  const plan: PlanEstudioItem = {
    id: 'PLAN-1', codigo: 'PLAN-1', nombre: 'Sistemas', anioVigencia: 2024, programa: 'Sistemas', facultad: 'Ingeniería',
    totalSemestres: 3, totalCreditos: 0, totalAsignaturas: 0, estado: 'VIGENTE', descripcion: '',
  };
  const componentes: ComponenteFormacionItem[] = [{ idComponente: 'CMP-ESP', codigo: 'ESP', nombre: 'Específicas', totalAsignaturas: 0 }];
  const areas: AreaConocimientoItem[] = [{ id: 'AR-1', codigo: 'ISW', nombre: 'Ingeniería de Software', activa: true }];
  const caracteres: CaracterAsignatura[] = [{ codigo: 'OBL', nombre: 'Obligatoria', orden: 1 }];

  async function crear(asignatura: AsignaturaPlanItem | null = null): Promise<void> {
    TestBed.configureTestingModule({ imports: [SubjectFormComponent] });
    fixture = TestBed.createComponent(SubjectFormComponent);
    fixture.componentRef.setInput('plan', plan);
    fixture.componentRef.setInput('componentes', componentes);
    fixture.componentRef.setInput('areas', areas);
    fixture.componentRef.setInput('caracteres', caracteres);
    if (asignatura) {
      fixture.componentRef.setInput('modo', 'EDITAR');
      fixture.componentRef.setInput('asignatura', asignatura);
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

  it('al llenar todos los campos desde el DOM se habilita Agregar y emite la asignatura con números', async () => {
    await crear();
    const emitidos: unknown[] = [];
    fixture.componentInstance.save.subscribe((e) => emitidos.push(e));
    expect(botonTexto('Agregar Asignatura').disabled).toBe(true);

    poner('input[placeholder="Ej. SIS-301"]', 'SIS-301');
    poner('input[placeholder="Ej. Bases de Datos Avanzadas"]', 'Bases de Datos');
    const semestre = el().querySelector('select[aria-label="Semestre de ubicación"]') as HTMLSelectElement;
    semestre.selectedIndex = 1;
    semestre.dispatchEvent(new Event('change'));
    poner('input[aria-label="Créditos académicos"]', '4');
    poner('input[name="horasSemanales"]', '6');
    poner('select[aria-label="Área de conocimiento"]', 'Ingeniería de Software', 'change');
    poner('select[aria-label="Componente de formación"]', 'Específicas', 'change');
    poner('select[aria-label="Carácter en el plan"]', 'OBL', 'change');
    fixture.detectChanges();

    const agregar = botonTexto('Agregar Asignatura');
    expect(agregar.disabled).toBe(false);
    agregar.click();
    expect(emitidos).toHaveLength(1);
    expect(emitidos[0]).toMatchObject({
      datos: { semestre: 2, codigo: 'SIS-301', nombre: 'Bases de Datos', creditos: 4, horasSemanales: 6, area: 'Ingeniería de Software', componente: 'Específicas', codigoCaracter: 'OBL' },
    });
  });

  it('un texto inseguro o créditos fuera de rango muestran el error bajo el campo y bloquean el guardado', async () => {
    await crear();
    poner('input[placeholder="Ej. SIS-301"]', '<script>');
    poner('input[placeholder="Ej. Bases de Datos Avanzadas"]', '"x"');
    poner('input[aria-label="Créditos académicos"]', '99');
    poner('input[name="horasSemanales"]', '90');
    fixture.detectChanges();
    expect(fixture.componentInstance.errorCodigo()).not.toBe('');
    expect(fixture.componentInstance.errorNombre()).not.toBe('');
    expect(fixture.componentInstance.errorCreditos()).not.toBe('');
    expect(el().textContent).toContain('Las horas semanales deben ser un entero entre 1 y 40.');
    expect(botonTexto('Agregar Asignatura').disabled).toBe(true);
  });

  it('el botón Cancelar y Volver al Plan de Estudio emiten cancelar', async () => {
    await crear();
    const cancelar = vi.fn();
    fixture.componentInstance.cancelar.subscribe(cancelar);
    botonTexto('Cancelar').click();
    botonTexto('Volver al Plan de Estudio').click();
    expect(cancelar).toHaveBeenCalledTimes(2);
  });

  it('en edición precarga los campos y Guardar Cambios emite con el id', async () => {
    await crear({
      id: 'A-9', planEstudioId: 'PLAN-1', codigo: 'SIS-1', nombre: 'Redes', creditos: 3, semestre: 1,
      area: 'Ingeniería de Software', componente: 'Específicas', horasSemanales: 4, codigoCaracter: 'OBL',
    });
    const emitidos: { id?: string }[] = [];
    fixture.componentInstance.save.subscribe((e) => emitidos.push(e));
    expect((el().querySelector('input[placeholder="Ej. SIS-301"]') as HTMLInputElement).value).toBe('SIS-1');
    botonTexto('Guardar Cambios').click();
    expect(emitidos[0].id).toBe('A-9');
  });
});
