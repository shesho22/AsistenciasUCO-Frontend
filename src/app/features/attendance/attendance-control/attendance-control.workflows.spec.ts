import type { MockedObject } from "vitest";
import { HttpErrorResponse } from '@angular/common/http';
import { TeacherAttendanceSummaryService } from '../../../core/services/teacher-attendance-summary.service';
import { TomaAsistenciaService } from '../../../core/services/toma-asistencia.service';
import { AsistenciaQrService } from '../../../core/services/asistencia-qr.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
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
import { AttendanceControlComponent } from './attendance-control.component';
import { AttendanceRealtimeSyncService } from './attendance-realtime-sync.service';

/** SES-01: sesión confirmada (v2) y activa en el instante real de la prueba; la toma ordinaria solo se habilita así. */
const sesionActivaV2 = () => ({
    estadoTemporal: 'CONFIRMADA' as const,
    procedenciaTemporal: 'UTC_V2' as const,
    fechaHoraInicio: new Date(Date.now() - 3600000).toISOString(),
    fechaHoraFin: new Date(Date.now() + 3600000).toISOString(),
});

describe('AttendanceControlComponent public workflows', () => {
    let fixture: ComponentFixture<AttendanceControlComponent>;
    let courseService: MockedObject<CourseService>;
    let sessionService: MockedObject<SessionService>;
    let groupService: MockedObject<GroupService>;
    let studentService: MockedObject<StudentService>;
    let attendanceService: MockedObject<AttendanceService>;
    let attendanceClaimService: MockedObject<AttendanceClaimService>;
    let realtime: MockedObject<AttendanceRealtimeSyncService>;
    let registrationConfig: MockedObject<StudentRegistrationConfigService>;
    let emailVerification: MockedObject<EmailVerificationService>;

    const course = {
        id: 'group-1',
        code: 'MAT-1',
        name: 'Materia',
        section: '1',
        schedule: 'Lunes',
        room: 'Aula 1',
        enrolledStudentsCount: 1,
        docenteName: 'Docente',
        colorCategory: 'emerald',
    };

    const session = {
        id: 'session-1',
        courseId: 'group-1',
        sessionNumber: 1,
        title: 'Sesión inicial',
        date: '2026-09-22',
        startTime: '08:00',
        endTime: '10:00',
        records: [],
        ...sesionActivaV2(),
    };

    beforeEach(() => {
        localStorage.setItem('USE_MOCKS', 'false');
        courseService = {
            getCurrentTeacherCourses: vi.fn().mockName("CourseService.getCurrentTeacherCourses")
        } as unknown as MockedObject<CourseService>;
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
        realtime = {
            watch: vi.fn().mockName("AttendanceRealtimeSyncService.watch"),
            watchCancelaciones: vi.fn().mockName("AttendanceRealtimeSyncService.watchCancelaciones"),
            watchTomas: vi.fn().mockName("AttendanceRealtimeSyncService.watchTomas"),
            connectionAlerts: vi.fn().mockName("AttendanceRealtimeSyncService.connectionAlerts"),
            connectGroup: vi.fn().mockName("AttendanceRealtimeSyncService.connectGroup"),
            disconnect: vi.fn().mockName("AttendanceRealtimeSyncService.disconnect")
        } as unknown as MockedObject<AttendanceRealtimeSyncService>;

        courseService.getCurrentTeacherCourses.mockReturnValue(of<never>({ exitoso: true, datos: [course] } as never));
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [session], total: 1 } as never));
        studentService.getStudentsByGroup.mockReturnValue(of({
            exitoso: true,
            datos: [{
                    id: 'enrollment-1',
                    idEstudiante: 'student-1',
                    documento: '123456',
                    nombreCompleto: 'Ada Lovelace',
                    correo: 'ada@example.test',
                    codigoEstado: 'A',
                    nombreEstado: 'Activo',
                }],
            total: 1,
        }));
        attendanceService.getAttendancesByGroup.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        attendanceService.saveBatchAttendance.mockReturnValue(of({ exitoso: true, mensaje: 'Guardada' }));
        studentService.enrollStudentInGroup.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Matriculada' }));
        realtime.watch.mockReturnValue(NEVER);
        realtime['watchCancelaciones'].mockReturnValue(NEVER);
        realtime['watchTomas'].mockReturnValue(NEVER);
        realtime.connectionAlerts.mockReturnValue(NEVER);
        registrationConfig = {
            getEmailDomain: vi.fn().mockName("StudentRegistrationConfigService.getEmailDomain")
        } as unknown as MockedObject<StudentRegistrationConfigService>;
        registrationConfig.getEmailDomain.mockReturnValue(of('@uco.edu.co'));
        emailVerification = {
            resendVerification: vi.fn().mockName("EmailVerificationService.resendVerification")
        } as unknown as MockedObject<EmailVerificationService>;
        emailVerification.resendVerification.mockReturnValue(of({ exitoso: true, datos: null }));

        attendanceClaimService = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente"),
            getReclamosDocentePorGrupo: vi.fn().mockName("AttendanceClaimService.getReclamosDocentePorGrupo"),
            resolverReclamo: vi.fn().mockName("AttendanceClaimService.resolverReclamo")
        } as unknown as MockedObject<AttendanceClaimService>;
        attendanceClaimService.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [] }));
        attendanceClaimService.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));

        TestBed.configureTestingModule({
            imports: [AttendanceControlComponent],
            providers: [
                { provide: CourseService, useValue: courseService },
                { provide: SessionService, useValue: sessionService },
                { provide: GroupService, useValue: groupService },
                { provide: StudentService, useValue: studentService },
                { provide: AttendanceService, useValue: attendanceService },
                { provide: TomaAsistenciaService, useValue: { consultarTomas: () => NEVER, abrirToma: () => NEVER, cerrarToma: () => NEVER, registrarAsistencias: () => NEVER, consultarAsistenciasFiltradas: () => NEVER } },
                { provide: TeacherAttendanceSummaryService, useValue: { consultarResumen: () => NEVER } },
                { provide: AsistenciaQrService, useValue: { abrirQr: () => NEVER, rotarQr: () => NEVER, cerrarQr: () => NEVER } },
                { provide: AttendanceClaimService, useValue: attendanceClaimService },
                {
                    provide: CatalogService,
                    useValue: { getIdentityDocumentTypes: () => of([]) },
                },
                { provide: AttendanceRealtimeSyncService, useValue: realtime },
                { provide: StudentRegistrationConfigService, useValue: registrationConfig },
                { provide: EmailVerificationService, useValue: emailVerification },
            ],
        });
    });

    afterEach(() => {
        fixture?.destroy();
        localStorage.removeItem('USE_MOCKS');
    });

    function createComponent(): AttendanceControlComponent {
        fixture = TestBed.createComponent(AttendanceControlComponent);
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    it('crea una sesión y selecciona la recién creada, sin topic/room/tipo en el payload', () => {
        // TARGET (PLAN.md LB-001B.1B, AS-IS #29/#5): onCreateSessionSubmit() alimenta el
        // ghost-parameter drift de createSession(); topic/room/tipo dejan de construirse aquí.
        const component = createComponent();
        const created = {
            ...session,
            id: 'session-2',
            sessionNumber: 2,
            title: 'Sesión contractual',
            date: '2026-09-23',
        };
        sessionService.createSession.mockReturnValue(of({ exitoso: true, mensaje: 'Creada' }));
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [session, created], total: 2 } as never));

        component.openNewSessionModal();
        component.onCreateSessionSubmit({
            title: created.title,
            date: created.date,
            startTime: '10:00',
            endTime: '12:00',
        });

        const sentPayload = vi.mocked(sessionService.createSession).mock.lastCall![1] as Record<string, unknown>;
        expect(sentPayload['topic']).toBeUndefined();
        expect(sentPayload['room']).toBeUndefined();
        expect(sentPayload['tipo']).toBeUndefined();
        expect(component.selectedSessionId()).toBe('session-2');
        expect(component.isNewSessionModalOpen()).toBe(false);
        expect(component.toastType()).toBe('success');
    });

    it('informa respuestas negativas y errores al crear una sesión', () => {
        const component = createComponent();
        const data = {
            title: 'Nueva',
            date: '2026-09-23',
            startTime: '10:00',
            endTime: '12:00',
            tipo: 'REGULAR',
        };
        sessionService.createSession.mockReturnValue(of({ exitoso: false, mensaje: 'No autorizada' }));

        component.onCreateSessionSubmit(data);
        expect(component.toastMessage()).toBe('No autorizada');
        expect(component.isCreatingSession()).toBe(false);

        sessionService.createSession.mockReturnValue(throwError(() => new Error('fallo')));
        component.onCreateSessionSubmit(data);
        expect(component.toastType()).toBe('error');
        expect(component.showToast()).toBe(true);
    });

    it('IDENT-002: matricula sin contraseña y refresca la sesión actual', () => {
        const component = createComponent();
        component.openStudentRegistration();

        component.onRegisterStudentSubmit({
            tipoIdentificacionId: 'tipo-1',
            numeroIdentificacion: '123456',
            primerNombre: ' Ada ',
            segundoNombre: ' Augusta ',
            primerApellido: ' Lovelace ',
            segundoApellido: '',
            correo: ' ada@example.test ',
        });

        expect(studentService.enrollStudentInGroup).toHaveBeenCalledWith(expect.objectContaining({
            grupo: 'group-1',
            numeroIdentificacion: 123456,
            primerNombre: 'Ada',
        }));
        expect('password' in (vi.mocked(studentService.enrollStudentInGroup).mock.lastCall![0] as object)).toBe(false);
        expect(component.isRegisterModalOpen()).toBe(false);
        expect(component.studentFieldErrors()).toEqual({});
        expect(component.toastType()).toBe('success');
    });

    it('matricula un estudiante existente institucional sin fallos', () => {
        const component = createComponent();
        component.openStudentRegistration();

        component.onRegisterStudentSubmit({
            tipoIdentificacionId: 'tipo-1',
            numeroIdentificacion: '1017123456',
            primerNombre: 'Carlos',
            primerApellido: 'Perez',
            correo: 'carlos.perez@uco.edu.co',
        });

        expect(studentService.enrollStudentInGroup).toHaveBeenCalledWith(expect.objectContaining({
            grupo: 'group-1',
            numeroIdentificacion: 1017123456,
            primerNombre: 'Carlos',
            primerApellido: 'Perez',
            correoElectronico: 'carlos.perez@uco.edu.co',
        }));
        expect(component.isRegisterModalOpen()).toBe(false);
        expect(component.toastType()).toBe('success');
    });

    it('mapea errores de campo devueltos por matrícula', () => {
        const component = createComponent();
        studentService.enrollStudentInGroup.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 400,
            error: {
                details: [{
                        field: 'correo',
                        code: 'DUPLICATE',
                        message: 'El correo ya existe',
                    }],
            },
        })));

        component.onRegisterStudentSubmit({
            tipoIdentificacionId: 'tipo-1',
            numeroIdentificacion: '123456',
            primerNombre: 'Ada',
            primerApellido: 'Lovelace',
            correo: 'ada@example.test',
        });

        expect(component.studentFieldErrors()['correo']).toBe('El correo ya existe');
        expect(component.toastType()).toBe('error');
    });

    describe('IDENT-001 correo institucional y verificacion', () => {
        const nuevo = (correo: string) => ({
            tipoIdentificacionId: 'tipo-1',
            numeroIdentificacion: '1017123456',
            primerNombre: 'Carlos',
            primerApellido: 'Perez',
            correo,
            esNuevoEstudiante: true,
        });

        it('carga el dominio al abrir el registro y lo expone al modal', () => {
            const component = createComponent();

            component.openStudentRegistration();

            expect(registrationConfig.getEmailDomain).toHaveBeenCalledTimes(1);
            expect(component.emailDomain()).toBe('@uco.edu.co');
        });

        it('rechaza a un estudiante nuevo con correo no institucional sin llamar al backend', () => {
            const component = createComponent();
            component.openStudentRegistration();

            component.onRegisterStudentSubmit(nuevo('carlos@gmail.com'));

            expect(studentService.enrollStudentInGroup).not.toHaveBeenCalled();
            expect(component.studentFieldErrors()['correo']).toBe('El correo del estudiante debe ser institucional y terminar en @uco.edu.co.');
            expect(component.toastType()).toBe('error');
        });

        it('acepta a un estudiante nuevo con correo institucional', () => {
            const component = createComponent();
            component.openStudentRegistration();

            component.onRegisterStudentSubmit(nuevo('carlos.perez@UCO.edu.co'));

            expect(studentService.enrollStudentInGroup).toHaveBeenCalledTimes(1);
        });

        it('no aplica el dominio a un estudiante existente (solo se vincula)', () => {
            const component = createComponent();
            component.openStudentRegistration();

            component.onRegisterStudentSubmit({ ...nuevo('carlos@gmail.com'), esNuevoEstudiante: false });

            expect(studentService.enrollStudentInGroup).toHaveBeenCalledTimes(1);
        });

        it('si el dominio no pudo cargarse omite la pre-validacion y deja decidir al backend', () => {
            registrationConfig.getEmailDomain.mockReturnValue(throwError(() => new Error('sin red')));
            const component = createComponent();
            component.openStudentRegistration();

            component.onRegisterStudentSubmit(nuevo('carlos@gmail.com'));

            expect(component.emailDomain()).toBe('');
            expect(studentService.enrollStudentInGroup).toHaveBeenCalledTimes(1);
        });

        it('reenvia el enlace del estudiante del grupo seleccionado y avisa del exito', () => {
            const component = createComponent();
            component.onCourseSelect('group-1');

            component.onResendVerification('student-1');

            expect(emailVerification.resendVerification).toHaveBeenCalledTimes(1);

            expect(emailVerification.resendVerification).toHaveBeenCalledWith('group-1', 'student-1');
            expect(component.resendingStudentId()).toBe('');
            expect(component.toastType()).toBe('success');
        });

        it('muestra el mensaje del backend si el reenvio falla (por ejemplo, espera de reenvio)', () => {
            emailVerification.resendVerification.mockReturnValue(throwError(() => new HttpErrorResponse({
                status: 409,
                error: { status: 409, code: 'VCE_005', message: 'Espere unos minutos antes de reenviar el enlace.' },
            })));
            const component = createComponent();
            component.onCourseSelect('group-1');

            component.onResendVerification('student-1');

            expect(component.toastType()).toBe('error');
            expect(component.toastMessage()).toBe('Espere unos minutos antes de reenviar el enlace.');
            expect(component.resendingStudentId()).toBe('');
        });

        it('muestra el mensaje generico de la utilidad de errores si el reenvio falla sin detalle', () => {
            emailVerification.resendVerification.mockReturnValue(throwError(() => new Error('')));
            const component = createComponent();
            component.onCourseSelect('group-1');

            component.onResendVerification('student-1');

            expect(component.toastType()).toBe('error');
            expect(component.toastMessage()).toBe('No fue posible completar la operación. Intente nuevamente.');
        });

        it('ignora reenvios sin grupo seleccionado o mientras hay otro en curso', () => {
            const component = createComponent();
            component.selectedCourseId.set('');
            component.onResendVerification('student-1');

            component.selectedCourseId.set('group-1');
            component.resendingStudentId.set('student-2');
            component.onResendVerification('student-1');

            expect(emailVerification.resendVerification).not.toHaveBeenCalled();
        });
    });

    it('marca todos como SJC y reporta un fallo al guardar', () => {
        const component = createComponent();
        component.markAllAbsent();
        expect(component.students()[0].status).toBe('SJC');

        attendanceService.saveBatchAttendance.mockReturnValue(throwError(() => new Error('fallo de red')));
        component.saveAttendance();

        expect(component.isSaving()).toBe(false);
        expect(component.toastType()).toBe('error');
        expect(component.showToast()).toBe(true);
    });

    it('muestra error visible si falla la fuente HTTP de estudiantes', () => {
        studentService.getStudentsByGroup.mockReturnValue(throwError(() => new Error('sin conexión')));
        const component = createComponent();

        expect(component.isLoadingSession()).toBe(false);
        expect(component.toastType()).toBe('error');
        expect(component.showToast()).toBe(true);
    });

    // --- LB-001B.1B: retiro del gate sintético isSessionConcluded, sin sustituto ---
    // TARGET (PLAN.md, riesgo #2 y sección TARGET pantallas ampliadas): el gate basado en
    // ClassSession.status ('CONCLUIDA') se retira sin sustituir por una nueva regla de UI;
    // el backend queda como única autoridad ante una operación inválida.
    // SES-01 (decisión funcional 2026-11-02) reemplaza esa regla: sin estado persistido, la UI deriva la
    // ventana [inicio, fin) de los instantes v2 y solo habilita la sesión activa; backend/DB siguen siendo
    // la autoridad. Casos bloqueados: attendance-control.ses01.spec.ts.

    it('openExcuseModal marca EX con la sesión activa confirmada (SES-01)', () => {
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({
            exitoso: true,
            datos: [{ ...session }],
            total: 1,
        } as never));
        const component = createComponent();

        component.openExcuseModal(component.students()[0]);

        expect(component.students()[0].status).toBe('EX');
    });

    it('markAllPresent/saveAttendance guardan con la sesión activa confirmada (SES-01)', () => {
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({
            exitoso: true,
            datos: [{ ...session }],
            total: 1,
        } as never));
        const component = createComponent();

        component.markAllPresent();
        expect(component.students()[0].status).toBe('AN');

        component.saveAttendance();
        expect(attendanceService.saveBatchAttendance).toHaveBeenCalled();
    });
});
