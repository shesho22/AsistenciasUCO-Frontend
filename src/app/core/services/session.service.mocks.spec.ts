import { ObservedValueOf } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { SessionService } from './session.service';
import { environment } from '../../../environments/environment';
import { SessionTimeZoneService } from './session-timezone.service';

describe('SessionService: rama de mocks, validación de horario y detalle de sesión', () => {
  let service: SessionService;
  let http: HttpTestingController;
  let envPrevio: Window['env'];

  beforeEach(() => {
    TestBed.configureTestingModule({
      providers: [SessionService, provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    service = TestBed.inject(SessionService);
    http = TestBed.inject(HttpTestingController);
    TestBed.inject(SessionTimeZoneService).setManualTimeZone('UTC');
    envPrevio = window.env;
    vi.useFakeTimers();
  });

  afterEach(() => {
    window.env = envPrevio;
    vi.useRealTimers();
    http.verify();
  });

  const base = { date: '2026-09-23', startTime: '08:00', endTime: '10:00' };

  it('getSession consulta GET /sesiones/{id} y entrega la sesión mapeada', () => {
    let id = '';
    service.getSession('ses-9').subscribe((r) => (id = r.datos.id));
    const req = http.expectOne(`${environment.apiV2Url}/sesiones/ses-9`);
    expect(req.request.method).toBe('GET');
    req.flush({
      exitoso: true,
      datos: {
        sesion: 'ses-9',
        grupo: 'grupo-1',
        nombre: 'Sesión 9',
        numero: 9,
        codigo: 'S9',
        numeroSemana: 1,
        fechaHoraInicioUtc: '2026-08-25T13:00:00Z',
        fechaHoraFinUtc: '2026-08-25T15:00:00Z',
      },
    });
    expect(id).toBe('ses-9');
  });

  it('createSession rechaza una sesión cuyo inicio y fin son iguales sin llamar al servidor', () => {
    let mensaje = '';
    service.createSession('g1', { title: 'Sesión', date: base.date, startTime: '08:00', endTime: '08:00' }).subscribe({
      error: (e: Error) => (mensaje = e.message),
    });
    expect(mensaje).toContain('La hora de fin debe ser posterior');
    http.expectNone(() => true);
  });

  it('updateSession rechaza una sesión cuyo inicio y fin son iguales sin llamar al servidor', () => {
    let mensaje = '';
    service.updateSession('g1', 's1', { title: 'Sesión', date: base.date, startTime: '09:00', endTime: '09:00' }).subscribe({
      error: (e: Error) => (mensaje = e.message),
    });
    expect(mensaje).toContain('La hora de fin debe ser posterior');
    http.expectNone(() => true);
  });

  it('con mocks, crear programa la sesión en el grupo y getSessionsByGroup la devuelve numerada', async () => {
    window.env = { USE_MOCKS: 'true' };
    let creada: ObservedValueOf<ReturnType<typeof service.createSession>> | undefined;
    service.createSession('grupo-mock', { title: 'Mi sesión', ...base }).subscribe((r) => (creada = r));
    await vi.advanceTimersByTimeAsync(250);
    expect(creada?.exitoso).toBe(true);
    expect(creada?.mensaje).toContain('Sesión #1');

    service.createSession('grupo-mock', { title: 'Otra sesión', ...base }).subscribe();
    await vi.advanceTimersByTimeAsync(250);

    let lista: ObservedValueOf<ReturnType<typeof service.getSessionsByGroup>>['datos'] = [];
    service.getSessionsByGroup('grupo-mock').subscribe((r) => (lista = r.datos));
    await vi.advanceTimersByTimeAsync(200);
    expect(lista.map((s) => s.sessionNumber)).toEqual([1, 2]);
    expect(lista[1].title).toBe('Otra sesión');
  });

  it('con mocks, updateSession cambia solo el título y el horario de la sesión indicada', async () => {
    window.env = { USE_MOCKS: 'true' };
    service.createSession('grupo-mock', { title: 'Primera', ...base }).subscribe();
    await vi.advanceTimersByTimeAsync(250);
    service.createSession('grupo-mock', { title: 'Segunda', ...base }).subscribe();
    await vi.advanceTimersByTimeAsync(250);

    let respuesta: ObservedValueOf<ReturnType<typeof service.updateSession>> | undefined;
    service
      .updateSession('grupo-mock', 'mock-ses-1', { title: 'Primera ajustada', date: '2026-10-01', startTime: '11:00', endTime: '13:00' })
      .subscribe((r) => (respuesta = r));
    await vi.advanceTimersByTimeAsync(250);
    expect(respuesta).toEqual({ exitoso: true, datos: null });

    let lista: ObservedValueOf<ReturnType<typeof service.getSessionsByGroup>>['datos'] = [];
    service.getSessionsByGroup('grupo-mock').subscribe((r) => (lista = r.datos));
    await vi.advanceTimersByTimeAsync(200);
    expect(lista[0]).toMatchObject({ title: 'Primera ajustada', date: '2026-10-01', startTime: '11:00', endTime: '13:00' });
    expect(lista[1].title).toBe('Segunda');
  });
});
