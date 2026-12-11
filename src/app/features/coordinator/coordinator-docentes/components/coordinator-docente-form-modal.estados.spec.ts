import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Observable, of, throwError } from 'rxjs';
import { StudentRegistrationConfigService } from '../../../../core/services/student-registration-config.service';
import { CoordinatorDocenteFormModalComponent } from './coordinator-docente-form-modal.component';
import { DocenteCandidato, VincularDocenteExistentePayload, VincularDocenteNuevoPayload } from '../../../../core/models/docente-programa.model';
import { DatosPersonaComponent } from '../../../../shared/components/datos-persona/datos-persona.component';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';

describe('CoordinatorDocenteFormModalComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<CoordinatorDocenteFormModalComponent>;
  let component: CoordinatorDocenteFormModalComponent;
  let dominio: () => Observable<string>;

  const candidato: DocenteCandidato = {
    idDocente: 'doc-9',
    idUsuario: 'u-9',
    codigoTipoIdentificacion: 'CC',
    numeroIdentificacion: '123',
    nombreCompleto: 'Maria Rostagno',
  };

  function montar(candidatos: DocenteCandidato[] = []) {
    TestBed.configureTestingModule({
      imports: [CoordinatorDocenteFormModalComponent],
      providers: [{ provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => dominio() } }],
    });
    fixture = TestBed.createComponent(CoordinatorDocenteFormModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tiposIdentificacion', [{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }]);
    fixture.componentRef.setInput('candidatos', candidatos);
    fixture.detectChanges();
  }

  beforeEach(() => {
    dominio = () => of('@uco.edu.co');
  });

  const botonPorTexto = (t: string) =>
    fixture.debugElement.queryAll(By.css('button')).find((b) => (b.nativeElement as HTMLElement).textContent?.includes(t));

  it('si el dominio institucional no responde el modal sigue funcionando', () => {
    dominio = () => throwError(() => new Error('sin dominio'));
    montar();
    expect(fixture.debugElement.query(By.directive(DatosPersonaComponent))).not.toBeNull();
  });

  it('la X del modal y Cancelar piden cerrar', () => {
    montar();
    let cierres = 0;
    component.cerrar.subscribe(() => cierres++);
    fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
    botonPorTexto('Cancelar')?.nativeElement.click();
    expect(cierres).toBe(2);
  });

  it('los datos personales y el envío del formulario emiten el docente nuevo, o muestran el error si falta algo', () => {
    montar();
    const emitidos: VincularDocenteNuevoPayload[] = [];
    component.guardarNuevo.subscribe((p) => emitidos.push(p));

    fixture.debugElement.query(By.css('form')).triggerEventHandler('ngSubmit', undefined);
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('[role="alert"]'))).not.toBeNull();
    expect(emitidos).toHaveLength(0);

    const persona = fixture.debugElement.query(By.directive(DatosPersonaComponent));
    persona.triggerEventHandler('cambio', { campo: 'tipoIdentificacionId', valor: 'tipo-1' });
    persona.triggerEventHandler('cambio', { campo: 'numeroIdentificacion', valor: '1017555444' });
    persona.triggerEventHandler('cambio', { campo: 'primerNombre', valor: 'Jorge' });
    persona.triggerEventHandler('cambio', { campo: 'primerApellido', valor: 'Henao' });
    persona.triggerEventHandler('cambio', { campo: 'correo', valor: 'jorge.henao@uco.edu.co' });
    fixture.debugElement.query(By.css('form')).triggerEventHandler('ngSubmit', undefined);
    expect(emitidos).toHaveLength(1);
    expect(emitidos[0].primerNombre).toBe('Jorge');
  });

  it('la pestaña Docente existente busca candidatos, los lista y vincula al elegido', () => {
    montar([candidato]);
    const busquedas: string[] = [];
    component.buscarCandidatos.subscribe((t) => busquedas.push(t));
    const vinculados: VincularDocenteExistentePayload[] = [];
    component.guardarExistente.subscribe((p) => vinculados.push(p));

    botonPorTexto('Docente existente')?.nativeElement.click();
    fixture.detectChanges();
    expect(component.modo()).toBe('EXISTENTE');

    botonPorTexto('Vincular al programa')?.nativeElement.click();
    fixture.detectChanges();
    expect(vinculados).toHaveLength(0);
    expect(component.error()).not.toBeNull();

    fixture.debugElement.query(By.css('input[name="busquedaCandidato"]')).triggerEventHandler('ngModelChange', 'mar');
    expect(busquedas).toEqual(['mar']);

    botonPorTexto('Maria Rostagno')?.nativeElement.click();
    fixture.detectChanges();
    expect(component.candidatoSeleccionado()).toEqual(candidato);
    botonPorTexto('Vincular al programa')?.nativeElement.click();
    expect(vinculados).toEqual([{ idDocente: 'doc-9' }]);

    botonPorTexto('Cancelar')?.nativeElement.click();
    botonPorTexto('Docente nuevo')?.nativeElement.click();
    fixture.detectChanges();
    expect(component.modo()).toBe('NUEVO');
  });

  it('sin candidatos muestra el mensaje de resultados vacíos', () => {
    montar([]);
    botonPorTexto('Docente existente')?.nativeElement.click();
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Sin resultados');
  });
});
