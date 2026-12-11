import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { AttendanceNewSessionModalComponent, NuevaSesionSolicitud } from './attendance-new-session-modal.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

describe('AttendanceNewSessionModalComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<AttendanceNewSessionModalComponent>;
  let component: AttendanceNewSessionModalComponent;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [AttendanceNewSessionModalComponent] });
    fixture = TestBed.createComponent(AttendanceNewSessionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.detectChanges();
  });

  const css = (s: string) => fixture.debugElement.query(By.css(s));
  const botonApp = (t: string) =>
    fixture.debugElement.queryAll(By.css('app-button')).find((b) => (b.nativeElement as HTMLElement).textContent?.includes(t));

  it('los campos del formulario escriben en el estado del modal', () => {
    css('input[name="titulo"]').triggerEventHandler('ngModelChange', 'Sesión nueva');
    css('input[name="fechaSesion"]').triggerEventHandler('ngModelChange', '2026-09-23');
    css('input[name="horaInicio"]').triggerEventHandler('ngModelChange', '09:00');
    css('input[name="horaFin"]').triggerEventHandler('ngModelChange', '11:00');
    expect(component.title()).toBe('Sesión nueva');
    expect(component.date()).toBe('2026-09-23');
    expect(component.startTime()).toBe('09:00');
    expect(component.endTime()).toBe('11:00');
  });

  it('un título demasiado largo muestra el aviso de longitud y un horario invertido el aviso del horario', () => {
    css('input[name="titulo"]').triggerEventHandler('ngModelChange', 'x'.repeat(60));
    css('input[name="horaFin"]').triggerEventHandler('ngModelChange', '07:00');
    fixture.detectChanges();
    const alertas = fixture.debugElement.queryAll(By.css('[role="alert"]')).map((a) => a.nativeElement.textContent.trim());
    expect(alertas).toContain(component.nombreLengthMessage);
    expect(alertas).toContain(component.horarioMensaje());
  });

  it('enviar el formulario con datos válidos emite la solicitud y Crear Sesión también', () => {
    const emitidos: NuevaSesionSolicitud[] = [];
    component.submitted.subscribe((s) => emitidos.push(s));
    css('input[name="titulo"]').triggerEventHandler('ngModelChange', ' Sesión 1 ');
    css('input[name="fechaSesion"]').triggerEventHandler('ngModelChange', '2026-09-23');
    fixture.detectChanges();

    const evento = { preventDefault: vi.fn() };
    css('form').triggerEventHandler('submit', evento);
    expect(evento.preventDefault).toHaveBeenCalled();
    expect(emitidos).toEqual([{ title: 'Sesión 1', date: '2026-09-23', startTime: '08:00', endTime: '10:00' }]);

    botonApp('Crear Sesión')?.triggerEventHandler('clicked', { preventDefault: vi.fn() });
    expect(emitidos).toHaveLength(2);
  });

  it('sin fecha no se emite nada al enviar', () => {
    const emitidos: NuevaSesionSolicitud[] = [];
    component.submitted.subscribe((s) => emitidos.push(s));
    component.date.set('');
    fixture.detectChanges();
    css('form').triggerEventHandler('submit', { preventDefault: vi.fn() });
    expect(emitidos).toHaveLength(0);
  });

  it('Cancelar y la X del modal emiten closed', () => {
    let cierres = 0;
    component.closed.subscribe(() => cierres++);
    botonApp('Cancelar')?.triggerEventHandler('clicked', undefined);
    fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
    expect(cierres).toBe(2);
  });

  it('muestra el error del servidor dentro del diálogo', () => {
    fixture.componentRef.setInput('errorMensaje', 'Cruce de horario');
    fixture.detectChanges();
    expect(css('[data-testid="error-sesion"]').nativeElement.textContent).toContain('Cruce de horario');
  });
});
