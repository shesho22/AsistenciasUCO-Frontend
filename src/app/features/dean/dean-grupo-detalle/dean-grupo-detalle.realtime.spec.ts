import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject } from 'rxjs';
import { DeanGrupoDetalleComponent } from './dean-grupo-detalle.component';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeConnectionState } from '../../../core/realtime/model/realtime-connection-state.model';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';
import { environment } from '../../../../environments/environment';

const API = environment.apiUrl;

describe('DeanGrupoDetalleComponent - Realtime SSE (C-F-54..C-F-56)', () => {
    let fixture: ComponentFixture<DeanGrupoDetalleComponent>;
    let http: HttpTestingController;
    let connectionState$: BehaviorSubject<RealtimeConnectionState>;
    let events$: Subject<RealtimeEvent>;
    let realtimeSpy: MockedObject<RealtimeService>;

    const grupoId = 'grp-dean-123';

    beforeEach(async () => {
        connectionState$ = new BehaviorSubject<RealtimeConnectionState>('DISCONNECTED');
        events$ = new Subject<RealtimeEvent>();

        realtimeSpy = {
            startForGroup: vi.fn().mockName("RealtimeService.startForGroup"),
            stop: vi.fn().mockName("RealtimeService.stop"),
            events: vi.fn().mockName("RealtimeService.events"),
            connectionState$: connectionState$.asObservable()
        } as unknown as MockedObject<RealtimeService>;
        realtimeSpy.events.mockReturnValue(events$.asObservable());

        await TestBed.configureTestingModule({
            imports: [DeanGrupoDetalleComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: RealtimeService, useValue: realtimeSpy },
                {
                    provide: ActivatedRoute,
                    useValue: {
                        snapshot: {
                            paramMap: convertToParamMap({ grupoId }),
                        },
                    },
                },
            ],
        }).compileComponents();

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanGrupoDetalleComponent);
    });

    afterEach(() => {
        http.verify();
    });

    it('C-F-54: al iniciar con effectiveGrupoId, invoca realtimeService.startForGroup con el id del grupo', () => {
        fixture.detectChanges();

        const reqGrupos = http.expectOne((r) => r.url === `${API}/decano/grupos/${grupoId}`);
        reqGrupos.flush({ exitoso: true, datos: null });

        const reqSesiones = http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`));
        reqSesiones.flush({ exitoso: true, datos: [], total: 0 });

        expect(realtimeSpy.startForGroup).toHaveBeenCalledWith(grupoId);
    });

    it('C-F-55: en reconexión o evento SSE relevante recarga sesiones con la secuencia canónica (exactamente 3 cargas)', () => {
        fixture.detectChanges();

        const reqGrupos = http.expectOne((r) => r.url === `${API}/decano/grupos/${grupoId}`);
        reqGrupos.flush({ exitoso: true, datos: null });

        // Carga 1: entrada
        const req1 = http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`));
        req1.flush({ exitoso: true, datos: [], total: 0 });

        // Primera conexión: CONNECTING -> CONNECTED no recarga
        connectionState$.next('CONNECTING');
        connectionState$.next('CONNECTED');
        http.expectNone((r) => r.url.includes(`${API}/decano/sesiones`));

        // Reconexión: RECONNECTING -> CONNECTED dispara Carga 2
        connectionState$.next('RECONNECTING');
        connectionState$.next('CONNECTED');
        const req2 = http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`));
        req2.flush({ exitoso: true, datos: [], total: 0 });

        // Evento SSE relevante: dispara Carga 3
        events$.next({
            eventId: 'evt-2',
            type: 'REVISION_CANCELACION_RESOLUCION',
            occurredAt: '2026-11-08T10:00:00Z',
            correlationId: null,
            payload: {
                idRevision: 'rev-2',
                idMatricula: 'mat-2',
                idGrupo: grupoId,
                idEstudiante: 'est-2',
                estado: 'CANCELADO_POR_INASISTENCIA',
            },
        });
        const req3 = http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`));
        req3.flush({ exitoso: true, datos: [], total: 0 });

        expect(req1).toBeTruthy();
        expect(req2).toBeTruthy();
        expect(req3).toBeTruthy();
        http.verify();
    });

    it('E2E ola 3: SESION_CANCELADA y SESION_MANUAL_CREADA recargan las sesiones del grupo', () => {
        fixture.detectChanges();
        http.expectOne((r) => r.url === `${API}/decano/grupos/${grupoId}`).flush({ exitoso: true, datos: null });
        http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`)).flush({ exitoso: true, datos: [], total: 0 });

        for (const type of ['SESION_CANCELADA', 'SESION_MANUAL_CREADA']) {
            events$.next({ eventId: `evt-${type}`, type, occurredAt: '2026-12-10T10:00:00Z', correlationId: null, payload: { idGrupo: grupoId } } as RealtimeEvent);
            http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`)).flush({ exitoso: true, datos: [], total: 0 });
        }
    });

    it('C-F-56: al destruir el componente invoca realtimeService.stop()', () => {
        fixture.detectChanges();

        const reqGrupos = http.expectOne((r) => r.url === `${API}/decano/grupos/${grupoId}`);
        reqGrupos.flush({ exitoso: true, datos: null });

        const reqSesiones = http.expectOne((r) => r.url.includes(`${API}/decano/sesiones`));
        reqSesiones.flush({ exitoso: true, datos: [], total: 0 });

        expect(realtimeSpy.stop).not.toHaveBeenCalled();

        fixture.destroy();
        expect(realtimeSpy.stop).toHaveBeenCalled();
    });
});
