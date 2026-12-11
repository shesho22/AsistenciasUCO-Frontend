import { Component } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { RealtimeService } from './realtime.service';
import { AvisosTiempoRealService } from './avisos-tiempo-real.service';
import { AvisosTiempoRealComponent } from './avisos-tiempo-real.component';
import { DURACION_AVISO_MS, EVENTO_ALERTA, EVENTO_RECLAMO_RESUELTO, EVENTO_RETIRADO, EVENTO_SESION_CANCELADA, crearEscenario, } from './avisos-tiempo-real.testing';

@Component({ selector: 'app-destino-auditoria', template: 'destino' })
class DestinoAuditoriaComponent {
}

/** DEUDA-001 P4b, hallazgos de la revisión independiente: tope, roles efectivos, pausa, foco y estructura accesible. */
describe('DEUDA-001 P4b auditoría: AvisosTiempoRealService', () => {
    let esc: ReturnType<typeof crearEscenario>;

    function montar(): AvisosTiempoRealService {
        esc = crearEscenario('DOCENTE');
        TestBed.configureTestingModule({
            providers: [
                provideRouter([]),
                { provide: RealtimeService, useValue: esc.realtimeStub },
                { provide: AuthService, useValue: esc.authStub },
            ],
        });
        const s = TestBed.inject(AvisosTiempoRealService);
        s.iniciar();
        return s;
    }

    describe('rol (hallazgo 6)', () => {
        it('avisa a quien tiene ESTUDIANTE entre sus roles efectivos aunque su rol principal sea otro', () => {
            const s = montar();
            esc.ponerRoles('DOCENTE', ['DOCENTE', 'ESTUDIANTE']);
            esc.eventos$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(1);
        });

        it('no avisa a quien no tiene ESTUDIANTE en ningún rol', () => {
            const s = montar();
            esc.ponerRoles('DOCENTE', ['DOCENTE', 'COORDINADOR']);
            esc.eventos$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(0);
        });
    });

    describe('tope de avisos (hallazgo 5)', () => {
        it('muestra como máximo 3 y descarta el más antiguo al llegar otro', async () => {
            const s = montar();
            esc.ponerRoles('ESTUDIANTE', []);
            esc.eventos$.next(EVENTO_RETIRADO());
            esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
            esc.eventos$.next(EVENTO_SESION_CANCELADA());
            const [primero, segundo, tercero] = s.avisos();
            esc.eventos$.next(EVENTO_ALERTA('PERDIDA'));
            const ids = s.avisos().map((a) => a.id);
            expect(ids.length).toBe(3);
            expect(ids).not.toContain(primero.id);
            expect(ids.slice(0, 2)).toEqual([segundo.id, tercero.id]);
            s.detener();
        });

        it('al descartar el más antiguo cancela su temporizador', () => {
            const poner = vi.spyOn(window, 'setTimeout');
            const quitar = vi.spyOn(window, 'clearTimeout');
            const s = montar();
            esc.ponerRoles('ESTUDIANTE', []);
            esc.eventos$.next(EVENTO_RETIRADO());
            const primerTemporizador = vi.mocked(poner).mock.calls.map((args, i) => ({ args, returnValue: vi.mocked(poner).mock.results[i]?.value })).filter((c) => c.args[1] === DURACION_AVISO_MS)[0].returnValue;
            esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
            esc.eventos$.next(EVENTO_SESION_CANCELADA());
            esc.eventos$.next(EVENTO_ALERTA('PERDIDA'));
            expect(quitar).toHaveBeenCalledWith(primerTemporizador);
            s.detener();
        });
    });

    describe('pausa del cierre automático (hallazgo 4)', () => {
        it('pausar(id) detiene el cierre y reanudar(id) lo reinicia con los 8 s completos', async () => {
            vi.useFakeTimers();
            const s = montar();
            esc.ponerRoles('ESTUDIANTE', []);
            esc.eventos$.next(EVENTO_RETIRADO());
            const id = s.avisos()[0].id;
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS - 1000);
            s.pausar(id);
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS * 3);
            expect(s.avisos().length).toBe(1);
            s.reanudar(id);
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS - 1);
            expect(s.avisos().length).toBe(1);
            await vi.advanceTimersByTimeAsync(1);
            expect(s.avisos().length).toBe(0);
        });

        it('con puntero y foco a la vez, solo reanuda cuando se sueltan ambos', async () => {
            vi.useFakeTimers();
            const s = montar();
            esc.ponerRoles('ESTUDIANTE', []);
            esc.eventos$.next(EVENTO_RETIRADO());
            const id = s.avisos()[0].id;
            s.pausar(id);
            s.pausar(id);
            s.reanudar(id);
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS * 2);
            expect(s.avisos().length).toBe(1);
            s.reanudar(id);
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS);
            expect(s.avisos().length).toBe(0);
        });

        it('reanudar de más no deja una cuenta negativa ni programa un segundo temporizador', async () => {
            vi.useFakeTimers();
            const s = montar();
            esc.ponerRoles('ESTUDIANTE', []);
            esc.eventos$.next(EVENTO_RETIRADO());
            const id = s.avisos()[0].id;
            s.reanudar(id);
            s.reanudar('no-existe');
            s.pausar('no-existe');
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS);
            expect(s.avisos().length).toBe(0);
        });
    });
});

