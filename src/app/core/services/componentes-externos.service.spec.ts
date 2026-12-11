import { TestBed } from '@angular/core/testing';
import { ComponentesExternosService } from './componentes-externos.service';

describe('ComponentesExternosService (F3-ADM-07)', () => {
    let original!: unknown;

    beforeEach(() => {
        original = (window as unknown as {
            env?: unknown;
        }).env;
    });

    afterEach(() => {
        (window as unknown as {
            env?: unknown;
        }).env = original;
    });

    function crear(provider?: string): ComponentesExternosService {
        (window as unknown as {
            env: Record<string, string>;
        }).env = provider ? { SECURITY_PROVIDER: provider } : {};
        TestBed.resetTestingModule();
        return TestBed.inject(ComponentesExternosService);
    }

    it('con la bandera de entorno apagada (proveedor legacy) ni seguridad ni mensajes estan disponibles', () => {
        const servicio = crear('legacy');
        expect(servicio.disponible('seguridad')).toBe(false);
        expect(servicio.disponible('mensajes')).toBe(false);
    });

    it('sin proveedor configurado se comporta como baseline (SEG-12)', () => {
        expect(crear().disponible('seguridad')).toBe(true);
    });

    it('con el proveedor baseline ambos componentes estan disponibles', () => {
        const servicio = crear('baseline');
        expect(servicio.disponible('seguridad')).toBe(true);
        expect(servicio.disponible('mensajes')).toBe(true);
    });

    it('marcar un componente como no disponible solo oculta ese componente y se puede revertir', () => {
        const servicio = crear('baseline');
        servicio.marcarNoDisponible('seguridad');
        expect(servicio.disponible('seguridad')).toBe(false);
        expect(servicio.disponible('mensajes')).toBe(true);
        servicio.marcarDisponible('seguridad');
        expect(servicio.disponible('seguridad')).toBe(true);
    });

    it('marcar dos veces el mismo estado no cambia el resultado', () => {
        const servicio = crear('baseline');
        servicio.marcarDisponible('mensajes');
        servicio.marcarNoDisponible('mensajes');
        servicio.marcarNoDisponible('mensajes');
        expect(servicio.disponible('mensajes')).toBe(false);
    });

    it('DEC-065 (5): habilitado depende solo del entorno y no cambia cuando el componente se marca caido', () => {
        const baseline = crear('baseline');
        baseline.marcarNoDisponible('seguridad');
        expect(baseline.habilitado('seguridad')).toBe(true);
        expect(baseline.disponible('seguridad')).toBe(false);
        expect(crear('legacy').habilitado('mensajes')).toBe(false);
    });
});
