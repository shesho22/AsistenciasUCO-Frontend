import { TestBed } from '@angular/core/testing';
import { DatosPersona, DatosPersonaComponent } from './datos-persona.component';

/** TD-006B: el bloque de datos personales explica el formato del número según el tipo elegido (ayuda; la BD decide). */
describe('TD-006B: DatosPersonaComponent valida el número con la regla del tipo', () => {
  const BASE: DatosPersona = {
    tipoIdentificacionId: 'tipo-cc',
    numeroIdentificacion: 'AB123456',
    primerNombre: '',
    segundoNombre: '',
    primerApellido: '',
    segundoApellido: '',
    correo: '',
  };

  function crear(datos: DatosPersona): DatosPersonaComponent {
    const fixture = TestBed.createComponent(DatosPersonaComponent);
    fixture.componentRef.setInput('datos', datos);
    fixture.componentRef.setInput('tiposIdentificacion', [
      { id: 'tipo-cc', tipoIdentificacion: 'CC', nombre: 'Cedula', admiteLetras: false, longitudMinima: 6, longitudMaxima: 10 },
      { id: 'tipo-pa', tipoIdentificacion: 'PA', nombre: 'Pasaporte', admiteLetras: true, longitudMinima: 5, longitudMaxima: 20 },
    ]);
    fixture.detectChanges();
    return fixture.componentInstance;
  }

  it('una cédula con letras muestra el error del tipo', () => {
    expect(crear(BASE).error('numeroIdentificacion')).toBe('Para este tipo de documento (CC) el número solo admite dígitos.');
  });

  it('el mismo número como pasaporte es válido', () => {
    expect(crear({ ...BASE, tipoIdentificacionId: 'tipo-pa' }).error('numeroIdentificacion')).toBe('');
  });

  it('sin tipo elegido solo aplica la regla general', () => {
    expect(crear({ ...BASE, tipoIdentificacionId: '' }).error('numeroIdentificacion')).toBe('');
  });
});
