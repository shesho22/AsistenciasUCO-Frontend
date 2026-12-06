import { TestBed } from '@angular/core/testing';
import { DatosPersona, DatosPersonaComponent } from './datos-persona.component';

/**
 * DEUDA-001 P4a, TD-119: un formulario de alta nuevo empieza sin tipo de documento elegido. El selector no puede mostrar
 * el primer tipo del catálogo mientras el modelo está vacío (hoy el navegador lo selecciona solo, sin placeholder).
 */
describe('DEUDA-001 P4a TD-119: DatosPersonaComponent sin tipo preseleccionado', () => {
  const SIN_TIPO: DatosPersona = {
    tipoIdentificacionId: '',
    numeroIdentificacion: '',
    primerNombre: '',
    segundoNombre: '',
    primerApellido: '',
    segundoApellido: '',
    correo: '',
  };

  function crear(datos: DatosPersona) {
    const fixture = TestBed.createComponent(DatosPersonaComponent);
    fixture.componentRef.setInput('datos', datos);
    fixture.componentRef.setInput('tiposIdentificacion', [
      { id: 'tipo-cc', tipoIdentificacion: 'CC', nombre: 'Cedula de ciudadania' },
      { id: 'tipo-pa', tipoIdentificacion: 'PA', nombre: 'Pasaporte' },
    ]);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  it('con el tipo vacío el selector queda en un valor vacío (opción de elegir), no en el primer tipo', () => {
    const select = crear(SIN_TIPO).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;

    expect(select.value).toBe('');
  });

  it('el valor vacío no es un tipo del catálogo: los tipos reales siguen siendo elegibles', () => {
    const select = crear(SIN_TIPO).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;
    const valores = Array.from(select.options).map((o) => o.value);

    expect(valores).toContain('tipo-cc');
    expect(valores).toContain('tipo-pa');
  });

  it('con un tipo elegido el selector lo muestra', () => {
    const select = crear({ ...SIN_TIPO, tipoIdentificacionId: 'tipo-pa' }).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;

    expect(select.value).toBe('tipo-pa');
  });
});
