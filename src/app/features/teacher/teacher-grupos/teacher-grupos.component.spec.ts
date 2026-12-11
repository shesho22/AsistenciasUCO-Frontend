import type { MockedObject } from "vitest";
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { By } from '@angular/platform-browser';
import { TeacherGruposListComponent } from './components/teacher-grupos-list.component';
import { TeacherGrupoHubComponent } from './components/teacher-grupo-hub.component';
import { TeacherMatriculaModalComponent } from './components/modals/teacher-matricula-modal.component';
import { TeacherRetiroEstudianteModalComponent } from './components/modals/teacher-retiro-estudiante-modal.component';
import { convertToParamMap, Router } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { filter } from 'rxjs/operators';
import { TeacherGruposComponent } from './teacher-grupos.component';
import { CourseService } from '../../../core/services/course.service';
import { AttendanceService } from '../../../core/services/attendance.service';
import { SessionService } from '../../../core/services/session.service';
import { StudentService } from '../../../core/services/student.service';
import { GroupService } from '../../../core/services/group.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { SolicitudRevisionItem } from '../../../core/models/role-management.model';
import { CatalogService } from '../../../core/services/catalog.service';
import { TeacherAttendanceSummaryService } from '../../../core/services/teacher-attendance-summary.service';
import { TeacherMatrizAsistenciaService } from '../../../core/services/teacher-matriz-asistencia.service';
import { TeacherGruposResumenService } from '../../../core/services/teacher-grupos-resumen.service';
import { resumenSesiones } from '../../../core/testing/resumen-sesiones-grupo.fixture';
import { EstadoCeldaAsistencia, FilaMatriz } from '../../../core/models/matriz-asistencia.model';
import { Course } from '../../../core/models/course.model';
import { ClassSession } from '../../../core/models/attendance.model';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { apiHttpError } from '../../../core/testing/api-error.fixture';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent, SesionCanceladaRealtimePayload, SesionManualCreadaRealtimePayload } from '../../../core/realtime/model/realtime-event.model';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';
import { RevisionCancelacion } from '../../../core/models/revision-cancelacion.model';

// LB-001B.1B (DB source of truth cleanup): AS-IS #20 (docenteName hardcodeado y enviado en
// el payload de crearGrupo/actualizarGrupo), #21 (selección de sesión activa por status) y
// #22 (síntesis nueva AN/SJC por paridad de ID, hallazgo no cubierto por LB-001B.1A).

