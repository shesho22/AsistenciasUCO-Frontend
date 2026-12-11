import { ComponentFixture, TestBed } from '@angular/core/testing';
import { StudentAttendance, AttendanceStatus } from '../../../../core/models/attendance.model';
import { AttendanceControlTableComponent } from './attendance-control-table.component';

describe('AttendanceControlTableComponent (interacción con filtros, filas, guardado y teclado)', () => {
  let fixture: ComponentFixture<AttendanceControlTableComponent>;
  let component: AttendanceControlTableComponent;
  const el = () => fixture.nativeElement as HTMLElement;

  const students: StudentAttendance[] = [
    { studentId: '1', studentName: 'Ada Lovelace', studentCode: 'A001', status: null },
    { studentId: '2', studentName: 'Grace Hopper', studentCode: 'G002', status: 'AN' },
    { studentId: '3', studentName: 'Katherine Johnson', studentCode: 'K003', status: 'SJC' },
  ];
  let cambios: { studentId: string; status: AttendanceStatus }[];
  let excusas: StudentAttendance[];
  let guardados: number;

  beforeEach(async () => {
    await TestBed.configureTestingModule({ imports: [AttendanceControlTableComponent] }).compileComponents();
    fixture = TestBed.createComponent(AttendanceControlTableComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('students', students);
    fixture.detectChanges();
    cambios = [];
    excusas = [];
    guardados = 0;
    component.statusChange.subscribe((c) => cambios.push(c));
    component.openExcuseModal.subscribe((s) => excusas.push(s));
    component.saveAttendance.subscribe(() => guardados++);
  });

  const tecla = (key: string) => window.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
  const escritorio = () => el().querySelector('.hidden.sm\\:block') as HTMLElement;
  const movil = () => el().querySelector('.block.sm\\:hidden') as HTMLElement;
  const botonesDe = (raiz: HTMLElement, texto: string) => Array.from(raiz.querySelectorAll('button')).filter((b) => b.textContent?.trim() === texto);

  it('escribir en el buscador y pulsar los filtros rápidos reduce las filas de la tabla', () => {
    const buscar = el().querySelector('input[type="text"]') as HTMLInputElement;
    buscar.value = 'grace';
    buscar.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(escritorio().querySelectorAll('tbody tr')).toHaveLength(1);

    buscar.value = '';
    buscar.dispatchEvent(new Event('input'));
    const filtros = Array.from(el().querySelectorAll('section button')) as HTMLButtonElement[];
    const porTexto = (t: string) => filtros.find((b) => b.textContent?.trim() === t)!;
    porTexto('Falta').click();
    fixture.detectChanges();
    expect(Array.from(escritorio().querySelectorAll('tbody tr')).map((r) => r.textContent)).toEqual([expect.stringContaining('Katherine')]);
    porTexto('Presente').click();
    fixture.detectChanges();
    expect(escritorio().querySelectorAll('tbody tr')).toHaveLength(1);
    porTexto('Excusa').click();
    fixture.detectChanges();
    expect(escritorio().querySelectorAll('tbody tr')).toHaveLength(0);
    porTexto('Todos (3)').click();
    fixture.detectChanges();
    expect(escritorio().querySelectorAll('tbody tr')).toHaveLength(3);
  });

  it('los botones de estado de la tabla de escritorio emiten presente, falta y excusa de la fila', () => {
    const fila = escritorio().querySelectorAll('tbody tr')[0] as HTMLElement;
    (botonesDe(fila, 'Presente')[0]).click();
    (botonesDe(fila, 'Falta')[0]).click();
    (botonesDe(fila, 'Excusa')[0]).click();
    expect(cambios).toEqual([{ studentId: '1', status: 'AN' }, { studentId: '1', status: 'SJC' }]);
    expect(excusas).toEqual([students[0]]);
  });

  it('los botones de las tarjetas móviles emiten lo mismo y el foco sigue a la tarjeta pulsada', () => {
    const tarjeta = movil().querySelectorAll('[tabindex="-1"]')[1] as HTMLElement;
    tarjeta.click();
    fixture.detectChanges();
    expect(component.activeFocusedIndex()).toBe(1);
    tarjeta.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
    (botonesDe(tarjeta, 'Presente')[0]).click();
    (botonesDe(tarjeta, 'Falta')[0]).click();
    (botonesDe(tarjeta, 'Excusa')[0]).click();
    expect(cambios).toEqual([{ studentId: '2', status: 'AN' }, { studentId: '2', status: 'SJC' }]);
    expect(excusas).toEqual([students[1]]);
  });

  it('pulsar una fila de escritorio la enfoca y Guardar Asistencia emite en escritorio y móvil', () => {
    (escritorio().querySelectorAll('tbody tr')[2] as HTMLElement).click();
    expect(component.activeFocusedIndex()).toBe(2);
    botonesDe(escritorio(), 'Guardar Asistencia')[0].click();
    botonesDe(movil(), 'Guardar Asistencia')[0].click();
    expect(guardados).toBe(2);
  });

  it('el teclado recorre las filas, cambia el estado y abre la excusa', () => {
    tecla('ArrowDown');
    expect(component.activeFocusedIndex()).toBe(1);
    tecla('ArrowUp');
    expect(component.activeFocusedIndex()).toBe(0);
    tecla('ArrowRight');
    tecla('ArrowLeft');
    tecla('1');
    tecla('2');
    tecla('3');
    expect(cambios).toEqual([
      { studentId: '1', status: 'AN' },
      { studentId: '1', status: 'EX' },
      { studentId: '1', status: 'AN' },
      { studentId: '1', status: 'SJC' },
    ]);
    expect(excusas).toEqual([students[0]]);
  });

  it('el teclado no actúa con los controles bloqueados, al escribir en un campo ni con la lista vacía', () => {
    const buscar = el().querySelector('input[type="text"]') as HTMLInputElement;
    buscar.dispatchEvent(new KeyboardEvent('keydown', { key: '1', bubbles: true }));
    expect(cambios).toEqual([]);

    fixture.componentRef.setInput('attendanceWindowState', 'CERRADA');
    fixture.detectChanges();
    tecla('1');
    expect(cambios).toEqual([]);

    fixture.componentRef.setInput('attendanceWindowState', 'ABIERTA');
    fixture.componentRef.setInput('students', []);
    fixture.detectChanges();
    tecla('ArrowDown');
    tecla('1');
    expect(cambios).toEqual([]);
  });
});
