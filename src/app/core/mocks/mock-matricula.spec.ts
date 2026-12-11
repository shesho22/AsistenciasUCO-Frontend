import { codigoMatriculaMock, nombreMatriculaMock } from './mock-matricula';

describe('mock-matricula (TD-112)', () => {
    it('traduce el estado del directorio al codigo y nombre del backend real', () => {
        expect(codigoMatriculaMock('ACTIVO')).toBe('A');
        expect(codigoMatriculaMock('INACTIVO')).toBe('I');
        expect(nombreMatriculaMock('ACTIVO')).toBe('Activo');
        expect(nombreMatriculaMock('INACTIVO')).toBe('Inactivo');
    });

    it('es idempotente: un codigo ya traducido no cambia', () => {
        expect(codigoMatriculaMock('A')).toBe('A');
        expect(codigoMatriculaMock('I')).toBe('I');
        expect(nombreMatriculaMock('A')).toBe('Activo');
    });
});
