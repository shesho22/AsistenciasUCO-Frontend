import type { Mock, MockedObject } from "vitest";
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ObservedValueOf } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TeacherMatrizAsistenciaService } from '../../../core/services/teacher-matriz-asistencia.service';
import { TomaAsistenciaService } from '../../../core/services/toma-asistencia.service';
import { AsistenciaQrService } from '../../../core/services/asistencia-qr.service';
import { NEVER, Subject, of, throwError } from 'rxjs';
import { apiHttpError } from '../../../core/testing/api-error.fixture';
import * as moduloAttendanceControl from './attendance-control.component';
import { AttendanceControlComponent } from './attendance-control.component';
import { HttpErrorResponse } from '@angular/common/http';
import { CourseService } from '../../../core/services/course.service';
import { SessionService } from '../../../core/services/session.service';
import { GroupService } from '../../../core/services/group.service';
import { StudentService } from '../../../core/services/student.service';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { EmailVerificationService } from '../../../core/services/email-verification.service';
import { AttendanceService } from '../../../core/services/attendance.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { AttendanceRealtimeSyncService } from './attendance-realtime-sync.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';
import { EstudianteGrupoApiDto } from '../../../core/api/models/estudiante-grupo-api-dto.model';
import { AsistenciaConsultadaApiDto } from '../../../core/api/models/asistencia-consultada-api-dto.model';
import { RealtimeConnectionState } from '../../../core/realtime/model/realtime-connection-state.model';

/** SES-01: sesión confirmada (v2) y activa en el instante real de la prueba; la toma ordinaria solo se habilita así. */
const sesionActivaV2 = () => ({
    estadoTemporal: 'CONFIRMADA' as const,
    procedenciaTemporal: 'UTC_V2' as const,
    fechaHoraInicio: new Date(Date.now() - 3600000).toISOString(),
    fechaHoraFin: new Date(Date.now() + 3600000).toISOString(),
});

