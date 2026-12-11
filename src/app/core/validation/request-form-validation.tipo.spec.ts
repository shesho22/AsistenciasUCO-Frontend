import { parseIdentificationNumber, reglaDeTipo, ReglaNumeroIdentificacion } from './request-form-validation.util';

/** TD-006B: el número de identificación se ayuda a validar con la regla de su tipo (la BD es la autoridad). */
describe('TD-006B: parseIdentificationNumber con la regla del tipo de documento', () => {
  const CC: ReglaNumeroIdentificacion = { tipoIdentificacion: 'CC', admiteLetras: false, longitudMinima: 6, longitudMaxima: 10 };
  const PA: ReglaNumeroIdentificacion = { tipoIdentificacion: 'PA', admiteLetras: true, longitudMinima: 5, longitudMaxima: 20 };
  const PEP: ReglaNumeroIdentificacion = { tipoIdentificacion: 'PEP', admiteLetras: false, longitudMinima: 6, longitudMaxima: 15 };

  it('rechaza una cédula con letras', () => {
    expect(parseIdentificationNumber('AB123456', CC)).toEqual({
      valid: false,
      error: 'Para este tipo de documento (CC) el número solo admite dígitos.',
    });
  });

  it('rechaza una cédula de 5 dígitos y una de 11', () => {
    const esperado = { valid: false, error: 'Para este tipo de documento (CC) el número debe tener entre 6 y 10 caracteres.' };
    expect(parseIdentificationNumber('12345', CC)).toEqual(esperado);
    expect(parseIdentificationNumber('12345678901', CC)).toEqual(esperado);
  });

  it('acepta un pasaporte alfanumérico en mayúsculas y un PEP de 15 dígitos', () => {
    expect(parseIdentificationNumber(' ab12c ', PA)).toEqual({ valid: true, value: 'AB12C' });
    expect(parseIdentificationNumber('123456789012345', PEP)).toEqual({ valid: true, value: '123456789012345' });
  });

  it('sin código de tipo el mensaje no lo menciona', () => {
    expect(parseIdentificationNumber('1234A6', { admiteLetras: false, longitudMinima: 6, longitudMaxima: 10 })).toEqual({
      valid: false,
      error: 'Para este tipo de documento el número solo admite dígitos.',
    });
  });

  it('sin regla completa aplica solo la regla general', () => {
    expect(parseIdentificationNumber('AB12', undefined)).toEqual({ valid: true, value: 'AB12' });
    expect(parseIdentificationNumber('AB12', null)).toEqual({ valid: true, value: 'AB12' });
    expect(parseIdentificationNumber('AB12', { tipoIdentificacion: 'CC' })).toEqual({ valid: true, value: 'AB12' });
    expect(parseIdentificationNumber('AB12', { admiteLetras: false, longitudMinima: null, longitudMaxima: 10 })).toEqual({ valid: true, value: 'AB12' });
    expect(parseIdentificationNumber('AB12', { admiteLetras: false, longitudMinima: 6, longitudMaxima: null })).toEqual({ valid: true, value: 'AB12' });
  });

  it('la regla general sigue primero (espacios internos)', () => {
    expect(parseIdentificationNumber('AB 12345', PA).valid).toBe(false);
  });

  it('reglaDeTipo busca por id y tolera lista o id vacíos', () => {
    const tipos = [{ id: 'tipo-cc', ...CC }, { id: 'tipo-pa', ...PA }];
    expect(reglaDeTipo(tipos, 'tipo-pa')?.tipoIdentificacion).toBe('PA');
    expect(reglaDeTipo(tipos, 'otro')).toBeUndefined();
    expect(reglaDeTipo(tipos, '')).toBeUndefined();
    expect(reglaDeTipo(tipos, null)).toBeUndefined();
    expect(reglaDeTipo(null, 'tipo-cc')).toBeUndefined();
  });
});