describe('DEUDA-001 P4b auditoría: AvisosTiempoRealComponent', () => {
    let fixture: ComponentFixture<AvisosTiempoRealComponent>;
    let esc: ReturnType<typeof crearEscenario>;
    let el: HTMLElement;
    let servicio: AvisosTiempoRealService;

    beforeEach(() => {
        esc = crearEscenario('ESTUDIANTE');
        TestBed.configureTestingModule({
            imports: [AvisosTiempoRealComponent],
            providers: [
                provideRouter([{ path: 'app/estudiante/mis-materias/materias', component: DestinoAuditoriaComponent }]),
                { provide: RealtimeService, useValue: esc.realtimeStub },
                { provide: AuthService, useValue: esc.authStub },
            ],
        });
        fixture = TestBed.createComponent(AvisosTiempoRealComponent);
        servicio = TestBed.inject(AvisosTiempoRealService);
        el = fixture.nativeElement as HTMLElement;
        document.body.appendChild(el);
        fixture.detectChanges();
    });

    afterEach(() => el.remove());

    const tarjetas = () => Array.from(el.querySelectorAll<HTMLElement>('[data-testid="aviso-tiempo-real"]'));
    const emitir = (e: ReturnType<typeof EVENTO_RETIRADO>) => {
        esc.eventos$.next(e);
        fixture.detectChanges();
    };

    describe('capa y posición (hallazgo 3 de la revisión: layout)', () => {
        it('va abajo a la derecha y por encima de los modales y del toast (z-[65])', () => {
            emitir(EVENTO_RETIRADO());
            const pila = el.querySelector<HTMLElement>('[data-testid="avisos-pila"]');
            expect(pila).not.toBeNull();
            const clases = pila?.className ?? '';
            expect(clases).toContain('fixed');
            expect(clases).toContain('bottom-4');
            expect(clases).toContain('right-4');
            expect(clases).toContain('z-[65]');
            expect(clases).not.toContain('top-');
        });
    });

    describe('región viva (hallazgo 4)', () => {
        it('la región aria-live es no atómica y solo repite el texto, sin enlaces ni botones', () => {
            emitir(EVENTO_RETIRADO());
            const region = el.querySelector<HTMLElement>('[data-testid="avisos-tiempo-real"]');
            expect(region?.getAttribute('aria-atomic')).toBe('false');
            expect(region?.querySelector('a, button')).toBeNull();
            expect((region?.textContent ?? '').trim().length).toBeGreaterThan(0);
            expect(tarjetas()[0].closest('[data-testid="avisos-tiempo-real"]')).toBeNull();
        });
    });

    describe('foco y pausa (hallazgo 4)', () => {
        it('el botón de cierre tiene anillo de foco visible', () => {
            emitir(EVENTO_RETIRADO());
            const boton = tarjetas()[0].querySelector<HTMLElement>('[data-testid="aviso-cerrar"]');
            expect(boton?.className).toContain('focus-visible:ring');
            expect(boton?.className).not.toContain('focus:outline-none');
        });

        it('con el puntero encima pausa el cierre y al salir lo reanuda', async () => {
            vi.useFakeTimers();
            emitir(EVENTO_RETIRADO());
            const tarjeta = tarjetas()[0];
            tarjeta.dispatchEvent(new MouseEvent('mouseenter'));
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS * 2);
            expect(servicio.avisos().length).toBe(1);
            tarjeta.dispatchEvent(new MouseEvent('mouseleave'));
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS);
            expect(servicio.avisos().length).toBe(0);
        });

        it('con el foco dentro pausa el cierre y al salir el foco lo reanuda', async () => {
            vi.useFakeTimers();
            emitir(EVENTO_RETIRADO());
            const tarjeta = tarjetas()[0];
            tarjeta.dispatchEvent(new FocusEvent('focusin', { bubbles: true }));
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS * 2);
            expect(servicio.avisos().length).toBe(1);
            tarjeta.dispatchEvent(new FocusEvent('focusout', { bubbles: true, relatedTarget: document.body }));
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS);
            expect(servicio.avisos().length).toBe(0);
        });

        it('al cerrar con el foco dentro lo lleva al contenido principal, no al body', () => {
            const principal = document.createElement('main');
            principal.id = 'contenido-principal';
            principal.tabIndex = -1;
            document.body.appendChild(principal);
            try {
                emitir(EVENTO_RETIRADO());
                const boton = tarjetas()[0].querySelector<HTMLButtonElement>('[data-testid="aviso-cerrar"]');
                boton?.focus();
                expect(document.activeElement).toBe(boton ?? null);
                boton?.click();
                fixture.detectChanges();
                expect(tarjetas().length).toBe(0);
                expect(document.activeElement).toBe(principal);
            }
            finally {
                principal.remove();
            }
        });

        it('al cerrar uno con otro aviso visible, el foco pasa al botón del siguiente', () => {
            emitir(EVENTO_RETIRADO());
            emitir(EVENTO_RECLAMO_RESUELTO());
            const botones = tarjetas().map((t) => t.querySelector<HTMLButtonElement>('[data-testid="aviso-cerrar"]'));
            botones[0]?.focus();
            botones[0]?.click();
            fixture.detectChanges();
            expect(tarjetas().length).toBe(1);
            expect(document.activeElement).toBe(tarjetas()[0].querySelector('[data-testid="aviso-cerrar"]'));
        });

        it('si el foco no estaba dentro del aviso, cerrar no se lo roba', () => {
            const otro = document.createElement('button');
            document.body.appendChild(otro);
            try {
                emitir(EVENTO_RETIRADO());
                otro.focus();
                servicio.cerrar(servicio.avisos()[0].id);
                fixture.detectChanges();
                expect(document.activeElement).toBe(otro);
            }
            finally {
                otro.remove();
            }
        });
    });
});
