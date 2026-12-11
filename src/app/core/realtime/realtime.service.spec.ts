import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { RealtimeService } from './realtime.service';
import { REALTIME_TRANSPORT, REALTIME_USUARIO_TRANSPORT, RealtimeTransport } from './contract/realtime-transport';
import { RealtimeEvent } from './model/realtime-event.model';
import { RealtimeConnectionState } from './model/realtime-connection-state.model';

describe('RealtimeService', () => {
    let service: RealtimeService;
    let events$: Subject<RealtimeEvent>;
    let state$: Subject<RealtimeConnectionState>;
    let transportSpy: MockedObject<RealtimeTransport>;
    let eventosUsuario$: Subject<RealtimeEvent>;
    let transporteUsuarioSpy: MockedObject<RealtimeTransport>;
    let estadoUsuario$: Subject<RealtimeConnectionState>;

    beforeEach(() => {
        events$ = new Subject<RealtimeEvent>();
        state$ = new Subject<RealtimeConnectionState>();
        transportSpy = {
            start: vi.fn().mockName("RealtimeTransport.start"),
            stop: vi.fn().mockName("RealtimeTransport.stop"),
            events$: events$.asObservable(), connectionState$: state$.asObservable()
        };

        eventosUsuario$ = new Subject<RealtimeEvent>();
        estadoUsuario$ = new Subject<RealtimeConnectionState>();
        transporteUsuarioSpy = {
            start: vi.fn().mockName("RealtimeUsuarioTransport.start"),
            stop: vi.fn().mockName("RealtimeUsuarioTransport.stop"),
            events$: eventosUsuario$.asObservable(), connectionState$: estadoUsuario$.asObservable()
        };

        TestBed.configureTestingModule({
            providers: [
                { provide: REALTIME_TRANSPORT, useValue: transportSpy },
                { provide: REALTIME_USUARIO_TRANSPORT, useValue: transporteUsuarioSpy },
            ],
        });

        service = TestBed.inject(RealtimeService);
    });

    function makeEvent(type: string, payload: unknown = {}): RealtimeEvent {
        return {
            eventId: 'evt-' + Math.random(),
            type,
            occurredAt: '2026-09-15T10:00:00Z',
            correlationId: null,
            payload,
        };
    }

    it('startForGroup() delega el scope al transporte', () => {
        service.startForGroup('g1');
        expect(transportSpy.start).toHaveBeenCalledTimes(1);
        expect(transportSpy.start).toHaveBeenCalledWith({ grupoId: 'g1' });
    });

    it('startForUser() abre el canal del usuario sin tocar el del grupo (TD-084)', () => {
        service.startForUser();
        expect(transporteUsuarioSpy.start).toHaveBeenCalledTimes(1);
        expect(transporteUsuarioSpy.start).toHaveBeenCalledWith({ canal: 'usuario' });
        expect(transportSpy.start).not.toHaveBeenCalled();
    });

    it('stop() cierra solo el grupo y stopUser() solo el canal del usuario', () => {
        service.stop();
        expect(transporteUsuarioSpy.stop).not.toHaveBeenCalled();
        service.stopUser();
        expect(transporteUsuarioSpy.stop).toHaveBeenCalledTimes(1);
        expect(transportSpy.stop).toHaveBeenCalledTimes(1);
    });

    it('allEvents() une ambos canales y entrega una sola vez el evento que llega por los dos', () => {
        const recibidos: string[] = [];
        service.allEvents().subscribe((evt) => recibidos.push(evt.eventId));
        const repetido = makeEvent('SESION_SOLICITUD_CREADA');

        events$.next(repetido);
        eventosUsuario$.next(repetido);
        eventosUsuario$.next({ ...makeEvent('FALTA_SESION_AVISADA'), eventId: 'solo-usuario' });
        events$.next({ ...makeEvent('SIN_ID'), eventId: '' });

        expect(recibidos).toEqual([repetido.eventId, 'solo-usuario', '']);
    });

    it('allEvents() olvida los ids más antiguos para no crecer sin límite', () => {
        const recibidos: string[] = [];
        service.allEvents().subscribe((evt) => recibidos.push(evt.eventId));
        const primero = { ...makeEvent('X'), eventId: 'id-0' };
        events$.next(primero);
        for (let i = 1; i <= 200; i++) {
            events$.next({ ...makeEvent('X'), eventId: 'id-' + i });
        }
        eventosUsuario$.next(primero);

        expect(recibidos.filter((id) => id === 'id-0')).toHaveLength(2);
    });

    it('events() y listenType() no entregan lo que llega por el canal del usuario (avisos de otros grupos)', () => {
        const todos: RealtimeEvent[] = [];
        const delTipo: RealtimeEvent[] = [];
        service.events().subscribe((evt) => todos.push(evt));
        service.listenType('ALERTA_INASISTENCIA').subscribe((evt) => delTipo.push(evt));

        eventosUsuario$.next(makeEvent('ALERTA_INASISTENCIA', { grupo: 'otro-grupo' }));
        events$.next(makeEvent('ALERTA_INASISTENCIA', { grupo: 'g1' }));

        expect(todos).toHaveLength(1);
        expect(delTipo).toHaveLength(1);
        expect((delTipo[0].payload as {
            grupo: string;
        }).grupo).toBe('g1');
    });

    it('expone userConnectionState$ del canal del usuario', () => {
        const estados: RealtimeConnectionState[] = [];
        service.userConnectionState$.subscribe((s) => estados.push(s));
        estadoUsuario$.next('RECONNECTING');
        estadoUsuario$.next('CONNECTED');
        expect(estados).toEqual(['RECONNECTING', 'CONNECTED']);
    });

    it('stop() delega en el transporte', () => {
        service.stop();
        expect(transportSpy.stop).toHaveBeenCalledTimes(1);
    });

    it('listenType entrega solo eventos del tipo solicitado', () => {
        const received: RealtimeEvent[] = [];
        service.listenType('ASISTENCIAS_SESION_ACTUALIZADAS').subscribe((evt) => received.push(evt));

        events$.next(makeEvent('OTRO_TIPO'));
        events$.next(makeEvent('ASISTENCIAS_SESION_ACTUALIZADAS'));
        events$.next(makeEvent('OTRO_TIPO'));

        expect(received).toHaveLength(1);
        expect(received[0].type).toBe('ASISTENCIAS_SESION_ACTUALIZADAS');
    });

    it('soporta múltiples subscribers independientes', () => {
        const a: RealtimeEvent[] = [];
        const b: RealtimeEvent[] = [];
        service.listenType('ASISTENCIAS_SESION_ACTUALIZADAS').subscribe((evt) => a.push(evt));
        service.events().subscribe((evt) => b.push(evt));

        events$.next(makeEvent('ASISTENCIAS_SESION_ACTUALIZADAS'));
        events$.next(makeEvent('OTRO_TIPO'));

        expect(a).toHaveLength(1);
        expect(b).toHaveLength(2);
    });

    it('expone connectionState$ del transporte', () => {
        const states: RealtimeConnectionState[] = [];
        service.connectionState$.subscribe((s) => states.push(s));

        state$.next('CONNECTING');
        state$.next('CONNECTED');

        expect(states).toEqual(['CONNECTING', 'CONNECTED']);
    });
});
