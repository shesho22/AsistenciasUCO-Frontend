import { DestroyRef } from '@angular/core';
import { Subject } from 'rxjs';
import { RealtimeEvent } from './model/realtime-event.model';
import { RealtimeConnectionState } from './model/realtime-connection-state.model';
import { RealtimeService } from './realtime.service';
import { EVENTOS_CALENDARIO_SESIONES, EVENTOS_RECLAMOS, EVENTOS_RETIRO_MATRICULA, EVENTOS_SOLICITUDES_SESION, recargarPorEventos, } from './recargar-por-eventos';

function evento(type: string, eventId = type): RealtimeEvent {
    return { eventId, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent;
}

describe('recargarPorEventos (H-39)', () => {
    let eventos: Subject<RealtimeEvent>;
    let realtime: Pick<RealtimeService, 'allEvents'>;
    let destruir: (() => void)[];
    let destroyRef: DestroyRef;

    beforeEach(() => {
        eventos = new Subject<RealtimeEvent>();
        realtime = { allEvents: () => eventos.asObservable() };
        destruir = [];
        destroyRef = { onDestroy: (fn: () => void) => { destruir.push(fn); return () => undefined; } } as unknown as DestroyRef;
    });

    it('recarga una vez al recibir un evento de los tipos pedidos, sin sondear', async () => {
        vi.useFakeTimers();
        const recargar = vi.fn().mockName('recargar');
        recargarPorEventos(realtime as RealtimeService, destroyRef, ['A', 'B'], recargar);
        await vi.advanceTimersByTimeAsync(1000);
        expect(recargar).not.toHaveBeenCalled();

        eventos.next(evento('A'));
        await vi.advanceTimersByTimeAsync(500);
        expect(recargar).toHaveBeenCalledTimes(1);
    });

    it('ignora los eventos de otros tipos y los eventos sin tipo', async () => {
        vi.useFakeTimers();
        const recargar = vi.fn().mockName('recargar');
        recargarPorEventos(realtime as RealtimeService, destroyRef, ['A'], recargar);
        eventos.next(evento('OTRO'));
        eventos.next(undefined as unknown as RealtimeEvent);
        await vi.advanceTimersByTimeAsync(500);
        expect(recargar).not.toHaveBeenCalled();
    });

    it('agrupa una ráfaga de eventos en una sola recarga', async () => {
        vi.useFakeTimers();
        const recargar = vi.fn().mockName('recargar');
        recargarPorEventos(realtime as RealtimeService, destroyRef, ['A'], recargar);
        eventos.next(evento('A', '1'));
        eventos.next(evento('A', '2'));
        eventos.next(evento('A', '3'));
        await vi.advanceTimersByTimeAsync(500);
        expect(recargar).toHaveBeenCalledTimes(1);
    });

    it('deja de escuchar al destruir el componente', async () => {
        vi.useFakeTimers();
        const recargar = vi.fn().mockName('recargar');
        recargarPorEventos(realtime as RealtimeService, destroyRef, ['A'], recargar);
        destruir.forEach((fn) => fn());
        eventos.next(evento('A'));
        await vi.advanceTimersByTimeAsync(500);
        expect(recargar).not.toHaveBeenCalled();
    });

    describe('E2E ola 3 F-05: ponerse al día tras perder la conexión', () => {
        let grupo: Subject<RealtimeConnectionState>;
        let usuario: Subject<RealtimeConnectionState>;
        let conEstados: RealtimeService;

        beforeEach(() => {
            grupo = new Subject<RealtimeConnectionState>();
            usuario = new Subject<RealtimeConnectionState>();
            conEstados = {
                allEvents: () => eventos.asObservable(),
                connectionState$: grupo.asObservable(),
                userConnectionState$: usuario.asObservable(),
            } as unknown as RealtimeService;
        });

        it('recarga una vez cuando el canal del usuario vuelve a conectarse', async () => {
            vi.useFakeTimers();
            const recargar = vi.fn().mockName('recargar');
            recargarPorEventos(conEstados, destroyRef, ['A'], recargar);
            usuario.next('CONNECTING');
            usuario.next('CONNECTED');
            await vi.advanceTimersByTimeAsync(500);
            expect(recargar).not.toHaveBeenCalled();

            usuario.next('RECONNECTING');
            usuario.next('CONNECTED');
            await vi.advanceTimersByTimeAsync(500);
            expect(recargar).toHaveBeenCalledTimes(1);
        });

        it('recarga cuando vuelve el canal del grupo y agrupa la reconexión con un evento simultáneo', async () => {
            vi.useFakeTimers();
            const recargar = vi.fn().mockName('recargar');
            recargarPorEventos(conEstados, destroyRef, ['A'], recargar);
            grupo.next('ERROR');
            grupo.next('CONNECTED');
            eventos.next(evento('A'));
            await vi.advanceTimersByTimeAsync(500);
            expect(recargar).toHaveBeenCalledTimes(1);
        });
    });

    it('sin servicio realtime no hace nada', () => {
        expect(() => recargarPorEventos(null, destroyRef, ['A'], () => undefined)).not.toThrow();
    });

    it('las solicitudes de sesión se recargan con los tres tipos que cambian la lista', () => {
        expect([...EVENTOS_SOLICITUDES_SESION]).toEqual(['SESION_SOLICITUD_CREADA', 'SESION_SOLICITUD_RECHAZADA', 'SESION_MANUAL_CREADA']);
    });

    it('H-39: los reclamos se recargan con los tres eventos de reclamo, el retiro con el de retiro y el calendario con la cancelación', () => {
        expect([...EVENTOS_RECLAMOS]).toEqual(['RECLAMO_ASISTENCIA_RADICADO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RESUELTO']);
        expect([...EVENTOS_RETIRO_MATRICULA]).toEqual(['ESTUDIANTE_RETIRADO']);
        expect([...EVENTOS_CALENDARIO_SESIONES]).toEqual(['SESION_CANCELADA', 'SESION_MANUAL_CREADA']);
    });
});
