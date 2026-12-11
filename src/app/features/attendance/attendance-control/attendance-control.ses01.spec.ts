import type { MockedObject } from "vitest";
import { HttpErrorResponse } from '@angular/common/http';
import { TeacherMatrizAsistenciaService } from '../../../core/services/teacher-matriz-asistencia.service';
import { TomaAsistenciaService } from '../../../core/services/toma-asistencia.service';
import { AsistenciaQrService } from '../../../core/services/asistencia-qr.service';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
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
import { AttendanceControlComponent } from './attendance-control.component';
import { AttendanceRealtimeSyncService } from './attendance-realtime-sync.service';
import { AttendanceControlTableComponent } from './components/attendance-control-table.component';
import { AttendanceControlHeaderComponent } from './components/attendance-control-header.component';

/**
 * SES-01: la toma ordinaria solo se habilita con la sesión activa, [inicio, fin) sobre los instantes v2.
 * Sesión 08:00-10:00 Bogotá = 13:00-15:00 UTC. El reloj del navegador solo controla la UI; un 409 del
 * backend nunca se muestra como éxito y descarta los cambios locales no confirmados.
 */
describe('AttendanceControlComponent SES-01 ventana estricta', () => {
    let fixture: ComponentFixture<AttendanceControlComponent>;
    let sessionService: MockedObject<SessionService>;
    let groupService: MockedObject<GroupService>;
    let studentService: MockedObject<StudentService>;
    let attendanceService: MockedObject<AttendanceService>;
    let nowMs: number;

    const course = {
        id: 'group-1', code: 'MAT-1', name: 'Materia', section: '1', schedule: 'Lunes', room: 'Aula 1',
        enrolledStudentsCount: 1, docenteName: 'Docente', colorCategory: 'emerald',
    };
    const confirmedSession = {
        id: 'session-1', courseId: 'group-1', sessionNumber: 1, title: 'Sesión', date: '2026-11-03',
        startTime: '08:00', endTime: '10:00', records: [],
        estadoTemporal: 'CONFIRMADA', procedenciaTemporal: 'UTC_V2',
        fechaHoraInicio: '2026-11-03T13:00:00Z', fechaHoraFin: '2026-11-03T15:00:00Z',
    };
    const closedSession = {
        ...confirmedSession, id: 'session-0', sessionNumber: 0, title: 'Sesión anterior', date: '2026-11-02',
        fechaHoraInicio: '2026-11-02T13:00:00Z', fechaHoraFin: '2026-11-02T15:00:00Z',
    };
    const indeterminateSession = {
        ...confirmedSession, id: 'session-2', sessionNumber: 2, estadoTemporal: 'INDETERMINADA',
        procedenciaTemporal: null, fechaHoraInicio: null, fechaHoraFin: null,
    };

    beforeEach(() => {
        localStorage.setItem('USE_MOCKS', 'false');
        nowMs = Date.parse('2026-11-03T14:00:00Z');
        const courseService = {
            getCurrentTeacherCourses: vi.fn().mockName("CourseService.getCurrentTeacherCourses")
        };
        sessionService = {
            getSessionsByGroup: vi.fn().mockName("SessionService.getSessionsByGroup"),
            createSession: vi.fn().mockName("SessionService.createSession")
        } as unknown as MockedObject<SessionService>;
        groupService = {
            descargarPlanillaExcel: vi.fn().mockName("GroupService.descargarPlanillaExcel")
        } as unknown as MockedObject<GroupService>;
        studentService = {
            enrollStudentInGroup: vi.fn().mockName("StudentService.enrollStudentInGroup"),
            getStudentsByGroup: vi.fn().mockName("StudentService.getStudentsByGroup")
        } as unknown as MockedObject<StudentService>;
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
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [closedSession, confirmedSession, indeterminateSession], total: 3 } as never));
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
        realtime['watchCancelaciones'].mockReturnValue(NEVER);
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
                { provide: ATTENDANCE_NOW, useValue: () => nowMs },
            ],
        });
    });

    afterEach(() => {
        fixture?.destroy();
        localStorage.removeItem('USE_MOCKS');
    });

    function createInSession(sessionId: string): AttendanceControlComponent {
        fixture = TestBed.createComponent(AttendanceControlComponent);
        fixture.detectChanges();
        const component = fixture.componentInstance;
        component.onSessionSelect(sessionId);
        fixture.detectChanges();
        return component;
    }

    async function createInSessionAndWait(sessionId: string): Promise<AttendanceControlComponent> {
        const component = createInSession(sessionId);
        const [detailBlock] = await fixture.getDeferBlocks();
        await detailBlock!.render(DeferBlockState.Complete);
        return component;
    }

    function table(): AttendanceControlTableComponent {
        return fixture.debugElement.query((el) => el.componentInstance instanceof AttendanceControlTableComponent)
            .componentInstance as AttendanceControlTableComponent;
    }

    function header(): AttendanceControlHeaderComponent {
        return fixture.debugElement.query((el) => el.componentInstance instanceof AttendanceControlHeaderComponent)
            .componentInstance as AttendanceControlHeaderComponent;
    }

    it('sesión activa: controles, marcado masivo y guardado habilitados', async () => {
        const component = await createInSessionAndWait('session-1');

        expect(component.attendanceWindowState()).toBe('ABIERTA');
        expect(table().controlsDisabled()).toBe(false);
        expect(header().bulkDisabled()).toBe(false);

        component.markAllPresent();
        component.saveAttendance();

        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledTimes(1);

        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledWith({
            sesionId: 'session-1',
            registros: [{ estudianteId: 'student-1', estado: 'AN' }],
        });
    });

    it('sesión futura: bloquea cambio individual, marcado masivo y guardado', async () => {
        nowMs = Date.parse('2026-11-03T12:59:59Z');
        const component = await createInSessionAndWait('session-1');

        expect(component.attendanceWindowState()).toBe('NO_INICIADA');
        expect(table().controlsDisabled()).toBe(true);
        expect(header().bulkDisabled()).toBe(true);
        component.onStudentStatusChange({ studentId: 'student-1', status: 'AN' });
        component.markAllAbsent();
        component.saveAttendance();

        expect(component.students()[0].status).toBeNull();
        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('sesión cerrada (fin exacto): bloquea controles y muestra el mensaje de cierre', async () => {
        nowMs = Date.parse('2026-11-03T15:00:00Z');
        const component = await createInSessionAndWait('session-1');

        expect(component.attendanceWindowState()).toBe('CERRADA');
        expect(table().controlsDisabled()).toBe(true);
        expect(fixture.nativeElement.textContent).toContain('La sesión ya finalizó');
        component.markAllPresent();
        component.saveAttendance();
        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('procedencia INDETERMINADA: nunca habilita el registro', async () => {
        const component = await createInSessionAndWait('session-2');

        expect(component.attendanceWindowState()).toBe('INDETERMINADA');
        expect(table().controlsDisabled()).toBe(true);
    });

    it('al cambiar de sesión recalcula la habilitación', async () => {
        const component = await createInSessionAndWait('session-1');
        expect(component.attendanceWindowOpen()).toBe(true);

        component.onSessionSelect('session-0');
        fixture.detectChanges();

        expect(component.attendanceWindowState()).toBe('CERRADA');
        expect(table().controlsDisabled()).toBe(true);
    });

    it('página abierta tras el cierre: bloquea y descarta los cambios no guardados', async () => {
        const component = await createInSessionAndWait('session-1');
        component.onStudentStatusChange({ studentId: 'student-1', status: 'SJC' });
        expect(component.students()[0].status).toBe('SJC');
        const loadsBefore = vi.mocked(attendanceService.getAttendancesByGroup).mock.calls.length;

        nowMs = Date.parse('2026-11-03T15:00:00Z');
        component.refrescarVentanaAsistencia();
        fixture.detectChanges();

        expect(component.attendanceWindowState()).toBe('CERRADA');
        expect(table().controlsDisabled()).toBe(true);
        expect(vi.mocked(attendanceService.getAttendancesByGroup).mock.calls.length).toBeGreaterThan(loadsBefore);
        expect(component.students()[0].status).toBeNull();
        component.saveAttendance();
        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('el reloj local avanzado no impide que el 409 del backend se trate como rechazo y no como éxito', () => {
        const component = createInSession('session-1');
        attendanceService.saveBatchAttendance.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409,
            error: {
                timestamp: '2026-11-03T15:00:01Z', status: 409, error: 'Conflict', code: 'ERR_SESION_CERRADA',
                message: 'La sesion ya finalizo; la asistencia solo puede modificarse mediante un reclamo.',
                path: '/api/v1/asistencias/lote', correlationId: '43ecb554-7527-45f5-8107-8ef896f63455',
            },
        })));
        component.onStudentStatusChange({ studentId: 'student-1', status: 'AN' });
        const loadsBefore = vi.mocked(attendanceService.getAttendancesByGroup).mock.calls.length;

        component.saveAttendance();

        expect(component.toastType()).toBe('error');
        expect(component.toastMessage()).toContain('reclamo');
        expect(vi.mocked(attendanceService.getAttendancesByGroup).mock.calls.length).toBeGreaterThan(loadsBefore);
        expect(component.students()[0].status).toBeNull();
    });

    it('con la ventana del backend, el margen previo abre la toma antes del inicio de la sesión', async () => {
        nowMs = Date.parse('2026-11-03T12:50:00Z');
        const component = await createInSessionAndWait('session-1');
        expect(component.attendanceWindowState()).toBe('NO_INICIADA');

        (component as unknown as { tomasSesion: { set(valor: unknown): void } }).tomasSesion.set({
            idSesion: 'session-1', estado: 'EN_CURSO', cancelacion: null, horasSesion: 2, maximoTomas: 3, tomas: [],
            ventana: { aperturaUtc: '2026-11-03T12:45:00Z', cierreUtc: '2026-11-03T15:00:00Z', abierta: true },
        });

        expect(component.attendanceWindowState()).toBe('ABIERTA');
        expect(component.attendanceWindowOpen()).toBe(true);
    });
});
