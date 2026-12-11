import type { Mock, MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { BehaviorSubject, Subject, of } from 'rxjs';
import { StudentCoursesComponent } from './student-courses.component';
import { StudentManagementService } from '../../../core/services/student-management.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConsultasTransversalesService } from '../../../core/services/consultas-transversales.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeConnectionState } from '../../../core/realtime/model/realtime-connection-state.model';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { crearMateria } from '../../../core/testing/student-portal.fixtures';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';

/** PAG-SERVIDOR lote 1: página única de GET /estudiante/materias/paginadas. */
const paginaApi = <T>(elementos: T[]) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 12, totalElementos: elementos.length, totalPaginas: 1,
});

describe('StudentCoursesComponent - avisos en tiempo real (DEC-064)', () => {
    let component: StudentCoursesComponent;
    let claims: MockedObject<AttendanceClaimService>;
    let toast: MockedObject<ToastService>;
    let realtime: MockedObject<RealtimeService>;
    let events$: Subject<RealtimeEvent>;
    let estado$: BehaviorSubject<RealtimeConnectionState>;
    const materia = crearMateria();

    function evento(type: string, payload: unknown): RealtimeEvent {
        return { eventId: 'e', type, occurredAt: '2026-11-09T10:00:00Z', correlationId: null, payload };
    }

    beforeEach(() => {
        events$ = new Subject<RealtimeEvent>();
        estado$ = new BehaviorSubject<RealtimeConnectionState>('DISCONNECTED');
        realtime = {
            startForGroup: vi.fn().mockName("RealtimeService.startForGroup"),
            stop: vi.fn().mockName("RealtimeService.stop"),
            events: vi.fn().mockName("RealtimeService.events"),
            connectionState$: estado$.asObservable()
        } as unknown as MockedObject<RealtimeService>;
        realtime.events.mockReturnValue(events$.asObservable());
        claims = {
            subirSoporte: vi.fn().mockName("AttendanceClaimService.subirSoporte"),
            crearReclamo: vi.fn().mockName("AttendanceClaimService.crearReclamo"),
            getSesionesPorMateria: vi.fn().mockName("AttendanceClaimService.getSesionesPorMateria"),
            invalidarSesionesMateria: vi.fn().mockName("AttendanceClaimService.invalidarSesionesMateria"),
            eliminarReclamo: vi.fn().mockName("AttendanceClaimService.eliminarReclamo"),
            getConfiguracionReclamos: vi.fn().mockName("AttendanceClaimService.getConfiguracionReclamos")
        } as unknown as MockedObject<AttendanceClaimService>;
        claims.getSesionesPorMateria.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
        claims.getConfiguracionReclamos.mockReturnValue(of({ exitoso: true, datos: null }) as never);
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;

        TestBed.configureTestingModule({
            imports: [StudentCoursesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: AttendanceClaimService, useValue: claims },
                { provide: ToastService, useValue: toast },
                { provide: RealtimeService, useValue: realtime },
                { provide: StudentManagementService, useValue: { getMaterias: () => of({ exitoso: true, datos: [] }), getMateriasPagina: () => of(paginaApi([])), getResumenMaterias: () => of({ exitoso: true, datos: null }) } },
                { provide: AuthService, useValue: { currentUser: () => ({ id: 'u-1' }) } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: ConsultasTransversalesService, useValue: { getCategoriasJustificacion: () => of({ exitoso: true, datos: [] }) } },
            ],
        });
        component = TestBed.createComponent(StudentCoursesComponent).componentInstance;
        component.verDetalleCompleto(materia);
        claims.getSesionesPorMateria.mockClear();
    });

    it('al abrir el detalle se suscribe al canal del grupo y al volver a la lista lo detiene', () => {
        expect(realtime.startForGroup).toHaveBeenCalledWith(materia.idGrupo);
        component.volverALista();
        expect(realtime.stop).toHaveBeenCalled();
        events$.next(evento('SESION_CANCELADA', { grupo: materia.idGrupo, sesion: 's', tipo: 'COORDINADOR', fechaHoraInicioUtc: null }));
        expect(claims.getSesionesPorMateria).not.toHaveBeenCalled();
    });

    it('SESION_MANUAL_CREADA del grupo avisa con docente y fecha y recarga las sesiones', () => {
        events$.next(evento('SESION_MANUAL_CREADA', {
            grupo: materia.idGrupo, sesion: 's', fechaHoraInicio: '2026-11-20T13:00:00Z', docente: 'Ana Pérez',
        }));
        const mensaje = vi.mocked(toast.info).mock.lastCall![0];
        expect(mensaje).toContain('Ana Pérez');
        expect(mensaje).toContain('2026');
        expect(claims.getSesionesPorMateria).toHaveBeenCalledTimes(1);
    });

    it('ignora eventos de otro grupo', () => {
        events$.next(evento('SESION_MANUAL_CREADA', { grupo: 'otro', sesion: 's', fechaHoraInicio: null, docente: 'X' }));
        events$.next(evento('SESION_CANCELADA', { grupo: 'otro', sesion: 's', tipo: 'COORDINADOR', fechaHoraInicioUtc: null }));
        events$.next(evento('OTRO_TIPO', { grupo: materia.idGrupo }));
        expect(toast.info).not.toHaveBeenCalled();
        expect(claims.getSesionesPorMateria).not.toHaveBeenCalled();
    });

    it('SESION_CANCELADA del grupo recarga sin avisar; la reconexión también recarga', () => {
        events$.next(evento('SESION_CANCELADA', { grupo: materia.idGrupo, sesion: 's', tipo: 'COORDINADOR', fechaHoraInicioUtc: null }));
        expect(claims.getSesionesPorMateria).toHaveBeenCalledTimes(1);
        // PERF-EST-MM: la página guardada se descarta antes de recargar.
        expect(claims.invalidarSesionesMateria).toHaveBeenCalledWith(materia.id);
        expect(toast.info).not.toHaveBeenCalled();

        estado$.next('RECONNECTING');
        estado$.next('CONNECTED');
        expect(claims.getSesionesPorMateria).toHaveBeenCalledTimes(2);
    });

    it('destruir el componente detiene el canal', () => {
        realtime.stop.mockClear();
        component.ngOnDestroy();
        expect(realtime.stop).toHaveBeenCalledTimes(1);
    });

    it('una materia sin idGrupo no abre el canal', () => {
        realtime.startForGroup.mockClear();
        component.verDetalleCompleto({ ...materia, idGrupo: '' });
        expect(realtime.startForGroup).not.toHaveBeenCalled();
    });
});

