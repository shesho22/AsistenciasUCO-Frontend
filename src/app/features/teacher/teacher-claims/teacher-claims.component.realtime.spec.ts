import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { TeacherClaimsComponent } from './teacher-claims.component';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';

describe('TeacherClaimsComponent: tiempo real (H-39)', () => {
    let eventos: Subject<RealtimeEvent>;
    let claims: MockedObject<AttendanceClaimService>;

    const evento = (type: string): RealtimeEvent => ({ eventId: type, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent);

    beforeEach(() => {
        eventos = new Subject<RealtimeEvent>();
        claims = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente")
        } as unknown as MockedObject<AttendanceClaimService>;
        claims.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
        TestBed.configureTestingModule({
            imports: [TeacherClaimsComponent],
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

    it('recarga la página vigente de la bandeja y el contador de pendientes al radicar, retirar o resolver un reclamo', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(TeacherClaimsComponent);
        fixture.detectChanges();
        fixture.componentInstance.pagina.set(2);

        for (const tipo of ['RECLAMO_ASISTENCIA_RADICADO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RESUELTO']) {
            claims.getReclamosDocente.mockClear();
            eventos.next(evento(tipo));
            await vi.advanceTimersByTimeAsync(500);
            const filtros = (vi.mocked(claims.getReclamosDocente).mock.calls as unknown as [
                {
                    estado?: string;
                    pagina: number;
                }
            ][]).map(([filtro]) => filtro);
            expect(filtros.length).toBeGreaterThan(0);
            expect(filtros[0].pagina).toBe(2);
            // Con el filtro «Todos» el contador de pendientes se vuelve a consultar con estado P.
            expect(filtros.some((filtro) => filtro.estado === 'P')).toBe(true);
        }
    });

    it('ignora los eventos de otros tipos y no recarga mientras se resuelve un reclamo', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(TeacherClaimsComponent);
        fixture.detectChanges();
        claims.getReclamosDocente.mockClear();

        eventos.next(evento('SESION_SOLICITUD_CREADA'));
        await vi.advanceTimersByTimeAsync(500);
        expect(claims.getReclamosDocente).not.toHaveBeenCalled();

        fixture.componentInstance.vistaActual.set('RESOLUCION');
        eventos.next(evento('RECLAMO_ASISTENCIA_RADICADO'));
        await vi.advanceTimersByTimeAsync(500);
        expect(claims.getReclamosDocente).not.toHaveBeenCalled();
    });

    it('deja de escuchar al destruir la pantalla', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(TeacherClaimsComponent);
        fixture.detectChanges();
        fixture.destroy();
        claims.getReclamosDocente.mockClear();

        eventos.next(evento('RECLAMO_ASISTENCIA_RESUELTO'));
        await vi.advanceTimersByTimeAsync(500);
        expect(claims.getReclamosDocente).not.toHaveBeenCalled();
    });
});
