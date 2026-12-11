import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { StudentClaimsComponent } from './student-claims.component';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';

describe('StudentClaimsComponent: tiempo real (H-39)', () => {
    let eventos: Subject<RealtimeEvent>;
    let claims: MockedObject<AttendanceClaimService>;

    const evento = (type: string): RealtimeEvent => ({ eventId: type, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent);

    beforeEach(() => {
        eventos = new Subject<RealtimeEvent>();
        claims = {
            getReclamosEstudiante: vi.fn().mockName("AttendanceClaimService.getReclamosEstudiante")
        } as unknown as MockedObject<AttendanceClaimService>;
        claims.getReclamosEstudiante.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
        TestBed.configureTestingModule({
            imports: [StudentClaimsComponent],
            providers: [
                { provide: AttendanceClaimService, useValue: claims },
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        warning: vi.fn().mockName("ToastService.warning"),
                        info: vi.fn().mockName("ToastService.info")
                    } },
                { provide: RealtimeService, useValue: { allEvents: () => eventos.asObservable() } },
            ],
        });
    });

    it('recarga la página vigente de sus reclamos cuando el docente los resuelve o cambia su estado', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(StudentClaimsComponent);
        fixture.detectChanges();
        fixture.componentInstance.pagina.set(2);

        for (const tipo of ['RECLAMO_ASISTENCIA_RESUELTO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RADICADO']) {
            claims.getReclamosEstudiante.mockClear();
            eventos.next(evento(tipo));
            await vi.advanceTimersByTimeAsync(500);
            expect(claims.getReclamosEstudiante).toHaveBeenCalledTimes(1);
            expect(vi.mocked(claims.getReclamosEstudiante).mock.calls[0][0].pagina).toBe(2);
        }
    });

    it('ignora los eventos de otros tipos y deja de escuchar al destruir la pantalla', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(StudentClaimsComponent);
        fixture.detectChanges();
        claims.getReclamosEstudiante.mockClear();

        eventos.next(evento('ESTUDIANTE_RETIRADO'));
        await vi.advanceTimersByTimeAsync(500);
        expect(claims.getReclamosEstudiante).not.toHaveBeenCalled();

        fixture.destroy();
        eventos.next(evento('RECLAMO_ASISTENCIA_RESUELTO'));
        await vi.advanceTimersByTimeAsync(500);
        expect(claims.getReclamosEstudiante).not.toHaveBeenCalled();
    });
});