describe('StudentCoursesComponent: tiempo real del canal del usuario (H-39)', () => {
    let eventos: Subject<RealtimeEvent>;
    let claims: MockedObject<AttendanceClaimService>;
    let student: {
        getMaterias: Mock;
        getMateriasPagina: Mock;
        getResumenMaterias: Mock;
        invalidarCacheMaterias: Mock;
    };
    const materia = crearMateria();

    const evento = (type: string): RealtimeEvent => ({ eventId: type, type, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} } as unknown as RealtimeEvent);

    beforeEach(() => {
        eventos = new Subject<RealtimeEvent>();
        student = {
            getMaterias: vi.fn().mockName('getMaterias').mockReturnValue(of({ exitoso: true, datos: [materia] })),
            getMateriasPagina: vi.fn().mockName('getMateriasPagina').mockReturnValue(of(paginaApi([materia]))),
            invalidarCacheMaterias: vi.fn().mockName('invalidarCacheMaterias'),
            getResumenMaterias: vi.fn().mockName('getResumenMaterias').mockReturnValue(of({ exitoso: true, datos: null })),
        };
        claims = {
            getSesionesPorMateria: vi.fn().mockName("AttendanceClaimService.getSesionesPorMateria"),
            invalidarSesionesMateria: vi.fn().mockName("AttendanceClaimService.invalidarSesionesMateria"),
            getConfiguracionReclamos: vi.fn().mockName("AttendanceClaimService.getConfiguracionReclamos")
        } as unknown as MockedObject<AttendanceClaimService>;
        claims.getSesionesPorMateria.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
        claims.getConfiguracionReclamos.mockReturnValue(of({ exitoso: true, datos: null }) as never);
        const realtime = {
            startForGroup: vi.fn().mockName("RealtimeService.startForGroup"),
            stop: vi.fn().mockName("RealtimeService.stop"),
            events: vi.fn().mockName("RealtimeService.events"),
            allEvents: vi.fn().mockName("RealtimeService.allEvents"),
            connectionState$: new BehaviorSubject<RealtimeConnectionState>('DISCONNECTED').asObservable()
        };
        realtime.events.mockReturnValue(new Subject<RealtimeEvent>().asObservable());
        realtime.allEvents.mockReturnValue(eventos.asObservable());
        TestBed.configureTestingModule({
            imports: [StudentCoursesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: AttendanceClaimService, useValue: claims },
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        warning: vi.fn().mockName("ToastService.warning"),
                        info: vi.fn().mockName("ToastService.info")
                    } },
                { provide: RealtimeService, useValue: realtime },
                { provide: StudentManagementService, useValue: student },
                { provide: AuthService, useValue: { currentUser: () => ({ id: 'u-1' }) } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
                { provide: ConsultasTransversalesService, useValue: { getCategoriasJustificacion: () => of({ exitoso: true, datos: [] }) } },
            ],
        });
    });

    it('«Mis materias» vuelve a pedir la lista y el resumen al retirarse al estudiante de un grupo', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(StudentCoursesComponent);
        fixture.detectChanges();
        student.getMateriasPagina.mockClear();
        student.getResumenMaterias.mockClear();

        eventos.next(evento('ESTUDIANTE_RETIRADO'));
        await vi.advanceTimersByTimeAsync(500);

        expect(student.getMateriasPagina).toHaveBeenCalledTimes(1);
        expect(student.getResumenMaterias).toHaveBeenCalledTimes(1);
    });

    it('con el detalle abierto, un reclamo radicado, retirado o resuelto recarga las sesiones y no la lista', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(StudentCoursesComponent);
        fixture.detectChanges();
        fixture.componentInstance.verDetalleCompleto(materia);
        for (const tipo of ['RECLAMO_ASISTENCIA_RESUELTO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RADICADO']) {
            claims.getSesionesPorMateria.mockClear();
            student.getMateriasPagina.mockClear();
            eventos.next(evento(tipo));
            await vi.advanceTimersByTimeAsync(500);
            expect(claims.getSesionesPorMateria).toHaveBeenCalledTimes(1);
            expect(claims.invalidarSesionesMateria).toHaveBeenCalledWith(materia.id);
            expect(student.getMateriasPagina).not.toHaveBeenCalled();
        }
    });

    it('con la lista a la vista, un reclamo no pide las sesiones de ninguna materia; otros eventos se ignoran', async () => {
        vi.useFakeTimers();
        const fixture = TestBed.createComponent(StudentCoursesComponent);
        fixture.detectChanges();
        claims.getSesionesPorMateria.mockClear();
        student.getMateriasPagina.mockClear();

        eventos.next(evento('RECLAMO_ASISTENCIA_RESUELTO'));
        eventos.next(evento('SESION_SOLICITUD_CREADA'));
        await vi.advanceTimersByTimeAsync(500);

        expect(claims.getSesionesPorMateria).not.toHaveBeenCalled();
        expect(student.getMateriasPagina).not.toHaveBeenCalled();
    });
});
