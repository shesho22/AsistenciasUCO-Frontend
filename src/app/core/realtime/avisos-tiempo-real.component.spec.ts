import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { registrarTextoCatalogo, reiniciarCatalogoMensajesUi } from '../messages/catalogo-mensajes-ui';
import { RealtimeService } from './realtime.service';
import { AvisosTiempoRealComponent } from './avisos-tiempo-real.component';
import { CODIGOS_AVISO, EVENTO_ALERTA, EVENTO_RECLAMO_RESUELTO, EVENTO_RETIRADO, RUTAS_AVISO, crearEscenario, textoUi, } from './avisos-tiempo-real.testing';

@Component({ selector: 'app-destino-prueba', template: 'destino' })
class DestinoPruebaComponent {
}

/**
 * DEUDA-001 P4b, TD-083: el componente pinta los avisos del servicio global. Región viva accesible, enlace con el router,
 * botón de cierre; sin lógica de negocio (el texto y la ruta vienen del servicio).
 */
describe('DEUDA-001 P4b TD-083: AvisosTiempoRealComponent', () => {
    let fixture: ComponentFixture<AvisosTiempoRealComponent>;
    let esc: ReturnType<typeof crearEscenario>;
    let el: HTMLElement;

    beforeEach(() => {
        esc = crearEscenario('ESTUDIANTE');
        TestBed.configureTestingModule({
            imports: [AvisosTiempoRealComponent],
            providers: [
                provideRouter([
                    { path: 'app/estudiante/reclamos', component: DestinoPruebaComponent },
                    { path: 'app/estudiante/mis-materias/materias', component: DestinoPruebaComponent },
                    { path: 'app/estudiante/alertas', component: DestinoPruebaComponent },
                ]),
                { provide: RealtimeService, useValue: esc.realtimeStub },
                { provide: AuthService, useValue: esc.authStub },
            ],
        });
        fixture = TestBed.createComponent(AvisosTiempoRealComponent);
        el = fixture.nativeElement as HTMLElement;
        fixture.detectChanges();
    });

    afterEach(() => reiniciarCatalogoMensajesUi());

    const avisos = () => Array.from(el.querySelectorAll<HTMLElement>('[data-testid="aviso-tiempo-real"]'));
    const emitir = (e: ReturnType<typeof EVENTO_RETIRADO>) => {
        esc.eventos$.next(e);
        fixture.detectChanges();
    };

    it('la región viva existe siempre (vacía) con role="status" y aria-live="polite"', () => {
        const region = el.querySelector<HTMLElement>('[data-testid="avisos-tiempo-real"]');
        expect(region, 'contenedor').not.toBeNull();
        expect(region?.getAttribute('role')).toBe('status');
        expect(region?.getAttribute('aria-live')).toBe('polite');
        expect(avisos().length).toBe(0);
    });

    it('se suscribe al flujo SSE al crearse y se desuscribe al destruirse', () => {
        expect(esc.eventos$.observed).toBe(true);
        fixture.destroy();
        expect(esc.eventos$.observed).toBe(false);
    });

    it('muestra el texto del catálogo y el texto del enlace', () => {
        emitir(EVENTO_RETIRADO());
        expect(avisos().length).toBe(1);
        expect(avisos()[0].textContent).toContain(textoUi(CODIGOS_AVISO.ESTUDIANTE_RETIRADO));
        expect(avisos()[0].querySelector('[data-testid="aviso-enlace"]')?.textContent?.trim()).toBe(textoUi(CODIGOS_AVISO.ENLACE));
    });

    it('el texto cambia cuando llega el del catálogo remoto (sin literal en la plantilla)', async () => {
        emitir(EVENTO_RETIRADO());
        registrarTextoCatalogo(CODIGOS_AVISO.ESTUDIANTE_RETIRADO, 'Texto remoto del retiro');
        await fixture.whenStable();
        fixture.detectChanges();
        expect(avisos()[0].textContent).toContain('Texto remoto del retiro');
    });

    it('el enlace apunta a la pantalla del evento', () => {
        emitir(EVENTO_RECLAMO_RESUELTO());
        const enlace = avisos()[0].querySelector<HTMLAnchorElement>('a[data-testid="aviso-enlace"]');
        expect(enlace).not.toBeNull();
        expect(enlace?.getAttribute('href')).toBe(RUTAS_AVISO.RECLAMO_ASISTENCIA_RESUELTO);
    });

    it('al pulsar el enlace navega con el router y el aviso se cierra', async () => {
        emitir(EVENTO_ALERTA('PERDIDA'));
        avisos()[0].querySelector<HTMLAnchorElement>('a[data-testid="aviso-enlace"]')?.click();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(TestBed.inject(Router).url).toBe(RUTAS_AVISO.ALERTA_INASISTENCIA);
        expect(avisos().length).toBe(0);
    });

    it('el botón de cierre tiene etiqueta accesible del catálogo y quita solo ese aviso', () => {
        emitir(EVENTO_RETIRADO());
        emitir(EVENTO_RECLAMO_RESUELTO());
        expect(avisos().length).toBe(2);
        const cerrar = avisos()[0].querySelector<HTMLButtonElement>('button[data-testid="aviso-cerrar"]');
        expect(cerrar?.getAttribute('aria-label')).toBe(textoUi(CODIGOS_AVISO.CERRAR));
        expect(cerrar?.getAttribute('type')).toBe('button');
        cerrar?.click();
        fixture.detectChanges();
        expect(avisos().length).toBe(1);
        expect(avisos()[0].textContent).toContain(textoUi(CODIGOS_AVISO.RECLAMO_RESUELTO));
    });

    it('un evento de otro tipo no pinta nada', () => {
        esc.eventos$.next({ eventId: 'x', type: 'TOMA_ABIERTA', occurredAt: '2026-12-05T15:00:00Z', correlationId: null, payload: {} });
        fixture.detectChanges();
        expect(avisos().length).toBe(0);
    });
});
