import type { Mock, MockedObject } from "vitest";
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { TeacherMatrizAsistenciaService } from '../../../core/services/teacher-matriz-asistencia.service';
import { resumenSesiones } from '../../../core/testing/resumen-sesiones-grupo.fixture';
import { NEVER, Subject, of, throwError } from 'rxjs';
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
import { apiHttpError } from '../../../core/testing/api-error.fixture';
import { AttendanceControlComponent } from './attendance-control.component';
import { AttendanceRealtimeSyncService } from './attendance-realtime-sync.service';
import { SessionTomasPanelComponent } from './components/session-tomas-panel.component';
import { TomaQrProyeccionComponent } from './components/toma-qr-proyeccion.component';

function toma(parcial: Partial<TomaAsistencia> = {}): TomaAsistencia {
    return {
        idToma: 'toma-1', idSesion: 'session-1', idGrupo: 'group-1', numero: 1, modo: 'MANUAL', estado: 'ABIERTA',
        esImplicita: false, fechaAperturaUtc: '2026-11-03T13:00:00Z', fechaCierreUtc: null, horasToma: 1,
        fechaPuntoControlUtc: '2026-11-10T13:00:00Z', ordenPuntoControl: 1, minutosTramoAnterior: 0, minutosTramoSiguiente: 60, esEditable: true, editableHastaUtc: null,
        totalRegistros: 0, totalPresentes: 0, totalAusentes: 0, totalExcusas: 0, tieneQrActivo: false, ...parcial,
    };
}

function tomasSesion(tomas: TomaAsistencia[], abierta = true): TomasSesion {
    return {
        idSesion: 'session-1', estado: 'PROGRAMADA', cancelacion: null,
        ventana: { aperturaUtc: '2026-11-03T12:50:00Z', cierreUtc: '2026-11-03T15:15:00Z', abierta },
        horasSesion: 2, maximoTomas: 4, tomas,
    };
}

const qr: QrToma = {
    idToma: 'toma-1', idSesion: 'session-1', idGrupo: 'group-1', pin: '482913', urlAsistencia: 'https://x/app/asistencia/qr?t=T',
    qrPngBase64: 'AAAA', fechaRotacionUtc: '2026-11-03T14:00:00Z', fechaExpiracionUtc: '2026-11-03T15:15:00Z', rotacionSegundos: 60,
};

