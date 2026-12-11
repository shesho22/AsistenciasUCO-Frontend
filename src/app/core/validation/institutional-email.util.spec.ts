import { isInstitutionalEmail } from './institutional-email.util';

describe('isInstitutionalEmail (IDENT-001)', () => {
    const dominio = '@uco.edu.co';

    it('acepta el dominio exacto sin distinguir mayusculas ni espacios laterales', () => {
        expect(isInstitutionalEmail('a@uco.edu.co', dominio)).toBe(true);
        expect(isInstitutionalEmail('A@UCO.EDU.CO ', dominio)).toBe(true);
        expect(isInstitutionalEmail('  maria.perez@uco.edu.co', dominio)).toBe(true);
    });

    it('rechaza subdominios, sufijos adicionales y arrobas repetidas', () => {
        expect(isInstitutionalEmail('a@a.uco.edu.co', dominio)).toBe(false);
        expect(isInstitutionalEmail('a@uco.edu.co.evil.com', dominio)).toBe(false);
        expect(isInstitutionalEmail('@uco.edu.co', dominio)).toBe(false);
        expect(isInstitutionalEmail('a@@uco.edu.co', dominio)).toBe(false);
        expect(isInstitutionalEmail('a@uco.edu.co@x.com', dominio)).toBe(false);
        expect(isInstitutionalEmail('a@gmail.com', dominio)).toBe(false);
        expect(isInstitutionalEmail('auco.edu.co', dominio)).toBe(false);
    });

    it('rechaza correo nulo o vacio', () => {
        expect(isInstitutionalEmail(null, dominio)).toBe(false);
        expect(isInstitutionalEmail(undefined, dominio)).toBe(false);
        expect(isInstitutionalEmail('', dominio)).toBe(false);
    });

    it('un dominio mal configurado rechaza todo (fail-closed)', () => {
        expect(isInstitutionalEmail('a@uco.edu.co', '')).toBe(false);
        expect(isInstitutionalEmail('a@uco.edu.co', null)).toBe(false);
        expect(isInstitutionalEmail('a@uco.edu.co', 'uco.edu.co')).toBe(false);
        expect(isInstitutionalEmail('a@uco.edu.co', '@')).toBe(false);
        expect(isInstitutionalEmail('a@uco.edu.co', '@uco.edu.co@x')).toBe(false);
    });

    it('usa el dominio recibido y no uno fijo', () => {
        expect(isInstitutionalEmail('a@otra.edu', '@otra.edu')).toBe(true);
        expect(isInstitutionalEmail('a@uco.edu.co', '@otra.edu')).toBe(false);
    });
});
