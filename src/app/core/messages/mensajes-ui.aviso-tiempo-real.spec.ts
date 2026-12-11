import { MENSAJES_UI } from './mensajes-ui';
import { CODIGOS_REMOTOS_MENSAJES_UI } from './mensajes-ui-codigos-remotos';
import { CODIGOS_AVISO } from '../realtime/avisos-tiempo-real.testing';

/**
 * DEUDA-001 P4b, TD-083: textos del aviso global en el catálogo de mensajes UI. Los códigos remotos UI186 a UI192 son
 * los siguientes libres (el último es UI185) y se asignan en el orden de los códigos canónicos.
 */
describe('DEUDA-001 P4b TD-083: textos del aviso de eventos en el catálogo de mensajes UI', () => {
    const textos = MENSAJES_UI as Readonly<Record<string, string>>;
    const remotos = CODIGOS_REMOTOS_MENSAJES_UI as Readonly<Record<string, string>>;
    const codigos = Object.values(CODIGOS_AVISO);

    it('reserva los siete códigos con texto no vacío', () => {
        for (const codigo of codigos) {
            expect(textos[codigo], codigo).toBeTruthy();
        }
    });

    it('cada texto es distinto (riesgo y pérdida no comparten texto)', () => {
        const valores = codigos.map((c) => textos[c]);
        expect(new Set(valores).size).toBe(codigos.length);
    });

    it('asigna los códigos remotos UI186 a UI192 en orden', () => {
        codigos.forEach((codigo, i) => {
            expect(remotos[codigo], codigo).toBe(`UI${186 + i}`);
        });
    });

    it('no usa marcadores sin parámetro: los avisos no llevan datos personales', () => {
        for (const codigo of codigos) {
            expect(textos[codigo] ?? '', codigo).not.toMatch(/\{\w+\}/);
        }
    });
});
