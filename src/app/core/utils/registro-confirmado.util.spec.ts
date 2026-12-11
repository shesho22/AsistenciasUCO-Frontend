import { REGISTRO_NO_LISTADO_WARNING, UltimaPeticion, advertirRegistroNoListado, listaIncluyeIdentidad } from './registro-confirmado.util';

describe('registro-confirmado.util', () => {
    const esperada = { numeroIdentificacion: '1020304050', correo: 'Nuevo@uco.edu.co' };

    it('encuentra a la persona por documento', () => {
        expect(listaIncluyeIdentidad([{ numeroIdentificacion: '1020304050', correo: 'otro@uco.edu.co' }], esperada)).toBe(true);
    });

    it('encuentra a la persona por correo sin distinguir mayúsculas ni espacios', () => {
        expect(listaIncluyeIdentidad([{ numeroIdentificacion: '1', correo: ' nuevo@UCO.edu.co ' }], esperada)).toBe(true);
    });

    it('no encuentra a otra persona ni tolera campos vacíos', () => {
        expect(listaIncluyeIdentidad([{ numeroIdentificacion: '1', correo: null }, {}], esperada)).toBe(false);
        expect(listaIncluyeIdentidad([], esperada)).toBe(false);
    });

    it('solo considera vigente la última petición iniciada', () => {
        const peticiones = new UltimaPeticion();
        const primera = peticiones.iniciar();
        const segunda = peticiones.iniciar();
        expect(peticiones.esVigente(primera)).toBe(false);
        expect(peticiones.esVigente(segunda)).toBe(true);
    });

    it('advierte solo cuando se espera una persona y la lista no la incluye', () => {
        const advertir = vi.fn().mockName('advertir');

        advertirRegistroNoListado([], esperada, advertir);
        advertirRegistroNoListado([{ numeroIdentificacion: '1020304050' }], esperada, advertir);
        advertirRegistroNoListado([], undefined, advertir);

        expect(advertir).toHaveBeenCalledTimes(1);
        expect(advertir).toHaveBeenCalledWith(REGISTRO_NO_LISTADO_WARNING);
    });
});
