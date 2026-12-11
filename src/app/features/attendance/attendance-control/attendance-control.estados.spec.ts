import type { MockedObject } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { Type } from '@angular/core';
import { Router } from '@angular/router';
import { NEVER, of, throwError } from 'rxjs';
import { TeacherMatrizAsistenciaService } from '../../../core/services/teacher-matriz-asistencia.service';
import { AttendanceService } from '../../../core/services/attendance.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { CourseService } from '../../../core/services/course.service';
import { GroupService } from '../../../core/services/group.service';
import { SessionService } from '../../../core/services/session.service';
import { StudentService } from '../../../core/services/student.service';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { EmailVerificationService } from '../../../core/services/email-verification.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { TomaAsistenciaService } from '../../../core/services/toma-asistencia.service';
import { AsistenciaQrService } from '../../../core/services/asistencia-qr.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { ATTENDANCE_NOW } from '../../../core/utils/attendance-now.token';
import { TomaAsistencia, TomasSesion } from '../../../core/models/toma-asistencia.model';
import { QrToma } from '../../../core/models/asistencia-qr.model';
import { AttendanceControlComponent } from './attendance-control.component';
import { AttendanceRealtimeSyncService } from './attendance-realtime-sync.service';
import { AttendanceControlHeaderComponent } from './components/attendance-control-header.component';
import { AttendanceControlTableComponent } from './components/attendance-control-table.component';
import { AttendanceEnrollmentModalComponent } from './components/attendance-enrollment-modal.component';
import { AttendanceNewSessionModalComponent } from './components/attendance-new-session-modal.component';
import { GroupSessionsOverviewComponent } from './components/group-sessions-overview.component';
import { GroupInfoModalComponent } from './components/group-info-modal.component';
import { GroupClaimsModalComponent } from './components/group-claims-modal.component';
import { SessionTomasPanelComponent } from './components/session-tomas-panel.component';
import { TomaModoSelectorComponent } from './components/toma-modo-selector.component';
import { TomaCierreDialogComponent } from './components/toma-cierre-dialog.component';
import { TomaQrProyeccionComponent } from './components/toma-qr-proyeccion.component';
import { ToastComponent } from '../../../shared/components/toast/toast.component';
import { SesionAccionesComponent } from './components/sesion-acciones.component';
import { TeacherMatriculaModalComponent } from '../../teacher/teacher-grupos/components/modals/teacher-matricula-modal.component';

type Senal = (() => unknown) & { set(valor: unknown): void };

function toma(parcial: Partial<TomaAsistencia> = {}): TomaAsistencia {
    return {
        idToma: 'toma-1', idSesion: 'session-1', idGrupo: 'group-1', numero: 1, modo: 'QR', estado: 'ABIERTA',
        esImplicita: false, fechaAperturaUtc: '2026-11-03T13:00:00Z', fechaCierreUtc: null, horasToma: 1,
        fechaPuntoControlUtc: '2026-11-10T13:00:00Z', ordenPuntoControl: 1, minutosTramoAnterior: 0, minutosTramoSiguiente: 60,
        esEditable: true, editableHastaUtc: null, totalRegistros: 0, totalPresentes: 0, totalAusentes: 0, totalExcusas: 0,
        tieneQrActivo: true, ...parcial,
    };
}

function tomasSesion(tomas: TomaAsistencia[]): TomasSesion {
    return {
        idSesion: 'session-1', estado: 'PROGRAMADA', cancelacion: null,
        ventana: { aperturaUtc: '2026-11-03T12:50:00Z', cierreUtc: '2026-11-03T15:15:00Z', abierta: true },
        horasSesion: 2, maximoTomas: 4, tomas,
    };
}

const qr: QrToma = {
    idToma: 'toma-1', idSesion: 'session-1', idGrupo: 'group-1', pin: '482913', urlAsistencia: 'https://x/app/asistencia/qr?t=T',
    qrPngBase64: 'AAAA', fechaRotacionUtc: '2026-11-03T14:00:00Z', fechaExpiracionUtc: '2026-11-03T15:15:00Z', rotacionSegundos: 60,
};

