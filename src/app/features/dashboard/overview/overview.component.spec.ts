import type { Mock, MockedObject } from "vitest";
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { Observable, Subject, of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { provideRouter } from '@angular/router';
import { By } from '@angular/platform-browser';
import { OverviewAdminComponent } from './components/overview-admin.component';
import { OverviewDeanComponent } from './components/overview-dean.component';
import { OverviewTeacherComponent } from './components/overview-teacher.component';
import { OverviewComponent } from './overview.component';
import { AuthService } from '../../../core/services/auth.service';
import { CourseService } from '../../../core/services/course.service';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { DeanManagementService, SIN_PROGRAMA_ASIGNADO } from '../../../core/services/dean-management.service';
import { DeanIndicatorsService } from '../../../core/services/dean-indicators.service';
import { CoordinatorIndicatorsService } from '../../../core/services/coordinator-indicators.service';
import { CoordinadorSesionesService } from '../../../core/services/coordinador-sesiones.service';
import { CoordinatorProgramService } from '../../../core/services/coordinator-program.service';
import { AdminIndicatorsService } from '../../../core/services/admin-indicators.service';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { StudentManagementService } from '../../../core/services/student-management.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { SesionCalendarioService } from '../../../core/services/sesion-calendario.service';
import { ApiDataResponse } from '../../../core/api/models/api-data-response.model';
import { SesionCalendario } from '../../../core/models/sesion-calendario.model';
import { TeacherGruposResumenService } from '../../../core/services/teacher-grupos-resumen.service';
import { User, UserRole } from '../../../core/models/user.model';
import { Course } from '../../../core/models/course.model';
import { DecanoItem, CoordinadorItem, DocenteItem, PlanEstudioItem, MateriaEstudianteItem, HorarioDocenteItem, HorarioItem, } from '../../../core/models/role-management.model';
import { crearMateria } from '../../../core/testing/student-portal.fixtures';

describe('OverviewComponent', () => {
    let fixture: ComponentFixture<OverviewComponent>;
    let component: OverviewComponent;

    let currentUserSignal: ReturnType<typeof signal<User | null>>;
    let authServiceSpy: {
        currentUser: Mock;
    };
    let courseServiceSpy: MockedObject<CourseService>;
    let adminServiceSpy: MockedObject<AdminManagementService>;
    let deanIndicatorsSpy: MockedObject<DeanIndicatorsService>;
    let adminIndicatorsSpy: MockedObject<AdminIndicatorsService>;
    let coordinatorIndicatorsSpy: MockedObject<CoordinatorIndicatorsService>;
    let coordinadorSesionesSpy: MockedObject<CoordinadorSesionesService>;
    let coordinatorProgramSpy: MockedObject<CoordinatorProgramService>;
    let deanServiceSpy: MockedObject<DeanManagementService>;
    let coordinatorServiceSpy: MockedObject<CoordinatorManagementService>;
    let studentServiceSpy: MockedObject<StudentManagementService>;
    let claimServiceSpy: MockedObject<AttendanceClaimService>;
    let calendarioSpy: MockedObject<SesionCalendarioService>;
    let gruposResumenSpy: MockedObject<TeacherGruposResumenService>;

    const mockUserDocente: User = {
        id: 'user-doc-1',
        name: 'Docente Juan',
        email: 'docente@uco.edu.co',
        role: 'DOCENTE',
        institutionName: 'UCO',
        department: 'Ingeniería',
        status: 'active',
    };

    const mockCourses: Course[] = [
        {
            id: 'c1',
            code: 'ING-101',
            name: 'Estructuras de Datos',
            schedule: 'Lunes 08:00 - 10:00',
            room: 'Aula 201',
            enrolledStudentsCount: 25,
            section: 'Grupo 01',
            colorCategory: 'emerald',
        },
    ];

    const mockHorarioDocente: HorarioDocenteItem[] = [
        {
            id: 'h1',
            codigoMateria: 'ING-101',
            nombreMateria: 'Estructuras de Datos',
            seccion: 'G1',
            dia: 'Lunes',
            horaInicio: '08:00',
            horaFin: '10:00',
            totalEstudiantes: 25,
            colorCategory: 'emerald',
        },
    ];

    const paginaDecanos = (elementos: DecanoItem[]) => ({
        exitoso: true,
        elementos,
        numeroPagina: 1,
        tamanoPagina: 15,
        totalElementos: elementos.length,
        totalPaginas: 1,
    });
    const mockDecanos: DecanoItem[] = [
        {
            id: 'dec-1',
            numeroIdentificacion: '123',
            nombres: 'Decano 1',
            apellidos: 'Pérez',
            correo: 'decano@uco.edu.co',
            facultad: 'Facultad de Ingeniería',
            fechaAsignacion: '2025-01-01',
            estado: 'ACTIVO',
        },
    ];

    const mockCoordinadores: CoordinadorItem[] = [
        {
            id: 'coord-1',
            numeroIdentificacion: '456',
            nombres: 'Coord 1',
            apellidos: 'Gómez',
            correo: 'coord@uco.edu.co',
            programaAcademico: 'Sistemas',
            facultad: 'Ingeniería',
            estado: 'ACTIVO',
            totalDocentes: 10,
            totalGrupos: 15,
        },
    ];

    const mockDocentes: DocenteItem[] = [
        {
            id: 'doc-1',
            numeroIdentificacion: '789',
            nombres: 'Docente 1',
            apellidos: 'Rodríguez',
            correo: 'doc@uco.edu.co',
            especialidad: 'Software',
            departamento: 'Ingeniería',
            estado: 'ACTIVO',
            totalGruposAsignados: 3,
        },
    ];

    const mockPlanes: PlanEstudioItem[] = [
        {
            id: 'plan-1',
            codigo: 'P-SIS',
            nombre: 'Ingeniería de Sistemas',
            anioVigencia: 2024,
            programa: 'Ingeniería de Sistemas',
            facultad: 'Facultad de Ingeniería',
            totalCreditos: 160,
            totalSemestres: 10,
            totalAsignaturas: 50,
            estado: 'VIGENTE',
            descripcion: 'Plan de estudios vigente',
        },
    ];

    const mockMaterias: MateriaEstudianteItem[] = [
        crearMateria({
            id: 'e2f3a4b5-0000-0000-0000-0000000000a1',
            codigo: 'MAT-101',
            nombre: 'Cálculo I',
            grupo: '01',
            docente: 'Profesor X',
            horario: 'Martes 10:00 - 12:00',
            aula: 'Aula 102',
            creditos: 4,
            indicadores: { sesionesEjecutadas: 10, horasDictadas: 20, horasAsistidas: 18, horasFalta: 2, horasExcusa: 0, horasSinRegistro: 0, porcentajeInasistencia: 10, porcentajeAsistencia: 90, codigoPermanencia: 'REGULAR', umbralAdvertencia: 15, umbralPerdida: 20 },
            estado: 'Al día',
        }),
    ];

    const mockHorarioEstudiante: HorarioItem[] = [
        {
            id: 'he-1',
            codigoMateria: 'MAT-101',
            nombreMateria: 'Cálculo I',
            grupo: '01',
            dia: 'Martes',
            horaInicio: '10:00',
            horaFin: '12:00',
            aula: 'Aula 102',
            docente: 'Profesor X',
            colorCategory: 'blue',
        },
    ];

    beforeEach(async () => {
        currentUserSignal = signal<User | null>(mockUserDocente);
        authServiceSpy = {
            currentUser: vi.fn().mockName('currentUser').mockImplementation(() => currentUserSignal()),
        };

        courseServiceSpy = {
            getTeacherCoursesPage: vi.fn().mockName("CourseService.getTeacherCoursesPage")
        } as unknown as MockedObject<CourseService>;
        courseServiceSpy.getTeacherCoursesPage.mockReturnValue(of({ exitoso: true, elementos: mockCourses, numeroPagina: 1, tamanoPagina: 15, totalElementos: mockCourses.length, totalPaginas: 1 }));

        adminServiceSpy = {
            getDecanosPagina: vi.fn().mockName("AdminManagementService.getDecanosPagina")
        } as unknown as MockedObject<AdminManagementService>;
        adminServiceSpy.getDecanosPagina.mockReturnValue(of(paginaDecanos(mockDecanos)) as never);

        deanServiceSpy = {
            getCoordinadores: vi.fn().mockName("DeanManagementService.getCoordinadores")
        } as unknown as MockedObject<DeanManagementService>;
        // PAG-SERVIDOR lote 5: el servidor separa con `sinPrograma` la tabla de programas del aviso de coordinadores sin programa.
        deanServiceSpy.getCoordinadores.mockImplementation((filtro?: {
            pagina: number;
            tamano: number;
            sinPrograma?: boolean | null;
        }) => {
            const sinPrograma = filtro?.sinPrograma === true;
            const filas = mockCoordinadores.filter((c) => (c.programaAcademico === SIN_PROGRAMA_ASIGNADO) === sinPrograma);
            return of({
                exitoso: true, datos: filas, elementos: filas, numeroPagina: 1, tamanoPagina: filtro?.tamano ?? 100,
                totalElementos: filas.length, totalPaginas: 1,
            });
        });

        adminIndicatorsSpy = {
            consultarKpis: vi.fn().mockName("AdminIndicatorsService.consultarKpis")
        } as unknown as MockedObject<AdminIndicatorsService>;
        adminIndicatorsSpy.consultarKpis.mockReturnValue(of({ exitoso: true, datos: { totalProgramas: 4, porcentajeAsistencia: 96.54, facultadesActivas: 3, totalDecanos: 3, decanosActivos: 1 } as never }));

        deanIndicatorsSpy = {
            consultarKpis: vi.fn().mockName("DeanIndicatorsService.consultarKpis")
        } as unknown as MockedObject<DeanIndicatorsService>;
        deanIndicatorsSpy.consultarKpis.mockReturnValue(of({
            exitoso: true,
            datos: { porcentajeAsistencia: 82.86, gruposActivos: 5, nombrePeriodoAcademico: '2026-2', totalCoordinadores: 4, totalDocentes: 37 } as never,
        }));

        coordinatorIndicatorsSpy = {
            consultarKpis: vi.fn().mockName("CoordinatorIndicatorsService.consultarKpis")
        } as unknown as MockedObject<CoordinatorIndicatorsService>;
        coordinatorIndicatorsSpy.consultarKpis.mockReturnValue(of({
            exitoso: true,
            datos: { estudiantesRiesgo: 3, totalDocentes: 12, gruposActivos: 7, nombrePeriodoAcademico: '2026-2', estudiantesRegistrados: 5007 } as never,
        }));

        coordinadorSesionesSpy = {
            contarPendientes: vi.fn().mockName("CoordinadorSesionesService.contarPendientes")
        } as unknown as MockedObject<CoordinadorSesionesService>;
        coordinadorSesionesSpy.contarPendientes.mockReturnValue(of(4));
        coordinatorProgramSpy = {
            cargar: vi.fn().mockName("CoordinatorProgramService.cargar"),
            programaId: vi.fn().mockName("CoordinatorProgramService.programaId")
        } as never;
        coordinatorProgramSpy.cargar.mockReturnValue(of([]));
        coordinatorProgramSpy.programaId.mockReturnValue('prog-1');

        coordinatorServiceSpy = {
            getPlanesEstudio: vi.fn().mockName("CoordinatorManagementService.getPlanesEstudio"),
            getDocentes: vi.fn().mockName("CoordinatorManagementService.getDocentes")
        } as unknown as MockedObject<CoordinatorManagementService>;
        coordinatorServiceSpy.getPlanesEstudio.mockReturnValue(of({ exitoso: true, datos: mockPlanes }));
        coordinatorServiceSpy.getDocentes.mockReturnValue(of({ exitoso: true, datos: mockDocentes }));

        gruposResumenSpy = {
            consultar: vi.fn().mockName("TeacherGruposResumenService.consultar")
        } as unknown as MockedObject<TeacherGruposResumenService>;
        gruposResumenSpy.consultar.mockReturnValue(of({ exitoso: true, datos: { gruposHabilitados: 1, estudiantesActivos: 31, cupoTotal: 40, tasaOcupacion: 77.5 } }));

        studentServiceSpy = {
            getHorarios: vi.fn().mockName("StudentManagementService.getHorarios"),
            getMaterias: vi.fn().mockName("StudentManagementService.getMaterias"),
            getResumenMaterias: vi.fn().mockName("StudentManagementService.getResumenMaterias")
        } as unknown as MockedObject<StudentManagementService>;
        studentServiceSpy.getHorarios.mockReturnValue(of({ exitoso: true, datos: mockHorarioEstudiante }));
        studentServiceSpy.getMaterias.mockReturnValue(of({ exitoso: true, datos: mockMaterias }));
        studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: true, datos: { totalMaterias: 1, materiasEnRiesgo: 0, totalHorasFalta: 2, totalCreditos: 3 } }));

        claimServiceSpy = {
            getHorarioDocente: vi.fn().mockName("AttendanceClaimService.getHorarioDocente"),
            getReclamosDocente: vi.fn().mockName("AttendanceClaimService.getReclamosDocente")
        } as unknown as MockedObject<AttendanceClaimService>;
        claimServiceSpy.getHorarioDocente.mockReturnValue(of({ exitoso: true, datos: mockHorarioDocente }));
        claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [{ id: 'r1', estadoSolicitud: 'PENDIENTE' } as never], total: 7 }));

        calendarioSpy = {
            consultar: vi.fn().mockName("SesionCalendarioService.consultar")
        } as unknown as MockedObject<SesionCalendarioService>;
        calendarioSpy.consultar.mockReturnValue(of({ exitoso: true, datos: [] } as unknown as ApiDataResponse<SesionCalendario[]>));

        await TestBed.configureTestingModule({
            imports: [OverviewComponent],
            providers: [
                provideRouter([]),
                { provide: AuthService, useValue: authServiceSpy },
                { provide: CourseService, useValue: courseServiceSpy },
                { provide: AdminManagementService, useValue: adminServiceSpy },
                { provide: DeanManagementService, useValue: deanServiceSpy },
                { provide: DeanIndicatorsService, useValue: deanIndicatorsSpy },
                { provide: AdminIndicatorsService, useValue: adminIndicatorsSpy },
                { provide: CoordinatorManagementService, useValue: coordinatorServiceSpy },
                { provide: CoordinatorIndicatorsService, useValue: coordinatorIndicatorsSpy },
                { provide: CoordinadorSesionesService, useValue: coordinadorSesionesSpy },
                { provide: CoordinatorProgramService, useValue: coordinatorProgramSpy },
                { provide: StudentManagementService, useValue: studentServiceSpy },
                { provide: AttendanceClaimService, useValue: claimServiceSpy },
                { provide: SesionCalendarioService, useValue: calendarioSpy },
                { provide: TeacherGruposResumenService, useValue: gruposResumenSpy },
            ],
        }).compileComponents();
    });

    async function createComponentWithRole(role: UserRole): Promise<void> {
        currentUserSignal.set({
            ...mockUserDocente,
            role,
        });
        fixture = TestBed.createComponent(OverviewComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        const deferBlocks = await fixture.getDeferBlocks();
        await Promise.all(deferBlocks.map((block) => block.render(DeferBlockState.Complete)));
        fixture.detectChanges();
    }

    it('debe inicializarse correctamente para rol DOCENTE', async () => {
        await createComponentWithRole('DOCENTE');
        expect(component).toBeTruthy();
        expect(claimServiceSpy.getHorarioDocente).toHaveBeenCalled();
        // PAG-SERVIDOR lote 1: la tabla del inicio pide la página 1 de 15 al servidor.
        // N-04: "Asignaturas a cargo" cuenta solo el periodo vigente (lo filtra el servidor)
        expect(courseServiceSpy.getTeacherCoursesPage).toHaveBeenCalledWith({ soloPeriodoVigente: true, pagina: 1, tamano: 15 });
        expect(vi.mocked(claimServiceSpy.getReclamosDocente).mock.lastCall as unknown[]).toEqual([{ estado: 'P', pagina: 1, tamano: 1 }]);
        expect(component.pendingClaimsCount()).toBe(7);
        // CIERRE-W3I: el total sale del servidor (31), no de sumar enrolledStudentsCount de los cursos cargados (25).
        expect(gruposResumenSpy.consultar).toHaveBeenCalled();
        expect(component.totalStudentsCount()).toBe(31);
        expect(component.isLoading()).toBe(false);
    });

    it('DOCENTE: si el resumen de grupos falla no se inventa un total (null, la tarjeta muestra el guion)', async () => {
        gruposResumenSpy.consultar.mockReturnValue(throwError(() => ({ status: 403 })));
        await createComponentWithRole('DOCENTE');
        expect(component.totalStudentsCount()).toBeNull();
        expect(component.cursosDocente.filas()).toHaveLength(1);
    });

    it('DOCENTE: una respuesta sin datos deja el total en blanco', async () => {
        gruposResumenSpy.consultar.mockReturnValue(of<never>({ exitoso: true, datos: null } as never));
        await createComponentWithRole('DOCENTE');
        expect(component.totalStudentsCount()).toBeNull();
    });

    it('usa el total del servidor y no la longitud de la primera página para el contador de pendientes', async () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [], total: 42 }));
        await createComponentWithRole('DOCENTE');
        expect(component.pendingClaimsCount()).toBe(42);
    });

    it('cae a la longitud de datos si el servidor no informa total', async () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [{ id: 'r1' } as never] }));
        await createComponentWithRole('DOCENTE');
        expect(component.pendingClaimsCount()).toBe(1);
    });

    it('deja el contador vacío (null) cuando la consulta de reclamos falla', async () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(throwError(() => ({ status: 501 })));
        await createComponentWithRole('DOCENTE');
        expect(component.pendingClaimsCount()).toBeNull();
        expect(component.isLoading()).toBe(false);
    });

    it('H-76 DOCENTE: mientras reclamos y horario no responden no hay 0 ni "sin clases" provisionales', async () => {
        claimServiceSpy.getReclamosDocente.mockReturnValue(new Subject<never>());
        const horario = new Subject<{
            exitoso: boolean;
            datos: typeof mockHorarioDocente;
        }>();
        claimServiceSpy.getHorarioDocente.mockReturnValue(horario as never);
        await createComponentWithRole('DOCENTE');
        expect(component.pendingClaimsCount()).toBeNull();
        expect(component.proximaClaseCargando()).toBe(true);
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Bandeja al día');
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Sin clases próximas');

        horario.next({ exitoso: true, datos: mockHorarioDocente });
        expect(component.proximaClaseCargando()).toBe(false);
    });

    it('H-76 DOCENTE: si el horario falla, "Próxima clase" deja de decir "Cargando…"', async () => {
        claimServiceSpy.getHorarioDocente.mockReturnValue(throwError(() => ({ status: 500 })));
        await createComponentWithRole('DOCENTE');
        expect(component.proximaClaseCargando()).toBe(false);
    });

    it('H-76 ESTUDIANTE: "Próxima clase" carga hasta que responde el horario (éxito o error)', async () => {
        const horario = new Subject<{
            exitoso: boolean;
            datos: typeof mockHorarioEstudiante;
        }>();
        studentServiceSpy.getHorarios.mockReturnValue(horario as never);
        await createComponentWithRole('ESTUDIANTE');
        expect(component.proximaClaseCargando()).toBe(true);
        horario.error({ status: 500 });
        expect(component.proximaClaseCargando()).toBe(false);
    });

    it('debe manejar error al cargar cursos del docente', async () => {
        courseServiceSpy.getTeacherCoursesPage.mockReturnValue(throwError(() => new Error('Error')));
        await createComponentWithRole('DOCENTE');
        expect(component.isLoading()).toBe(false);
        expect(component.cursosDocente.filas()).toEqual([]);
        expect(component.cursosDocente.error()).not.toBeNull();
    });

    const texto = (testid: string): string => ((fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${testid}"]`)?.textContent ?? '').trim();

    it('debe inicializarse correctamente para rol ADMINISTRADOR', async () => {
        await createComponentWithRole('ADMINISTRADOR');
        expect(adminServiceSpy.getDecanosPagina).toHaveBeenCalledWith({ pagina: 1, tamano: 15 });
        expect(component.listadoDecanos.filas()).toHaveLength(1);
        expect(component.adminEstado()).toBe('listo');
        expect(component.isLoading()).toBe(false);
    });

    it('ADMIN: la fila del decano muestra la fecha de asignación solo cuando la hay', async () => {
        await createComponentWithRole('ADMINISTRADOR');
        fixture.detectChanges();
        expect(texto('decano-asignado')).toBe('2025-01-01');

        adminServiceSpy.getDecanosPagina.mockReturnValue(of(paginaDecanos([{ ...component.listadoDecanos.filas()[0], fechaAsignacion: '' }])) as never);
        await createComponentWithRole('ADMINISTRADOR');
        fixture.detectChanges();
        expect(texto('decano-asignado')).toBe('—');
    });

    it('ADMIN: el directorio de facultades y decanaturas es una tabla con una fila por decano', async () => {
        await createComponentWithRole('ADMINISTRADOR');
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const filas = el.querySelectorAll('app-tabla-datos tbody tr[data-testid="decano-fila"]');
        expect(filas).toHaveLength(1);
        expect(el.querySelector('app-overview-admin app-card')).toBeNull();
        // Intencional: «Gestionar Decano» ya no abre la lista completa, sino la lista filtrada por la facultad de la fila.
        const enlace = filas[0].querySelector('a[href^="/app/admin/decanos"]');
        expect(enlace?.textContent).toContain('Gestionar Decano');
        expect(enlace?.getAttribute('href')).toBe('/app/admin/decanos?busqueda=Facultad%20de%20Ingenier%C3%ADa');
    });

    it('ADMIN: las facultades activas y los decanos salen del servidor, no del conjunto de decanos listados', async () => {
        // El directorio trae un solo decano; la institucion tiene 3 facultades activas (una sin decano en la lista) y 3 decanos.
        await createComponentWithRole('ADMINISTRADOR');
        expect(adminIndicatorsSpy.consultarKpis).toHaveBeenCalled();
        expect(component.listadoDecanos.filas()).toHaveLength(1);
        expect(texto('facultades-activas')).toBe('3');
        expect(texto('decanos-activos')).toBe('1');
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('de 3 registrados');
        expect(texto('programas')).toBe('4');
        expect(texto('asistencia-campus')).toBe('96.54%');
    });

    it('ADMIN: mientras los indicadores no llegan no se pinta un cero', async () => {
        adminIndicatorsSpy.consultarKpis.mockReturnValue(new Observable(() => undefined));
        await createComponentWithRole('ADMINISTRADOR');
        expect(component.adminEstado()).toBe('cargando');
        expect(texto('facultades-activas')).toBe('Cargando…');
        expect(texto('programas')).toBe('Cargando…');
    });

    it('F3-ADM-02: sin porcentajeAsistencia la tarjeta de campus muestra Sin datos, no 100%', async () => {
        adminIndicatorsSpy.consultarKpis.mockReturnValue(of({ exitoso: true, datos: { totalProgramas: 4, porcentajeAsistencia: null } as never }));
        await createComponentWithRole('ADMINISTRADOR');
        expect(texto('asistencia-campus')).toBe('Sin datos');
    });

    it('ADMIN: sin total (null) la tarjeta de programas muestra Sin datos, no 0 ni 1', async () => {
        adminIndicatorsSpy.consultarKpis.mockReturnValue(of({ exitoso: true, datos: { totalProgramas: null } as never }));
        await createComponentWithRole('ADMINISTRADOR');
        expect(texto('programas')).toBe('Sin datos');
    });

    it('ADMIN: si la consulta de indicadores falla las tarjetas quedan en Sin datos y los decanos cargan', async () => {
        adminIndicatorsSpy.consultarKpis.mockReturnValue(throwError(() => ({ status: 403 })));
        await createComponentWithRole('ADMINISTRADOR');
        expect(component.adminEstado()).toBe('error');
        expect(component.adminKpis()).toBeNull();
        expect(texto('facultades-activas')).toBe('Sin datos');
        expect(component.listadoDecanos.filas()).toHaveLength(1);
        expect(component.isLoading()).toBe(false);
    });

    it('ADMIN: una respuesta sin datos se trata como fallo', async () => {
        adminIndicatorsSpy.consultarKpis.mockReturnValue(of<never>({ exitoso: true, datos: null } as never));
        await createComponentWithRole('ADMINISTRADOR');
        expect(component.adminEstado()).toBe('error');
    });

    it('F3-COO-01: la tarjeta fija de 92% se reemplaza por estudiantes en riesgo de /coordinador/indicadores y el rotulo dice Registrados', async () => {
        await createComponentWithRole('COORDINADOR');
        const el = fixture.nativeElement as HTMLElement;
        expect(texto('estudiantes-riesgo')).toBe('3');
        expect(el.textContent).toContain('Estudiantes Registrados');
        expect(el.textContent).not.toContain('Estudiantes Matriculados');
        expect(el.textContent).not.toContain('92%');
    });

    it('debe manejar error al cargar decanos para rol ADMINISTRADOR', async () => {
        adminServiceSpy.getDecanosPagina.mockReturnValue(throwError(() => new Error('Error')));
        await createComponentWithRole('ADMINISTRADOR');
        expect(component.isLoading()).toBe(false);
    });

    it('debe inicializarse correctamente para rol DECANO', async () => {
        await createComponentWithRole('DECANO');
        expect(deanServiceSpy.getCoordinadores).toHaveBeenCalledWith({ pagina: 1, tamano: 15, sinPrograma: false });
        expect(deanServiceSpy.getCoordinadores).toHaveBeenCalledWith({ pagina: 1, tamano: 100, sinPrograma: true });
        expect(component.listadoCoordinadores.filas()).toHaveLength(1);
        const filas = (fixture.nativeElement as HTMLElement).querySelectorAll('app-tabla-datos tbody tr[data-testid="programa-coordinador-fila"]');
        expect(filas).toHaveLength(1);
        expect(filas[0].textContent).toContain('Sistemas');
        expect((fixture.nativeElement as HTMLElement).querySelector('app-overview-dean app-card')).toBeNull();
        expect(component.deanEstado()).toBe('listo');
        expect(component.isLoading()).toBe(false);
        const el = fixture.nativeElement as HTMLElement;
        expect(el.textContent).not.toContain('Semestre 2026-II');
    });

    it('DECANO: coordinadores, docentes, grupos y periodo son los del servidor, no los de la lista de coordinadores', async () => {
        // La lista trae un coordinador con 10 docentes; el servidor cuenta 4 coordinadores y 37 docentes sin repetir (DASH-13).
        await createComponentWithRole('DECANO');
        expect(texto('coordinadores')).toBe('4');
        expect(texto('docentes')).toBe('37');
        expect(texto('grupos')).toBe('5');
        expect(texto('periodo')).toBe('2026-2');
    });

    it('F-DEC-01: mientras llegan los indicadores no se afirma "Sin período vigente"', async () => {
        deanIndicatorsSpy.consultarKpis.mockReturnValue(new Observable(() => undefined));
        await createComponentWithRole('DECANO');
        expect(component.deanEstado()).toBe('cargando');
        expect(texto('grupos')).toBe('Cargando…');
        expect(texto('periodo')).toBe('Cargando…');
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Sin período vigente');
    });

    it('F-DEC-01: "Sin período vigente" solo si el servidor respondió sin período', async () => {
        deanIndicatorsSpy.consultarKpis.mockReturnValue(of({ exitoso: true, datos: { gruposActivos: 0, nombrePeriodoAcademico: null, totalCoordinadores: 1, totalDocentes: 0, porcentajeAsistencia: null } as never }));
        await createComponentWithRole('DECANO');
        expect(texto('periodo')).toBe('Sin período vigente');
        expect(texto('grupos')).toBe('0');
    });

    it('DECANO: la tarjeta de asistencia refleja el porcentaje que entrega el backend y no un valor fijo', async () => {
        await createComponentWithRole('DECANO');
        expect(deanIndicatorsSpy.consultarKpis).toHaveBeenCalled();
        expect(texto('asistencia')).toBe('82.86%');
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('94%');
    });

    it('DECANO: sin porcentaje (null) la tarjeta muestra Sin datos, no 0%', async () => {
        deanIndicatorsSpy.consultarKpis.mockReturnValue(of({ exitoso: true, datos: { porcentajeAsistencia: null } as never }));
        await createComponentWithRole('DECANO');
        expect(texto('asistencia')).toBe('Sin datos');
    });

    it('DECANO: si la consulta de indicadores falla las tarjetas quedan en Sin datos y el resto de la vista carga', async () => {
        deanIndicatorsSpy.consultarKpis.mockReturnValue(throwError(() => ({ status: 403 })));
        await createComponentWithRole('DECANO');
        expect(component.deanEstado()).toBe('error');
        expect(component.deanKpis()).toBeNull();
        expect(component.listadoCoordinadores.filas()).toHaveLength(1);
        expect(component.isLoading()).toBe(false);
        expect(texto('grupos')).toBe('Sin datos');
        expect(texto('periodo')).toBe('Sin datos');
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Sin período vigente');
    });

    it('DECANO: una respuesta sin datos se trata como fallo', async () => {
        deanIndicatorsSpy.consultarKpis.mockReturnValue(of<never>({ exitoso: true, datos: null } as never));
        await createComponentWithRole('DECANO');
        expect(component.deanEstado()).toBe('error');
    });

    it('debe manejar error al cargar coordinadores para rol DECANO', async () => {
        deanServiceSpy.getCoordinadores.mockReturnValue(throwError(() => new Error('Error')));
        await createComponentWithRole('DECANO');
        expect(component.isLoading()).toBe(false);
        expect(component.listadoCoordinadores.filas()).toEqual([]);
        expect(component.totalSinPrograma()).toBe(0);
    });

    it('PAG-SERVIDOR lote 5: el decano cambia de página de programas en el servidor', async () => {
        await createComponentWithRole('DECANO');
        deanServiceSpy.getCoordinadores.mockClear();
        component.listadoCoordinadores.irAPagina(2);
        expect(deanServiceSpy.getCoordinadores).toHaveBeenCalledTimes(1);
        expect(deanServiceSpy.getCoordinadores).toHaveBeenCalledWith({ pagina: 2, tamano: 15, sinPrograma: false });
    });

    describe('eventos de paginación de los paneles por rol y reloj de la próxima clase', () => {
        it('ADMINISTRADOR: la página y el tamaño que emite el panel se piden al servidor', async () => {
            await createComponentWithRole('ADMINISTRADOR');
            const panel = fixture.debugElement.query(By.directive(OverviewAdminComponent));
            adminServiceSpy.getDecanosPagina.mockClear();
            panel.triggerEventHandler('paginaChange', 2);
            expect(adminServiceSpy.getDecanosPagina).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
            panel.triggerEventHandler('tamanoPaginaChange', 30);
            expect(adminServiceSpy.getDecanosPagina).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 1, tamano: 30 }));
        });

        it('DECANO: la página y el tamaño que emite el panel se piden al servidor', async () => {
            await createComponentWithRole('DECANO');
            const panel = fixture.debugElement.query(By.directive(OverviewDeanComponent));
            deanServiceSpy.getCoordinadores.mockClear();
            panel.triggerEventHandler('paginaChange', 3);
            expect(deanServiceSpy.getCoordinadores).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 3, sinPrograma: false }));
            panel.triggerEventHandler('tamanoPaginaChange', 30);
            expect(deanServiceSpy.getCoordinadores).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 1, tamano: 30 }));
        });

        it('DOCENTE: la página y el tamaño de la tabla de grupos se piden al servidor', async () => {
            await createComponentWithRole('DOCENTE');
            const panel = fixture.debugElement.query(By.directive(OverviewTeacherComponent));
            courseServiceSpy.getTeacherCoursesPage.mockClear();
            panel.triggerEventHandler('paginaChange', 2);
            expect(courseServiceSpy.getTeacherCoursesPage).toHaveBeenLastCalledWith({ soloPeriodoVigente: true, pagina: 2, tamano: 15 });
            panel.triggerEventHandler('tamanoPaginaChange', 30);
            expect(courseServiceSpy.getTeacherCoursesPage).toHaveBeenLastCalledWith({ soloPeriodoVigente: true, pagina: 1, tamano: 30 });
        });

        it('DOCENTE: cada minuto recalcula la próxima clase con el horario ya cargado', async () => {
            vi.useFakeTimers();
            try {
                await createComponentWithRole('DOCENTE');
                const antes = component.proximaClase();
                await vi.advanceTimersByTimeAsync(60000);
                fixture.detectChanges();
                expect(component.proximaClase()?.idGrupo ?? null).toBe(antes?.idGrupo ?? null);
                expect(claimServiceSpy.getHorarioDocente).toHaveBeenCalledTimes(1);
            } finally {
                vi.useRealTimers();
            }
        });
    });

    describe('HU178: decano sin facultad y coordinador sin programa', () => {
        async function crear(role: 'DECANO' | 'COORDINADOR', vinculos: User['vinculos']): Promise<HTMLElement> {
            currentUserSignal.set({ ...mockUserDocente, role, department: 'Sin entidad', vinculos });
            fixture = TestBed.createComponent(OverviewComponent);
            component = fixture.componentInstance;
            fixture.detectChanges();
            const deferBlocks = await fixture.getDeferBlocks();
            await Promise.all(deferBlocks.map((block) => block.render(DeferBlockState.Complete)));
            fixture.detectChanges();
            return fixture.nativeElement as HTMLElement;
        }

        it('al decano sin facultad le muestra el aviso y no consulta datos de facultad que responderían 403', async () => {
            const el = await crear('DECANO', []);

            expect(el.querySelector('[data-testid="decano-sin-facultad"]')).not.toBeNull();
            expect(el.querySelector('app-overview-dean')).toBeNull();
            expect(deanIndicatorsSpy.consultarKpis).not.toHaveBeenCalled();
            expect(deanServiceSpy.getCoordinadores).not.toHaveBeenCalled();
            expect(component.isLoading()).toBe(false);
        });

        describe('encabezado (ajuste de la prueba en pantalla del 2026-11-19)', () => {
            const hero = (el: HTMLElement) => el.querySelector('app-overview-hero') as HTMLElement;

            it('sin facultad, el encabezado del decano no ofrece «Gestionar Coordinadores» ni promete gestionar la facultad', async () => {
                const el = await crear('DECANO', []);
                const h = hero(el);

                expect(h.querySelector('[data-testid="hero-accion-decano-coordinadores"]')).toBeNull();
                expect(h.querySelector('a[href="/app/decano/mi-facultad/coordinadores"]')).toBeNull();
                expect(h.textContent).not.toContain('Gestionar Coordinadores');
                expect(h.textContent).toContain('Decanatura — Sin entidad.');
                expect(h.textContent).not.toContain('Gestiona los programas académicos');
                expect(el.querySelector('[data-testid="decano-sin-facultad"]')).not.toBeNull();
            });

            it('con facultad, el encabezado del decano conserva «Gestionar Coordinadores» y la frase completa', async () => {
                const el = await crear('DECANO', [{ rol: 'DECANO', nombreEntidad: 'Facultad de Ciencias' }]);
                const enlace = hero(el).querySelector('[data-testid="hero-accion-decano-coordinadores"]');

                expect(enlace?.getAttribute('href')).toBe('/app/decano/mi-facultad/coordinadores');
                expect(hero(el).textContent).toContain('Gestiona los programas académicos');
            });

            it('sin programa, el encabezado del coordinador no ofrece «Gestionar Docentes» ni «Planes de Estudio y Malla»', async () => {
                const el = await crear('COORDINADOR', []);
                const h = hero(el);

                expect(h.querySelector('[data-testid="hero-accion-coordinador-docentes"]')).toBeNull();
                expect(h.querySelector('[data-testid="hero-accion-coordinador-planes"]')).toBeNull();
                expect(h.textContent).not.toContain('Gestionar Docentes');
                expect(h.textContent).not.toContain('Planes de Estudio y Malla');
                expect(h.textContent).toContain('Coordinación Académica — Sin entidad.');
                expect(h.textContent).not.toContain('Administra la planta docente');
                expect(el.querySelector('[data-testid="coordinador-sin-programa"]')).not.toBeNull();
            });

            it('con programa, el encabezado del coordinador conserva sus dos acciones y la frase completa', async () => {
                const el = await crear('COORDINADOR', [{ rol: 'COORDINADOR', nombreEntidad: 'Derecho' }]);
                const h = hero(el);

                expect(h.querySelector('[data-testid="hero-accion-coordinador-docentes"]')?.getAttribute('href')).toBe('/app/coordinador/programa/docentes');
                expect(h.querySelector('[data-testid="hero-accion-coordinador-planes"]')?.getAttribute('href')).toBe('/app/coordinador/planes-estudio');
                expect(h.textContent).toContain('Administra la planta docente');
            });

            it('si el perfil aún no informa vínculos no se presume la falta: el encabezado conserva las acciones', async () => {
                const el = await crear('COORDINADOR', undefined);

                expect(component.heroSinEntidad()).toBe(false);
                expect(hero(el).querySelector('[data-testid="hero-accion-coordinador-docentes"]')).not.toBeNull();
            });

            it('cuenta la entidad del rol activo: un vínculo de coordinador no cubre la facultad del decano', async () => {
                const el = await crear('DECANO', [{ rol: 'COORDINADOR', nombreEntidad: 'Derecho' }]);

                expect(component.heroSinEntidad()).toBe(true);
                expect(hero(el).querySelector('[data-testid="hero-accion-decano-coordinadores"]')).toBeNull();
            });
        });

        it('con su facultad en el perfil carga el panel del decano como siempre', async () => {
            const el = await crear('DECANO', [{ rol: 'DECANO', nombreEntidad: 'Facultad de Ciencias' }]);

            expect(el.querySelector('[data-testid="decano-sin-facultad"]')).toBeNull();
            expect(el.querySelector('app-overview-dean')).not.toBeNull();
            expect(deanServiceSpy.getCoordinadores).toHaveBeenCalled();
        });

        it('al coordinador sin programa le muestra el aviso y no consulta datos de programa que responderían 403', async () => {
            const el = await crear('COORDINADOR', []);

            expect(el.querySelector('[data-testid="coordinador-sin-programa"]')).not.toBeNull();
            expect(el.querySelector('app-overview-coordinator')).toBeNull();
            expect(coordinatorServiceSpy.getPlanesEstudio).not.toHaveBeenCalled();
            expect(coordinatorServiceSpy.getDocentes).not.toHaveBeenCalled();
            expect(coordinatorIndicatorsSpy.consultarKpis).not.toHaveBeenCalled();
            expect(coordinatorProgramSpy.cargar).not.toHaveBeenCalled();
            expect(component.isLoading()).toBe(false);
        });

        it('con su programa en el perfil carga el panel del coordinador como siempre', async () => {
            const el = await crear('COORDINADOR', [{ rol: 'COORDINADOR', nombreEntidad: 'Derecho' }]);

            expect(el.querySelector('[data-testid="coordinador-sin-programa"]')).toBeNull();
            expect(el.querySelector('app-overview-coordinator')).not.toBeNull();
            expect(coordinatorServiceSpy.getDocentes).toHaveBeenCalled();
        });
    });

    it('debe inicializarse correctamente para rol COORDINADOR', async () => {
        await createComponentWithRole('COORDINADOR');
        expect(coordinatorServiceSpy.getPlanesEstudio).toHaveBeenCalled();
        expect(coordinatorServiceSpy.getDocentes).toHaveBeenCalled();
        expect(component.planesEstudio()).toHaveLength(1);
        expect(component.docentes()).toHaveLength(1);
        expect(component.coordEstado()).toBe('listo');
        expect(component.isLoading()).toBe(false);
    });

    it('F-COORD-01: los estudiantes registrados salen del servidor y no se descarga el directorio completo', async () => {
        // El directorio de la primera pagina trae 1 docente; el padron real del programa es 5007.
        await createComponentWithRole('COORDINADOR');
        // DEUDA-001 P4a TD-114: getEstudiantesDirectorio ya no existe (lo exige deuda-001-p4a-servicios-limpieza.spec.ts).
        expect(texto('estudiantes')).toBe('5007');
        expect(texto('docentes')).toBe('12');
        expect(texto('grupos')).toBe('7');
        expect(texto('periodo')).toBe('2026-2');
    });

    it('F-COORD-01: los indicadores se piden con el programa ya resuelto (antes de consultar, cargar el programa)', async () => {
        const orden: string[] = [];
        coordinatorProgramSpy.cargar.mockImplementation(() => {
            orden.push('programa');
            return of([]);
        });
        coordinatorIndicatorsSpy.consultarKpis.mockImplementation(() => {
            orden.push('indicadores');
            return of({ exitoso: true, datos: { estudiantesRegistrados: 5007 } as never });
        });
        await createComponentWithRole('COORDINADOR');
        expect(orden).toEqual(['programa', 'indicadores']);
    });

    it('F-COORD-01: mientras llegan los indicadores el padron no se muestra como 0', async () => {
        coordinatorIndicatorsSpy.consultarKpis.mockReturnValue(new Observable(() => undefined));
        await createComponentWithRole('COORDINADOR');
        expect(component.coordEstado()).toBe('cargando');
        expect(texto('estudiantes')).toBe('Cargando…');
    });

    it('F-COORD-01: si los indicadores fallan se muestra Sin datos y no 0', async () => {
        coordinatorIndicatorsSpy.consultarKpis.mockReturnValue(throwError(() => ({ status: 400 })));
        await createComponentWithRole('COORDINADOR');
        expect(component.coordEstado()).toBe('error');
        expect(texto('estudiantes')).toBe('Sin datos');
        expect(texto('estudiantes-riesgo')).toBe('Sin datos');
    });

    it('COORDINADOR: si no se pueden resolver los programas no se consultan indicadores y se muestra Sin datos', async () => {
        coordinatorProgramSpy.cargar.mockReturnValue(throwError(() => ({ status: 403 })));
        await createComponentWithRole('COORDINADOR');
        expect(coordinatorIndicatorsSpy.consultarKpis).not.toHaveBeenCalled();
        expect(coordinadorSesionesSpy.contarPendientes).not.toHaveBeenCalled();
        expect(component.coordEstado()).toBe('error');
        expect(component.solicitudesSesionPendientes()).toBeNull();
    });

    it('COORDINADOR: una respuesta de indicadores sin datos se trata como fallo', async () => {
        coordinatorIndicatorsSpy.consultarKpis.mockReturnValue(of<never>({ exitoso: true, datos: null } as never));
        await createComponentWithRole('COORDINADOR');
        expect(component.coordEstado()).toBe('error');
    });

    it('DEC-065 (2): el coordinador ve las solicitudes de sesión pendientes de su programa con enlace a la bandeja de solicitudes', async () => {
        await createComponentWithRole('COORDINADOR');
        fixture.detectChanges();

        expect(coordinadorSesionesSpy.contarPendientes).toHaveBeenCalledWith('prog-1');
        expect(component.solicitudesSesionPendientes()).toBe(4);
        const tarjeta: HTMLAnchorElement | null = fixture.nativeElement.querySelector('[data-testid="solicitudes-sesion-pendientes"]');
        // Intencional: las solicitudes de sesión salieron de «Asistencia» (ATA D6); la tarjeta abre su bandeja propia.
        expect(tarjeta?.getAttribute('href')).toBe('/app/coordinador/solicitudes-sesion');
        expect(tarjeta?.textContent).toContain('Revisar solicitudes');
        expect(fixture.nativeElement.querySelector('[data-testid="solicitudes-sesion-valor"]').textContent.trim()).toBe('4');
    });

    it('DEC-065 (2): si el conteo falla la tarjeta muestra «Sin datos», no un cero', async () => {
        coordinadorSesionesSpy.contarPendientes.mockReturnValue(throwError(() => new Error('500')));
        await createComponentWithRole('COORDINADOR');
        fixture.detectChanges();

        expect(component.solicitudesSesionPendientes()).toBeNull();
        expect(fixture.nativeElement.querySelector('[data-testid="solicitudes-sesion-valor"]').textContent.trim()).toBe('Sin datos');
    });

    it('debe manejar error al cargar docentes para rol COORDINADOR', async () => {
        coordinatorServiceSpy.getDocentes.mockReturnValue(throwError(() => new Error('Error')));
        await createComponentWithRole('COORDINADOR');
        expect(component.isLoading()).toBe(false);
    });

    it('H-18 el tablero del estudiante solo lista las matrículas activas (las canceladas o retiradas no se operan)', async () => {
        studentServiceSpy.getMaterias.mockReturnValue(of({ exitoso: true, datos: [
                crearMateria({ nombre: 'Activa', esMatriculaActiva: true }),
                crearMateria({ nombre: 'Sin dato', idGrupo: 'g2', claveGrupo: 'g2' }),
                crearMateria({ nombre: 'Cancelada', idGrupo: 'g3', claveGrupo: 'g3', esMatriculaActiva: false }),
            ] }));
        await createComponentWithRole('ESTUDIANTE');
        expect(component.materias().map((m) => m.nombre)).toEqual(['Activa', 'Sin dato']);
    });

    it('debe inicializarse correctamente para rol ESTUDIANTE', async () => {
        await createComponentWithRole('ESTUDIANTE');
        expect(studentServiceSpy.getHorarios).toHaveBeenCalled();
        expect(studentServiceSpy.getMaterias).toHaveBeenCalled();
        expect(component.materias()).toHaveLength(1);
        expect(studentServiceSpy.getResumenMaterias).toHaveBeenCalledTimes(1);
        expect(component.studentResumen()).toEqual({ totalMaterias: 1, materiasEnRiesgo: 0, totalHorasFalta: 2, totalCreditos: 3 });
        expect(component.estadoMateriasEstudiante()).toBe('LISTO');
        expect(component.isLoading()).toBe(false);
    });

    describe('indicadores del estudiante desde el backend (CIERRE-W2B, F-EST-01)', () => {
        const q = (id: string): HTMLElement | null => fixture.nativeElement.querySelector(`[data-testid="${id}"]`);

        it('el tablero muestra las cifras del resumen del backend, sin contar ni sumar las materias del cliente', async () => {
            studentServiceSpy.getMaterias.mockReturnValue(of({ exitoso: true, datos: [crearMateria(), crearMateria({ idGrupo: 'otro', claveGrupo: 'otro' })] }));
            studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: true, datos: { totalMaterias: 7, materiasEnRiesgo: 3, totalHorasFalta: 12.5, totalCreditos: 20 } }));
            await createComponentWithRole('ESTUDIANTE');
            fixture.detectChanges();

            expect(q('resumen-total-materias')?.textContent?.trim()).toBe('7');
            expect(fixture.nativeElement.textContent).toContain('12 h 30 min');
            expect(q('riesgo-no-disponible')).toBeNull();
        });

        it('si el resumen falla, las tarjetas dicen "No disponible" y no muestran un 0 inventado', async () => {
            studentServiceSpy.getResumenMaterias.mockReturnValue(throwError(() => new Error('500')));
            await createComponentWithRole('ESTUDIANTE');
            fixture.detectChanges();

            expect(component.studentResumen()).toBeNull();
            expect(q('materias-no-disponible')).not.toBeNull();
            expect(q('riesgo-no-disponible')).not.toBeNull();
            expect(q('horas-falta-no-disponible')).not.toBeNull();
            expect(q('resumen-total-materias')).toBeNull();
        });

        it('sin umbrales configurados (riesgo nulo) el riesgo es "No disponible" aunque haya materias', async () => {
            studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: true, datos: { totalMaterias: 2, materiasEnRiesgo: null, totalHorasFalta: 1, totalCreditos: 6 } }));
            await createComponentWithRole('ESTUDIANTE');
            fixture.detectChanges();

            expect(q('riesgo-no-disponible')).not.toBeNull();
            expect(q('resumen-total-materias')?.textContent?.trim()).toBe('2');
        });

        it('mientras las materias no responden no se afirma "No tienes materias inscritas"', async () => {
            studentServiceSpy.getMaterias.mockReturnValue(new Subject<never>().asObservable());
            await createComponentWithRole('ESTUDIANTE');
            fixture.detectChanges();

            expect(component.estadoMateriasEstudiante()).toBe('CARGANDO');
            expect(q('materias-cargando')).not.toBeNull();
            expect(q('materias-vacio')).toBeNull();
            expect(q('resumen-total-materias')?.textContent?.trim()).toBe('1');
        });

        it('si las materias fallan se informa el error y no el estado vacio', async () => {
            studentServiceSpy.getMaterias.mockReturnValue(throwError(() => new Error('Error')));
            await createComponentWithRole('ESTUDIANTE');
            fixture.detectChanges();

            expect(component.estadoMateriasEstudiante()).toBe('ERROR');
            expect(component.isLoading()).toBe(false);
            expect(q('materias-error')).not.toBeNull();
            expect(q('materias-vacio')).toBeNull();
        });

        it('con la consulta resuelta y cero materias si se muestra el estado vacio', async () => {
            studentServiceSpy.getMaterias.mockReturnValue(of({ exitoso: true, datos: [] }));
            studentServiceSpy.getResumenMaterias.mockReturnValue(of({ exitoso: true, datos: { totalMaterias: 0, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 0 } }));
            await createComponentWithRole('ESTUDIANTE');
            fixture.detectChanges();

            expect(q('materias-vacio')).not.toBeNull();
            expect(q('resumen-total-materias')?.textContent?.trim()).toBe('0');
        });

        it('una respuesta con exitoso=false no se toma por lista vacia: queda en error', async () => {
            studentServiceSpy.getMaterias.mockReturnValue(of({ exitoso: false, datos: [] }));
            await createComponentWithRole('ESTUDIANTE');

            expect(component.estadoMateriasEstudiante()).toBe('ERROR');
        });
    });

    it('DOCENTE: sin horario no hay próxima clase (la página de grupos no se usa para calcularla)', async () => {
        await createComponentWithRole('DOCENTE');
        component.horariosDocente.set([]);
        component.recalcularProximaClase();
        expect(component.proximaClase()).toBeNull();
    });

    it('debe manejar fallback de cálculo de próxima clase con materias si no hay horariosEstudiante', async () => {
        await createComponentWithRole('ESTUDIANTE');
        component.horariosEstudiante.set([]);
        component.materias.set(mockMaterias);
        component.recalcularProximaClase();
        expect(component).toBeTruthy();
    });

    describe('accesos rápidos con destino preciso', () => {
        const href = (selector: string): string | null => (fixture.nativeElement as HTMLElement).querySelector(selector)?.getAttribute('href') ?? null;

        it('DOCENTE: «Tomar Asistencia Ahora» y la tarjeta de próxima clase abren el grupo de la próxima clase', async () => {
            claimServiceSpy.getHorarioDocente.mockReturnValue(of({ exitoso: true, datos: [{ ...mockHorarioDocente[0], idGrupo: 'grupo-proximo' }] }));
            await createComponentWithRole('DOCENTE');

            expect(component.proximaClase()?.idGrupo).toBe('grupo-proximo');
            const el = fixture.nativeElement as HTMLElement;
            const hero = el.querySelector('app-overview-hero a[href^="/app/asistencia"]');
            expect(hero?.textContent).toContain('Tomar Asistencia Ahora');
            expect(hero?.getAttribute('href')).toBe('/app/asistencia?courseId=grupo-proximo');
            const tarjeta = el.querySelector('app-overview-teacher a[href^="/app/asistencia?courseId=grupo-proximo"]');
            expect(tarjeta?.textContent).toContain('Tomar Asistencia');
        });

        const extraordinaria = (over: Partial<SesionCalendario> = {}): SesionCalendario => {
            const inicio = new Date(Date.now() + 30 * 60 * 1000);
            return {
                idSesion: 's-x', idGrupo: 'grupo-extra', codigoGrupo: 1, nombreGrupo: 'Grupo 01', idAsignatura: 'a-1', codigoAsignatura: 'EXT-1',
                nombreAsignatura: 'Sesión de repaso', nombreDocente: 'Ana Pérez', fechaHoraInicioUtc: inicio.toISOString(),
                fechaHoraFinUtc: new Date(inicio.getTime() + 60 * 60 * 1000).toISOString(), esExtraordinaria: true, estaCancelada: false,
                motivoCancelacion: null, esCancelacionAutomatica: false, nombreDiaFestivo: null, ...over,
            };
        };

        it('FE-5 DOCENTE: la próxima clase incluye la sesión extraordinaria aprobada de hoy', async () => {
            calendarioSpy.consultar.mockReturnValue(of({ exitoso: true, datos: [extraordinaria()] } as unknown as ApiDataResponse<SesionCalendario[]>));
            await createComponentWithRole('DOCENTE');

            expect(vi.mocked(calendarioSpy.consultar).mock.lastCall![0]).toBe('DOCENTE');
            expect(component.proximaClase()?.idGrupo).toBe('grupo-extra');
            expect(component.proximaClase()?.materia).toBe('Sesión de repaso');
        });

        it('FE-5 ESTUDIANTE: la extraordinaria de hoy gana al horario semanal; una cancelada o programada no cuenta', async () => {
            calendarioSpy.consultar.mockReturnValue(of({ exitoso: true, datos: [extraordinaria(), extraordinaria({ idGrupo: 'g-cancelada', estaCancelada: true }), extraordinaria({ idGrupo: 'g-normal', esExtraordinaria: false })] } as unknown as ApiDataResponse<SesionCalendario[]>));
            await createComponentWithRole('ESTUDIANTE');

            expect(vi.mocked(calendarioSpy.consultar).mock.lastCall![0]).toBe('ESTUDIANTE');
            expect(component.proximaClase()?.idGrupo).toBe('grupo-extra');
            expect(component.sesionesExtraordinarias().length).toBe(1);
        });

        it('FE-5: si el calendario falla se mantiene el horario semanal', async () => {
            calendarioSpy.consultar.mockReturnValue(throwError(() => ({ status: 500 })));
            await createComponentWithRole('DOCENTE');

            expect(component.sesionesExtraordinarias()).toEqual([]);
            expect(component.proximaClase()).not.toBeNull();
        });

        it('DOCENTE: sin horario con grupo no se inventa un grupo (el destino abre su vista general)', async () => {
            await createComponentWithRole('DOCENTE');

            expect(component.proximaClase()?.idGrupo).toBeUndefined();
            expect(href('app-overview-hero a[href^="/app/asistencia"]')).toBe('/app/asistencia');
        });

        it('DOCENTE: sin horario del servidor no hay próxima clase (la página de cursos no trae horarios)', async () => {
            claimServiceSpy.getHorarioDocente.mockReturnValue(of({ exitoso: true, datos: [] }));
            await createComponentWithRole('DOCENTE');

            expect(component.proximaClase()).toBeNull();
        });

        it('DOCENTE: «Revisar Reclamos» abre la bandeja filtrada por pendientes cuando hay pendientes', async () => {
            await createComponentWithRole('DOCENTE');

            expect(href('app-overview-hero a[href^="/app/docente/reclamos"]')).toBe('/app/docente/reclamos?estado=P');
            expect(href('app-overview-teacher a[href^="/app/docente/reclamos"]')).toBe('/app/docente/reclamos?estado=P');
        });

        it('DOCENTE: sin pendientes «Revisar Reclamos» abre la bandeja completa', async () => {
            claimServiceSpy.getReclamosDocente.mockReturnValue(of({ exitoso: true, datos: [], total: 0 }));
            await createComponentWithRole('DOCENTE');

            expect(href('app-overview-hero a[href^="/app/docente/reclamos"]')).toBe('/app/docente/reclamos');
        });

        it('ESTUDIANTE: «Ver Desglose de Sesiones y Reclamar» abre la materia y el grupo de la tarjeta', async () => {
            await createComponentWithRole('ESTUDIANTE');

            const materia = mockMaterias[0];
            const enlace = (fixture.nativeElement as HTMLElement).querySelector('app-overview-student tbody a[href^="/app/estudiante/materias"]');
            expect(enlace?.textContent).toContain('Ver Desglose de Sesiones y Reclamar');
            expect(enlace?.getAttribute('href')).toBe(`/app/estudiante/materias?materia=${materia.id}&grupo=${materia.idGrupo}`);
        });

        it('COORDINADOR: «Explorar Plan de Estudio» abre la malla del plan y «Ver Perfil y Carga» filtra por el documento del docente', async () => {
            await createComponentWithRole('COORDINADOR');

            expect(href('tr[data-testid="overview-plan-fila"] a')).toBe('/app/coordinador/planes-estudio/plan-1/malla');
            const perfil = (fixture.nativeElement as HTMLElement).querySelector('app-overview-coordinator a[href^="/app/coordinador/programa/docentes?"]');
            expect(perfil?.getAttribute('href')).toBe('/app/coordinador/programa/docentes?busqueda=789');
        });

        it('COORDINADOR (H-75): la columna de créditos del dashboard aclara que es el total del plan', async () => {
            await createComponentWithRole('COORDINADOR');

            const encabezados = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('app-overview-coordinator th')).map((th) => th.textContent?.trim());
            expect(encabezados).toContain('Créditos totales');
        });

        it('DECANO: «Administrar Coordinación» filtra la lista por el correo del coordinador de la fila', async () => {
            await createComponentWithRole('DECANO');

            expect(href('tr[data-testid="programa-coordinador-fila"] a')).toBe('/app/decano/mi-facultad/coordinadores?busqueda=coord@uco.edu.co');
        });
    });
});
