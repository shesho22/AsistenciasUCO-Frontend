import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { RevisionDecisionModalComponent } from './revision-decision-modal.component';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';

describe('RevisionDecisionModalComponent (estados y eventos del template)', () => {
  let fixture: ComponentFixture<RevisionDecisionModalComponent>;
  let component: RevisionDecisionModalComponent;
  let service: MockedObject<RevisionCancelacionService>;

  const el = () => fixture.nativeElement as HTMLElement;
  const botonConTexto = (texto: string): HTMLButtonElement =>
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(texto)) as HTMLButtonElement;

  function montar(acciones: string[]): void {
    service = { decidir: vi.fn().mockReturnValue(of({ mensajeUsuario: 'Listo' })) } as unknown as MockedObject<RevisionCancelacionService>;
    TestBed.configureTestingModule({
      imports: [RevisionDecisionModalComponent],
      providers: [{ provide: RevisionCancelacionService, useValue: service }],
    });
    fixture = TestBed.createComponent(RevisionDecisionModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('revision', { id: 'rev-1', accionesPermitidas: acciones });
    fixture.componentRef.setInput('estudianteNombre', 'Ana');
    fixture.detectChanges();
  }

  it('escribir en el motivo actualiza la señal y habilita el envío al elegir una acción', () => {
    montar(['MANTENER']);
    const area = el().querySelector('textarea') as HTMLTextAreaElement;
    area.value = 'Motivo válido';
    area.dispatchEvent(new Event('input'));
    (el().querySelector('input[type="radio"]') as HTMLInputElement).click();
    fixture.detectChanges();
    expect(component.motivo()).toBe('Motivo válido');
    expect((el().querySelector('button[type="submit"]') as HTMLButtonElement).disabled).toBe(false);
  });

  it('Cancelar cierra el modal, limpia el motivo y emite closed', () => {
    montar(['MANTENER']);
    const cerrado = vi.fn();
    component.closed.subscribe(cerrado);
    component.motivo.set('algo');
    botonConTexto('Cancelar').click();
    fixture.detectChanges();
    expect(cerrado).toHaveBeenCalledTimes(1);
    expect(component.isOpen()).toBe(false);
    expect(component.motivo()).toBe('');
  });

  it('el botón X del modal dispara cerrar()', () => {
    montar(['MANTENER']);
    const cerrado = vi.fn();
    component.closed.subscribe(cerrado);
    (el().querySelector('[data-modal-cerrar]') as HTMLButtonElement).click();
    expect(cerrado).toHaveBeenCalledTimes(1);
  });

  it('sin acciones permitidas, el botón Cerrar cierra el modal', () => {
    montar([]);
    expect(el().querySelector('[data-testid="decision-sin-acciones"]')).not.toBeNull();
    const cerrado = vi.fn();
    component.closed.subscribe(cerrado);
    botonConTexto('Cerrar').click();
    expect(cerrado).toHaveBeenCalledTimes(1);
  });

  it('en la confirmación, Volver a editar regresa al formulario', () => {
    montar(['PROPONER']);
    component.decision.set('PROPONER');
    component.motivo.set('Faltó mucho');
    component.onSubmit();
    fixture.detectChanges();
    expect(el().textContent).toContain('¿Confirmas la propuesta de cancelación?');
    botonConTexto('Volver a editar').click();
    fixture.detectChanges();
    expect(component.requiereConfirmacion()).toBe(false);
    expect(el().querySelector('form')).not.toBeNull();
  });

  it('en la confirmación, el botón de proponer envía la decisión al servicio y emite decisionRegistrada', () => {
    montar(['PROPONER']);
    const registrada = vi.fn();
    component.decisionRegistrada.subscribe(registrada);
    component.decision.set('PROPONER');
    component.motivo.set('  Faltó mucho  ');
    component.onSubmit();
    fixture.detectChanges();
    botonConTexto('Sí, proponer cancelación').click();
    expect(service.decidir).toHaveBeenCalledWith('rev-1', { decision: 'PROPONER', motivo: 'Faltó mucho' });
    expect(registrada).toHaveBeenCalledTimes(1);
  });
});
