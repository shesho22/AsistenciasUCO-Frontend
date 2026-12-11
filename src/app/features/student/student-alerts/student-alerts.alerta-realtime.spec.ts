import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { Subject, of } from 'rxjs';
import { StudentAlertsComponent } from './student-alerts.component';
import { AlertaInasistenciaService } from '../../../core/services/alerta-inasistencia.service';
import { FaltaReclamableService } from '../../../core/services/falta-reclamable.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';

/** DEUDA-001 P4b, hallazgo 1: la pantalla de alertas se actualiza ante ALERTA_INASISTENCIA (el aviso global se suprime ahí). */
describe('StudentAlertsComponent: recarga por ALERTA_INASISTENCIA (DEUDA-001 P4b)', () => {
    it('vuelve a pedir las alertas al servidor y no recarga por otros eventos', () => {
        const eventos = new Subject<RealtimeEvent>();
        const alertas = {
            consultar: vi.fn().mockName("AlertaInasistenciaService.consultar")
        };
        alertas.consultar.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 15, totalElementos: 0, totalPaginas: 1 }));
        const faltas = {
            consultar: vi.fn().mockName("FaltaReclamableService.consultar")
        };
        faltas.consultar.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 20, totalElementos: 0, totalPaginas: 1 }));
        TestBed.configureTestingModule({
            imports: [StudentAlertsComponent],
            providers: [
                { provide: AlertaInasistenciaService, useValue: alertas },
                { provide: FaltaReclamableService, useValue: faltas },
                { provide: Router, useValue: {
                        navigate: vi.fn().mockName("Router.navigate")
                    } },
                { provide: RealtimeService, useValue: { allEvents: () => eventos.asObservable() } },
            ],
        });
        TestBed.createComponent(StudentAlertsComponent).detectChanges();
        expect(alertas.consultar).toHaveBeenCalledTimes(1);
        eventos.next({ eventId: 'e1', type: 'ALERTA_INASISTENCIA', occurredAt: '2026-12-05T15:00:00Z', correlationId: null, payload: { tipo: 'PERDIDA' } });
        expect(alertas.consultar).toHaveBeenCalledTimes(2);
        eventos.next({ eventId: 'e2', type: 'OTRO_EVENTO', occurredAt: '2026-12-05T15:00:00Z', correlationId: null, payload: {} });
        expect(alertas.consultar).toHaveBeenCalledTimes(2);
    });
});
