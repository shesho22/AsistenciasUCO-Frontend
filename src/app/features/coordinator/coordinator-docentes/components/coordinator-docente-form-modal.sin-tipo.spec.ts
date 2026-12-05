import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CoordinatorDocenteFormModalComponent } from './coordinator-docente-form-modal.component';
import { StudentRegistrationConfigService } from '../../../../core/services/student-registration-config.service';
import { VincularDocenteNuevoPayload } from '../../../../core/models/docente-programa.model';

/**
 * DEUDA-001 P4a, TD-119: el alta de docente nuevo empieza sin tipo de documento y no se puede enviar sin elegirlo.
 */
describe('DEUDA-001 P4a TD-119: CoordinatorDocenteFormModalComponent sin tipo preseleccionado', () => {
  let fixture: ComponentFixture<CoordinatorDocenteFormModalComponent>;
  let component: CoordinatorDocenteFormModalComponent;

  const tiposId = [
    { id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' },
    { id: 'tipo-2', tipoIdentificacion: 'CE', nombre: 'Extranjería' },
  ];

  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [CoordinatorDocenteFormModalComponent],
      providers: [{ provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } }],
    });
    fixture = TestBed.createComponent(CoordinatorDocenteFormModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('tiposIdentificacion', tiposId);
    fixture.componentRef.setInput('candidatos', []);
    fixture.detectChanges();
  });

  function llenarSinTipo(): void {
    component.form.numeroIdentificacion = '1017555444';
    component.form.primerNombre = 'Jorge';
    component.form.primerApellido = 'Henao';
    component.form.correo = 'jorge.henao@uco.edu.co';
  }

  it('el selector de tipo de documento arranca vacío (sin el primer tipo del catálogo)', () => {
    const select = (fixture.nativeElement as HTMLElement).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;

    expect(select.value).toBe('');
  });

  it('sin elegir tipo de documento no emite el alta y muestra el aviso de campos obligatorios', () => {
    const emitidos: VincularDocenteNuevoPayload[] = [];
    component.guardarNuevo.subscribe((p) => emitidos.push(p));
    llenarSinTipo();

    component.enviarNuevo();

    expect(emitidos).toEqual([]);
    expect(component.error()).toBeTruthy();
  });

  it('al elegir un tipo del catálogo emite el alta con ese tipo', () => {
    const emitidos: VincularDocenteNuevoPayload[] = [];
    component.guardarNuevo.subscribe((p) => emitidos.push(p));
    llenarSinTipo();
    component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'tipo-2' });

    component.enviarNuevo();

    expect(emitidos.length).toBe(1);
    expect(emitidos[0].idTipoIdentificacion).toBe('tipo-2');
  });
});
