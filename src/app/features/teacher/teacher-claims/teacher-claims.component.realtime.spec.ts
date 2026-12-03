import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { Subject, of } from 'rxjs';
import { TeacherClaimsComponent } from './teacher-claims.component';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';

describe('TeacherClaimsComponent: tiempo real (H-39)', () => {
  let eventos: Subject<RealtimeEvent>;
  let claims: jasmine.SpyObj<AttendanceClaimService>;

  const evento = (type: string): RealtimeEvent => ({ eventId: type, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent);

  beforeEach(() => {
    eventos = new Subject<RealtimeEvent>();
    claims = jasmine.createSpyObj<AttendanceClaimService>('AttendanceClaimService', ['getReclamosDocente']);
    claims.getReclamosDocente.and.returnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
    TestBed.configureTestingModule({
      imports: [TeacherClaimsComponent],
      providers: [
        { provide: AttendanceClaimService, useValue: claims },
        { provide: ToastService, useValue: jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'warning', 'info']) },
        { provide: RealtimeService, useValue: { allEvents: () => eventos.asObservable() } },
      ],
    });
  });

  it('recarga la página vigente de la bandeja y el contador de pendientes al radicar, retirar o resolver un reclamo', fakeAsync(() => {
    const fixture = TestBed.createComponent(TeacherClaimsComponent);
    fixture.detectChanges();
    fixture.componentInstance.pagina.set(2);

    for (const tipo of ['RECLAMO_ASISTENCIA_RADICADO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RESUELTO']) {
      claims.getReclamosDocente.calls.reset();
      eventos.next(evento(tipo));
      tick(500);
      const filtros = (claims.getReclamosDocente.calls.allArgs() as unknown as [{ estado?: string; pagina: number }][]).map(([filtro]) => filtro);
      expect(filtros.length).toBeGreaterThan(0);
      expect(filtros[0].pagina).toBe(2);
      // Con el filtro «Todos» el contador de pendientes se vuelve a consultar con estado P.
      expect(filtros.some((filtro) => filtro.estado === 'P')).toBeTrue();
    }
  }));

  it('ignora los eventos de otros tipos y no recarga mientras se resuelve un reclamo', fakeAsync(() => {
    const fixture = TestBed.createComponent(TeacherClaimsComponent);
    fixture.detectChanges();
    claims.getReclamosDocente.calls.reset();

    eventos.next(evento('SESION_SOLICITUD_CREADA'));
    tick(500);
    expect(claims.getReclamosDocente).not.toHaveBeenCalled();

    fixture.componentInstance.vistaActual.set('RESOLUCION');
    eventos.next(evento('RECLAMO_ASISTENCIA_RADICADO'));
    tick(500);
    expect(claims.getReclamosDocente).not.toHaveBeenCalled();
  }));

  it('deja de escuchar al destruir la pantalla', fakeAsync(() => {
    const fixture = TestBed.createComponent(TeacherClaimsComponent);
    fixture.detectChanges();
    fixture.destroy();
    claims.getReclamosDocente.calls.reset();

    eventos.next(evento('RECLAMO_ASISTENCIA_RESUELTO'));
    tick(500);
    expect(claims.getReclamosDocente).not.toHaveBeenCalled();
  }));
});
