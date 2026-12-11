import { esMatriculaOperable, soloMatriculasActivas } from './matricula-activa.util';

describe('matricula-activa.util', () => {
    it('H-18 es operable si esMatriculaActiva es true, falta o es null; no lo es si es false', () => {
        expect(esMatriculaOperable({ esMatriculaActiva: true })).toBe(true);
        expect(esMatriculaOperable({})).toBe(true);
        expect(esMatriculaOperable({ esMatriculaActiva: null })).toBe(true);
        expect(esMatriculaOperable({ esMatriculaActiva: false })).toBe(false);
    });

    it('H-18 soloMatriculasActivas descarta únicamente las no activas', () => {
        const a = { id: 'a', esMatriculaActiva: true };
        const b: {
            id: string;
            esMatriculaActiva?: boolean;
        } = { id: 'b' };
        const c = { id: 'c', esMatriculaActiva: false };
        expect(soloMatriculasActivas([a, b, c])).toEqual([a, b]);
    });
});