describe('AttendanceControlComponent salidas de los hijos y estados', () => {
    let fixture: ComponentFixture<AttendanceControlComponent>;
    let router: { navigate: ReturnType<typeof vi.fn> };
    let sessionService: { getSessionsByGroup: ReturnType<typeof vi.fn>; createSession: ReturnType<typeof vi.fn> };
    let groupService: { descargarPlanillaExcel: ReturnType<typeof vi.fn>; getProgramasGrupo: ReturnType<typeof vi.fn> };
    let studentService: { enrollStudentInGroup: ReturnType<typeof vi.fn>; getStudentsByGroup: ReturnType<typeof vi.fn>; getPadronGrupoPagina: ReturnType<typeof vi.fn> };
    let tomaService: MockedObject<TomaAsistenciaService>;
    let qrService: { abrirQr: ReturnType<typeof vi.fn>; rotarQr: ReturnType<typeof vi.fn>; cerrarQr: ReturnType<typeof vi.fn> };
    let claims: { getReclamosDocente: ReturnType<typeof vi.fn>; getReclamosDocentePorGrupo: ReturnType<typeof vi.fn>; resolverReclamo: ReturnType<typeof vi.fn> };
    let verificacion: { resendVerification: ReturnType<typeof vi.fn> };

    const course = {
        id: 'group-1', code: 'MAT-1', name: 'Materia', section: '1', schedule: 'Lunes', room: 'Aula 1',
        enrolledStudentsCount: 1, docenteName: 'Docente', colorCategory: 'emerald',
    };
    const session = {
        id: 'session-1', courseId: 'group-1', sessionNumber: 1, title: 'Sesión', date: '2026-11-03',
        startTime: '08:00', endTime: '10:00', records: [], estadoTemporal: 'CONFIRMADA', procedenciaTemporal: 'UTC_V2',
        fechaHoraInicio: '2026-11-03T13:00:00Z', fechaHoraFin: '2026-11-03T15:00:00Z',
    };

    beforeEach(() => {
        localStorage.setItem('USE_MOCKS', 'false');
        router = { navigate: vi.fn().mockResolvedValue(true) };
        sessionService = {
            getSessionsByGroup: vi.fn().mockReturnValue(of({ exitoso: true, datos: [session], total: 1 })),
            createSession: vi.fn().mockReturnValue(of({ exitoso: true, datos: session, mensajeUsuario: 'Creada' })),
        };
        groupService = { descargarPlanillaExcel: vi.fn().mockReturnValue(NEVER), getProgramasGrupo: vi.fn().mockReturnValue(of([])) };
        studentService = {
            enrollStudentInGroup: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Matriculado' })),
            getPadronGrupoPagina: vi.fn().mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 15, totalElementos: 0, totalPaginas: 0 })),
            getStudentsByGroup: vi.fn().mockReturnValue(of({
                exitoso: true, total: 1,
                datos: [{ id: 'm-1', idEstudiante: 'student-1', documento: '1', nombreCompleto: 'Ada', correo: 'a@x.test', codigoEstado: 'A', nombreEstado: 'Activo' }],
            })),
        };
        tomaService = {
            abrirToma: vi.fn(), cerrarToma: vi.fn().mockReturnValue(of({ exitoso: true, datos: toma({ estado: 'CERRADA' }) })),
            consultarTomas: vi.fn().mockReturnValue(of({ exitoso: true, datos: tomasSesion([]) })),
            registrarAsistencias: vi.fn(), marcarMasivo: vi.fn(), consultarRegistrosSesion: vi.fn().mockReturnValue(NEVER),
            consultarAsistenciasFiltradas: vi.fn().mockReturnValue(NEVER),
        } as unknown as MockedObject<TomaAsistenciaService>;
        qrService = { abrirQr: vi.fn().mockReturnValue(of({ exitoso: true, datos: qr })), rotarQr: vi.fn(), cerrarQr: vi.fn() };
        claims = {
            getReclamosDocente: vi.fn().mockReturnValue(of({ exitoso: true, datos: [] })),
            getReclamosDocentePorGrupo: vi.fn().mockReturnValue(of({ exitoso: true, datos: [], total: 0 })),
            resolverReclamo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Resuelto' })),
        };
        verificacion = { resendVerification: vi.fn().mockReturnValue(of({})) };
        const realtime = {
            watch: vi.fn().mockReturnValue(NEVER), watchCancelaciones: vi.fn().mockReturnValue(NEVER),
            watchTomas: vi.fn().mockReturnValue(NEVER), connectionAlerts: vi.fn().mockReturnValue(NEVER),
            connectGroup: vi.fn(), disconnect: vi.fn(),
        };
        TestBed.configureTestingModule({
            imports: [AttendanceControlComponent],
            providers: [
                { provide: Router, useValue: router },
                { provide: CourseService, useValue: { getCurrentTeacherCourses: () => of({ exitoso: true, datos: [course] }) } },
                { provide: SessionService, useValue: sessionService },
                { provide: GroupService, useValue: groupService },
                { provide: StudentService, useValue: studentService },
                { provide: AttendanceService, useValue: {
                    getAttendancesByGroup: () => of({ exitoso: true, datos: [], total: 0 }),
                    saveBatchAttendance: vi.fn().mockReturnValue(of({ exitoso: true, mensaje: 'Guardada' })),
                } },
                { provide: AttendanceClaimService, useValue: claims },
                { provide: CatalogService, useValue: { getIdentityDocumentTypes: () => of([]) } },
                { provide: AttendanceRealtimeSyncService, useValue: realtime },
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('uco.edu.co') } },
                { provide: EmailVerificationService, useValue: verificacion },
                { provide: TomaAsistenciaService, useValue: tomaService },
                { provide: TeacherMatrizAsistenciaService, useValue: { consultarResumenSesiones: () => NEVER } },
                { provide: AsistenciaQrService, useValue: qrService },
                { provide: RealtimeService, useValue: { startForGroup: () => undefined, listenType: () => NEVER, allEvents: () => NEVER, connectionState$: NEVER } },
                { provide: ATTENDANCE_NOW, useValue: () => Date.parse('2026-11-03T14:00:00Z') },
            ],
        });
    });

    afterEach(() => {
        fixture?.destroy();
        localStorage.removeItem('USE_MOCKS');
    });

    const estado = (nombre: string): Senal => (fixture.componentInstance as unknown as Record<string, Senal>)[nombre];

    function montar(): AttendanceControlComponent {
        fixture = TestBed.createComponent(AttendanceControlComponent);
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    async function renderizarDefer(): Promise<void> {
        for (let pasada = 0; pasada < 3; pasada++) {
            fixture.detectChanges();
            const bloques = await fixture.getDeferBlocks();
            for (const bloque of bloques) await bloque.render(DeferBlockState.Complete);
        }
        fixture.detectChanges();
    }

    function emitir<T>(tipo: Type<T>, salida: string, valor?: unknown): void {
        // El mismo modal también vive dentro de otros hijos (p. ej. acciones de sesion): se usa la ultima instancia, la del componente.
        const el = fixture.debugElement.queryAll((d) => d.componentInstance instanceof tipo && d.name.startsWith('app-')).at(-1);
        expect(el, `no se encontro ${tipo.name}`).toBeTruthy();
        if (!el) return;
        (el.componentInstance as Record<string, { emit(v?: unknown): void }>)[salida].emit(valor);
        fixture.detectChanges();
    }

    describe('vista panorámica', () => {
        it('las salidas del resumen de sesiones navegan, abren modales y descargan la planilla', async () => {
            const c = montar();
            emitir(GroupSessionsOverviewComponent, 'openNewSession');
            expect(estado('isNewSessionModalOpen')()).toBe(true);
            emitir(GroupSessionsOverviewComponent, 'openEnrollment');
            expect(estado('isRegisterModalOpen')()).toBe(true);
            emitir(GroupSessionsOverviewComponent, 'openMatriculaQr');
            expect(estado('isMatriculaQrModalOpen')()).toBe(true);
            emitir(GroupSessionsOverviewComponent, 'exportExcel');
            expect(groupService.descargarPlanillaExcel).toHaveBeenCalledWith('group-1');
            emitir(GroupSessionsOverviewComponent, 'gestionarPadron');
            expect(router.navigate).toHaveBeenCalledWith(['/app/docente/grupos'], { queryParams: { grupo: 'group-1', pestana: 'ESTUDIANTES' } });
            emitir(GroupSessionsOverviewComponent, 'verAlumnos');
            expect(estado('isGroupInfoModalOpen')()).toBe(true);
            emitir(GroupSessionsOverviewComponent, 'verReclamos');
            expect(estado('isGroupClaimsModalOpen')()).toBe(true);
            expect(claims.getReclamosDocentePorGrupo).toHaveBeenCalled();
            await renderizarDefer();
            expect(c.selectedCourseId()).toBe('group-1');
        });

        it('seleccionar una sesion o pedir "tomar" desde el menu lleva a la vista de detalle', () => {
            const c = montar();
            emitir(GroupSessionsOverviewComponent, 'selectSession', 'session-1');
            expect(c.selectedSessionId()).toBe('session-1');
            expect(c.vistaActual()).toBe('DETALLE');
        });

        it('accionSesion delega detalle, ajuste y cancelacion y proyectar lleva al detalle', () => {
            const c = montar();
            for (const accion of ['detalle', 'ajustar', 'cancelar']) {
                emitir(GroupSessionsOverviewComponent, 'accionSesion', { accion, sesion: session });
            }
            expect(c.vistaActual()).toBe('OVERVIEW');
            emitir(GroupSessionsOverviewComponent, 'accionSesion', { accion: 'proyectar', sesion: session });
            expect(c.vistaActual()).toBe('DETALLE');
        });

        it('irABandejaGeneral cierra el modal de reclamos y navega a la bandeja', async () => {
            montar();
            emitir(GroupSessionsOverviewComponent, 'verReclamos');
            await renderizarDefer();
            emitir(GroupClaimsModalComponent, 'irABandejaGeneral');
            expect(estado('isGroupClaimsModalOpen')()).toBe(false);
            expect(router.navigate).toHaveBeenCalledWith(['/app/docente/reclamos']);
        });
    });

    describe('cabecera', () => {
        it('sus salidas disparan las acciones del componente', () => {
            const c = montar();
            emitir(AttendanceControlHeaderComponent, 'openEnrollment');
            expect(estado('isRegisterModalOpen')()).toBe(true);
            emitir(AttendanceControlHeaderComponent, 'openNewSession');
            expect(estado('isNewSessionModalOpen')()).toBe(true);
            emitir(AttendanceControlHeaderComponent, 'exportExcel');
            expect(groupService.descargarPlanillaExcel).toHaveBeenCalledTimes(1);
            emitir(AttendanceControlHeaderComponent, 'backToGroups');
            expect(router.navigate).toHaveBeenCalledWith(['/app/docente/grupos']);
            emitir(AttendanceControlHeaderComponent, 'courseChange', 'group-1');
            emitir(AttendanceControlHeaderComponent, 'sessionChange', 'session-1');
            expect(c.selectedSessionId()).toBe('session-1');
            emitir(AttendanceControlHeaderComponent, 'backToOverview');
            expect(c.vistaActual()).toBe('OVERVIEW');
        });

        it('en detalle sin tomas marcar todos presentes y ausentes actualiza la lista; proyectar abre el selector', async () => {
            const c = montar();
            c.onSessionSelect('session-1');
            await renderizarDefer();
            emitir(AttendanceControlHeaderComponent, 'markAllPresent');
            expect(c.students().every((s) => s.status === 'AN')).toBe(true);
            emitir(AttendanceControlHeaderComponent, 'markAllAbsent');
            expect(c.students().every((s) => s.status === 'SJC')).toBe(true);
            emitir(AttendanceControlHeaderComponent, 'openProjection');
            expect(estado('modoSelectorAbierto')()).toBe(true);
        });
    });

    describe('detalle de la sesion', () => {
        async function aDetalle(): Promise<AttendanceControlComponent> {
            const c = montar();
            c.onSessionSelect('session-1');
            await renderizarDefer();
            return c;
        }

        it('la tabla propaga cambios de estado, excusa y guardado', async () => {
            const c = await aDetalle();
            const ids = c.students().map((s) => s.studentId);
            expect(ids.length).toBe(1);
            emitir(AttendanceControlTableComponent, 'statusChange', { studentId: ids[0], status: 'EX' });
            expect(c.students()[0].status).toBe('EX');
            emitir(AttendanceControlTableComponent, 'openExcuseModal', c.students()[0]);
            emitir(AttendanceControlTableComponent, 'saveAttendance');
            expect(c.isSaving()).toBe(false);
        });

        it('el panel de tomas abre el selector, proyecta una toma y pide el cierre', async () => {
            const c = await aDetalle();
            emitir(SessionTomasPanelComponent, 'nuevaToma');
            expect(estado('modoSelectorAbierto')()).toBe(true);
            emitir(SessionTomasPanelComponent, 'proyectarQr', toma());
            await renderizarDefer();
            expect(qrService.abrirQr).toHaveBeenCalledWith('toma-1');
            const antes = tomaService.consultarTomas.mock.calls.length;
            emitir(SessionTomasPanelComponent, 'actualizado');
            expect(tomaService.consultarTomas.mock.calls.length).toBe(antes + 1);
            emitir(SessionTomasPanelComponent, 'notificacion', { tipo: 'success', texto: 'Listo' });
            expect(c.toastMessage()).toBe('Listo');
        });

        it('el selector de modo cancela y elige modo manual', async () => {
            await aDetalle();
            estado('modoSelectorAbierto').set(true);
            fixture.detectChanges();
            emitir(TomaModoSelectorComponent, 'cancelar');
            expect(estado('modoSelectorAbierto')()).toBe(false);
            tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma({ modo: 'MANUAL' }) }));
            estado('modoSelectorAbierto').set(true);
            fixture.detectChanges();
            emitir(TomaModoSelectorComponent, 'modoElegido', 'MANUAL');
            expect(tomaService.abrirToma).toHaveBeenCalledWith('session-1', 'MANUAL');
        });

        it('con una toma proyectada, cerrar la toma abre el dialogo y se puede cancelar o confirmar', async () => {
            const c = await aDetalle();
            const abierta = toma();
            tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([abierta]) }));
            c.recargarSesionActual();
            estado('tomaProyectada').set(abierta);
            estado('qrActual').set(qr);
            await renderizarDefer();
            emitir(TomaQrProyeccionComponent, 'cerrarToma');
            expect(estado('cierrePendiente')()).toBe(true);
            await renderizarDefer();
            emitir(TomaCierreDialogComponent, 'cancelar');
            expect(estado('cierrePendiente')()).toBe(false);
            estado('cierrePendiente').set(true);
            await renderizarDefer();
            emitir(TomaCierreDialogComponent, 'confirmar', true);
            expect(tomaService.cerrarToma).toHaveBeenCalled();
        });

        it('confirmar o cancelar la proyeccion cuando hay otra toma abierta', async () => {
            const c = await aDetalle();
            tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([toma({ modo: 'MANUAL' })]) }));
            c.recargarSesionActual();
            c.proyectarDesdeCabecera();
            fixture.detectChanges();
            expect(estado('confirmandoProyeccion')()).toBe(true);
            emitir(TomaCierreDialogComponent, 'cancelar');
            expect(estado('confirmandoProyeccion')()).toBe(false);
            c.proyectarDesdeCabecera();
            fixture.detectChanges();
            emitir(TomaCierreDialogComponent, 'confirmar');
            expect(estado('confirmandoProyeccion')()).toBe(false);
            expect(estado('modoSelectorAbierto')()).toBe(true);
        });

        it('dejar de proyectar oculta la proyeccion', async () => {
            const c = await aDetalle();
            const abierta = toma();
            estado('tomaProyectada').set(abierta);
            estado('qrActual').set(qr);
            await renderizarDefer();
            emitir(TomaQrProyeccionComponent, 'dejarDeProyectar');
            expect(estado('tomaProyectada')()).toBeNull();
            expect(c.selectedSessionId()).toBe('session-1');
        });
    });

    describe('modales diferidos', () => {
        it('la matricula manual envia la solicitud, limpia errores y cierra', async () => {
            montar();
            estado('isRegisterModalOpen').set(true);
            await renderizarDefer();
            emitir(AttendanceEnrollmentModalComponent, 'submitted', {
                tipoIdentificacionId: 'CC', numeroIdentificacion: '123456', primerNombre: 'Ana', primerApellido: 'Paz',
                correo: 'ana@uco.edu.co',
            });
            expect(studentService.enrollStudentInGroup).toHaveBeenCalled();
            estado('studentFieldErrors').set({ correo: 'mal' });
            emitir(AttendanceEnrollmentModalComponent, 'clearFieldError', 'correo');
            expect(estado('studentFieldErrors')()).toEqual({});
            emitir(AttendanceEnrollmentModalComponent, 'closed');
            expect(estado('isRegisterModalOpen')()).toBe(false);
        });

        it('el modal de matricula por QR cierra y avisa de un estudiante matriculado', async () => {
            montar();
            estado('isMatriculaQrModalOpen').set(true);
            await renderizarDefer();
            emitir(TeacherMatriculaModalComponent, 'matriculado', 'group-1');
            emitir(TeacherMatriculaModalComponent, 'closed');
            expect(estado('isMatriculaQrModalOpen')()).toBe(false);
        });

        it('el modal de nueva sesion crea la sesion y se cierra', async () => {
            montar();
            estado('isNewSessionModalOpen').set(true);
            await renderizarDefer();
            emitir(AttendanceNewSessionModalComponent, 'submitted', { date: '2026-11-10', startTime: '08:00', endTime: '10:00', title: 'Nueva' });
            expect(sessionService.createSession).toHaveBeenCalledWith('group-1', { title: 'Nueva', date: '2026-11-10', startTime: '08:00', endTime: '10:00' });
            emitir(AttendanceNewSessionModalComponent, 'closed');
            expect(estado('isNewSessionModalOpen')()).toBe(false);
        });

        it('el modal de informacion del grupo pagina, cambia el tamano, reenvia la verificacion y cierra', async () => {
            montar();
            estado('isGroupInfoModalOpen').set(true);
            await renderizarDefer();
            emitir(GroupInfoModalComponent, 'paginaChange', 2);
            emitir(GroupInfoModalComponent, 'tamanoPaginaChange', 25);
            emitir(GroupInfoModalComponent, 'resendVerification', 'student-1');
            expect(verificacion.resendVerification).toHaveBeenCalledWith('group-1', 'student-1');
            emitir(GroupInfoModalComponent, 'closed');
            expect(estado('isGroupInfoModalOpen')()).toBe(false);
        });

        it('el modal de reclamos pagina, resuelve, reintenta y cierra', async () => {
            montar();
            estado('isGroupClaimsModalOpen').set(true);
            await renderizarDefer();
            emitir(GroupClaimsModalComponent, 'paginaChange', 2);
            expect(estado('paginaReclamosGrupo')()).toBe(2);
            emitir(GroupClaimsModalComponent, 'reintentar');
            emitir(GroupClaimsModalComponent, 'resolver', { id: 'r-1', accion: 'RECHAZADA' });
            expect(claims.resolverReclamo).toHaveBeenCalledWith('r-1', 'RECHAZADA', expect.any(String), undefined);
            emitir(GroupClaimsModalComponent, 'closed');
            expect(estado('isGroupClaimsModalOpen')()).toBe(false);
        });

        it('el toast se descarta con su salida', () => {
            const c = montar();
            c.mostrarNotificacion({ tipo: 'error', texto: 'Falla' });
            fixture.detectChanges();
            expect(c.showToast()).toBe(true);
            emitir(ToastComponent, 'dismissed');
            expect(c.showToast()).toBe(false);
        });

        it('un error al crear la sesion deja el modal abierto con el mensaje', async () => {
            const c = montar();
            sessionService.createSession.mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Choque de horario' } })));
            estado('isNewSessionModalOpen').set(true);
            await renderizarDefer();
            emitir(AttendanceNewSessionModalComponent, 'submitted', { date: '2026-11-10', startTime: '08:00', endTime: '10:00', title: 'X' });
            expect(c.isCreatingSession()).toBe(false);
            expect(estado('isNewSessionModalOpen')()).toBe(true);
        });
    });

    describe('acciones de sesion y errores', () => {
        it('las salidas de acciones de sesion recargan la lista, marcan la cancelada y notifican', () => {
            const c = montar();
            const antes = sessionService.getSessionsByGroup.mock.calls.length;
            emitir(SesionAccionesComponent, 'sesionActualizada');
            expect(sessionService.getSessionsByGroup.mock.calls.length).toBe(antes + 1);
            emitir(SesionAccionesComponent, 'sesionCancelada', {
                sesionId: 'session-1',
                cancelacion: { motivo: 'Paro', fechaUtc: '2026-11-03T10:00:00Z' },
            });
            expect(c.sessions()[0].cancelacion).toBeTruthy();
            emitir(SesionAccionesComponent, 'notificacion', { tipo: 'info', texto: 'Aviso de prueba' });
            expect(c.toastMessage()).toBe('Aviso de prueba');
            expect(c.toastType()).toBe('info');
        });

        it('si la recarga de sesiones falla muestra el mensaje de error', () => {
            const c = montar();
            sessionService.getSessionsByGroup.mockReturnValue(throwError(() => ({ status: 500 })));
            emitir(SesionAccionesComponent, 'sesionActualizada');
            expect(c.toastType()).toBe('error');
            expect(c.toastMessage()).not.toBe('');
            expect(c.showToast()).toBe(true);
        });

        it('los tipos de documento del catalogo se exponen como opciones etiquetadas', () => {
            TestBed.overrideProvider(CatalogService, {
                useValue: { getIdentityDocumentTypes: () => of([{ id: 'cc', tipoIdentificacion: 'CC', nombre: 'Cédula' }]) },
            });
            montar();
            expect(estado('docTypeOptions')()).toEqual([{ value: 'cc', label: 'CC - Cédula' }]);
        });

        it('si el resumen de sesiones falla el panorama queda sin resumen', () => {
            TestBed.overrideProvider(TeacherMatrizAsistenciaService, {
                useValue: { consultarResumenSesiones: () => throwError(() => ({ status: 500 })) },
            });
            montar();
            expect(estado('resumenSesiones')()).toBeNull();
        });

        it('si falla la consulta de tomas la sesion queda sin tomas', () => {
            const c = montar();
            tomaService.consultarTomas.mockReturnValue(throwError(() => ({ status: 500 })));
            c.onSessionSelect('session-1');
            expect(estado('tomasSesion')()).toBeNull();
        });

        it('si falla abrir el QR o cerrar la toma se avisa con un toast de error', async () => {
            const c = montar();
            c.onSessionSelect('session-1');
            await renderizarDefer();
            qrService.abrirQr.mockReturnValue(throwError(() => ({ status: 500 })));
            emitir(SessionTomasPanelComponent, 'proyectarQr', toma());
            expect(c.toastType()).toBe('error');
            c.showToast.set(false);
            tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([toma()]) }));
            c.recargarSesionActual();
            c.onSessionSelect('session-1');
            await renderizarDefer();
            tomaService.cerrarToma.mockReturnValue(throwError(() => ({ status: 500 })));
            emitir(SessionTomasPanelComponent, 'cerrarToma');
            expect(estado('cierrePendiente')()).toBe(true);
            await renderizarDefer();
            emitir(TomaCierreDialogComponent, 'confirmar', false);
            expect(c.toastType()).toBe('error');
            expect(c.showToast()).toBe(true);
        });
    });
});
