import { ObservedValueOf } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, } from '@angular/common/http/testing';
import { SessionService } from './session.service';
import { environment } from '../../../environments/environment';
import { SessionTimeZoneService } from './session-timezone.service';

describe('SessionService', () => {
    let service: SessionService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [SessionService, provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        service = TestBed.inject(SessionService);
        http = TestBed.inject(HttpTestingController);
        TestBed.inject(SessionTimeZoneService).setManualTimeZone('UTC');
    });

    afterEach(() => {
        http.verify();
        localStorage.removeItem('USE_MOCKS');
    });

    it('consulta exclusivamente GET /sesiones/grupo/{grupo}', () => {
        let mappedSession: {
            id: string;
            date: string;
            startTime: string;
            endTime: string;
        } | undefined;
        service
            .getSessionsByGroup('grupo-1')
            .subscribe((response) => (mappedSession = response.datos[0]));

        const request = http.expectOne(`${environment.apiV2Url}/sesiones/grupo/grupo-1`);
        expect(request.request.method).toBe('GET');
        request.flush({
            exitoso: true,
            total: 1,
            datos: [
                {
                    sesion: 'ses-1',
                    grupo: 'grupo-1',
                    nombre: 'Sesión 1',
                    numero: 1,
                    codigo: 'S1',
                    numeroSemana: 1,
                    codigoGrupo: 'G1',
                    nombreGrupo: 'Grupo 1',
                    estadoTemporal: 'CONFIRMADA',
                    fechaHoraInicio: '2026-09-16T08:00:00Z',
                    fechaHoraFin: '2026-09-16T10:00:00Z',
                },
            ],
        });

        expect(mappedSession).toEqual(expect.objectContaining({
            id: 'ses-1',
            date: '2026-09-16',
            startTime: '08:00',
            endTime: '10:00',
        }));
    });

    it('mapea instantes RFC3339 confirmados en la zona activa', () => {
        let mappedDate = '';

        service
            .getSessionsByGroup('grupo-1')
            .subscribe((response) => (mappedDate = response.datos[0].date));

        http.expectOne(`${environment.apiV2Url}/sesiones/grupo/grupo-1`).flush({
            exitoso: true,
            total: 1,
            datos: [
                {
                    sesion: 'ses-1',
                    grupo: 'grupo-1',
                    nombre: 'Sesión 1',
                    numero: 1,
                    codigo: 'S1',
                    numeroSemana: 1,
                    codigoGrupo: 'G1',
                    nombreGrupo: 'Grupo 1',
                    estadoTemporal: 'CONFIRMADA',
                    fechaHoraInicio: '2026-09-14T08:00:00Z',
                    fechaHoraFin: '2026-09-14T09:30:00Z',
                },
            ],
        });

        expect(mappedDate).toBe('2026-09-14');
    });

    it('propaga el error del GET sin invocar POST /sesiones/consultas', () => {
        let receivedError: unknown;
        service
            .getSessionsByGroup('grupo-1')
            .subscribe({ error: (error) => (receivedError = error) });

        http
            .expectOne(`${environment.apiV2Url}/sesiones/grupo/grupo-1`)
            .flush('error', { status: 500, statusText: 'Server Error' });

        expect(receivedError).toBeTruthy();
        http.expectNone(`${environment.apiUrl}/sesiones/consultas`);
    });

    // --- LB-001B.1B: retiro de topic/room/tipo/status sintéticos (DB source of truth cleanup) ---

    it('mapea la respuesta real de /sesiones/grupo sin topic/room/tipo/status sintéticos', () => {
        let mapped: unknown;
        service
            .getSessionsByGroup('grupo-1')
            .subscribe((response) => (mapped = response.datos[0]));

        http.expectOne(`${environment.apiV2Url}/sesiones/grupo/grupo-1`).flush({
            exitoso: true,
            total: 1,
            datos: [
                {
                    sesion: 'ses-1',
                    grupo: 'grupo-1',
                    nombre: 'Sesión 1',
                    numero: 1,
                    codigo: 'S1',
                    numeroSemana: 1,
                    codigoGrupo: 'G1',
                    nombreGrupo: 'Grupo 1',
                    estadoTemporal: 'CONFIRMADA',
                    fechaHoraInicio: '2026-09-16T08:00:00Z',
                    fechaHoraFin: '2026-09-16T10:00:00Z',
                },
            ],
        });

        // TARGET (PLAN.md LB-001B.1B, AS-IS #4): topic/status ya no se sintetizan en el mapeo real;
        // room/tipo nunca se asignaron en esta rama, se confirma que se mantienen ausentes.
        expect(mapped).not.toEqual(expect.objectContaining({ topic: expect.anything() }));
        expect((mapped as Record<string, unknown>)['status']).toBeUndefined();
        expect((mapped as Record<string, unknown>)['room']).toBeUndefined();
        expect((mapped as Record<string, unknown>)['tipo']).toBeUndefined();
    });

    it('los mocks de sesiones (rama useMocks) no inventan topic/room/tipo/status', async () => {
        vi.useFakeTimers();
        const prevEnv = (window as never)['env'];
        window.env = { USE_MOCKS: 'true' };
        let sessions: ObservedValueOf<ReturnType<typeof service.getSessionsByGroup>>['datos'] = [];
        service
            .getSessionsByGroup('crs-1')
            .subscribe((response) => (sessions = response.datos));

        await vi.advanceTimersByTimeAsync(200);

        expect(sessions.length).toBeGreaterThan(0);
        for (const session of sessions) {
            // Campos que ClassSession no declara: se leen sobre el objeto crudo para probar que el mock no los agrega.
            const crudo = session as unknown as Record<string, unknown>;
            expect(crudo['topic']).toBeUndefined();
            expect(crudo['room']).toBeUndefined();
            expect(crudo['tipo']).toBeUndefined();
            expect(crudo['status']).toBeUndefined();
        }
        window.env = prevEnv;
    });

    it('closeSession y cancelarSesion funcionan en modo HTTP', () => {
        service.closeSession('ses-1').subscribe((res) => {
            expect(res.exitoso).toBe(true);
        });
        const reqClose = http.expectOne(`${environment.apiUrl}/sesiones/cierres`);
        expect(reqClose.request.method).toBe('POST');
        reqClose.flush({ exitoso: true, datos: null });

        service.cancelarSesion('ses-1', 'Motivo fuerza mayor').subscribe((res) => {
            expect(res.exitoso).toBe(true);
        });
        const reqCancel = http.expectOne(`${environment.apiUrl}/docente/sesiones/ses-1/cancelar`);
        expect(reqCancel.request.method).toBe('PATCH');
        reqCancel.flush({ exitoso: true, datos: { id: 'ses-1' } });
    });
});
