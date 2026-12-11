import { TestBed } from '@angular/core/testing';
import { Subject } from 'rxjs';
import { RealtimeService } from './realtime.service';
import { REALTIME_TRANSPORT, REALTIME_USUARIO_TRANSPORT } from './contract/realtime-transport';
import { RealtimeEvent } from './model/realtime-event.model';

/** DEUDA-001 P4b, hallazgo 3: `userEvents()` entrega solo el canal del usuario (sin el del grupo). */
describe('RealtimeService.userEvents (DEUDA-001 P4b)', () => {
    const grupo$ = new Subject<RealtimeEvent>();
    const usuario$ = new Subject<RealtimeEvent>();
    const evento = (type: string, eventId: string): RealtimeEvent => ({ eventId, type, occurredAt: '2026-12-05T15:00:00Z', correlationId: null, payload: {} });

    function servicio(): RealtimeService {
        const transporte = (eventos$: Subject<RealtimeEvent>) => ({
            start: vi.fn().mockName("T.start"),
            stop: vi.fn().mockName("T.stop"),
            events$: eventos$.asObservable(), connectionState$: new Subject<never>()
        });
        TestBed.configureTestingModule({
            providers: [
                { provide: REALTIME_TRANSPORT, useValue: transporte(grupo$) },
                { provide: REALTIME_USUARIO_TRANSPORT, useValue: transporte(usuario$) },
            ],
        });
        return TestBed.inject(RealtimeService);
    }

    it('emite los eventos del canal del usuario y no los del grupo', () => {
        const recibidos: string[] = [];
        servicio().userEvents().subscribe((e) => recibidos.push(e.eventId));
        grupo$.next(evento('SESION_CANCELADA', 'g-1'));
        usuario$.next(evento('SESION_CANCELADA', 'u-1'));
        expect(recibidos).toEqual(['u-1']);
    });
});
