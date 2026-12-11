import type { Mock, MockedObject } from "vitest";
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { TeacherMatrizAsistenciaService } from '../../../core/services/teacher-matriz-asistencia.service';
import { TomaAsistenciaService } from '../../../core/services/toma-asistencia.service';
import { AsistenciaQrService } from '../../../core/services/asistencia-qr.service';
import { NEVER, Subject, of } from 'rxjs';
import { AttendanceService } from '../../../core/services/attendance.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { CourseService } from '../../../core/services/course.service';
import { GroupService } from '../../../core/services/group.service';
import { SessionService } from '../../../core/services/session.service';
import { StudentService } from '../../../core/services/student.service';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { EmailVerificationService } from '../../../core/services/email-verification.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ATTENDANCE_NOW } from '../../../core/utils/attendance-now.token';
import { RealtimeEvent, SesionCanceladaRealtimePayload } from '../../../core/realtime/model/realtime-event.model';
import { AttendanceControlComponent } from './attendance-control.component';
import { AttendanceRealtimeSyncService } from './attendance-realtime-sync.service';
import { AttendanceControlTableComponent } from './components/attendance-control-table.component';
import { SesionAccionesComponent } from './components/sesion-acciones.component';
import { By } from '@angular/platform-browser';

/**
 * CULM-001 B.1 (HU047): una sesión cancelada se ve como tal en la toma de asistencia, no admite tomas y el SSE
 * `SESION_CANCELADA` actualiza la lista sin recargar.
 */
