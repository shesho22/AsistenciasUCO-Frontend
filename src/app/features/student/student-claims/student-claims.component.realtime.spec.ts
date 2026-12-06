import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { StudentClaimsComponent } from './student-claims.component';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';

describe('StudentClaimsComponent: tiempo real (H-39)', () => {
  let eventos: Subject<RealtimeEvent>;
  let claims: jasmine.SpyObj<AttendanceClaimService>;

  const evento = (type: string): RealtimeEvent => ({ eventId: type, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent);

  beforeEach(() => {
    eventos = new Subject<RealtimeEvent>();
    claims = jasmine.createSpyObj<AttendanceClaimService>('AttendanceClaimService', ['getReclamosEstudiante']);
    claims.getReclamosEstudiante.and.returnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
    TestBed.configureTestingModule({
      imports: [StudentClaimsComponent],
      providers: [
        { provide: AttendanceClaimService, useValue: claims },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']) },
        { provide: RealtimeService, useValue: { allEvents: () => eventos.asObservable() } },
      ],
    });
  });

  it('recarga la página vigente de sus reclamos cuando el docente los resuelve o cambia su estado', fakeAsync(() => {
    const fixture = TestBed.createComponent(StudentClaimsComponent);
    fixture.detectChanges();
    fixture.componentInstance.pagina.set(2);

    for (const tipo of ['RECLAMO_ASISTENCIA_RESUELTO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RADICADO']) {
      claims.getReclamosEstudiante.calls.reset();
      eventos.next(evento(tipo));
      tick(500);
      expect(claims.getReclamosEstudiante).toHaveBeenCalledTimes(1);
      expect(claims.getReclamosEstudiante.calls.first().args[0].pagina).toBe(2);
    }
  }));

  it('ignora los eventos de otros tipos y deja de escuchar al destruir la pantalla', fakeAsync(() => {
    const fixture = TestBed.createComponent(StudentClaimsComponent);
    fixture.detectChanges();
    claims.getReclamosEstudiante.calls.reset();

    eventos.next(evento('ESTUDIANTE_RETIRADO'));
    tick(500);
    expect(claims.getReclamosEstudiante).not.toHaveBeenCalled();

    fixture.destroy();
    eventos.next(evento('RECLAMO_ASISTENCIA_RESUELTO'));
    tick(500);
    expect(claims.getReclamosEstudiante).not.toHaveBeenCalled();
  }));
});
