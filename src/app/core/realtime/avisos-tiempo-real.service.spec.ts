import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { AuthService } from '../services/auth.service';
import { registrarTextoCatalogo, reiniciarCatalogoMensajesUi } from '../messages/catalogo-mensajes-ui';
import { RealtimeService } from './realtime.service';
import { AvisosTiempoRealService } from './avisos-tiempo-real.service';
import { CODIGOS_AVISO, DURACION_AVISO_MS, EVENTO_ALERTA, EVENTO_RECLAMO_RESUELTO, EVENTO_RETIRADO, EVENTO_SESION_CANCELADA, RUTAS_AVISO, crearEscenario, evento, textoUi, } from './avisos-tiempo-real.testing';
import { UserRole } from '../models/user.model';

/**
 * DEUDA-001 P4b, TD-083: servicio global que, ante un evento SSE relevante del estudiante, publica un aviso (toast) con
 * texto del catálogo de mensajes UI y enlace a la pantalla del evento. Sin campana, sin historial, sin polling.
 */
describe('DEUDA-001 P4b TD-083: AvisosTiempoRealService', () => {
    let url: string;
    let esc: ReturnType<typeof crearEscenario>;

    function montar(rol: UserRole | null = 'ESTUDIANTE', urlActual = '/app/dashboard'): AvisosTiempoRealService {
        url = urlActual;
        esc = crearEscenario(rol);
        TestBed.configureTestingModule({
            providers: [
                { provide: RealtimeService, useValue: esc.realtimeStub },
                { provide: AuthService, useValue: esc.authStub },
                { provide: Router, useValue: { get url() { return url; } } },
            ],
        });
        const servicio = TestBed.inject(AvisosTiempoRealService);
        servicio.iniciar();
        return servicio;
    }

    afterEach(() => reiniciarCatalogoMensajesUi());

    describe('suscripción', () => {
        it('iniciar() se suscribe una sola vez al flujo SSE, aunque se llame varias veces', () => {
            const s = montar();
            s.iniciar();
            s.iniciar();
            expect(esc.eventos$.observed).toBe(true);
            expect(esc.eventos$.observers.length).toBe(1);
        });

        it('detener() cancela la suscripción y deja de publicar avisos', () => {
            const s = montar();
            s.detener();
            expect(esc.eventos$.observed).toBe(false);
            esc.eventos$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(0);
        });

        it('un evento que llega solo por el canal del grupo no produce aviso (hallazgo 3)', () => {
            const s = montar();
            esc.grupo$.next(EVENTO_SESION_CANCELADA());
            esc.grupo$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(0);
            expect(esc.grupo$.observed).toBe(false);
        });

        it('sin avisos al arrancar', () => {
            expect(montar().avisos()).toEqual([]);
        });
    });

    describe('los cuatro eventos del usuario muestran su aviso con enlace', () => {
        const casos: ReadonlyArray<{
            nombre: string;
            evento: () => ReturnType<typeof evento>;
            codigo: string;
            ruta: string;
        }> = [
            { nombre: 'RECLAMO_ASISTENCIA_RESUELTO', evento: EVENTO_RECLAMO_RESUELTO, codigo: CODIGOS_AVISO.RECLAMO_RESUELTO, ruta: RUTAS_AVISO.RECLAMO_ASISTENCIA_RESUELTO },
            { nombre: 'ESTUDIANTE_RETIRADO', evento: EVENTO_RETIRADO, codigo: CODIGOS_AVISO.ESTUDIANTE_RETIRADO, ruta: RUTAS_AVISO.ESTUDIANTE_RETIRADO },
            { nombre: 'SESION_CANCELADA', evento: EVENTO_SESION_CANCELADA, codigo: CODIGOS_AVISO.SESION_CANCELADA, ruta: RUTAS_AVISO.SESION_CANCELADA },
            { nombre: 'ALERTA_INASISTENCIA (ADVERTENCIA)', evento: () => EVENTO_ALERTA('ADVERTENCIA'), codigo: CODIGOS_AVISO.ALERTA_RIESGO, ruta: RUTAS_AVISO.ALERTA_INASISTENCIA },
            { nombre: 'ALERTA_INASISTENCIA (PERDIDA)', evento: () => EVENTO_ALERTA('PERDIDA'), codigo: CODIGOS_AVISO.ALERTA_PERDIDA, ruta: RUTAS_AVISO.ALERTA_INASISTENCIA },
        ];

        for (const caso of casos) {
            it(`${caso.nombre}: un aviso con el texto del catálogo y enlace a ${caso.ruta}`, () => {
                const s = montar();
                esc.eventos$.next(caso.evento());
                const avisos = s.avisos();
                expect(avisos.length).toBe(1);
                expect(avisos[0].texto).toBe(textoUi(caso.codigo));
                expect(avisos[0].textoEnlace).toBe(textoUi(CODIGOS_AVISO.ENLACE));
                expect(avisos[0].ruta).toBe(caso.ruta);
                expect(avisos[0].id).toBeTruthy();
            });

            it(`${caso.nombre}: el texto sale del catálogo remoto, no de un literal`, () => {
                registrarTextoCatalogo(caso.codigo, 'Texto del catálogo remoto');
                const s = montar();
                esc.eventos$.next(caso.evento());
                expect(s.avisos()[0].texto).toBe('Texto del catálogo remoto');
            });
        }

        it('dos eventos seguidos dejan dos avisos con ids distintos, el más reciente al final', () => {
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
            const avisos = s.avisos();
            expect(avisos.map((a) => a.ruta)).toEqual([RUTAS_AVISO.ESTUDIANTE_RETIRADO, RUTAS_AVISO.RECLAMO_ASISTENCIA_RESUELTO]);
            expect(new Set(avisos.map((a) => a.id)).size).toBe(2);
        });
    });

    describe('variantes de ALERTA_INASISTENCIA', () => {
        it('riesgo (ADVERTENCIA) y pérdida (PERDIDA) tienen textos distintos', () => {
            const s = montar();
            esc.eventos$.next(EVENTO_ALERTA('ADVERTENCIA'));
            esc.eventos$.next(EVENTO_ALERTA('PERDIDA'));
            const [riesgo, perdida] = s.avisos();
            expect(riesgo.texto).not.toBe(perdida.texto);
            expect(riesgo.texto).toBe(textoUi(CODIGOS_AVISO.ALERTA_RIESGO));
            expect(perdida.texto).toBe(textoUi(CODIGOS_AVISO.ALERTA_PERDIDA));
        });

        it('un tipo de alerta desconocido no muestra aviso (el cliente no adivina)', () => {
            const s = montar();
            esc.eventos$.next(EVENTO_ALERTA('OTRO'));
            esc.eventos$.next(evento('ALERTA_INASISTENCIA', null));
            expect(s.avisos().length).toBe(0);
        });
    });

    describe('sin duplicar si la pantalla del evento ya está abierta', () => {
        it('no avisa cuando la ruta activa es la del evento', () => {
            const s = montar('ESTUDIANTE', RUTAS_AVISO.RECLAMO_ASISTENCIA_RESUELTO);
            esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
            expect(s.avisos().length).toBe(0);
        });

        it('ignora query y fragmento al comparar la ruta activa', () => {
            const s = montar('ESTUDIANTE', `${RUTAS_AVISO.ALERTA_INASISTENCIA}?pagina=2#tabla`);
            esc.eventos$.next(EVENTO_ALERTA('PERDIDA'));
            expect(s.avisos().length).toBe(0);
        });

        it('sí avisa si el estudiante está en otra pantalla, y solo de los eventos de otra pantalla', () => {
            const s = montar('ESTUDIANTE', RUTAS_AVISO.ESTUDIANTE_RETIRADO);
            esc.eventos$.next(EVENTO_RETIRADO());
            esc.eventos$.next(EVENTO_SESION_CANCELADA());
            expect(s.avisos().map((a) => a.ruta)).toEqual([RUTAS_AVISO.SESION_CANCELADA]);
        });

        it('evalúa la ruta en el momento del evento, no al iniciar', () => {
            const s = montar('ESTUDIANTE', '/app/dashboard');
            url = RUTAS_AVISO.SESION_CANCELADA;
            esc.eventos$.next(EVENTO_SESION_CANCELADA());
            expect(s.avisos().length).toBe(0);
        });
    });

    describe('eventos que no producen aviso', () => {
        it('otros tipos de evento, aunque lleguen por el canal del usuario', () => {
            const s = montar();
            for (const tipo of ['FALTA_SESION_AVISADA', 'TOMA_ABIERTA', 'RECLAMO_ASISTENCIA_RADICADO', 'RECLAMO_ASISTENCIA_RETIRADO', 'REVISION_CANCELACION_CREADA', 'PARAMETER_UPDATED']) {
                esc.eventos$.next(evento(tipo, {}));
            }
            expect(s.avisos().length).toBe(0);
        });

        it('un evento nulo o malformado no rompe el flujo ni crea aviso', () => {
            const s = montar();
            esc.eventos$.next(null as never);
            esc.eventos$.next({} as never);
            esc.eventos$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(1);
        });

        for (const rol of ['DOCENTE', 'COORDINADOR', 'DECANO', 'ADMINISTRADOR'] as UserRole[]) {
            it(`el rol ${rol} no recibe avisos: los cuatro eventos son acciones propias o pantallas de estudiante`, () => {
                const s = montar(rol);
                esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
                esc.eventos$.next(EVENTO_RETIRADO());
                esc.eventos$.next(EVENTO_SESION_CANCELADA());
                esc.eventos$.next(EVENTO_ALERTA('PERDIDA'));
                expect(s.avisos().length).toBe(0);
            });
        }

        it('sin sesión (usuario nulo) no hay avisos', () => {
            const s = montar(null);
            esc.eventos$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(0);
        });

        it('si el usuario deja de ser estudiante (cambio de sesión) deja de avisar', () => {
            const s = montar('ESTUDIANTE');
            esc.ponerRol('DOCENTE');
            esc.eventos$.next(EVENTO_RETIRADO());
            expect(s.avisos().length).toBe(0);
        });
    });

    describe('cierre del aviso y ausencia de polling', () => {
        it('cerrar(id) quita ese aviso y deja los demás', () => {
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
            const [primero, segundo] = s.avisos();
            s.cerrar(primero.id);
            expect(s.avisos().map((a) => a.id)).toEqual([segundo.id]);
            s.cerrar('no-existe');
            expect(s.avisos().length).toBe(1);
        });

        it('cada aviso se cierra solo a los 8 s con un único setTimeout', async () => {
            vi.useFakeTimers();
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS - 1);
            expect(s.avisos().length).toBe(1);
            await vi.advanceTimersByTimeAsync(1);
            expect(s.avisos().length).toBe(0);
        });

        it('el temporizador de cada aviso es independiente: el segundo dura sus 8 s completos', async () => {
            vi.useFakeTimers();
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            await vi.advanceTimersByTimeAsync(5000);
            esc.eventos$.next(EVENTO_RECLAMO_RESUELTO());
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS - 5000);
            expect(s.avisos().map((a) => a.ruta)).toEqual([RUTAS_AVISO.RECLAMO_ASISTENCIA_RESUELTO]);
            await vi.advanceTimersByTimeAsync(5000);
            expect(s.avisos().length).toBe(0);
        });

        it('cerrar(id) cancela su temporizador con clearTimeout (hallazgo 4)', () => {
            const poner = vi.spyOn(window, 'setTimeout');
            const quitar = vi.spyOn(window, 'clearTimeout');
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            const ids = vi.mocked(poner).mock.calls.map((args, i) => ({ args, returnValue: vi.mocked(poner).mock.results[i]?.value })).filter((c) => c.args[1] === DURACION_AVISO_MS).map((c) => c.returnValue);
            expect(ids.length).toBe(1);
            s.cerrar(s.avisos()[0].id);
            expect(s.avisos().length).toBe(0);
            expect(quitar).toHaveBeenCalledWith(ids[0]);
        });

        it('detener() cancela con clearTimeout los temporizadores pendientes (hallazgo 4)', () => {
            const poner = vi.spyOn(window, 'setTimeout');
            const quitar = vi.spyOn(window, 'clearTimeout');
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            esc.eventos$.next(EVENTO_SESION_CANCELADA());
            const ids = vi.mocked(poner).mock.calls.map((args, i) => ({ args, returnValue: vi.mocked(poner).mock.results[i]?.value })).filter((c) => c.args[1] === DURACION_AVISO_MS).map((c) => c.returnValue);
            expect(ids.length).toBe(2);
            s.detener();
            expect(s.avisos().length).toBe(0);
            for (const id of ids) {
                expect(quitar).toHaveBeenCalledWith(id);
            }
        });

        it('no programa ningún setInterval (sin polling)', async () => {
            vi.useFakeTimers();
            const intervalo = vi.spyOn(window, 'setInterval');
            const s = montar();
            esc.eventos$.next(EVENTO_RETIRADO());
            esc.eventos$.next(EVENTO_ALERTA('PERDIDA'));
            await vi.advanceTimersByTimeAsync(DURACION_AVISO_MS);
            s.detener();
            expect(intervalo).not.toHaveBeenCalled();
        });
    });
});