describe('TeacherGruposComponent', () => {
    let fixture: ComponentFixture<TeacherGruposComponent>;
    let gruposResumen: MockedObject<TeacherGruposResumenService>;
    let component: TeacherGruposComponent;
    let courseService: MockedObject<CourseService>;
    let sessionService: MockedObject<SessionService>;
    let studentService: MockedObject<StudentService>;
    let claimService: MockedObject<AttendanceClaimService>;
    let router: MockedObject<Router>;
    let attendanceService: MockedObject<AttendanceService>;
    let matrizService: MockedObject<TeacherMatrizAsistenciaService>;
    let realtimeEvents$: Subject<RealtimeEvent<SesionCanceladaRealtimePayload | SesionManualCreadaRealtimePayload>>;
    let realtime: MockedObject<RealtimeService>;
    let revisiones: MockedObject<RevisionCancelacionService>;
    const paginaRevisiones = (elementos: Partial<RevisionCancelacion>[]) => of({ exitoso: true, elementos: elementos as RevisionCancelacion[], numeroPagina: 1, tamanoPagina: 100, totalElementos: elementos.length, totalPaginas: 1 });

    const paginaCursos = (elementos: Course[]) => ({
        exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos: elementos.length, totalPaginas: 1,
    });

    const course: Course = {
        id: 'crs-1',
        code: 'MAT-301',
        name: 'Matemática Avanzada III',
        section: 'Sección A',
        schedule: 'Lun, Mié 08:00 - 10:00 AM',
        room: 'Aula A-204',
        enrolledStudentsCount: 32,
        cupoMaximo: 35,
        docenteName: 'Dra. María Elena Rostagno',
        colorCategory: 'emerald',
    };

    beforeEach(() => {
        courseService = {
            getTeacherCourses: vi.fn().mockName("CourseService.getTeacherCourses"),
            getTeacherCoursesPage: vi.fn().mockName("CourseService.getTeacherCoursesPage"),
            getTeacherCourseById: vi.fn().mockName("CourseService.getTeacherCourseById"),
            getAsignaturasDocente: vi.fn().mockName("CourseService.getAsignaturasDocente"),
            crearGrupo: vi.fn().mockName("CourseService.crearGrupo"),
            actualizarGrupo: vi.fn().mockName("CourseService.actualizarGrupo")
        } as unknown as MockedObject<CourseService>;
        sessionService = {
            getSessionsByGroup: vi.fn().mockName("SessionService.getSessionsByGroup"),
            cancelarSesion: vi.fn().mockName("SessionService.cancelarSesion"),
            createSession: vi.fn().mockName("SessionService.createSession"),
            updateSession: vi.fn().mockName("SessionService.updateSession")
        } as unknown as MockedObject<SessionService>;
        studentService = {
            getStudentsByGroup: vi.fn().mockName("StudentService.getStudentsByGroup"),
            getPadronGrupoPagina: vi.fn().mockName("StudentService.getPadronGrupoPagina")
        } as unknown as MockedObject<StudentService>;
        claimService = {
            getReclamosDocentePorGrupo: vi.fn().mockName("AttendanceClaimService.getReclamosDocentePorGrupo")
        } as unknown as MockedObject<AttendanceClaimService>;
        router = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        attendanceService = {
            getAttendancesByGroup: vi.fn().mockName("AttendanceService.getAttendancesByGroup")
        } as unknown as MockedObject<AttendanceService>;
        attendanceService.getAttendancesByGroup.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }) as never);
        const resumenService = {
            consultarResumen: vi.fn().mockName("TeacherAttendanceSummaryService.consultarResumen")
        };
        resumenService.consultarResumen.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 100, totalElementos: 0, totalPaginas: 0 }) as never);

        matrizService = {
            consultarMatriz: vi.fn().mockName("TeacherMatrizAsistenciaService.consultarMatriz"),
            consultarResumenSesiones: vi.fn().mockName("TeacherMatrizAsistenciaService.consultarResumenSesiones")
        } as unknown as MockedObject<TeacherMatrizAsistenciaService>;
        matrizService.consultarMatriz.mockReturnValue(of({ exitoso: true, sesiones: [], elementos: [], numeroPagina: 1, tamanoPagina: 50, totalElementos: 0, totalPaginas: 0 }));
        matrizService.consultarResumenSesiones.mockReturnValue(of({ exitoso: true, datos: resumenSesiones() }) as never);

        courseService.getTeacherCourses.mockReturnValue(of<never>({ exitoso: true, datos: [course] } as never));
        courseService.getTeacherCoursesPage.mockReturnValue(of(paginaCursos([course])));
        courseService.getTeacherCourseById.mockImplementation((id: string) => of(id === course.id ? course : null));
        courseService.getAsignaturasDocente.mockReturnValue(of<never>({ exitoso: true, datos: [] } as never));
        claimService.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        studentService.getPadronGrupoPagina.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 12, totalElementos: 0, totalPaginas: 0 }));
        studentService.getStudentsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [] } as never));
        sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [], total: 0 } as never));

        const groupService = {
            getAllGroups: vi.fn().mockName("GroupService.getAllGroups")
        };
        groupService.getAllGroups.mockReturnValue(of<never>({ exitoso: true, total: 1, datos: [{ id: 'crs-1', capacidadMaximaPermitida: 35 }] } as never));

        realtimeEvents$ = new Subject();
        // Angular 19 ejecuta los effect() de componente durante la deteccion de cambios: la sabana del hub ya
        // arranca su tiempo real en estas pruebas y lee connectionState$ (antes el effect quedaba en microtarea).
        realtime = {
            listenType: vi.fn().mockName("RealtimeService.listenType"),
            startForGroup: vi.fn().mockName("RealtimeService.startForGroup"),
            stop: vi.fn().mockName("RealtimeService.stop"),
            events: vi.fn().mockName("RealtimeService.events"),
            allEvents: vi.fn().mockName("RealtimeService.allEvents"),
            connectionState$: of('CONNECTED')
        } as unknown as MockedObject<RealtimeService>;
        realtime.listenType.mockImplementation(((tipo: string) => realtimeEvents$.pipe(filter((e) => e.type === tipo))) as never);
        realtime.events.mockReturnValue(new Subject<RealtimeEvent>().asObservable());
        realtime.allEvents.mockReturnValue(new Subject<RealtimeEvent>().asObservable());

        gruposResumen = {
            consultar: vi.fn().mockName("TeacherGruposResumenService.consultar")
        } as unknown as MockedObject<TeacherGruposResumenService>;
        gruposResumen.consultar.mockReturnValue(of({ exitoso: true, datos: { gruposHabilitados: 1, estudiantesActivos: 41, cupoTotal: 60, tasaOcupacion: 68.33 } }));

        revisiones = {
            consultarDocente: vi.fn().mockName("RevisionCancelacionService.consultarDocente")
        } as unknown as MockedObject<RevisionCancelacionService>;
        revisiones.consultarDocente.mockReturnValue(paginaRevisiones([]) as never);

        TestBed.configureTestingModule({
            imports: [TeacherGruposComponent],
            providers: [
                { provide: RealtimeService, useValue: realtime },
                { provide: RevisionCancelacionService, useValue: revisiones },
                { provide: CourseService, useValue: courseService },
                { provide: SessionService, useValue: sessionService },
                { provide: GroupService, useValue: groupService },
                { provide: StudentService, useValue: studentService },
                { provide: AttendanceClaimService, useValue: claimService },
                { provide: Router, useValue: router },
                { provide: AttendanceService, useValue: attendanceService },
                { provide: TeacherAttendanceSummaryService, useValue: resumenService },
                { provide: TeacherMatrizAsistenciaService, useValue: matrizService },
                { provide: TeacherGruposResumenService, useValue: gruposResumen },
                // HU058: catálogo real de tipos de programa para el filtro "Nivel formativo".
                { provide: CatalogService, useValue: { getTiposPrograma: () => of([{ id: 'TP-PRE', codigo: 'PRE', nombre: 'pregrado' }]) } },
            ],
        });

        fixture = TestBed.createComponent(TeacherGruposComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });




    it('muestra un grupo asignado sin horario ni código, sin inventar datos', () => {
        courseService.getTeacherCoursesPage.mockReturnValue(of(paginaCursos([
            {
                id: 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d',
                name: 'Arquitectura de Software',
                section: 'Grupo 001 - Arq Software',
                schedule: '',
                asignaturaId: 'e2f3a4b5-0000-0000-0000-000000000001',
                colorCategory: 'emerald',
            },
        ])));

        component.cargarGrupos();
        fixture.detectChanges();

        expect(component.listadoGrupos.filas()).toHaveLength(1);
        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(text).toContain('Arquitectura de Software');
        expect(text).toContain('Grupo 001 - Arq Software');
        expect(text).toContain('Sin horario asignado');
        expect(text).not.toContain('undefined');
    });



    // --- LB-001B.5A: acciones de sesión fuera de BACKEND_GOLDEN_PATH_CONTRACT ---

    it('B2-F-15 el QR (HU175) esta habilitado y el bloque de proyeccion con temporizador fue retirado', () => {
        expect(component.sessionQrEnabled).toBe(true);
        const interno = component as unknown as Record<string, unknown>;
        for (const retirado of ['datosQr', 'segundosRestantes', 'modalProyeccionVisible', 'refrescarQrManual', 'iniciarTimerQr']) {
            expect(interno[retirado]).toBeUndefined();
        }
    });

    it('«Gestionar reclamos» del hub abre la bandeja acotada al grupo del hub (antes abría todos los grupos)', () => {
        const navigate = router.navigate.mockResolvedValue(true);
        component.verHubGrupo(course);

        component.irAGestionReclamos();

        expect(navigate).toHaveBeenCalledWith(['/app/docente/reclamos'], { queryParams: { grupo: course.id } });
    });

    it('sin grupo seleccionado «Gestionar reclamos» abre la bandeja completa', () => {
        const navigate = router.navigate.mockResolvedValue(true);

        component.irAGestionReclamos();

        expect(navigate).toHaveBeenCalledWith(['/app/docente/reclamos'], {});
    });

    it('B2-F-15 proyectar el QR del grupo lleva a la pantalla de asistencia sin llamar al backend', () => {
        const navigate = router.navigate.mockResolvedValue(true);
        component.verHubGrupo(course);

        component.proyectarQrGrupo(course);
        // Proyectar Auto-Registro pide a la pantalla de asistencia proyectar el QR (o el selector de modo) de una vez.
        expect(navigate).toHaveBeenCalledWith(['/app/asistencia'], { queryParams: { courseId: course.id, accion: 'proyectar-qr' } });
    });

    // CIERRE-W3M: el hub ya no descarga padron, asistencias y sesiones completos para cruzarlos; el servidor entrega la matriz
    // (la pagina vigente de la sabana) y el resumen de sesiones (estado temporal, conteos, en curso y proxima).
    it('CIERRE-W3M: al abrir el hub pide el resumen de sesiones al servidor y no descarga el padron ni las asistencias del grupo', () => {
        const resumen = resumenSesiones({ sesionesProgramadas: 2, sesionesEjecutadas: 1, idSesionProxima: 'ses-2' });
        matrizService.consultarResumenSesiones.mockReturnValue(of({ exitoso: true, datos: resumen }) as never);

        component.verHubGrupo(course);

        expect(matrizService.consultarResumenSesiones).toHaveBeenCalledWith('crs-1');
        expect(component.resumenSesiones()).toEqual(resumen);
        expect(attendanceService.getAttendancesByGroup).not.toHaveBeenCalled();
        expect(studentService.getStudentsByGroup).not.toHaveBeenCalled();
    });

    it('CIERRE-W3M: si falla el resumen de sesiones avisa con el mensaje del backend y no queda un resumen viejo', () => {
        const toastError = vi.spyOn(TestBed.inject(ToastService), 'error').mockReturnValue(undefined);
        component.verHubGrupo(course);
        matrizService.consultarResumenSesiones.mockReturnValue(throwError(() => apiHttpError(403, 'No eres el titular de este grupo.', 'SEC_002')) as never);

        component.cargarResumenSesiones('crs-1');

        expect(toastError).toHaveBeenCalledWith('No eres el titular de este grupo.');
        expect(component.resumenSesiones()).toBeNull();
    });

    it('CIERRE-W3M: al cargar las sesiones vuelve a pedir el resumen (estado temporal y conteos son del servidor)', () => {
        component.verHubGrupo(course);
        matrizService.consultarResumenSesiones.mockClear();

        component.cargarSesiones('crs-1');

        expect(matrizService.consultarResumenSesiones).toHaveBeenCalledTimes(1);

        expect(matrizService.consultarResumenSesiones).toHaveBeenCalledWith('crs-1');
    });

    it('E2E N7: «Ver Grupo» de la lista abre el hub del grupo (no la asistencia vacía)', () => {
        const lista = fixture.debugElement.query(By.directive(TeacherGruposListComponent)).componentInstance as TeacherGruposListComponent;
        router.navigate.mockClear();
        lista.seleccionarGrupo.emit(course);
        expect(component.selectedCourse()).toEqual(course);
        expect(component.vistaActual()).toBe('HUB_GRUPO');
        expect(router.navigate).not.toHaveBeenCalledWith(['/app/asistencia'], expect.anything());
    });

    it('al seleccionar un grupo de la lista, navega a la vista de asistencia del curso', () => {
        vi.spyOn(component, 'tomarAsistenciaGrupo');
        const listElement = fixture.nativeElement.querySelector('app-teacher-grupos-list');
        expect(listElement).toBeTruthy();

        component.tomarAsistenciaGrupo(course);

        expect(component.tomarAsistenciaGrupo).toHaveBeenCalledWith(course);
        expect(router.navigate).toHaveBeenCalledWith(['/app/asistencia'], {
            queryParams: { courseId: course.id },
        });
    });

    it('permite abrir y cerrar modal de matrícula de grupo', () => {
        component.abrirModalMatriculaGrupo(course);
        expect(component.modalMatriculaGrupoVisible()).toBe(true);
        expect(component.grupoMatricula()).toBe(course);

        component.cerrarModalMatriculaGrupo();
        expect(component.modalMatriculaGrupoVisible()).toBe(false);
        expect(component.grupoMatricula()).toBeNull();
    });



    it('HU051 RT-11 abre el modal de retiro con el estudiante y, tras retirarlo, recarga el padrón', () => {
        component.selectedCourse.set(course);
        component.abrirModalRetiro({ idEstudiante: 'est-1', nombreCompleto: 'Ana Gómez' });
        expect(component.estudianteARetirar()).toEqual({ idEstudiante: 'est-1', nombreCompleto: 'Ana Gómez' });

        studentService.getPadronGrupoPagina.mockClear();
        matrizService.consultarResumenSesiones.mockClear();
        component.onEstudianteRetirado();

        expect(component.estudianteARetirar()).toBeNull();
        // CIERRE-W3M: se recarga la pagina del padron (servidor) y el resumen del grupo (cambian los activos); no el padron completo.
        expect(studentService.getPadronGrupoPagina).toHaveBeenCalledTimes(1);
        // CIERRE-W3M: se recarga la pagina del padron (servidor) y el resumen del grupo (cambian los activos); no el padron completo.
        expect(studentService.getPadronGrupoPagina).toHaveBeenCalledWith('crs-1', { pagina: 1, tamano: 15, busqueda: '' });
        expect(matrizService.consultarResumenSesiones).toHaveBeenCalledTimes(1);
        expect(matrizService.consultarResumenSesiones).toHaveBeenCalledWith('crs-1');
        expect(studentService.getStudentsByGroup).not.toHaveBeenCalled();
    });

    it('HU051 RT-12 acepta la forma heredada (studentId) y no abre el modal sin identificador', () => {
        component.abrirModalRetiro({ studentId: 'est-2', studentName: 'Luis' });
        expect(component.estudianteARetirar()).toEqual({ idEstudiante: 'est-2', nombreCompleto: 'Luis' });

        component.estudianteARetirar.set(null);
        component.abrirModalRetiro({ nombreCompleto: 'Sin id' });
        expect(component.estudianteARetirar()).toBeNull();

        component.selectedCourse.set(null);
        studentService.getStudentsByGroup.mockClear();
        component.onEstudianteRetirado();
        expect(studentService.getStudentsByGroup).not.toHaveBeenCalled();
    });
    // CIERRE-W1A: el servidor filtra por grupo y pagina; el componente solo muestra lo que llega.
    describe('APP-05 reclamos por grupo', () => {
        const GROUP_A = '3f0c1d2e-0000-4000-8000-000000000001';
        const GROUP_B = '3f0c1d2e-0000-4000-8000-000000000002';
        const claim = (id: string, grupoId: string) => ({ id, grupoId } as never as SolicitudRevisionItem);
        const pagina = (datos: SolicitudRevisionItem[], total = datos.length) => ({ exitoso: true, datos, total });

        it('solicita la primera página del UUID seleccionado y muestra el total del servidor', () => {
            claimService.getReclamosDocentePorGrupo.mockReturnValue(of(pagina([claim('a-1', GROUP_A)], 23)));

            component.verHubGrupo({ ...course, id: GROUP_A });

            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalledTimes(1);

            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 1, tamano: 15 });
            expect(component.reclamosGrupo().map((item) => item.id)).toEqual(['a-1']);
            expect(component.totalReclamosGrupo()).toBe(23);
            expect(component.estadoCargaReclamos()).toBe('LOADED');
        });

        it('cambiar de página pide esa página al servidor', () => {
            claimService.getReclamosDocentePorGrupo.mockReturnValue(of(pagina([claim('a-1', GROUP_A)], 23)));
            component.verHubGrupo({ ...course, id: GROUP_A });
            claimService.getReclamosDocentePorGrupo.mockClear();

            component.cambiarPaginaReclamosGrupo(3);

            expect(component.paginaReclamosGrupo()).toBe(3);
            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalledTimes(1);
            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 3, tamano: 15 });
        });

        it('si la página pedida quedó vacía pero hay reclamos, retrocede a la última', () => {
            claimService.getReclamosDocentePorGrupo.mockImplementation((_grupo, paginacion) => of(paginacion.pagina === 3 ? pagina([], 20) : pagina([claim('a-9', GROUP_A)], 20)));
            component.verHubGrupo({ ...course, id: GROUP_A });

            component.cambiarPaginaReclamosGrupo(3);

            expect(component.paginaReclamosGrupo()).toBe(2);
            expect(component.reclamosGrupo().map((item) => item.id)).toEqual(['a-9']);
        });

        it('al abrir otro grupo vuelve a la primera página', () => {
            claimService.getReclamosDocentePorGrupo.mockReturnValue(of(pagina([claim('a-1', GROUP_A)], 23)));
            component.verHubGrupo({ ...course, id: GROUP_A });
            component.cambiarPaginaReclamosGrupo(3);

            component.verHubGrupo({ ...course, id: GROUP_B });

            expect(component.paginaReclamosGrupo()).toBe(1);
            expect(vi.mocked(claimService.getReclamosDocentePorGrupo).mock.lastCall).toEqual([GROUP_B, { pagina: 1, tamano: 15 }]);
        });

        it('descarta la respuesta pendiente del grupo anterior al cambiar rápidamente', () => {
            const anterior = new Subject<ReturnType<typeof pagina>>();
            const actual = new Subject<ReturnType<typeof pagina>>();
            claimService.getReclamosDocentePorGrupo.mockReturnValueOnce(anterior.asObservable()).mockReturnValueOnce(actual.asObservable());

            component.verHubGrupo({ ...course, id: GROUP_A });
            expect(component.estadoCargaReclamos()).toBe('LOADING');
            component.verHubGrupo({ ...course, id: GROUP_B });
            anterior.next(pagina([claim('a-1', GROUP_A)]));
            actual.next(pagina([claim('b-1', GROUP_B)]));

            expect(component.reclamosGrupo().map((item) => item.id)).toEqual(['b-1']);
            expect(component.reclamosGrupo()[0].grupoId).toBe(GROUP_B);
            expect(component.estadoCargaReclamos()).toBe('LOADED');
        });

        it('no duplica una consulta activa del mismo grupo', () => {
            const pendiente = new Subject<ReturnType<typeof pagina>>();
            claimService.getReclamosDocentePorGrupo.mockReturnValue(pendiente.asObservable());
            const grupo = { ...course, id: GROUP_A };

            component.verHubGrupo(grupo);
            component.cargarReclamosGrupo(GROUP_A);

            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalledTimes(1);

            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalledWith(GROUP_A, { pagina: 1, tamano: 15 });
        });

        it('distingue 403, 501, red y error HTTP de una lista vacía', () => {
            const casos = [
                { status: 403, esperado: 'FORBIDDEN' },
                { status: 501, esperado: 'UNAVAILABLE' },
                { status: 0, esperado: 'NETWORK_ERROR' },
                { status: 500, esperado: 'SERVER_ERROR' },
            ] as const;

            for (const caso of casos) {
                claimService.getReclamosDocentePorGrupo.mockReturnValue(throwError(() => ({ status: caso.status })) as never);
                component.verHubGrupo({ ...course, id: GROUP_A });
                expect(component.estadoCargaReclamos()).toBe(caso.esperado);
                expect(component.reclamosGrupo()).toEqual([]);
                expect(component.totalReclamosGrupo()).toBe(0);
            }
        });
    });

    // CIERRE-W1A: el padrón de la pestaña Matrícula lo pagina y filtra el servidor.
    describe('CIERRE-W1A padrón paginado en el servidor', () => {
        const matricula = (n: number) => ({ id: `m-${n}`, idEstudiante: `e-${n}`, nombreCompleto: `Estudiante ${n}`, documento: `${n}`, correo: `e${n}@uco.edu.co`, codigoEstado: 'A', nombreEstado: 'activo' });
        const paginaPadron = (n: number, total: number, numeroPagina = 1) => ({
            exitoso: true,
            elementos: Array.from({ length: n }, (_, i) => matricula(i)),
            numeroPagina,
            tamanoPagina: 12,
            totalElementos: total,
            totalPaginas: Math.ceil(total / 12),
        });

        it('al abrir el hub pide la primera página (15) sin búsqueda y guarda total y filas', () => {
            studentService.getPadronGrupoPagina.mockReturnValue(of(paginaPadron(12, 30)));

            component.verHubGrupo(course);

            expect(studentService.getPadronGrupoPagina).toHaveBeenCalledTimes(1);

            expect(studentService.getPadronGrupoPagina).toHaveBeenCalledWith(course.id, { pagina: 1, tamano: 15, busqueda: '' });
            expect(component.padronPagina()).toHaveLength(12);
            expect(component.totalPadron()).toBe(30);
            expect(component.cargandoPadron()).toBe(false);
        });

        it('cambiar de página, de tamaño o de búsqueda vuelve a pedir al servidor (la búsqueda y el tamaño reinician la página)', () => {
            studentService.getPadronGrupoPagina.mockReturnValue(of(paginaPadron(12, 30)));
            component.verHubGrupo(course);
            studentService.getPadronGrupoPagina.mockClear();

            component.cambiarPaginaPadron(3);
            expect(vi.mocked(studentService.getPadronGrupoPagina).mock.lastCall).toEqual([course.id, { pagina: 3, tamano: 15, busqueda: '' }]);

            component.cambiarTamanoPadron(24);
            expect(vi.mocked(studentService.getPadronGrupoPagina).mock.lastCall).toEqual([course.id, { pagina: 1, tamano: 24, busqueda: '' }]);

            component.cambiarPaginaPadron(2);
            component.cambiarBusquedaPadron('ana');
            expect(component.paginaPadron()).toBe(1);
            expect(vi.mocked(studentService.getPadronGrupoPagina).mock.lastCall).toEqual([course.id, { pagina: 1, tamano: 24, busqueda: 'ana' }]);
        });

        it('sin grupo abierto no se pide nada al cambiar de página', () => {
            component.selectedCourse.set(null);
            studentService.getPadronGrupoPagina.mockClear();

            component.cambiarPaginaPadron(2);

            expect(studentService.getPadronGrupoPagina).not.toHaveBeenCalled();
        });

        it('si la página pedida quedó vacía pero hay matrículas, retrocede a la última', () => {
            studentService.getPadronGrupoPagina.mockImplementation((_grupo, filtro) => of(filtro.pagina === 5 ? { ...paginaPadron(0, 40, 5) } : paginaPadron(6, 40, 3)));
            component.verHubGrupo(course);

            component.cambiarPaginaPadron(5);

            expect(component.paginaPadron()).toBe(3);
            expect(component.padronPagina()).toHaveLength(6);
        });

        it('un error al cargar la página vacía el padrón, avisa y no queda cargando', () => {
            studentService.getPadronGrupoPagina.mockReturnValue(throwError(() => ({ status: 500 })));

            component.verHubGrupo(course);

            expect(component.padronPagina()).toEqual([]);
            expect(component.totalPadron()).toBeNull();
            expect(component.cargandoPadron()).toBe(false);
        });

        it('abrir otro grupo reinicia la página y la búsqueda del padrón', () => {
            studentService.getPadronGrupoPagina.mockReturnValue(of(paginaPadron(12, 30)));
            component.verHubGrupo(course);
            component.cambiarPaginaPadron(3);
            component.cambiarBusquedaPadron('ana');

            component.verHubGrupo({ ...course, id: 'otro-grupo' });

            expect(vi.mocked(studentService.getPadronGrupoPagina).mock.lastCall).toEqual(['otro-grupo', { pagina: 1, tamano: 15, busqueda: '' }]);
        });

        it('CIERRE-W3M: ya no se descarga el padrón completo; la planilla pide su página al servidor', () => {
            studentService.getPadronGrupoPagina.mockReturnValue(of(paginaPadron(12, 30)));

            component.verHubGrupo(course);

            expect(studentService.getStudentsByGroup).not.toHaveBeenCalled();
            expect(studentService.getPadronGrupoPagina).toHaveBeenCalledTimes(1);
        });
    });

    it('HU058: carga el catálogo de tipos de programa para el filtro de nivel formativo', () => {
        expect(component.tiposPrograma().map((t) => t.codigo)).toEqual(['PRE']);
    });

    // Certificación Fase 3: el hub (retiro HU051, solicitudes HU053-HU055) no era alcanzable desde la pantalla.
    it('HU051/HU053: ?grupo=<id> abre el hub de ese grupo; un id ajeno deja la lista', () => {
        const conGrupo = (id: string) => ({ snapshot: { queryParamMap: convertToParamMap({ grupo: id }) } });

        (component as unknown as {
            route: unknown;
        }).route = conGrupo('otro-grupo');
        component.cargarGrupos();
        expect(component.vistaActual()).toBe('LISTA');

        (component as unknown as {
            route: unknown;
        }).route = conGrupo('crs-1');
        component.cargarGrupos();
        expect(component.vistaActual()).toBe('HUB_GRUPO');
        expect(component.selectedCourse()?.id).toBe('crs-1');
        expect(sessionService.getSessionsByGroup).toHaveBeenCalled();
    });

    it('ATA D9: ?grupo=<id>&pestana=ESTUDIANTES abre la matrícula; sin pestana o desconocida abre la planilla', () => {
        const conPestana = (pestana?: string) => ({
            snapshot: { queryParamMap: convertToParamMap(pestana === undefined ? { grupo: 'crs-1' } : { grupo: 'crs-1', pestana }) },
        });
        const abrirCon = (pestana?: string): string => {
            (component as unknown as {
                route: unknown;
            }).route = conPestana(pestana);
            component.cargarGrupos();
            return component.subPestanaHub();
        };

        expect(abrirCon('ESTUDIANTES')).toBe('ESTUDIANTES');
        expect(abrirCon('RECLAMOS')).toBe('RECLAMOS');
        expect(abrirCon('HOY')).toBe('SABANA');
        expect(abrirCon('inexistente')).toBe('SABANA');
        expect(abrirCon()).toBe('SABANA');
    });

    describe('SSE de cancelaciones y aprobaciones del grupo (HU047, CULM-001 B.1, DEC-065 (2))', () => {
        const sesion: ClassSession = {
            id: 'ses-1', courseId: 'crs-1', sessionNumber: 1, title: 'S1', date: '2026-11-10',
            startTime: '08:00', endTime: '10:00', records: [], estado: 'PROGRAMADA', cancelacion: null,
        };

        function abrirHub(): void {
            sessionService.getSessionsByGroup.mockReturnValue(of<never>({ exitoso: true, datos: [sesion], total: 1 } as never));
            component.verHubGrupo(course);
            sessionService.getSessionsByGroup.mockClear();
        }

        function eventoCancelada(grupo: string, id: string): RealtimeEvent<SesionCanceladaRealtimePayload> {
            return {
                eventId: 'e', type: 'SESION_CANCELADA', occurredAt: '2026-11-10T14:00:00Z', correlationId: null,
                payload: { grupo, sesion: id, tipo: 'DOCENTE', fechaHoraInicioUtc: null },
            };
        }

        it('B1-F-22 al abrir el hub se conecta al stream del grupo y escucha SESION_CANCELADA', () => {
            abrirHub();

            expect(realtime.startForGroup).toHaveBeenCalledWith('crs-1');
            expect(realtime.listenType).toHaveBeenCalledWith('SESION_CANCELADA');
        });

        it('B1-F-22 SESION_CANCELADA del grupo marca la sesión sin recargar por HTTP', () => {
            abrirHub();

            realtimeEvents$.next(eventoCancelada('crs-1', 'ses-1'));

            expect(component.sessions()[0].estado).toBe('CANCELADA');
            expect(component.sessions()[0].cancelacion?.tipo).toBe('DOCENTE');
            expect(sessionService.getSessionsByGroup).not.toHaveBeenCalled();
        });

        it('DEC-065 (2): SESION_CANCELADA de tipo COORDINADOR marca la sesión y avisa que la coordinación la rechazó o canceló', () => {
            const toastInfo = vi.spyOn(TestBed.inject(ToastService), 'info').mockReturnValue(undefined);
            abrirHub();

            realtimeEvents$.next({
                eventId: 'e', type: 'SESION_CANCELADA', occurredAt: '2026-11-10T14:00:00Z', correlationId: null,
                payload: { grupo: 'crs-1', sesion: 'ses-1', tipo: 'COORDINADOR', fechaHoraInicioUtc: null },
            });

            expect(component.sessions()[0].estado).toBe('CANCELADA');
            expect(component.sessions()[0].cancelacion?.tipo).toBe('COORDINADOR');
            expect(toastInfo).toHaveBeenCalledTimes(1);
            expect(toastInfo).toHaveBeenCalledWith('La coordinación rechazó o canceló la sesión S1.');
        });

        it('DEC-065 (2): si la sesión no está en la lista, el aviso de coordinación es genérico', () => {
            const toastInfo = vi.spyOn(TestBed.inject(ToastService), 'info').mockReturnValue(undefined);
            abrirHub();

            realtimeEvents$.next({
                eventId: 'e', type: 'SESION_CANCELADA', occurredAt: '2026-11-10T14:00:00Z', correlationId: null,
                payload: { grupo: 'crs-1', sesion: 'ses-desconocida', tipo: 'COORDINADOR', fechaHoraInicioUtc: null },
            });

            expect(toastInfo).toHaveBeenCalledTimes(1);

            expect(toastInfo).toHaveBeenCalledWith('La coordinación rechazó o canceló una sesión del grupo.');
        });

        it('DEC-065 (2): SESION_MANUAL_CREADA de una sesión pendiente la marca APROBADA y avisa al docente', () => {
            const toastSuccess = vi.spyOn(TestBed.inject(ToastService), 'success').mockReturnValue(undefined);
            sessionService.getSessionsByGroup.mockReturnValue(of<never>({
                exitoso: true, total: 1,
                datos: [{ ...sesion, title: 'Refuerzo', estadoSolicitud: 'PENDIENTE', pendienteAprobacion: true }],
            } as never));
            component.verHubGrupo({ id: 'crs-1' } as never);
            toastSuccess.mockClear();

            realtimeEvents$.next({
                eventId: 'e', type: 'SESION_MANUAL_CREADA', occurredAt: '2026-11-10T14:00:00Z', correlationId: null,
                payload: { grupo: 'crs-1', sesion: 'ses-1', fechaHoraInicio: null, docente: 'Ana' },
            });

            expect(component.sessions()[0].estadoSolicitud).toBe('APROBADA');
            expect(component.sessions()[0].pendienteAprobacion).toBe(false);
            expect(toastSuccess).toHaveBeenCalledTimes(1);
            expect(toastSuccess).toHaveBeenCalledWith('La coordinación aprobó la sesión extraordinaria Refuerzo.');
        });

        it('DEC-065 (2): SESION_MANUAL_CREADA de otro grupo, desconocida o no pendiente no cambia nada ni avisa', () => {
            const toastSuccess = vi.spyOn(TestBed.inject(ToastService), 'success').mockReturnValue(undefined);
            abrirHub();
            toastSuccess.mockClear();
            const manual = (grupo: string, ses: string) => ({
                eventId: 'e', type: 'SESION_MANUAL_CREADA', occurredAt: '2026-11-10T14:00:00Z', correlationId: null,
                payload: { grupo, sesion: ses, fechaHoraInicio: null, docente: 'Ana' },
            });

            realtimeEvents$.next(manual('otro-grupo', 'ses-1'));
            realtimeEvents$.next(manual('crs-1', 'ses-desconocida'));
            realtimeEvents$.next(manual('crs-1', 'ses-1'));

            expect(component.sessions()[0].estadoSolicitud).toBeUndefined();
            expect(toastSuccess).not.toHaveBeenCalled();
        });

        it('DEC-065 (2): al volver a la lista deja de escuchar las aprobaciones', () => {
            sessionService.getSessionsByGroup.mockReturnValue(of<never>({
                exitoso: true, total: 1, datos: [{ ...sesion, estadoSolicitud: 'PENDIENTE', pendienteAprobacion: true }],
            } as never));
            component.verHubGrupo({ id: 'crs-1' } as never);
            component.volverALista();

            realtimeEvents$.next({
                eventId: 'e', type: 'SESION_MANUAL_CREADA', occurredAt: '2026-11-10T14:00:00Z', correlationId: null,
                payload: { grupo: 'crs-1', sesion: 'ses-1', fechaHoraInicio: null, docente: 'Ana' },
            });

            expect(component.sessions()[0].estadoSolicitud).toBe('PENDIENTE');
        });

        it('DEC-064: la cancelación del propio docente no muestra el aviso de coordinación', () => {
            const toastInfo = vi.spyOn(TestBed.inject(ToastService), 'info').mockReturnValue(undefined);
            abrirHub();

            realtimeEvents$.next(eventoCancelada('crs-1', 'ses-1'));

            expect(toastInfo).not.toHaveBeenCalled();
        });

        it('B1-F-22 ignora eventos de otro grupo', () => {
            abrirHub();

            realtimeEvents$.next(eventoCancelada('otro-grupo', 'ses-1'));

            expect(component.sessions()[0].estado).toBe('PROGRAMADA');
        });

        it('B1-F-22 al volver a la lista deja de escuchar el stream', () => {
            abrirHub();

            component.volverALista();
            realtimeEvents$.next(eventoCancelada('crs-1', 'ses-1'));

            expect(component.sessions()[0].estado).toBe('PROGRAMADA');
            expect(realtime.stop).toHaveBeenCalled();
        });

        it('B1-F-22 no usa polling para refrescar la lista', () => {
            const spy = vi.spyOn(window, 'setInterval');
            abrirHub();
            realtimeEvents$.next(eventoCancelada('crs-1', 'ses-1'));

            expect(spy).not.toHaveBeenCalled();
        });
    });

    // HU029 + CIERRE-W3M: la sabana del hub pinta la matriz que entrega el servidor (ya cruzada, paginada y con busqueda).
    describe('sabana del hub: matriz del servidor', () => {
        const sesion = {
            id: 'ses-1',
            courseId: 'crs-1',
            sessionNumber: 1,
            title: 'Sesion 1',
            date: '2026-08-17',
            startTime: '08:00',
            endTime: '10:00',
            records: [],
        } as ClassSession;
        const fila = (idEstudiante: string, codigoEstado: EstadoCeldaAsistencia | null): FilaMatriz => ({
            idEstudianteGrupo: `eg-${idEstudiante}`,
            idEstudiante,
            nombreCompleto: `Estudiante ${idEstudiante}`,
            documento: '1001',
            codigoEstadoEstudiante: 'A',
            celdas: codigoEstado ? [{ idSesion: 'ses-1', codigoEstado, minutosAsistidos: 0, minutosSesion: 120 }] : [],
        });
        const celda = (est: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="sabana-celda-${est}-ses-1"]`);
        const abrirSabana = async () => {
            component.verHubGrupo(course);
            component.subPestanaHub.set('SABANA');
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        };

        beforeEach(() => {
            sessionService.getSessionsByGroup.mockReturnValue(of({ exitoso: true, datos: [sesion], total: 1 }) as never);
            matrizService.consultarMatriz.mockReturnValue(of({
                exitoso: true,
                sesiones: [],
                elementos: [fila('est-1', 'AUSENTE'), fila('est-2', null)],
                numeroPagina: 1,
                tamanoPagina: 50,
                totalElementos: 2,
                totalPaginas: 1,
            }));
        });

        it('pide la matriz del grupo al abrir la planilla y pinta la marca del estudiante en su sesion', async () => {
            await abrirSabana();

            expect(matrizService.consultarMatriz).toHaveBeenCalledWith('crs-1', 1, 50, '');
            expect(celda('est-1')?.textContent).toContain('SJC');
        });

        it('un estudiante sin celda en esa sesion sigue mostrando "—" (nunca se inventa una marca)', async () => {
            await abrirSabana();

            expect(celda('est-2')?.textContent).toContain('—');
            expect(celda('est-2')?.textContent).not.toMatch(/AN|EX|SJC/);
        });

        it('un fallo al cargar la matriz muestra el mensaje del backend y no inventa marcas', async () => {
            matrizService.consultarMatriz.mockReturnValue(throwError(() => apiHttpError(409, 'No se pudo consultar la matriz.', 'CONFLICT')) as never);
            await abrirSabana();

            const aviso = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="sabana-matriz-error"]');
            expect(aviso?.textContent?.trim()).toBe('No se pudo consultar la matriz.');
            expect(celda('est-1')).toBeNull();
        });

        it('al abrir otro grupo la planilla vuelve a pedir la matriz del nuevo grupo', async () => {
            await abrirSabana();

            component.verHubGrupo({ ...course, id: 'crs-2' });
            component.subPestanaHub.set('SABANA');
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();

            expect(vi.mocked(matrizService.consultarMatriz).mock.lastCall![0]).toBe('crs-2');
            expect(vi.mocked(matrizService.consultarMatriz).mock.lastCall![1]).toBe(1);
        });
    });

    describe('CIERRE-W3I: total de estudiantes desde el servidor', () => {
        it('pide los totales al servidor y los pasa a la lista de grupos', () => {
            expect(gruposResumen.consultar).toHaveBeenCalled();
            expect(component.totalEstudiantes()).toBe(41);
            const total = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="total-estudiantes"]');
            expect(total?.textContent?.trim()).toBe('41');
        });

        it('si el servidor falla no se inventa un total', () => {
            gruposResumen.consultar.mockReturnValue(throwError(() => new Error('403')));
            component.cargarGrupos();
            fixture.detectChanges();
            expect(component.totalEstudiantes()).toBeNull();
        });

        it('una respuesta sin datos deja el total en blanco', () => {
            gruposResumen.consultar.mockReturnValue(of<never>({ exitoso: true, datos: null } as never));
            component.cargarGrupos();
            expect(component.totalEstudiantes()).toBeNull();
        });
    });
    describe('PAG-SERVIDOR lote 1: Mis grupos paginado en el servidor', () => {
        it('la primera carga pide la página 1 de 15 sin filtros', () => {
            expect(courseService.getTeacherCoursesPage).toHaveBeenCalledWith({ busqueda: null, idTipoPrograma: null, pagina: 1, tamano: 15 });
            expect(component.listadoGrupos.total()).toBe(1);
        });

        it('la búsqueda espera 300 ms y vuelve a la página 1; el nivel formativo consulta de inmediato', async () => {
            vi.useFakeTimers();
            component.listadoGrupos.irAPagina(3);
            courseService.getTeacherCoursesPage.mockClear();
            component.buscarGrupos(' cálculo ');
            component.buscarGrupos(' cálculo 2 ');
            await vi.advanceTimersByTimeAsync(299);
            expect(courseService.getTeacherCoursesPage).not.toHaveBeenCalled();
            await vi.advanceTimersByTimeAsync(1);
            expect(courseService.getTeacherCoursesPage).toHaveBeenCalledTimes(1);
            expect(courseService.getTeacherCoursesPage).toHaveBeenCalledWith({
                busqueda: 'cálculo 2', idTipoPrograma: null, pagina: 1, tamano: 15,
            });

            courseService.getTeacherCoursesPage.mockClear();
            component.filtrarNivel('TP-POS');
            expect(courseService.getTeacherCoursesPage).toHaveBeenCalledTimes(1);
            expect(courseService.getTeacherCoursesPage).toHaveBeenCalledWith({
                busqueda: 'cálculo 2', idTipoPrograma: 'TP-POS', pagina: 1, tamano: 15,
            });
        });

        it('"Grupos Habilitados" es el del resumen del servidor', () => {
            expect(component.gruposHabilitados()).toBe(1);
        });
    });

    describe('decisiones por inasistencia pendientes por grupo', () => {
        it('reparte las decisiones pendientes por grupo (idGrupo o grupo.id) y pide solo las pendientes', () => {
            revisiones.consultarDocente.mockReturnValue(paginaRevisiones([
                { id: 'r1', estado: 'PENDIENTE_DOCENTE', idGrupo: 'crs-1' },
                { id: 'r2', estado: 'PENDIENTE_DOCENTE', grupo: { id: 'crs-1', codigo: 1, nombre: 'A' } },
                { id: 'r3', estado: 'PENDIENTE_DOCENTE', idGrupo: 'crs-9' },
                { id: 'r4', estado: 'PENDIENTE_DOCENTE' },
            ]) as never);
            component.cargarDecisionesPendientes();

            expect(revisiones.consultarDocente).toHaveBeenCalledWith({ soloPendientes: true, pagina: 1, tamano: 100 });
            expect(component.decisionesPorGrupo().get('crs-1')).toBe(2);
            expect(component.decisionesPorGrupo().get('crs-9')).toBe(1);
            expect(component.decisionesPorGrupo().size).toBe(2);
        });

        it('PAG-SERVIDOR: el aviso toma el nombre del grupo de las propias revisiones y abre por id un grupo de otra página', () => {
            revisiones.consultarDocente.mockReturnValue(paginaRevisiones([
                { id: 'r1', estado: 'PENDIENTE_DOCENTE', idGrupo: 'crs-1', nombreAsignatura: 'Matemática', nombreGrupo: 'Sección A' },
                { id: 'r2', estado: 'PENDIENTE_DOCENTE', idGrupo: 'crs-1', nombreAsignatura: 'Matemática', nombreGrupo: 'Sección A' },
                { id: 'r3', estado: 'PENDIENTE_DOCENTE', grupo: { id: 'crs-9', codigo: 9, nombre: 'G9' }, asignatura: { id: 'a9', nombre: 'Física' } },
            ]) as never);
            component.cargarDecisionesPendientes();
            expect(component.gruposConDecisiones()).toEqual([
                { idGrupo: 'crs-1', etiqueta: 'Matemática · Sección A', total: 2 },
                { idGrupo: 'crs-9', etiqueta: 'Física · G9', total: 1 },
            ]);

            component.abrirGrupoPorId('crs-1');
            expect(courseService.getTeacherCourseById).toHaveBeenCalledWith('crs-1');
            expect(component.vistaActual()).toBe('HUB_GRUPO');
            expect(component.selectedCourse()?.id).toBe('crs-1');
        });

        it('PAG-SERVIDOR: un grupo que no es del docente no abre el hub', () => {
            component.abrirGrupoPorId('ajeno');
            expect(component.vistaActual()).toBe('LISTA');
        });

        it('si la consulta falla no marca ningún grupo', () => {
            component.decisionesPorGrupo.set(new Map([['crs-1', 3]]));
            revisiones.consultarDocente.mockReturnValue(throwError(() => new Error('falla')) as never);
            component.cargarDecisionesPendientes();
            expect(component.decisionesPorGrupo().size).toBe(0);
        });

        it('la marca del grupo en la lista abre ese grupo, donde están las decisiones', () => {
            revisiones.consultarDocente.mockReturnValue(paginaRevisiones([{ id: 'r1', estado: 'PENDIENTE_DOCENTE', idGrupo: 'crs-1' }]) as never);
            component.cargarDecisionesPendientes();
            fixture.detectChanges();

            (fixture.nativeElement.querySelector('[data-testid="decisiones-grupo-crs-1"]') as HTMLButtonElement).click();
            fixture.detectChanges();

            expect(component.vistaActual()).toBe('HUB_GRUPO');
            expect(component.selectedCourse()?.id).toBe('crs-1');
            expect(component.subPestanaHub()).toBe('SABANA');
            expect(router.navigate).not.toHaveBeenCalledWith(['/app/asistencia'], expect.anything());
        });

        it('al volver del grupo a la lista se recalculan las decisiones pendientes', () => {
            component.verHubGrupo(course);
            revisiones.consultarDocente.mockClear();
            component.volverALista();
            expect(revisiones.consultarDocente).toHaveBeenCalledTimes(1);
        });
    });

    describe('eventos de la lista, del hub y de los modales', () => {
        const hijo = <T,>(tipo: Type<T>) => fixture.debugElement.query(By.directive(tipo));

        async function resolverDefers(): Promise<void> {
            for (let i = 0; i < 3; i++) {
                for (const bloque of await fixture.getDeferBlocks()) {
                    await bloque.render(DeferBlockState.Complete);
                }
                fixture.detectChanges();
            }
        }

        it('la lista: buscar espera 300 ms, el nivel, la página y el tamaño se piden al servidor', () => {
            vi.useFakeTimers();
            try {
                const lista = hijo(TeacherGruposListComponent);
                courseService.getTeacherCoursesPage.mockClear();
                lista.triggerEventHandler('searchQueryChange', 'arq');
                expect(courseService.getTeacherCoursesPage).not.toHaveBeenCalled();
                vi.advanceTimersByTime(300);
                expect(courseService.getTeacherCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ busqueda: 'arq' }));

                lista.triggerEventHandler('nivelFormativoChange', 'TP-PRE');
                expect(courseService.getTeacherCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ idTipoPrograma: 'TP-PRE' }));
                lista.triggerEventHandler('paginaChange', 2);
                expect(courseService.getTeacherCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
                lista.triggerEventHandler('tamanoPaginaChange', 30);
                expect(courseService.getTeacherCoursesPage).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 1, tamano: 30 }));
            } finally {
                vi.useRealTimers();
            }
        });

        it('la lista: ver decisiones de un grupo lo abre, y asistencia y tomar asistencia navegan', () => {
            const lista = hijo(TeacherGruposListComponent);
            lista.triggerEventHandler('verDecisionesDeGrupo', 'crs-1');
            expect(courseService.getTeacherCourseById).toHaveBeenCalledWith('crs-1');
            expect(component.vistaActual()).toBe('HUB_GRUPO');
            component.volverALista();
            fixture.detectChanges();

            const lista2 = hijo(TeacherGruposListComponent);
            lista2.triggerEventHandler('irAsistencia', undefined);
            expect(router.navigate).toHaveBeenCalledWith(['/app/asistencia']);
            lista2.triggerEventHandler('tomarAsistencia', course);
            expect(router.navigate).toHaveBeenCalledWith(['/app/asistencia'], { queryParams: { courseId: 'crs-1' } });
        });

        it('la lista: un grupo que no se puede abrir avisa con un toast', () => {
            courseService.getTeacherCourseById.mockReturnValue(throwError(() => new Error('falla')));
            const toast = TestBed.inject(ToastService);
            const espia = vi.spyOn(toast, 'error');
            hijo(TeacherGruposListComponent).triggerEventHandler('verDecisionesDeGrupo', 'otro');
            expect(espia).toHaveBeenCalled();
            expect(component.vistaActual()).toBe('LISTA');
        });

        it('el hub: cada evento del grupo abierto llega a su acción', async () => {
            component.verHubGrupo(course);
            fixture.detectChanges();
            await resolverDefers();
            const hub = hijo(TeacherGrupoHubComponent);
            expect(hub).toBeTruthy();

            hub.triggerEventHandler('subPestanaHubChange', 'ESTUDIANTES');
            expect(component.subPestanaHub()).toBe('ESTUDIANTES');

            studentService.getPadronGrupoPagina.mockClear();
            hub.triggerEventHandler('paginaPadronChange', 2);
            expect(studentService.getPadronGrupoPagina).toHaveBeenLastCalledWith('crs-1', expect.objectContaining({ pagina: 2 }));
            hub.triggerEventHandler('tamanoPadronChange', 30);
            expect(studentService.getPadronGrupoPagina).toHaveBeenLastCalledWith('crs-1', expect.objectContaining({ pagina: 1, tamano: 30 }));
            hub.triggerEventHandler('busquedaPadronChange', 'ana');
            expect(studentService.getPadronGrupoPagina).toHaveBeenLastCalledWith('crs-1', expect.objectContaining({ busqueda: 'ana' }));

            claimService.getReclamosDocentePorGrupo.mockClear();
            claimService.getReclamosDocentePorGrupo.mockReturnValue(throwError(() => ({ status: 500 })));
            hub.triggerEventHandler('paginaReclamosChange', 2);
            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenLastCalledWith('crs-1', { pagina: 2, tamano: 15 });
            expect(component.estadoCargaReclamos()).toBe('SERVER_ERROR');
            claimService.getReclamosDocentePorGrupo.mockClear();
            claimService.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
            hub.triggerEventHandler('reintentarReclamos', undefined);
            expect(claimService.getReclamosDocentePorGrupo).toHaveBeenCalled();
            expect(component.estadoCargaReclamos()).toBe('LOADED');

            hub.triggerEventHandler('irReclamos', undefined);
            expect(router.navigate).toHaveBeenCalledWith(['/app/docente/reclamos'], { queryParams: { grupo: 'crs-1' } });
            hub.triggerEventHandler('irAsistencia', course);
            expect(router.navigate).toHaveBeenCalledWith(['/app/asistencia'], { queryParams: { courseId: 'crs-1' } });
            hub.triggerEventHandler('proyectarQr', course);
            if (component.sessionQrEnabled) {
                expect(router.navigate).toHaveBeenCalledWith(['/app/asistencia'], { queryParams: { courseId: 'crs-1', accion: 'proyectar-qr' } });
            }

            hub.triggerEventHandler('volver', undefined);
            expect(component.vistaActual()).toBe('LISTA');
            expect(component.selectedCourse()).toBeNull();
        });

        it('el hub: matricular abre el modal, que se cierra o recarga el padrón al matricular', async () => {
            component.verHubGrupo(course);
            fixture.detectChanges();
            await resolverDefers();
            hijo(TeacherGrupoHubComponent).triggerEventHandler('matricular', course);
            fixture.detectChanges();
            await resolverDefers();
            expect(component.modalMatriculaGrupoVisible()).toBe(true);

            const modal = hijo(TeacherMatriculaModalComponent);
            studentService.getPadronGrupoPagina.mockClear();
            modal.triggerEventHandler('matriculado', 'crs-1');
            expect(studentService.getPadronGrupoPagina).toHaveBeenCalled();
            modal.triggerEventHandler('closed', undefined);
            expect(component.modalMatriculaGrupoVisible()).toBe(false);
            expect(component.grupoMatricula()).toBeNull();
        });

        it('el hub: retirar un estudiante abre el modal de retiro, que se cierra o recarga el padrón al retirar', async () => {
            component.verHubGrupo(course);
            fixture.detectChanges();
            await resolverDefers();
            hijo(TeacherGrupoHubComponent).triggerEventHandler('retirarEstudiante', { idEstudiante: 'est-1', nombreCompleto: 'Ana' });
            fixture.detectChanges();
            await resolverDefers();
            expect(component.estudianteARetirar()).toEqual({ idEstudiante: 'est-1', nombreCompleto: 'Ana' });

            const modal = hijo(TeacherRetiroEstudianteModalComponent);
            studentService.getPadronGrupoPagina.mockClear();
            modal.triggerEventHandler('retirado', undefined);
            expect(component.estudianteARetirar()).toBeNull();
            expect(studentService.getPadronGrupoPagina).toHaveBeenCalled();

            component.abrirModalRetiro({ idEstudiante: 'est-2' } as never);
            fixture.detectChanges();
            await resolverDefers();
            hijo(TeacherRetiroEstudianteModalComponent).triggerEventHandler('closed', undefined);
            expect(component.estudianteARetirar()).toBeNull();
        });
    });
});