describe('AttendanceControlComponent tomas (CULM-001 B.2)', () => {
    let fixture: ComponentFixture<AttendanceControlComponent>;
    let attendanceService: MockedObject<AttendanceService>;
    let tomaService: MockedObject<TomaAsistenciaService>;
    let qrService: MockedObject<AsistenciaQrService>;
    let tomasEvents$: Subject<unknown>;
    let nowMs: number;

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
        nowMs = Date.parse('2026-11-03T14:00:00Z');
        tomasEvents$ = new Subject<unknown>();
        const courseService = {
            getCurrentTeacherCourses: vi.fn().mockName("CourseService.getCurrentTeacherCourses")
        };
        const sessionService = {
            getSessionsByGroup: vi.fn().mockName("SessionService.getSessionsByGroup"),
            createSession: vi.fn().mockName("SessionService.createSession")
        };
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
        tomaService = {
            abrirToma: vi.fn().mockName("TomaAsistenciaService.abrirToma"),
            consultarTomas: vi.fn().mockName("TomaAsistenciaService.consultarTomas"),
            cerrarToma: vi.fn().mockName("TomaAsistenciaService.cerrarToma"),
            registrarAsistencias: vi.fn().mockName("TomaAsistenciaService.registrarAsistencias"),
            consultarAsistenciasFiltradas: vi.fn().mockName("TomaAsistenciaService.consultarAsistenciasFiltradas"),
            marcarMasivo: vi.fn().mockName("TomaAsistenciaService.marcarMasivo")
        } as unknown as MockedObject<TomaAsistenciaService>;
        qrService = {
            abrirQr: vi.fn().mockName("AsistenciaQrService.abrirQr"),
            rotarQr: vi.fn().mockName("AsistenciaQrService.rotarQr"),
            cerrarQr: vi.fn().mockName("AsistenciaQrService.cerrarQr")
        } as unknown as MockedObject<AsistenciaQrService>;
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

        courseService.getCurrentTeacherCourses.mockReturnValue(of<never>({ exitoso: true, datos: [course] } as never));
        sessionService.getSessionsByGroup.mockReturnValue(of({ exitoso: true, datos: [session], total: 1 } as never));
        studentService.getStudentsByGroup.mockReturnValue(of({
            exitoso: true, total: 1,
            datos: [{ id: 'm-1', idEstudiante: 'student-1', documento: '1', nombreCompleto: 'Ada', correo: 'a@x.test', codigoEstado: 'A', nombreEstado: 'Activo' }],
        }));
        attendanceService.getAttendancesByGroup.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
        attendanceService.saveBatchAttendance.mockReturnValue(of({ exitoso: true, mensaje: 'Guardada' }));
        tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([]) }));
        tomaService.consultarAsistenciasFiltradas.mockReturnValue(of({
            exitoso: true,
            elementos: [{
                    estudianteId: 'student-1', nombreCompleto: 'Ada', estado: null, registradoPorEstudiante: false, fechaRegistroUtc: null,
                    esFaltante: true, fueMarcadoAlCerrar: false,
                }],
            numeroPagina: 1, tamanoPagina: 15, totalElementos: 1, totalPaginas: 1,
            conteos: { totalEstudiantes: 1, totalPresentes: 0, totalAusentes: 0, totalExcusas: 0, totalSinRegistro: 1, totalMarcadosAlCerrar: 0 },
        }));
        realtime.watch.mockReturnValue(NEVER);
        (realtime as never as {
            watchCancelaciones: Mock;
        }).watchCancelaciones.mockReturnValue(NEVER);
        (realtime as never as {
            watchTomas: Mock;
        }).watchTomas.mockReturnValue(tomasEvents$.asObservable());
        realtime.connectionAlerts.mockReturnValue(NEVER);
        claims.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [] }) as never);
        claims.getReclamosDocentePorGrupo.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));

        TestBed.configureTestingModule({
            imports: [AttendanceControlComponent],
            providers: [
                { provide: CourseService, useValue: courseService },
                { provide: SessionService, useValue: sessionService },
                { provide: GroupService, useValue: groupService },
                { provide: StudentService, useValue: studentService },
                { provide: AttendanceService, useValue: attendanceService },
                { provide: AttendanceClaimService, useValue: claims },
                { provide: CatalogService, useValue: { getIdentityDocumentTypes: () => of([]) } },
                { provide: AttendanceRealtimeSyncService, useValue: realtime },
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('') } },
                { provide: EmailVerificationService, useValue: { resendVerification: () => NEVER } },
                { provide: TomaAsistenciaService, useValue: tomaService },
                { provide: TeacherMatrizAsistenciaService, useValue: { consultarResumenSesiones: () => NEVER } },
                { provide: AsistenciaQrService, useValue: qrService },
                { provide: RealtimeService, useValue: { startForGroup: () => undefined, listenType: () => NEVER, allEvents: () => NEVER, connectionState$: NEVER } },
                { provide: ATTENDANCE_NOW, useValue: () => nowMs },
            ],
        });
    });

    afterEach(() => {
        fixture?.destroy();
        localStorage.removeItem('USE_MOCKS');
    });

    function entrar(): AttendanceControlComponent {
        fixture = TestBed.createComponent(AttendanceControlComponent);
        fixture.detectChanges();
        fixture.componentInstance.onSessionSelect('session-1');
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    /** Resuelve todos los bloques @defer, también los anidados que aparecen al completar el exterior. */
    async function renderizarBloquesDefer(): Promise<void> {
        for (let pasada = 0; pasada < 3; pasada++) {
            const bloques = await fixture.getDeferBlocks();
            for (const bloque of bloques) await bloque.render(DeferBlockState.Complete);
        }
    }

    async function entrarYEsperarVista(): Promise<AttendanceControlComponent> {
        const component = entrar();
        await renderizarBloquesDefer();
        return component;
    }

    const hijo = <T>(tipo: new (...a: never[]) => T): T | null => (fixture.debugElement.query((el) => el.componentInstance instanceof tipo)?.componentInstance as T) ?? null;

    it('B2-F-09 al entrar a la sesion consulta sus tomas y muestra el panel', async () => {
        await entrarYEsperarVista();
        expect(tomaService.consultarTomas).toHaveBeenCalledWith('session-1');
        expect(hijo(SessionTomasPanelComponent)).not.toBeNull();
    });

    it('B2-F-09 elegir modo Manual abre la toma MANUAL sin pedir QR', () => {
        const c = entrar();
        tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma() }));
        c.abrirSelectorModo();
        c.onModoElegido('MANUAL');
        expect(tomaService.abrirToma).toHaveBeenCalledTimes(1);
        expect(tomaService.abrirToma).toHaveBeenCalledWith('session-1', 'MANUAL');
        expect(qrService.abrirQr).not.toHaveBeenCalled();
    });

    // H-44: el aviso usa el vocabulario de la toma ("con falta"), igual que la fila y el cierre.
    it('ATA D9 si el servidor cerro la toma anterior, el aviso dice cuantos quedaron con falta y la toma nueva', () => {
        const c = entrar();
        tomaService.abrirToma.mockReturnValue(of({
            exitoso: true,
            datos: toma({ numero: 3, tomaCerradaAnterior: { idToma: 'toma-prev', numero: 2, totalAusentesMarcados: 5 } }),
        }));
        c.onModoElegido('MANUAL');
        expect(c.toastType()).toBe('success');
        expect(c.toastMessage()).toBe('Se cerró la toma 2 (5 con falta) y se abrió la toma 3.');
        expect(c.showToast()).toBe(true);
    });

    it('ATA D9 con una sola falta marcada el aviso es gramatical ("1 con falta")', () => {
        const c = entrar();
        tomaService.abrirToma.mockReturnValue(of({
            exitoso: true,
            datos: toma({ numero: 2, tomaCerradaAnterior: { idToma: 'toma-prev', numero: 1, totalAusentesMarcados: 1 } }),
        }));
        c.onModoElegido('MANUAL');
        expect(c.toastMessage()).toBe('Se cerró la toma 1 (1 con falta) y se abrió la toma 2.');
    });

    it('ATA D9 sin toma cerrada anterior (null o ausente) el aviso es el de apertura normal', () => {
        const c = entrar();
        tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma({ numero: 1, tomaCerradaAnterior: null }) }));
        c.onModoElegido('MANUAL');
        expect(c.toastMessage()).toBe('Se abrió la toma 1.');
        tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma({ numero: 2 }) }));
        c.onModoElegido('MANUAL');
        expect(c.toastMessage()).toBe('Se abrió la toma 2.');
        expect(c.toastType()).toBe('success');
    });

    it('B2-F-09 elegir modo QR abre la toma, pide el QR y muestra la proyeccion', async () => {
        const c = await entrarYEsperarVista();
        tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma({ modo: 'QR' }) }));
        qrService.abrirQr.mockReturnValue(of({ exitoso: true, datos: qr }));
        c.onModoElegido('QR');
        fixture.detectChanges();
        // Se resuelven todos los bloques @defer: el índice del bloque del QR no es estable entre ejecutores.
        await renderizarBloquesDefer();
        expect(qrService.abrirQr).toHaveBeenCalledTimes(1);
        expect(qrService.abrirQr).toHaveBeenCalledWith('toma-1');
        expect(hijo(TomaQrProyeccionComponent)).not.toBeNull();
    });

    it('E2E H-11 "Dejar de proyectar" oculta la proyeccion sin cerrar la toma y recarga las tomas de la sesion', async () => {
        const c = await entrarYEsperarVista();
        tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma({ modo: 'QR' }) }));
        qrService.abrirQr.mockReturnValue(of({ exitoso: true, datos: qr }));
        c.onModoElegido('QR');
        fixture.detectChanges();
        // Se resuelven todos los bloques @defer: el índice del bloque del QR no es estable entre ejecutores.
        await renderizarBloquesDefer();
        tomaService.consultarTomas.mockClear();

        hijo(TomaQrProyeccionComponent)!.dejarDeProyectar.emit();
        fixture.detectChanges();

        expect(c.tomaProyectada()).toBeNull();
        expect(hijo(TomaQrProyeccionComponent)).toBeNull();
        expect(tomaService.cerrarToma).not.toHaveBeenCalled();
        expect(tomaService.consultarTomas).toHaveBeenCalledTimes(1);
        expect(tomaService.consultarTomas).toHaveBeenCalledWith('session-1');
    });

    it('E2E H-11 ocultar la proyeccion sin sesion elegida no consulta tomas', () => {
        const c = entrar();
        c.selectedSessionId.set('');
        tomaService.consultarTomas.mockClear();
        c.ocultarProyeccion();
        expect(c.tomaProyectada()).toBeNull();
        expect(tomaService.consultarTomas).not.toHaveBeenCalled();
    });

    it('B2-F-09 si abrir la toma falla muestra el mensaje del backend y no pide QR', () => {
        const c = entrar();
        tomaService.abrirToma.mockReturnValue(throwError(() => apiHttpError(409, 'Ya hay una toma abierta.', 'TOM_003')));
        c.onModoElegido('QR');
        expect(c.toastMessage()).toBe('Ya hay una toma abierta.');
        expect(qrService.abrirQr).not.toHaveBeenCalled();
    });

    it('VAL PRU-11 si el backend rechaza la toma 21 (TOM_004, tope alcanzado) muestra su mensaje y no pide QR', () => {
        const c = entrar();
        const mensaje = 'Se alcanzó el máximo de tomas permitidas para esta sesión.';
        tomaService.abrirToma.mockReturnValue(throwError(() => apiHttpError(409, mensaje, 'TOM_004')));
        c.onModoElegido('QR');
        expect(c.toastMessage()).toBe(mensaje);
        expect(qrService.abrirQr).not.toHaveBeenCalled();
    });

    it('B2-F-10 con una toma abierta la lista y el Guardar viven en la toma; guardar envia el lote a /tomas/{id}/asistencias y no al lote legado', async () => {
        tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([toma()]) }));
        tomaService.registrarAsistencias.mockReturnValue(of({ exitoso: true, datos: { idToma: 'toma-1', idSesion: 'session-1', totalRegistros: 1 } }));
        await entrarYEsperarVista();
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('app-attendance-control-table')).toBeNull();
        (el.querySelector('[data-testid="estado-student-1-AN"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        const guardar = el.querySelector('[data-testid="guardar-toma"]') as HTMLButtonElement;
        expect(guardar.disabled).toBe(false);
        guardar.click();
        expect(tomaService.registrarAsistencias).toHaveBeenCalledTimes(1);
        expect(tomaService.registrarAsistencias).toHaveBeenCalledWith('toma-1', [{ estudianteId: 'student-1', estado: 'AN' }]);
        expect(attendanceService.saveBatchAttendance).not.toHaveBeenCalled();
    });

    it('UX-toma las notificaciones de la toma se muestran como aviso con el mensaje del backend', async () => {
        tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([toma()]) }));
        tomaService.registrarAsistencias.mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Asistencia de la toma guardada.', datos: { idToma: 'toma-1', idSesion: 'session-1', totalRegistros: 1 } }));
        const c = await entrarYEsperarVista();
        const el = fixture.nativeElement as HTMLElement;
        (el.querySelector('[data-testid="estado-student-1-AN"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        (el.querySelector('[data-testid="guardar-toma"]') as HTMLButtonElement).click();
        expect(c.toastMessage()).toBe('Asistencia de la toma guardada.');
        expect(c.toastType()).toBe('success');
    });

    it('UX-toma con tomas el encabezado ya no ofrece el marcado masivo de la sesion', () => {
        tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([toma()]) }));
        entrar();
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Todos Presentes');
    });

    it('UX-toma sin tomas el encabezado conserva el marcado masivo del lote de la sesion', () => {
        entrar();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Todos Presentes');
    });

    it('B2-F-10 sin toma abierta conserva el lote legado de la sesion', () => {
        const c = entrar();
        c.markAllPresent();
        c.saveAttendance();
        expect(attendanceService.saveBatchAttendance).toHaveBeenCalled();
        expect(tomaService.registrarAsistencias).not.toHaveBeenCalled();
    });

    it('B2-F-10 la ventana la decide el backend: ventana.abierta=false cierra la toma aunque el reloj local la vea abierta', () => {
        tomaService.consultarTomas.mockReturnValue(of({ exitoso: true, datos: tomasSesion([], false) }));
        const c = entrar();
        expect(c.attendanceWindowState()).not.toBe('ABIERTA');
    });

    it('B2-F-11 cerrar la toma pide confirmacion, envia marcarAusentes=true y marca en la lista unica a los pendientes de validar', async () => {
        let cerrada = false;
        tomaService.consultarTomas.mockImplementation(() => of({
            exitoso: true,
            datos: tomasSesion([cerrada ? toma({ estado: 'CERRADA', fechaCierreUtc: '2026-11-03T14:30:00Z' }) : toma()]),
        }));
        tomaService.cerrarToma.mockImplementation(() => {
            cerrada = true;
            return of({
                exitoso: true,
                datos: { toma: toma({ estado: 'CERRADA' }), totalAusentesMarcados: 1, totalFaltantes: 1, yaEstabaCerrada: false },
            });
        });
        const c = await entrarYEsperarVista();
        c.solicitarCierreToma();
        expect(tomaService.cerrarToma).not.toHaveBeenCalled();
        c.confirmarCierreToma(true);
        fixture.detectChanges();
        expect(tomaService.cerrarToma).toHaveBeenCalledTimes(1);
        expect(tomaService.cerrarToma).toHaveBeenCalledWith('toma-1', true);
        expect(tomaService.consultarAsistenciasFiltradas).toHaveBeenCalledWith('toma-1', expect.any(Object), 1, expect.any(Number));
    });

    it('B2-F-12 los eventos TOMA_* del grupo recargan las tomas', () => {
        entrar();
        tomaService.consultarTomas.mockClear();
        tomasEvents$.next({});
        expect(tomaService.consultarTomas).toHaveBeenCalledWith('session-1');
    });

    it('CIERRE-W3M el resumen de sesiones del grupo lo calcula el servidor y se pide una vez al elegir el grupo', () => {
        const servicio = TestBed.inject(TeacherMatrizAsistenciaService) as unknown as {
            consultarResumenSesiones: Mock;
        };
        const resumen = resumenSesiones({ sesionesProgramadas: 4, estudiantesEnRiesgo: 2, promedioAsistencia: 91 });
        servicio.consultarResumenSesiones = vi.fn().mockName('consultarResumenSesiones').mockReturnValue(of({ exitoso: true, datos: resumen }));
        const c = entrar();
        expect(vi.mocked(servicio.consultarResumenSesiones).mock.calls).toEqual([['group-1']]);
        expect(c.resumenSesiones()).toEqual(resumen);
    });

    it('B2-F-13 el componente no usa setInterval', () => {
        tomaService.abrirToma.mockReturnValue(of({ exitoso: true, datos: toma() }));
        const intervalo = vi.spyOn(window, 'setInterval');
        const c = entrar();
        c.onModoElegido('MANUAL');
        expect(intervalo).not.toHaveBeenCalled();
    });
});
