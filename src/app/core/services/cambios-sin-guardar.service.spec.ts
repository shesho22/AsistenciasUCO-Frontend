import { CambiosSinGuardarService } from './cambios-sin-guardar.service';

describe('CambiosSinGuardarService', () => {
    it('hayCambios es verdadero mientras alguna pantalla tenga cambios y vuelve a falso al limpiarlos', () => {
        const servicio = new CambiosSinGuardarService();
        expect(servicio.hayCambios()).toBe(false);

        servicio.registrar('toma-a', 2);
        servicio.registrar('toma-b', 1);
        expect(servicio.hayCambios()).toBe(true);

        servicio.registrar('toma-a', 0);
        expect(servicio.hayCambios()).toBe(true);
        servicio.registrar('toma-b', 0);
        expect(servicio.hayCambios()).toBe(false);
    });

    it('registrar la misma cantidad o limpiar una clave inexistente no cambia nada', () => {
        const servicio = new CambiosSinGuardarService();
        servicio.registrar('toma-a', 0);
        servicio.registrar('toma-a', 2);
        servicio.registrar('toma-a', 2);
        expect(servicio.hayCambios()).toBe(true);
        servicio.registrar('toma-a', -1);
        expect(servicio.hayCambios()).toBe(false);
    });
});
