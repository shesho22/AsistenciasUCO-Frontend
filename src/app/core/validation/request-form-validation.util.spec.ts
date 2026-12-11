import { getPasswordValidationError, parseIdentificationNumber, validateInstitutionalEmail, } from './request-form-validation.util';

describe('request form validation utilities', () => {
  it('acepta una identificación válida, la recorta y la pasa a mayúsculas', () => {
    expect(parseIdentificationNumber(' 123456 ')).toEqual({ valid: true, value: '123456' });
    expect(parseIdentificationNumber(' ab123456 ')).toEqual({ valid: true, value: 'AB123456' });
  });

  it('conserva los ceros a la izquierda y admite pasaportes con letras', () => {
    expect(parseIdentificationNumber('0123456')).toEqual({ valid: true, value: '0123456' });
    expect(parseIdentificationNumber('x1y2z3')).toEqual({ valid: true, value: 'X1Y2Z3' });
  });

  it('acepta los límites de 4 y 20 caracteres', () => {
    expect(parseIdentificationNumber('1234')).toEqual({ valid: true, value: '1234' });
    expect(parseIdentificationNumber('A'.repeat(20))).toEqual({ valid: true, value: 'A'.repeat(20) });
    });

    it('rechaza cada forma inválida de identificación', () => {
        const invalidInputs = [
            '',
      '   ',
      '123',
      'A'.repeat(21),
      '12 3456',
      '12-3456',
      '12.3456',
      '12_3456',
      'ÁB1234',
      'AÑ1234',
      'straße1',
        ];

        for (const input of invalidInputs) {
            const result = parseIdentificationNumber(input);
            expect(result.valid, input).toBe(false);
            if (!result.valid) {
                expect(result.error).toBeTruthy();
            }
        }
    });

    it('acepta una contraseña explícita que cumple el contrato', () => {
        expect(getPasswordValidationError('ClaveSegura1!', '123456')).toBeUndefined();
    });

    it('rechaza contraseñas vacías, débiles o iguales a la identificación', () => {
        const invalidCases: Array<[
            string,
            string
        ]> = [
            ['', '123456'],
            ['Corta1!', '123456'],
            ['Clave Con1!', '123456'],
            ['clavesegura1!', '123456'],
            ['CLAVESEGURA1!', '123456'],
            ['ClaveSegura!!', '123456'],
            ['ClaveSegura12', '123456'],
            ['Abcdef1!', 'Abcdef1!'],
        ];

        for (const [password, identification] of invalidCases) {
            expect(getPasswordValidationError(password, identification)).toBeTruthy();
        }
    });

    it('valida el formato del correo institucional sin imponer un dominio', () => {
        expect(validateInstitutionalEmail('')).toEqual({
            valid: false,
            error: 'El campo Correo Institucional es obligatorio.',
        });
        expect(validateInstitutionalEmail('correo-invalido').valid).toBe(false);
        expect(validateInstitutionalEmail('  docente@uco.edu.co  ')).toEqual({ valid: true });
    });
});