describe('AttendanceControlComponent sesión cancelada (B.1)', () => {
    let fixture: ComponentFixture<AttendanceControlComponent>;
    let attendanceService: MockedObject<AttendanceService>;
    let cancelaciones$: Subject<RealtimeEvent<SesionCanceladaRealtimePayload>>;
    let watchCancelaciones: Mock;
    let sessionService: MockedObject<SessionService>;

    const course = {
        id: 'group-1', code: 'MAT-1', name: 'Materia', section: '1', schedule: 'Lunes', room: 'Aula 1',
        enrolledStudentsCount: 1, docenteName: 'Docente', colorCategory: 'emerald',
    };
    const programada = {
        id: 'session-1', courseId: 'group-1', sessionNumber: 1, title: 'Sesión', date: '2026-11-03',
        startTime: '08:00', endTime: '10:00', records: [],
        estadoTemporal: 'CONFIRMADA', procedenciaTemporal: 'UTC_V2',
        fechaHoraInicio: '2026-11-03T13:00:00Z', fechaHoraFin: '2026-11-03T15:00:00Z',
        estado: 'PROGRAMADA', cancelacion: null,
    };
    const cancelada = {
        ...programada, id: 'session-2', sessionNumber: 2, title: 'Sesión cancelada',
        estado: 'CANCELADA',
        cancelacion: { tipo: 'DOCENTE', motivo: 'Incapacidad médica del docente', nombreFestivo: null, fechaCancelacionUtc: null },
    };

    beforeEach(() => {
        localStorage.setItem('USE_MOCKS', 'false');
        cancelaciones$ = new Subject();
        const courseService = {
            getCurrentTeacherCourses: vi.fn().mockName("CourseService.getCurrentTeacherCourses")
        };
        sessionService = {
            getSessionsByGroup: vi.fn().mockName("SessionService.getSessionsByGroup"),
            createSession: vi.fn().mockName("SessionService.createSession"),
            updateSession: vi.fn().mockName("SessionService.updateSession"),
            cancelarSesion: vi.fn().mockName("SessionService.cancelarSesion")
        } as unknown as MockedObject<SessionService>;
        const groupService = {
            descargarPlanillaExcel: vi.fn().mockName("GroupService.descargarPlanillaExcel")
        };
        const studentService = {
            enrollStudentInGroup: vi.fn().mockName("StudentService.enrollStudentInGroup"),
            getStudentsByGroup: vi.fn().mockName("StudentService.getStudentsByGroup")
        };
        attendanceService = {
            getAttendancesByGroup: vi.fn().mockName("AttendanceService.getAttendancesByGroup"),
            saveBatchAttendance: vi.fn().mockName("AttendanceService.saveBatchAttendance")
        } as unknown as MockedObject<AttendanceService>;
        const realtime = {
            watch: vi.fn().mockName("AttendanceRealtimeSyncService.watch"),
            watchCancelaciones: vi.fn().mockName("AttendanceRealtimeSyncService.watchCancelaciones"),
            watchTomas: vi.fn().mockName("AttendanceRealtimeSyncService.watchTomas"),
            connectionAlerts: vi.fn().mockName("AttendanceRealtimeSyncService.connectionAlerts"),
            connectGroup: vi.fn().mockName("AttendanceRealtimeSyncService.connectGroup"),
            disconnect: vi.fn().mockName("AttendanceRealtimeSyncService.disconnect")
        };
        const claims = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente"),
            getReclamosDocentePorGrupo: vi.fn().mockName("AttendanceClaimService.getReclamosDocentePorGrupo"),
            resolverReclamo: vi.fn().mockName("AttendanceClaimService.resolverReclamo")
        };
        const registrationConfig = {
            getEmailDomain: vi.fn().mockName("StudentRegistrationConfigService.getEmailDomain")
        };
        const emailVerification = {
            resendVerification: vi.fn().mockName("EmailVerificationService.resendVerification")
        };

        courseService.getCurrentTeacherCourses.mockReturnValue(of<never>({ exitoso: true, datos: [course] } as never));
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [programada, cancelada], total: 2 } as never));
        studentService.getStudentsByGroup.mockReturnValue(of({
            exitoso: true,
            datos: [{
                    id: 'enrollment-1', idEstudiante: 'student-1', documento: '123456', nombreCompleto: 'Ada Lovelace',
                    correo: 'ada@example.test', codigoEstado: 'A', nombreEstado: 'Activo',
                }],
            total: 1,
        }));
        attendanceService.getAttendancesByGroup.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        attendanceService.saveBatchAttendance.mockReturnValue(of({ exitoso: true, mensaje: 'Guardada' }));
        realtime.watch.mockReturnValue(NEVER);
        watchCancelaciones = realtime.watchCancelaciones.mockReturnValue(cancelaciones$.asObservable());
        realtime['watchTomas'].mockReturnValue(NEVER);
        realtime.connectionAlerts.mockReturnValue(NEVER);
        claims.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [] }) as never);
        claims.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        registrationConfig.getEmailDomain.mockReturnValue(of('@uco.edu.co'));
        emailVerification.resendVerification.mockReturnValue(of({ exitoso: true, datos: null }) as never);

        TestBed.configureTestingModule({
            imports: [AttendanceControlComponent],
            providers: [
                { provide: CourseService, useValue: courseService },
                { provide: SessionService, useValue: sessionService },
                { provide: GroupService, useValue: groupService },
                { provide: StudentService, useValue: studentService },
                { provide: AttendanceService, useValue: attendanceService },
                { provide: TomaAsistenciaService, useValue: { consultarTomas: () => NEVER, abrirToma: () => NEVER, cerrarToma: () => NEVER, registrarAsistencias: () => NEVER, consultarAsistenciasFiltradas: () => NEVER } },
                { provide: TeacherMatrizAsistenciaService, useValue: { consultarResumenSesiones: () => NEVER } },
                { provide: AsistenciaQrService, useValue: { abrirQr: () => NEVER, rotarQr: () => NEVER, cerrarQr: () => NEVER } },
                { provide: AttendanceClaimService, useValue: claims },
                { provide: CatalogService, useValue: { getIdentityDocumentTypes: () => of([]) } },
                { provide: AttendanceRealtimeSyncService, useValue: realtime },
                { provide: StudentRegistrationConfigService, useValue: registrationConfig },
                { provide: EmailVerificationService, useValue: emailVerification },
                { provide: ATTENDANCE_NOW, useValue: () => Date.parse('2026-11-03T14:00:00Z') },
            ],
        });
    });

    afterEach(() => {
        fixture?.destroy();
        localStorage.removeItem('USE_MOCKS');
    });

    function crear(sessionId?: string): AttendanceControlComponent {
        fixture = TestBed.createComponent(AttendanceControlComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        if (sessionId) {
            component.onSessionSelect(sessionId);
            fixture.detectChanges();
        }
        return component;
    }

    function table(): AttendanceControlTableComponent {
        return fixture.debugElement.query((el) => el.componentInstance instanceof AttendanceControlTableComponent)
            .componentInstance as AttendanceControlTableComponent;
    }

    function evento(sesion: string, grupo = 'group-1'): RealtimeEvent<SesionCanceladaRealtimePayload> {
        return {
            eventId: 'e-1', type: 'SESION_CANCELADA', occurredAt: '2026-11-03T14:00:00Z', correlationId: null,
            payload: { grupo, sesion, tipo: 'DOCENTE', fechaHoraInicioUtc: '2026-11-03T13:00:00Z' },
        };
    }

    it('B1-F-16 el selector deshabilita la sesión cancelada y la rotula con "Cancelada" y el motivo', () => {
        const component = crear();

        const opciones = component.sessionOptions();
        const opcionCancelada = opciones.find((o) => o.value === 'session-2');
        expect(opcionCancelada?.disabled).toBe(true);
        expect(opcionCancelada?.label).toContain('Cancelada');
        expect(opcionCancelada?.label).toContain('Incapacidad médica del docente');
        expect(opciones.find((o) => o.value === 'session-1')?.disabled).toBeFalsy();
    });

    it('B1-F-16 una sesión cancelada seleccionada bloquea controles, marcado masivo y guardado sin llamar al backend', async () => {
        const component = crear('session-2');
        const [detailBlock] = await fixture.getDeferBlocks();
        await detailBlock!.render(DeferBlockState.Complete);

        expect(component.attendanceWindowState()).toBe('CANCELADA');
        expect(table().controlsDisabled()).toBe(true);
        component.onStudentStatusChange({ studentId: 'student-1', status: 'AN' });
        component.markAllPresent();
        component.saveAttendance();

        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
        expect(fixture.nativeElement.textContent).toContain('cancelada');
        expect(fixture.nativeElement.textContent).toContain('Incapacidad médica del docente');
    });

    it('B1-F-17 SESION_CANCELADA del grupo actual marca la sesión como cancelada sin recargar por HTTP', () => {
        const component = crear('session-1');
        expect(component.attendanceWindowState()).toBe('ABIERTA');
        attendanceService.getAttendancesByGroup.mockClear();

        cancelaciones$.next(evento('session-1'));
        fixture.detectChanges();

        expect(component.attendanceWindowState()).toBe('CANCELADA');
        expect(component.sessionOptions().find((o) => o.value === 'session-1')?.disabled).toBe(true);
        expect(attendanceService.getAttendancesByGroup).not.toHaveBeenCalled();
    });

    it('B1-F-17 se suscribe a las cancelaciones del grupo seleccionado', () => {
        crear();

        expect(watchCancelaciones).toHaveBeenCalled();
        const getGroup = vi.mocked(watchCancelaciones).mock.lastCall![0] as () => string;
        expect(getGroup()).toBe('group-1');
    });

    it('B1-F-18 la actualización por SSE y el bloqueo de la toma no usan polling: setInterval no se invoca', () => {
        // El modal de proyección heredado arma su propio temporizador al instanciarse (lo retira B.2); este spec
        // acota la afirmación al flujo de cancelación: se espía después de crear la pantalla.
        crear();
        const spy = vi.spyOn(window, 'setInterval');

        cancelaciones$.next(evento('session-1'));
        fixture.componentInstance.onSessionSelect('session-1');
        fixture.detectChanges();

        expect(fixture.componentInstance.attendanceWindowState()).toBe('CANCELADA');
        expect(spy).not.toHaveBeenCalled();
    });

    // Las acciones del cronograma del docente se ejecutan desde el menú "Acciones" de cada sesión del historial.
    describe('menú "Acciones" de una sesión del historial', () => {
        function acciones(): SesionAccionesComponent {
            return fixture.debugElement.query(By.directive(SesionAccionesComponent)).componentInstance as SesionAccionesComponent;
        }

        it('la panorámica recibe las banderas de QR y cancelación', () => {
            const component = crear();
            expect(component.sessionCancelEnabled).toBe(true);
            expect(fixture.nativeElement.querySelector('[data-testid="acciones-sesion-1"]')).not.toBeNull();
        });

        it('"Tomar asistencia" abre la toma de esa sesión', () => {
            const component = crear();
            component.onAccionSesion({ accion: 'tomar', sesion: programada as never });
            expect(component.vistaActual()).toBe('DETALLE');
            expect(component.selectedSessionId()).toBe('session-1');
        });

        it('"Proyectar QR / PIN" lleva a la toma de esa sesión sin abrir el selector de modo (ahí se valida ventana y toma abierta)', () => {
            const component = crear();
            component.onAccionSesion({ accion: 'proyectar', sesion: programada as never });
            expect(component.vistaActual()).toBe(component.sessionQrEnabled ? 'DETALLE' : 'OVERVIEW');
            expect(component.modoSelectorAbierto()).toBe(false);
        });

        it('una recarga que llega después de cambiar de grupo no pisa la lista del grupo vigente', () => {
            const component = crear();
            const lenta = new Subject<never>();
            sessionService.getSessionsByGroup.mockReturnValue(lenta as never);
            component.recargarSesionesDelGrupo();
            const antes = component.sessions();
            component.selectedCourseId.set('otro-grupo');

            lenta.next({ exitoso: true, datos: [], total: 0 } as never);

            expect(component.sessions()).toBe(antes);
        });

        it('"Ver detalles", "Ajustar horario" y "Cancelar sesión" abren su modal para esa sesión', () => {
            const component = crear();
            const hijo = acciones();
            const detalle = vi.spyOn(hijo, 'abrirDetalle').mockReturnValue(undefined);
            const ajuste = vi.spyOn(hijo, 'abrirAjuste').mockReturnValue(undefined);
            const cancelar = vi.spyOn(hijo, 'abrirCancelar').mockReturnValue(undefined);

            component.onAccionSesion({ accion: 'detalle', sesion: programada as never });
            component.onAccionSesion({ accion: 'ajustar', sesion: programada as never });
            component.onAccionSesion({ accion: 'cancelar', sesion: programada as never });

            expect(detalle).toHaveBeenCalledTimes(1);

            expect(detalle).toHaveBeenCalledWith(programada as never);
            expect(ajuste).toHaveBeenCalledTimes(1);
            expect(ajuste).toHaveBeenCalledWith(programada as never);
            expect(cancelar).toHaveBeenCalledTimes(1);
            expect(cancelar).toHaveBeenCalledWith(programada as never);
            expect(component.vistaActual()).toBe('OVERVIEW');
        });

        it('HU047: la cancelación confirmada marca la sesión con la respuesta del backend sin recargar por HTTP', () => {
            const component = crear();
            sessionService.getSessionsByGroup.mockClear();

            acciones().sesionCancelada.emit({
                sesionId: 'session-1',
                cancelacion: { tipo: 'DOCENTE', motivo: 'Paro de transporte', nombreFestivo: null, fechaCancelacionUtc: null },
            });

            const sesion = component.sessions().find((s) => s.id === 'session-1');
            expect(sesion?.estado).toBe('CANCELADA');
            expect(sesion?.cancelacion?.motivo).toBe('Paro de transporte');
            expect(sessionService.getSessionsByGroup).not.toHaveBeenCalled();
        });

        it('tras ajustar el horario recarga la lista del grupo por HTTP (el PATCH no devuelve la sesión)', () => {
            crear();
            sessionService.getSessionsByGroup.mockClear();

            acciones().sesionActualizada.emit();

            expect(sessionService.getSessionsByGroup).toHaveBeenCalledTimes(1);

            expect(sessionService.getSessionsByGroup).toHaveBeenCalledWith('group-1');
        });

        it('los avisos de las acciones se muestran en el toast de la pantalla', () => {
            const component = crear();
            acciones().notificacion.emit({ tipo: 'success', texto: 'Horario actualizado.' });
            expect(component.showToast()).toBe(true);
            expect(component.toastMessage()).toBe('Horario actualizado.');
        });
    });
});