describe('AttendanceControlComponent contract corrections', () => {
    let courseService: MockedObject<CourseService>;
    let sessionService: MockedObject<SessionService>;
    let groupService: MockedObject<GroupService>;
    let studentService: MockedObject<StudentService>;
    let attendanceService: MockedObject<AttendanceService>;
    let catalogService: MockedObject<CatalogService>;
    let attendanceClaimService: MockedObject<AttendanceClaimService>;
    let realtimeAlerts$: Subject<RealtimeConnectionState>;
    let eventosUsuario$: Subject<RealtimeEvent>;
    let realtimeSync: MockedObject<AttendanceRealtimeSyncService> & {
        connectionAlerts: Mock;
    };
    let fixture: ComponentFixture<AttendanceControlComponent>;

    const activeStudent: EstudianteGrupoApiDto = {
        id: 'matricula-1',
        idEstudiante: 'student-active',
        documento: '1001',
        nombreCompleto: 'Ada Activa',
        correo: 'ada@example.test',
        codigoEstado: 'A',
        nombreEstado: 'Activo',
    };

    const cancelledStudent: EstudianteGrupoApiDto = {
        id: 'matricula-2',
        idEstudiante: 'student-cancelled',
        documento: '1002',
        nombreCompleto: 'Grace Cancelada',
        correo: 'grace@example.test',
        codigoEstado: 'C',
        nombreEstado: 'Cancelado',
    };

    const attendance = (studentId: string, estado: 'AN' | 'SJC' | 'EX'): AsistenciaConsultadaApiDto => ({
        asistencia: `attendance-${studentId}`,
        estudiante: studentId,
        grupo: 'group-1',
        sesion: 'session-1',
        presente: estado === 'AN',
        estado,
        observacion: null,
    });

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
            getAllGroups: vi.fn().mockName("GroupService.getAllGroups"),
            descargarPlanillaExcel: vi.fn().mockName("GroupService.descargarPlanillaExcel")
        } as unknown as MockedObject<GroupService>;
        groupService.getAllGroups.mockReturnValue(of<never>({ exitoso: true, total: 1, datos: [{ id: 'group-1', capacidadMaximaPermitida: 40 }] } as never));
        groupService.descargarPlanillaExcel.mockReturnValue(of(new Blob(['test-excel'], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })));
        studentService = {
            enrollStudentInGroup: vi.fn().mockName("StudentService.enrollStudentInGroup"),
            getStudentsByGroup: vi.fn().mockName("StudentService.getStudentsByGroup"),
            getPadronGrupoPagina: vi.fn().mockName("StudentService.getPadronGrupoPagina")
        } as unknown as MockedObject<StudentService>;
        attendanceService = {
            getAttendancesByGroup: vi.fn().mockName("AttendanceService.getAttendancesByGroup"),
            saveBatchAttendance: vi.fn().mockName("AttendanceService.saveBatchAttendance")
        } as unknown as MockedObject<AttendanceService>;
        catalogService = {
            getIdentityDocumentTypes: vi.fn().mockName("CatalogService.getIdentityDocumentTypes")
        } as unknown as MockedObject<CatalogService>;
        attendanceClaimService = {
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente"),
            getReclamosDocentePorGrupo: vi.fn().mockName("AttendanceClaimService.getReclamosDocentePorGrupo"),
            resolverReclamo: vi.fn().mockName("AttendanceClaimService.resolverReclamo")
        } as unknown as MockedObject<AttendanceClaimService>;
        attendanceClaimService.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [] }));
        attendanceClaimService.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        realtimeAlerts$ = new Subject<RealtimeConnectionState>();
        eventosUsuario$ = new Subject<RealtimeEvent>();
        realtimeSync = Object.fromEntries(
            ['watch', 'watchCancelaciones', 'watchTomas', 'connectGroup', 'disconnect', 'connectionAlerts'].map((metodo) => [metodo, vi.fn().mockName(`AttendanceRealtimeSyncService.${metodo}`)])
        ) as unknown as typeof realtimeSync;
        realtimeSync.watch.mockReturnValue(NEVER);
        realtimeSync['watchCancelaciones'].mockReturnValue(NEVER);
        realtimeSync['watchTomas'].mockReturnValue(NEVER);
        realtimeSync.connectionAlerts.mockReturnValue(realtimeAlerts$.asObservable());

        catalogService.getIdentityDocumentTypes.mockReturnValue(of([]));
        courseService.getCurrentTeacherCourses.mockReturnValue(of<never>({
            exitoso: true,
            datos: [
                {
                    id: 'group-1',
                    code: 'MAT-1',
                    name: 'Materia',
                    section: '1',
                    schedule: 'Lunes',
                    room: 'Aula',
                    enrolledStudentsCount: 2,
                    docenteName: 'Docente',
                    colorCategory: 'emerald',
                },
            ],
        } as never));
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({
            exitoso: true,
            datos: [
                {
                    id: 'session-1',
                    courseId: 'group-1',
                    sessionNumber: 1,
                    title: 'Sesión',
                    date: '2026-09-14',
                    startTime: '08:00',
                    endTime: '10:00',
                    records: [],
                    ...sesionActivaV2(),
                },
            ],
        } as never));
        attendanceService.saveBatchAttendance.mockReturnValue(of({ exitoso: true, mensaje: 'ok' }));
        studentService.enrollStudentInGroup.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'ok' }));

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
                { provide: CatalogService, useValue: catalogService },
                { provide: AttendanceClaimService, useValue: attendanceClaimService },
                { provide: AttendanceRealtimeSyncService, useValue: realtimeSync },
                { provide: RealtimeService, useValue: { allEvents: () => eventosUsuario$.asObservable() } },
                {
                    provide: StudentRegistrationConfigService,
                    useValue: { getEmailDomain: () => of('@uco.edu.co') },
                },
                { provide: EmailVerificationService, useValue: { resendVerification: () => of({ exitoso: true, datos: null }) } },
            ],
        });
    });

    afterEach(() => {
        fixture?.destroy();
        localStorage.removeItem('USE_MOCKS');
    });

    function createComponent(students: EstudianteGrupoApiDto[] = [activeStudent], attendances: AsistenciaConsultadaApiDto[] = []): AttendanceControlComponent {
        studentService.getStudentsByGroup.mockReturnValue(of({ exitoso: true, datos: students, total: students.length }));
        studentService.getPadronGrupoPagina.mockReturnValue(of({ exitoso: true, elementos: students, numeroPagina: 1, tamanoPagina: 15, totalElementos: students.length, totalPaginas: 1 }));
        attendanceService.getAttendancesByGroup.mockReturnValue(of({ exitoso: true, datos: attendances, total: attendances.length }));
        fixture = TestBed.createComponent(AttendanceControlComponent);
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    it('no envía un lote vacío cuando nadie fue marcado explícitamente', () => {
        const component = createComponent([activeStudent], []);

        component.saveAttendance();

        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('incluye solo matrículas A y NO reenvía estados persistidos sin cambios', () => {
        const component = createComponent([activeStudent, cancelledStudent], [
            attendance(activeStudent.idEstudiante, 'AN'),
            attendance(cancelledStudent.idEstudiante, 'SJC'),
        ]);

        expect(component.students().map((student) => student.studentId)).toEqual([
            activeStudent.idEstudiante,
        ]);
        expect(component.students()[0].status).toBe('AN');

        component.saveAttendance();

        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('batch parcial: solo se envía lo que el usuario seleccionó/modificó', () => {
        const second: EstudianteGrupoApiDto = {
            ...activeStudent,
            id: 'matricula-3',
            idEstudiante: 'student-second',
            documento: '1003',
            nombreCompleto: 'Alan Segundo',
        };
        const third: EstudianteGrupoApiDto = {
            ...activeStudent,
            id: 'matricula-4',
            idEstudiante: 'student-third',
            documento: '1004',
            nombreCompleto: 'Tercero Omitido',
        };
        const component = createComponent([activeStudent, second, third], [attendance(activeStudent.idEstudiante, 'AN')]);

        // Sin fila persistida => "Sin registrar" (null), jamás AN sintético.
        expect(component.students().map((s) => s.status)).toEqual(['AN', null, null]);

        component.setStatus(second.idEstudiante, 'EX');
        component.setStatus(activeStudent.idEstudiante, 'SJC');
        component.saveAttendance();

        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledTimes(1);

        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledWith({
            sesionId: 'session-1',
            registros: [
                { estudianteId: activeStudent.idEstudiante, estado: 'SJC' },
                { estudianteId: second.idEstudiante, estado: 'EX' },
            ],
        });
        const body = vi.mocked(attendanceService.saveBatchAttendance).mock.lastCall![0];
        for (const registro of body.registros) {
            expect(Object.keys(registro).sort()).toEqual(['estado', 'estudianteId']);
        }
        expect(Object.keys(body).sort()).toEqual(['registros', 'sesionId']);
    });

    it('un estudiante sin asistencia persistida queda null y no se envía hasta que el usuario elige', () => {
        const component = createComponent([activeStudent], []);

        expect(component.students()[0].status).toBeNull();
        component.saveAttendance();
        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('tras guardar, el siguiente guardado no reenvía lo ya persistido', () => {
        const component = createComponent([activeStudent], []);
        component.setStatus(activeStudent.idEstudiante, 'AN');
        component.saveAttendance();
        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledTimes(1);

        component.saveAttendance();
        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledTimes(1);
    });

    it('markAllPresent marca AN explícitamente y permite guardar', () => {
        const component = createComponent([activeStudent], []);

        component.markAllPresent();
        component.saveAttendance();

        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledTimes(1);

        expect(attendanceService.saveBatchAttendance).toHaveBeenCalledWith({
            sesionId: 'session-1',
            registros: [
                { estudianteId: activeStudent.idEstudiante, estado: 'AN' },
            ],
        });
    });

    it('marca EX directamente sin capturar causa u observación', () => {
        const component = createComponent([activeStudent], []);

        component.openExcuseModal(component.students()[0]);
        fixture.detectChanges();

        expect(component.students()[0].status).toBe('EX');
        expect(fixture.nativeElement.querySelector('app-attendance-excuse-modal')).toBeNull();
    });

    it('IDENT-002: matricula a un estudiante nuevo sin pedir ni enviar contraseña', () => {
        const component = createComponent();
        component.selectedCourseId.set('grupo-1');
        studentService.enrollStudentInGroup.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Matriculado.' }) as never);

        component.onRegisterStudentSubmit({
            tipoIdentificacionId: 'tipo-1',
            numeroIdentificacion: '123456',
            primerNombre: 'Ada',
            primerApellido: 'Lovelace',
            correo: 'ada@uco.edu.co',
        });

        expect(studentService.enrollStudentInGroup).toHaveBeenCalled();
        const enviado = vi.mocked(studentService.enrollStudentInGroup).mock.lastCall![0] as unknown as Record<string, unknown>;
        expect('password' in enviado).toBe(false);
        expect(component.studentFieldErrors()).toEqual({});
    });

    // DEUDA-001 P4a TD-CULM001-A-02: el texto del 409 lo entrega el backend; el frontend no guarda una copia local.
    it('el 409 ERR_MATRICULA_DUPLICADA muestra el mensaje que entrega el backend', () => {
        const component = createComponent();
        component.selectedCourseId.set('grupo-1');
        studentService.enrollStudentInGroup.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409,
            error: {
                timestamp: '2026-11-06T00:00:00Z',
                status: 409,
                error: 'Conflict',
                code: 'ERR_MATRICULA_DUPLICADA',
                message: 'Usted ya se encuentra registrado o matriculado en este grupo.',
                path: '/api/v1/grupos/estudiantes',
                correlationId: null,
            },
        })) as never);

        component.onRegisterStudentSubmit({
            tipoIdentificacionId: 'tipo-1',
            numeroIdentificacion: '123456',
            primerNombre: 'Ada',
            primerApellido: 'Lovelace',
            correo: 'ada@uco.edu.co',
        });

        expect(studentService.enrollStudentInGroup).toHaveBeenCalled();
        expect(component.toastMessage()).toBe('Usted ya se encuentra registrado o matriculado en este grupo.');
        expect(component.toastMessage()).not.toContain('solicitud');
    });

    it('TD-CULM001-A-02: ya no existe la constante local MENSAJE_MATRICULA_DUPLICADA_DOCENTE', () => {
        expect('MENSAJE_MATRICULA_DUPLICADA_DOCENTE' in moduloAttendanceControl).toBe(false);
    });

    it('muestra feedback cuando falla la carga de sesiones', () => {
        sessionService.getSessionsByGroup.mockReturnValue(throwError(() => apiHttpError(409, 'Las sesiones del grupo no están disponibles.', 'CONFLICT')));
        const component = createComponent();

        expect(component.sessions()).toEqual([]);
        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('error');
        // F-DOC-005: el texto es el del backend, no uno fijo del cliente.
        expect(component.toastMessage()).toBe('Las sesiones del grupo no están disponibles.');
    });

    it('mantiene una lista vacía válida sin mostrar error', () => {
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [], total: 0 } as never));
        const component = createComponent();

        expect(component.sessions()).toEqual([]);
        expect(component.showToast()).toBe(false);
    });

    it('grupo asignado sin horario ni código: aparece en el selector y carga sus dos sesiones', () => {
        const grupoId = 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d';
        courseService.getCurrentTeacherCourses.mockReturnValue(of({
            exitoso: true,
            total: 1,
            datos: [
                {
                    id: grupoId,
                    name: 'Arquitectura de Software',
                    section: 'Grupo 001 - Arq Software',
                    schedule: '',
                    asignaturaId: 'e2f3a4b5-0000-0000-0000-000000000001',
                    colorCategory: 'emerald',
                },
            ],
        }));
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({
            exitoso: true,
            total: 2,
            datos: [1, 2].map((n) => ({
                id: `sesion-${n}`,
                courseId: grupoId,
                sessionNumber: n,
                title: `Sesión ${n}`,
                date: '2026-09-14',
                startTime: '08:00',
                endTime: '10:00',
                records: [],
                ...sesionActivaV2(),
            })),
        } as never));
        const component = createComponent();

        expect(component.courseOptions()).toEqual([
            { value: grupoId, label: 'Arquitectura de Software (Grupo 001 - Arq Software)' },
        ] as never);
        expect(component.selectedCourseId()).toBe(grupoId);
        expect(sessionService.getSessionsByGroup).toHaveBeenCalledWith(grupoId);
        expect(component.sessions()).toHaveLength(2);
        expect(component.showToast()).toBe(false);
        // FE-8: el nombre del grupo ya trae «Grupo»; el título de la proyección no lo repite.
        expect(component.tituloProyeccion()).toBe('Arquitectura de Software · Grupo 001 - Arq Software');
    });

    it('muestra feedback útil ante UNAUTHORIZED realtime', () => {
        const component = createComponent();

        realtimeAlerts$.next('UNAUTHORIZED');

        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('error');
        expect(component.toastMessage()).toContain('sesión');
    });

    // SES-01 (decisión 2026-11-02): la Sesion sigue sin estado persistido, pero la toma ordinaria se habilita
    // solo con la sesión activa derivada de sus instantes v2. Los bloqueos están en attendance-control.ses01.spec.ts.
    it('permite marcar EX con la sesión activa confirmada, sin capturar causa', () => {
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({
            exitoso: true,
            datos: [
                {
                    id: 'session-1',
                    courseId: 'group-1',
                    sessionNumber: 1,
                    title: 'Sesión',
                    date: '2026-09-14',
                    startTime: '08:00',
                    endTime: '10:00',
                    records: [],
                    ...sesionActivaV2(),
                },
            ],
        } as never));
        const component = createComponent([activeStudent], []);

        component.openExcuseModal(component.students()[0]);

        expect(component.students()[0].status).toBe('EX');
    });

    it('permite alternar entre vista OVERVIEW y DETALLE', () => {
        const component = createComponent([activeStudent], []);

        component.volverAOverview();
        expect(component.vistaActual()).toBe('OVERVIEW');
        expect(component.selectedSessionId()).toBe('');

        component.irASesionDetalle('session-1');
        expect(component.vistaActual()).toBe('DETALLE');
        expect(component.selectedSessionId()).toBe('session-1');

        component.onSessionSelect('session-1');
        expect(component.selectedSessionId()).toBe('session-1');
    });

    it('onClearStudentFieldError elimina el error del campo especificado', () => {
        const component = createComponent([activeStudent], []);
        component.studentFieldErrors.set({ primerNombre: 'Requerido', correo: 'Invalido' });

        component.onClearStudentFieldError('primerNombre');
        expect(component.studentFieldErrors()['primerNombre']).toBeUndefined();
        expect(component.studentFieldErrors()['correo']).toBe('Invalido');
    });

    it('onRegisterStudentSubmit valida campos y rechaza formulario incompleto', () => {
        const component = createComponent([activeStudent], []);

        component.onRegisterStudentSubmit({
            numeroIdentificacion: '',
            primerNombre: '',
            primerApellido: '',
            correo: 'correo-invalido',
            tipoIdentificacionId: '',
        });

        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('error');
        expect(component.studentFieldErrors()['primerNombre']).toBeTruthy();
        expect(component.studentFieldErrors()['correo']).toBeTruthy();
    });

    it('descargarPlanillaExcel invoca servicio, nombra el archivo como reporte y muestra toast exitoso', () => {
        const component = createComponent([activeStudent], []);
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:http://localhost/test');
        vi.spyOn(window.URL, 'revokeObjectURL').mockReturnValue(undefined);
        let nombreArchivo = '';
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            nombreArchivo = this.download;
        });

        component.descargarPlanillaExcel();

        expect(groupService.descargarPlanillaExcel).toHaveBeenCalledWith('group-1');
        expect(nombreArchivo).toMatch(/^Reporte_Asistencia_.+\.xlsx$/);
        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('success');
        expect(component.toastMessage()).toBe('Reporte de asistencia (Excel) descargado.');
    });

    it('descargarPlanillaExcel sin código de grupo nombra el archivo Reporte_Asistencia_Curso.xlsx', () => {
        const component = createComponent([activeStudent], []);
        component.courses.update((cursos) => cursos.map((c) => ({ ...c, code: '' })));
        vi.spyOn(window.URL, 'createObjectURL').mockReturnValue('blob:http://localhost/test');
        vi.spyOn(window.URL, 'revokeObjectURL').mockReturnValue(undefined);
        let nombreArchivo = '';
        vi.spyOn(HTMLAnchorElement.prototype, 'click').mockImplementation(function (this: HTMLAnchorElement) {
            nombreArchivo = this.download;
        });

        component.descargarPlanillaExcel();

        expect(nombreArchivo).toBe('Reporte_Asistencia_Curso.xlsx');
    });

    it('descargarPlanillaExcel con error presenta el mensaje del backend', () => {
        const component = createComponent([activeStudent], []);
        groupService.descargarPlanillaExcel.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409, error: { mensajeUsuario: 'El grupo no tiene sesiones.' } })));

        component.descargarPlanillaExcel();

        expect(component.toastType()).toBe('error');
        expect(component.toastMessage()).toBe('El grupo no tiene sesiones.');
    });

    it('descargarPlanillaExcel marca la descarga en curso y la libera al terminar o fallar', () => {
        const component = createComponent([activeStudent], []);
        const respuesta = new Subject<Blob>();
        groupService.descargarPlanillaExcel.mockReturnValue(respuesta.asObservable());

        component.descargarPlanillaExcel();
        expect(component.descargandoPlanilla()).toBe(true);
        component.descargarPlanillaExcel();
        expect(groupService.descargarPlanillaExcel).toHaveBeenCalledTimes(1);

        respuesta.error(new Error('fallo'));
        expect(component.descargandoPlanilla()).toBe(false);
    });

    it('descargarPlanillaExcel muestra error si el servicio falla', () => {
        const component = createComponent([activeStudent], []);
        groupService.descargarPlanillaExcel.mockReturnValue(throwError(() => new Error('Error al generar planilla')));

        component.descargarPlanillaExcel();

        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('error');
    });

    it('navega hacia la lista de grupos y bandeja general de reclamos', () => {
        const component = createComponent([activeStudent], []);

        component.volverAListaGrupos();
        component.irABandejaGeneralReclamos();

        expect(component.isGroupClaimsModalOpen()).toBe(false);
    });

    it('HU051/ATA D9: "Padrón y retiros" abre la matrícula del grupo del docente', () => {
        const component = createComponent([activeStudent], []);
        const navigate = vi.fn().mockName('navigate').mockResolvedValue(true);
        (component as unknown as {
            router: unknown;
        }).router = { navigate };
        component.selectedCourseId.set('course-1');

        component.irAPadron();

        expect(navigate).toHaveBeenCalledWith(['/app/docente/grupos'], { queryParams: { grupo: 'course-1', pestana: 'ESTUDIANTES' } });
    });

    it('F-DOC-S10: al seleccionar el grupo el padron y las asistencias se piden una sola vez', () => {
        createComponent([activeStudent], []);

        expect(studentService.getStudentsByGroup).toHaveBeenCalledTimes(1);
        expect(attendanceService.getAttendancesByGroup).toHaveBeenCalledTimes(1);
    });

    it('abre modales de información del grupo, reclamos y el selector de modo de toma', () => {
        const component = createComponent([activeStudent], []);

        component.selectedSessionId.set('session-1');
        component.abrirSelectorModo();
        expect(component.selectedSessionId()).toBe('session-1');
        expect(component.modoSelectorAbierto()).toBe(true);

        component.abrirInfoGrupo();
        expect(component.isGroupInfoModalOpen()).toBe(true);
        // PAG-SERVIDOR lote 2: el modal pide la primera página del padrón al servidor (15 por página).
        expect(studentService.getPadronGrupoPagina).toHaveBeenCalledWith('group-1', { pagina: 1, tamano: 15 });
        expect(component.listadoInfoGrupo.total()).toBe(1);

        component.abrirReclamosGrupo();
        expect(component.isGroupClaimsModalOpen()).toBe(true);
    });

    describe('vista inicial según la URL (enlace desde «Mis Horarios»)', () => {
        function crearConUrl(params: Record<string, string>): AttendanceControlComponent {
            const mapa = convertToParamMap(params);
            TestBed.configureTestingModule({
                providers: [{ provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: mapa }, queryParamMap: of(mapa) } }],
            });
            return createComponent([activeStudent], []);
        }
        const panorama = () => fixture.nativeElement.querySelector('app-group-sessions-overview');

        it('con sessionId arranca en el detalle y no pinta el panorama del grupo mientras cargan los grupos', () => {
            courseService.getCurrentTeacherCourses.mockReturnValue(NEVER);
            const component = crearConUrl({ courseId: 'group-1', sessionId: 'session-1' });

            expect(component.vistaActual()).toBe('DETALLE');
            expect(panorama()).toBeNull();
        });

        it('sin sessionId arranca en el panorama del grupo', () => {
            courseService.getCurrentTeacherCourses.mockReturnValue(NEVER);
            const component = crearConUrl({ courseId: 'group-1' });

            expect(component.vistaActual()).toBe('OVERVIEW');
        });

        it('con accion=tomar (enlace «Tomar Asistencia» del panel) abre de una vez la sesión en curso o la próxima', () => {
            const component = crearConUrl({ courseId: 'group-1', accion: 'tomar' });

            expect(component.selectedSessionId()).toBe('session-1');
            expect(component.vistaActual()).toBe('DETALLE');
        });

        it('N-04: el selector de grupo muestra el período de cada grupo', () => {
            courseService.getCurrentTeacherCourses.mockReturnValue(of<never>({
                exitoso: true,
                datos: [
                    { id: 'group-1', code: 'SIS-101', name: 'Programación I', section: 'Grupo 01', schedule: '', nombrePeriodoAcademico: '2026-1', colorCategory: 'emerald' },
                    { id: 'group-2', code: 'SIS-101', name: 'Programación I', section: 'Grupo 01', schedule: '', nombrePeriodoAcademico: '2026-2', colorCategory: 'blue' },
                ],
            } as never));
            const component = crearConUrl({ courseId: 'group-1' });

            const etiquetas = component.courseOptions().map((o) => o.label);
            expect(etiquetas[0]).toContain('2026-1');
            expect(etiquetas[1]).toContain('2026-2');
            expect(etiquetas[0]).not.toBe(etiquetas[1]);
        });

        it('con sessionId pero sin grupos del docente vuelve al panorama', () => {
            courseService.getCurrentTeacherCourses.mockReturnValue(of<never>({ exitoso: true, datos: [] } as never));
            const component = crearConUrl({ courseId: 'group-1', sessionId: 'session-1' });

            expect(component.vistaActual()).toBe('OVERVIEW');
        });

        it('con sessionId y error al cargar los grupos vuelve al panorama', () => {
            courseService.getCurrentTeacherCourses.mockReturnValue(throwError(() => new Error('fallo')));
            const component = crearConUrl({ courseId: 'group-1', sessionId: 'session-1' });

            expect(component.vistaActual()).toBe('OVERVIEW');
        });
    });

    describe('H-11: "Proyectar QR" de la cabecera no cierra ni crea tomas sin avisar', () => {
        const datosTomas = (tomasLista: unknown[]) => ({
            idSesion: 'session-1', estado: 'EN_CURSO', cancelacion: null, ventana: { abierta: true }, horasSesion: 2, maximoTomas: 3, tomas: tomasLista,
        }) as unknown as Parameters<AttendanceControlComponent['tomasSesion']['set']>[0];

        function conTomas(tomasLista: unknown[]) {
            const component = createComponent([activeStudent], []);
            component.selectedSessionId.set('session-1');
            component.tomasSesion.set(datosTomas(tomasLista));
            const abrirQr = vi.spyOn(TestBed.inject(AsistenciaQrService), 'abrirQr').mockReturnValue(NEVER);
            const abrirToma = vi.spyOn(TestBed.inject(TomaAsistenciaService), 'abrirToma').mockReturnValue(NEVER);
            return { component, abrirQr, abrirToma };
        }

        it('con una toma QR abierta reutiliza su QR: no abre el selector ni crea otra toma', () => {
            const { component, abrirQr, abrirToma } = conTomas([{ idToma: 't-1', numero: 1, estado: 'ABIERTA', modo: 'QR' }]);

            component.proyectarDesdeCabecera();

            expect(abrirQr).toHaveBeenCalledTimes(1);

            expect(abrirQr).toHaveBeenCalledWith('t-1');
            expect(component.modoSelectorAbierto()).toBe(false);
            expect(component.confirmandoProyeccion()).toBe(false);
            expect(abrirToma).not.toHaveBeenCalled();
        });

        it('con otra toma abierta (no QR) pide confirmación antes de cerrarla y no abre nada todavía', () => {
            const { component, abrirQr, abrirToma } = conTomas([{ idToma: 't-1', numero: 1, estado: 'ABIERTA', modo: 'MANUAL' }]);

            component.proyectarDesdeCabecera();

            expect(component.confirmandoProyeccion()).toBe(true);
            expect(component.modoSelectorAbierto()).toBe(false);
            expect(abrirQr).not.toHaveBeenCalled();
            expect(abrirToma).not.toHaveBeenCalled();
        });

        it('al confirmar se ofrece el selector de modo; al cancelar no pasa nada', () => {
            const { component, abrirToma } = conTomas([{ idToma: 't-1', numero: 1, estado: 'ABIERTA', modo: 'MANUAL' }]);

            component.proyectarDesdeCabecera();
            component.cancelarProyeccion();
            expect(component.confirmandoProyeccion()).toBe(false);
            expect(component.modoSelectorAbierto()).toBe(false);

            component.proyectarDesdeCabecera();
            component.confirmarProyeccion();
            expect(component.confirmandoProyeccion()).toBe(false);
            expect(component.modoSelectorAbierto()).toBe(true);
            expect(abrirToma).not.toHaveBeenCalled();
        });

        it('sin toma abierta ofrece el selector de modo directamente (la sesión puede no tener tomas)', () => {
            const { component } = conTomas([{ idToma: 't-1', numero: 1, estado: 'CERRADA', modo: 'QR' }]);

            component.proyectarDesdeCabecera();

            expect(component.modoSelectorAbierto()).toBe(true);
            expect(component.confirmandoProyeccion()).toBe(false);
        });

        it('el botón de la cabecera usa ese flujo y muestra el diálogo con el número de la toma que se cerraría', () => {
            const { component } = conTomas([{ idToma: 't-2', numero: 2, estado: 'ABIERTA', modo: 'MANUAL' }]);
            fixture.detectChanges();

            component.proyectarDesdeCabecera();
            fixture.detectChanges();

            const dialogo = fixture.nativeElement.querySelector('[data-testid="proyeccion-confirmar-dialogo"]') as HTMLElement | null;
            expect(dialogo).not.toBeNull();
            expect(dialogo!.textContent).toContain('toma 2');
        });
    });

    describe('Proyectar Auto-Registro (accion=proyectar-qr)', () => {
        type ConAccion = {
            accionPendiente: 'PROYECTAR_QR' | null;
            atenderAccionPendiente(d: unknown): void;
        };
        const tomas = (tomasLista: unknown[], abierta: boolean, cancelacion: unknown = null) => ({
            idSesion: 'session-1', estado: 'EN_CURSO', cancelacion, ventana: { abierta }, horasSesion: 2, maximoTomas: 3, tomas: tomasLista,
        });

        it('con la ventana abierta y sin toma QR abre el selector de modo una sola vez', () => {
            const component = createComponent([activeStudent], []);
            component.selectedSessionId.set('session-1');
            const c = component as unknown as ConAccion;
            c.accionPendiente = 'PROYECTAR_QR';

            c.atenderAccionPendiente(tomas([], true));
            expect(component.modoSelectorAbierto()).toBe(true);

            component.modoSelectorAbierto.set(false);
            c.atenderAccionPendiente(tomas([], true));
            expect(component.modoSelectorAbierto()).toBe(false);
        });

        it('con una toma QR abierta la proyecta sin abrir el selector', () => {
            const component = createComponent([activeStudent], []);
            const qr = TestBed.inject(AsistenciaQrService);
            const abrirQr = vi.spyOn(qr, 'abrirQr').mockReturnValue(NEVER);
            const c = component as unknown as ConAccion;
            c.accionPendiente = 'PROYECTAR_QR';

            c.atenderAccionPendiente(tomas([{ idToma: 't-1', estado: 'ABIERTA', modo: 'QR' }], true));

            expect(abrirQr).toHaveBeenCalledTimes(1);

            expect(abrirQr).toHaveBeenCalledWith('t-1');
            expect(component.modoSelectorAbierto()).toBe(false);
        });

        it('fuera de la ventana de toma avisa y no abre nada', () => {
            const component = createComponent([activeStudent], []);
            const c = component as unknown as ConAccion;
            c.accionPendiente = 'PROYECTAR_QR';

            c.atenderAccionPendiente(tomas([], false));

            expect(component.modoSelectorAbierto()).toBe(false);
            expect(component.showToast()).toBe(true);
            expect(component.toastMessage()).toContain('no está en su horario de toma');
        });
    });

    // Regresión 2026-11-19: con `@defer (when ...)` el selector se pintaba una vez y no volvía a ocultarse al elegir el
    // modo o cancelar; se quedaba encima de la proyección del QR. Debe mostrarse y ocultarse con el signal.
    it('el selector de modo de toma desaparece del DOM al elegir el modo y al cancelar', () => {
        const component = createComponent([activeStudent], []);
        const selector = () => fixture.nativeElement.querySelector('app-toma-modo-selector');
        component.selectedSessionId.set('session-1');

        component.abrirSelectorModo();
        fixture.detectChanges();
        expect(selector()).not.toBeNull();

        component.modoSelectorAbierto.set(false);
        fixture.detectChanges();
        expect(selector()).toBeNull();

        component.abrirSelectorModo();
        fixture.detectChanges();
        expect(selector()).not.toBeNull();

        component.onModoElegido('MANUAL');
        fixture.detectChanges();
        expect(selector()).toBeNull();
    });

    it('HU176B: al matricularse un estudiante por QR refresca el listado solo si el listado del grupo está abierto', () => {
        const component = createComponent([activeStudent], []);
        studentService.getPadronGrupoPagina.mockClear();

        // Listado cerrado: no hay nada que refrescar.
        component.onEstudianteMatriculado('group-1');
        expect(studentService.getPadronGrupoPagina).not.toHaveBeenCalled();

        component.abrirInfoGrupo();
        component.listadoInfoGrupo.irAPagina(2);
        studentService.getPadronGrupoPagina.mockClear();

        // Evento de otro grupo: se ignora.
        component.onEstudianteMatriculado('otro-grupo');
        expect(studentService.getPadronGrupoPagina).not.toHaveBeenCalled();

        // Evento del grupo con el listado abierto: vuelve a pedir la página que se está viendo.
        component.onEstudianteMatriculado('group-1');
        expect(studentService.getPadronGrupoPagina).toHaveBeenCalledTimes(1);
        expect(studentService.getPadronGrupoPagina).toHaveBeenCalledWith('group-1', { pagina: 2, tamano: 15 });
    });

    it('PAG-SERVIDOR lote 2: si falla el padrón del modal avisa con el mensaje del servidor o uno de respaldo', () => {
        const component = createComponent([activeStudent], []);
        studentService.getPadronGrupoPagina.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));

        component.abrirInfoGrupo();

        expect(component.showToast()).toBe(true);
        expect(component.toastMessage()).toBeTruthy();
        expect(component.listadoInfoGrupo.filas()).toEqual([]);
    });

    // CIERRE-W1A: el servidor filtra por grupo y pagina; el componente solo pide lo que muestra.
    describe('APP-05 dialogo de reclamos por grupo', () => {
        const GROUP_A = '3f0c1d2e-0000-4000-8000-000000000001';
        const claim = (id: string, estadoSolicitud = 'PENDIENTE') => ({ id, grupoId: GROUP_A, estadoSolicitud } as never);

        it('pide al servidor la primera página del grupo y el conteo de pendientes con una consulta de una fila', () => {
            const component = createComponent([activeStudent], []);
            attendanceClaimService.getReclamosDocentePorGrupo.mockClear();
            attendanceClaimService.getReclamosDocentePorGrupo.mockImplementation((_grupo, paginacion) => paginacion.estado === 'P'
                ? of({ exitoso: true, datos: [claim('a-1')], total: 4 })
                : of({ exitoso: true, datos: [claim('a-1'), claim('a-2', 'APROBADA')], total: 12 }));
            component.selectedCourseId.set(GROUP_A);

            component.abrirReclamosGrupo();

            expect(attendanceClaimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 1, tamano: 15 });
            expect(attendanceClaimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 1, tamano: 1, estado: 'P' });
            expect(component.reclamosGrupo().map((item) => item.id)).toEqual(['a-1', 'a-2']);
            expect(component.totalReclamosGrupo()).toBe(12);
            expect(component.pendingClaimsCount()).toBe(4);
            expect(component.estadoCargaReclamos()).toBe('LOADED');
        });

        it('H-39: un reclamo radicado, retirado o resuelto recarga la lista y el contador «Justificaciones» del grupo abierto', async () => {
            vi.useFakeTimers();
            const component = createComponent([activeStudent], []);
            let pendientes = 4;
            attendanceClaimService.getReclamosDocentePorGrupo.mockImplementation((_grupo, paginacion) => paginacion.estado === 'P'
                ? of({ exitoso: true, datos: [claim('a-1')], total: pendientes })
                : of({ exitoso: true, datos: [claim('a-1')], total: 12 }));
            component.selectedCourseId.set(GROUP_A);
            component.abrirReclamosGrupo();
            expect(component.pendingClaimsCount()).toBe(4);

            for (const tipo of ['RECLAMO_ASISTENCIA_RADICADO', 'RECLAMO_ASISTENCIA_RETIRADO', 'RECLAMO_ASISTENCIA_RESUELTO']) {
                pendientes -= 1;
                attendanceClaimService.getReclamosDocentePorGrupo.mockClear();
                eventosUsuario$.next({ eventId: tipo, type: tipo, occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} });
                await vi.advanceTimersByTimeAsync(500);
                expect(attendanceClaimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 1, tamano: 1, estado: 'P' });
                expect(component.pendingClaimsCount()).toBe(pendientes);
            }
        });

        it('H-39: sin grupo abierto o con otro tipo de evento no se consultan los reclamos', async () => {
            vi.useFakeTimers();
            const component = createComponent([activeStudent], []);
            component.selectedCourseId.set('');
            attendanceClaimService.getReclamosDocentePorGrupo.mockClear();

            eventosUsuario$.next({ eventId: 'x', type: 'SESION_CANCELADA', occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} });
            eventosUsuario$.next({ eventId: 'y', type: 'RECLAMO_ASISTENCIA_RESUELTO', occurredAt: '2026-12-03T00:00:00Z', correlationId: null, payload: {} });
            await vi.advanceTimersByTimeAsync(500);

            expect(attendanceClaimService.getReclamosDocentePorGrupo).not.toHaveBeenCalled();
        });

        it('cambiar de página pide esa página al servidor', () => {
            const component = createComponent([activeStudent], []);
            attendanceClaimService.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [claim('a-1')], total: 25 }));
            component.selectedCourseId.set(GROUP_A);
            component.abrirReclamosGrupo();
            attendanceClaimService.getReclamosDocentePorGrupo.mockClear();

            component.cambiarPaginaReclamos(3);

            expect(component.paginaReclamosGrupo()).toBe(3);
            expect(attendanceClaimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 3, tamano: 15 });
        });

        it('si la página pedida quedó fuera de rango (se resolvieron reclamos), retrocede a la última página', () => {
            const component = createComponent([activeStudent], []);
            attendanceClaimService.getReclamosDocentePorGrupo.mockImplementation((_grupo, paginacion) => paginacion.pagina === 3
                ? of({ exitoso: true, datos: [], total: 20 })
                : of({ exitoso: true, datos: [claim('a-9')], total: 20 }));
            component.selectedCourseId.set(GROUP_A);
            component.abrirReclamosGrupo();

            component.cambiarPaginaReclamos(3);

            expect(component.paginaReclamosGrupo()).toBe(2);
            expect(component.reclamosGrupo().map((item) => item.id)).toEqual(['a-9']);
        });

        it('si falla el conteo de pendientes la lista se muestra igual y el conteo sale de la página', () => {
            const component = createComponent([activeStudent], []);
            attendanceClaimService.getReclamosDocentePorGrupo.mockImplementation((_grupo, paginacion) => paginacion.estado === 'P'
                ? throwError(() => ({ status: 500 }))
                : of({ exitoso: true, datos: [claim('a-1'), claim('a-2', 'APROBADA')], total: 2 }));
            component.selectedCourseId.set(GROUP_A);

            component.abrirReclamosGrupo();

            expect(component.estadoCargaReclamos()).toBe('LOADED');
            expect(component.pendingClaimsCount()).toBe(1);
        });

        it('un grupo sin reclamos queda cargado y vacío', () => {
            const component = createComponent([activeStudent], []);
            attendanceClaimService.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
            component.selectedCourseId.set(GROUP_A);

            component.abrirReclamosGrupo();

            expect(component.estadoCargaReclamos()).toBe('LOADED');
            expect(component.reclamosGrupo()).toEqual([]);
            expect(component.totalReclamosGrupo()).toBe(0);
            expect(component.pendingClaimsCount()).toBe(0);
        });

        it('mantiene 403, 501, red y 5xx como error y no como lista vacia', () => {
            const casos = [
                { status: 403, esperado: 'FORBIDDEN' },
                { status: 501, esperado: 'UNAVAILABLE' },
                { status: 0, esperado: 'NETWORK_ERROR' },
                { status: 500, esperado: 'SERVER_ERROR' },
            ] as const;

            for (const caso of casos) {
                const component = createComponent([activeStudent], []);
                attendanceClaimService.getReclamosDocentePorGrupo.mockReturnValue(throwError(() => ({ status: caso.status })) as never);
                component.selectedCourseId.set(GROUP_A);
                component.abrirReclamosGrupo();

                expect(component.estadoCargaReclamos()).toBe(caso.esperado);
                expect(component.reclamosGrupo()).toEqual([]);
            }
        });
    });

    it('resolverReclamoGrupo procesa respuesta exitosa y actualiza toast', () => {
        attendanceClaimService.resolverReclamo.mockReturnValue(of<never>({ exitoso: true, mensajeUsuario: 'Reclamo aprobado.' } as never));
        const component = createComponent([activeStudent], []);

        component.resolverReclamoGrupo({ id: 'rec-1', accion: 'APROBADA' });

        expect(attendanceClaimService.resolverReclamo).toHaveBeenCalled();
        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('success');
        expect(component.toastMessage()).toBe('Reclamo aprobado.');
    });

    it('SES-04: resolverReclamoGrupo ignora clics repetidos y, tras aprobar, recarga la asistencia de la sesión', () => {
        const respuesta = new Subject<ObservedValueOf<ReturnType<AttendanceClaimService['resolverReclamo']>>>();
        attendanceClaimService.resolverReclamo.mockReturnValue(respuesta.asObservable());
        const component = createComponent([activeStudent], []);
        const cargasAntes = vi.mocked(attendanceService.getAttendancesByGroup).mock.calls.length;

        component.resolverReclamoGrupo({ id: 'rec-1', accion: 'APROBADA' });
        component.resolverReclamoGrupo({ id: 'rec-1', accion: 'APROBADA' });
        component.resolverReclamoGrupo({ id: 'rec-2', accion: 'RECHAZADA' });

        expect(attendanceClaimService.resolverReclamo).toHaveBeenCalledTimes(1);
        expect(component.showToast()).toBe(false);

        respuesta.next({ exitoso: true, mensajeUsuario: 'Reclamo aprobado.' });
        respuesta.complete();

        expect(component.toastType()).toBe('success');
        expect(vi.mocked(attendanceService.getAttendancesByGroup).mock.calls.length).toBeGreaterThan(cargasAntes);

        attendanceClaimService.resolverReclamo.mockReturnValue(of<never>({ exitoso: true, mensajeUsuario: 'ok' } as never));
        component.resolverReclamoGrupo({ id: 'rec-2', accion: 'RECHAZADA' });
        expect(attendanceClaimService.resolverReclamo).toHaveBeenCalledTimes(2);
    });

    it('onCreateSessionSubmit crea sesión exitosamente y actualiza lista', () => {
        sessionService.createSession.mockReturnValue(of<never>({ exitoso: true, mensaje: 'Sesión creada.', datos: { id: 'ses-nueva' } } as never));
        const component = createComponent([activeStudent], []);

        component.onCreateSessionSubmit({
            title: 'Sesión de Clase 2',
            date: '2026-09-20',
            startTime: '08:00',
            endTime: '10:00',
        });

        expect(sessionService.createSession).toHaveBeenCalled();
        expect(component.showToast()).toBe(true);
        expect(component.toastType()).toBe('success');
        expect(component.isNewSessionModalOpen()).toBe(false);
    });

    it('A2-F-09 un 400 SES_017 al crear la sesión muestra el message del backend, sin texto local', () => {
        sessionService.createSession.mockReturnValue(throwError(() => apiHttpError(400, 'La sesión se cruza con otra sesión del grupo o del docente en ese horario.', 'VALIDATION_ERROR')));
        const component = createComponent([activeStudent], []);

        component.onCreateSessionSubmit({ title: 'Sesión solapada', date: '2026-09-20', startTime: '08:00', endTime: '10:00' });

        expect(component.toastType()).toBe('error');
        expect(component.toastMessage()).toBe('La sesión se cruza con otra sesión del grupo o del docente en ese horario.');
        expect(component.showToast()).toBe(true);
    });

    it('onStudentStatusChange actualiza el estado del estudiante', () => {
        const component = createComponent([activeStudent], []);

        component.onStudentStatusChange({ studentId: 'student-active', status: 'AN' });

        const student = component.students().find((s) => s.studentId === 'student-active');
        expect(student?.status).toBe('AN');
    });
});
