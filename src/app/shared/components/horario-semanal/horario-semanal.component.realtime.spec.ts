import { TestBed, fakeAsync, tick } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject } from 'rxjs';
import { HorarioSemanalComponent } from './horario-semanal.component';
import { SessionTimeZoneService } from '../../../core/services/session-timezone.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';
import { environment } from '../../../../environments/environment';

describe('HorarioSemanalComponent: tiempo real (H-39)', () => {
  let eventos: Subject<RealtimeEvent>;
  let http: HttpTestingController;
  const url = `${environment.apiUrl}/estudiante/sesiones/calendario`;

  const evento = (type: string): RealtimeEvent => ({ eventId: type, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent);

  beforeEach(() => {
    eventos = new Subject<RealtimeEvent>();
    TestBed.configureTestingModule({
      imports: [HorarioSemanalComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: RealtimeService, useValue: { allEvents: () => eventos.asObservable() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    const zona = TestBed.inject(SessionTimeZoneService);
    zona.zone.set('America/Bogota');
    spyOn(zona, 'currentDate').and.returnValue('2026-11-18');
  });

  afterEach(() => http.verify());

  it('vuelve a pedir la semana vigente al cancelarse o crearse una sesión, sin recargar la pantalla', fakeAsync(() => {
    const fixture = TestBed.createComponent(HorarioSemanalComponent);
    fixture.componentRef.setInput('rol', 'ESTUDIANTE');
    fixture.detectChanges();
    http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [] });

    eventos.next(evento('OTRO_EVENTO'));
    tick(500);
    http.expectNone((r) => r.url === url);

    for (const tipo of ['SESION_CANCELADA', 'SESION_MANUAL_CREADA']) {
      eventos.next(evento(tipo));
      tick(500);
      const req = http.expectOne((r) => r.url === url);
      expect(req.request.params.get('desde')).toBe('2026-11-16');
      expect(req.request.params.get('hasta')).toBe('2026-11-22');
      req.flush({ exitoso: true, datos: [] });
    }
  }));

  it('deja de escuchar al destruir la pantalla', fakeAsync(() => {
    const fixture = TestBed.createComponent(HorarioSemanalComponent);
    fixture.componentRef.setInput('rol', 'ESTUDIANTE');
    fixture.detectChanges();
    http.expectOne((r) => r.url === url).flush({ exitoso: true, datos: [] });
    fixture.destroy();

    eventos.next(evento('SESION_CANCELADA'));
    tick(500);
    http.expectNone((r) => r.url === url);
  }));
});
