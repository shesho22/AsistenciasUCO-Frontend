import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, } from '@angular/common/http/testing';
import { CourseService } from './course.service';
import { environment } from '../../../environments/environment';
import { Course } from '../models/course.model';
import { grupoFacultadApi, paginaApi, porUrl } from '../testing/pagina-api';
import { AsignaturaDocenteApiDto } from '../api/models/asignatura-docente-api-dto.model';
import { MOCK_COURSES } from '../mocks/course.mock';

const GRUPO_ARQ = 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d';
const ASIG_ARQ = 'e2f3a4b5-0000-0000-0000-000000000001';

function asignacion(overrides: Partial<AsignaturaDocenteApiDto> = {}): AsignaturaDocenteApiDto {
    return {
        idAsignatura: ASIG_ARQ,
        nombreAsignatura: 'Arquitectura de Software',
        idGrupo: GRUPO_ARQ,
        nombreGrupo: 'Grupo 001 - Arq Software',
        idPrograma: 'p1',
        nombrePrograma: 'Ingeniería de Sistemas',
        ...overrides,
    };
}

function horario(overrides: Record<string, unknown> = {}) {
    return {
        id: 'h1',
        idDocente: 'd1',
        idGrupo: GRUPO_ARQ,
        codigoMateria: 'ARQ-402',
        nombreMateria: 'Arquitectura de Software',
        seccion: 'Grupo 001',
        dia: 'Lunes',
        horaInicio: '08:00:00',
        horaFin: '10:00:00',
        totalEstudiantes: 25,
        ...overrides,
    };
}

describe('CourseService', () => {
    let service: CourseService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [CourseService, provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        service = TestBed.inject(CourseService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    /** Suscribe y responde ambas consultas del contrato real. */
    function loadCourses(asignaturas: AsignaturaDocenteApiDto[], horarios: unknown[] | 'error'): {
        courses: Course[];
        error: unknown;
    } {
        const result: {
            courses: Course[];
            error: unknown;
        } = { courses: [], error: null };
        service.getCurrentTeacherCourses().subscribe({
            next: (response) => (result.courses = response.datos),
            error: (err) => (result.error = err),
        });

        const asignaturasReq = http.expectOne(`${environment.apiUrl}/docente/asignaturas`);
        const horariosReq = http.expectOne(`${environment.apiUrl}/docente/horarios`);
        expect(asignaturasReq.request.method).toBe('GET');
        expect(horariosReq.request.method).toBe('GET');
        asignaturasReq.flush({ exitoso: true, total: asignaturas.length, datos: asignaturas });
        if (horarios === 'error') {
            horariosReq.flush({ mensajeUsuario: 'fallo' }, { status: 500, statusText: 'Server Error' });
        }
        else {
            horariosReq.flush({ exitoso: true, total: horarios.length, datos: horarios });
        }
        return result;
    }

    // --- Fuente de grupos: GET /docente/asignaturas; GET /docente/horarios solo enriquece ---

    it('una asignatura y cero horarios → un grupo visible sin datos inventados', () => {
        const { courses, error } = loadCourses([asignacion()], []);

        expect(error).toBeNull();
        expect(courses).toHaveLength(1);
        expect(courses[0].id).toBe(GRUPO_ARQ);
        expect(courses[0].asignaturaId).toBe(ASIG_ARQ);
        expect(courses[0].name).toBe('Arquitectura de Software');
        expect(courses[0].section).toBe('Grupo 001 - Arq Software');
        expect(courses[0].schedule).toBe('');
        expect(courses[0].code).toBeUndefined();
        expect(courses[0].enrolledStudentsCount).toBeUndefined();
        expect(courses[0].docenteName).toBeUndefined();
        expect('room' in courses[0]).toBe(false);
    });

    it('estudiantesActivos de la asignación se muestra aunque el grupo no tenga horario', () => {
        const { courses } = loadCourses([asignacion({ estudiantesActivos: 7 })], []);

        expect(courses[0].enrolledStudentsCount).toBe(7);
    });

    // Certificación Fase 3: el hub mostraba "35" inventado; el cupo real llega con la asignación.
    it('capacidadMaximaPermitida de la asignación es el cupo máximo; sin ella no se inventa', () => {
        const { courses } = loadCourses([asignacion({ estudiantesActivos: 2, capacidadMaximaPermitida: 30 })], []);
        expect(courses[0].cupoMaximo).toBe(30);
        const sinCupo = loadCourses([asignacion({ estudiantesActivos: 2 })], []);
        expect(sinCupo.courses[0].cupoMaximo).toBeUndefined();
    });

    it('estudiantesActivos (matrícula activa) prevalece sobre totalEstudiantes del horario', () => {
        const { courses } = loadCourses([asignacion({ estudiantesActivos: 7 })], [horario({ totalEstudiantes: 25 })]);

        expect(courses[0].enrolledStudentsCount).toBe(7);
    });

    it('E2E H-32: «Mis Grupos» trae el período de cada grupo para distinguir grupos del mismo nombre de períodos distintos', () => {
        const { courses } = loadCourses([
            asignacion({ idGrupo: 'g-2026-2', idPeriodoAcademico: 'per-2', nombrePeriodoAcademico: '2026-2' }),
            asignacion({ idGrupo: 'g-2026-1', idPeriodoAcademico: 'per-1', nombrePeriodoAcademico: '2026-1' }),
            asignacion({ idGrupo: 'g-sin-periodo' }),
        ], []);

        expect(courses.map((c) => c.nombrePeriodoAcademico)).toEqual(['2026-2', '2026-1', null]);
        expect(courses.map((c) => c.idPeriodoAcademico)).toEqual(['per-2', 'per-1', null]);
    });

    it('H-56: nombreDocente de la asignación llena docenteName; si viene null o falta, queda sin definir', () => {
        const { courses } = loadCourses([asignacion({ nombreDocente: 'Ana Pérez' })], []);
        expect(courses[0].docenteName).toBe('Ana Pérez');
        expect(loadCourses([asignacion({ nombreDocente: null })], []).courses[0].docenteName).toBeUndefined();
    });

    it('HU058: conserva el tipo de programa (nivel formativo) de la asignación', () => {
        const { courses } = loadCourses([asignacion({ idTipoPrograma: 'TP-PRE', nombreTipoPrograma: 'pregrado' })], []);

        expect(courses[0].idTipoPrograma).toBe('TP-PRE');
        expect(courses[0].nombreTipoPrograma).toBe('pregrado');
    });

    it('una asignatura y varios horarios → un grupo con horario y datos del horario', () => {
        const { courses } = loadCourses([asignacion()], [horario(), horario({ id: 'h2', dia: 'Miércoles' })]);

        expect(courses).toHaveLength(1);
        expect(courses[0].id).toBe(GRUPO_ARQ);
        expect(courses[0].schedule).toBe('Lunes 08:00-10:00, Miércoles 08:00-10:00');
        expect(courses[0].code).toBe('ARQ-402');
        expect(courses[0].enrolledStudentsCount).toBe(25);
        expect(courses[0].docenteId).toBe('d1');
    });

    it('dos asignaturas y cero horarios → dos grupos visibles', () => {
        const { courses } = loadCourses([
            asignacion(),
            asignacion({
                idAsignatura: 'asig-2',
                nombreAsignatura: 'Bases de Datos',
                idGrupo: 'g2',
                nombreGrupo: 'Grupo 002',
            }),
        ], []);

        expect(courses.map((c) => c.id)).toEqual([GRUPO_ARQ, 'g2']);
        expect(courses.map((c) => c.asignaturaId)).toEqual([ASIG_ARQ, 'asig-2']);
    });

    it('cero asignaturas → cero grupos', () => {
        const { courses, error } = loadCourses([], [horario()]);

        expect(error).toBeNull();
        expect(courses).toEqual([]);
    });

    it('un error al cargar horarios no elimina los grupos ya autorizados', () => {
        const { courses, error } = loadCourses([asignacion()], 'error');

        expect(error).toBeNull();
        expect(courses).toHaveLength(1);
        expect(courses[0].id).toBe(GRUPO_ARQ);
        expect(courses[0].schedule).toBe('');
    });

    it('un error al cargar asignaturas se propaga y no se convierte en lista vacía', () => {
        let courses: Course[] | null = null;
        let error: unknown = null;
        service.getCurrentTeacherCourses().subscribe({
            next: (response) => (courses = response.datos),
            error: (err) => (error = err),
        });

        http
            .expectOne(`${environment.apiUrl}/docente/asignaturas`)
            .flush({ mensajeUsuario: 'fallo' }, { status: 500, statusText: 'Server Error' });
        // La consulta de horarios en curso se cancela al fallar la fuente de grupos.
        expect(http.expectOne(`${environment.apiUrl}/docente/horarios`).cancelled).toBe(true);

        expect(courses).toBeNull();
        expect(error).not.toBeNull();
    });

    it('horarios de un grupo ajeno no generan grupos que el docente no tiene asignados', () => {
        const { courses } = loadCourses([asignacion()], [horario({ idGrupo: 'grupo-ajeno', codigoMateria: 'AJENO-1' })]);

        expect(courses.map((c) => c.id)).toEqual([GRUPO_ARQ]);
        expect(courses[0].code).toBeUndefined();
        expect(JSON.stringify(courses)).not.toContain('AJENO-1');
    });

    it('no repite un grupo si /docente/asignaturas lo devuelve más de una vez', () => {
        const { courses } = loadCourses([asignacion(), asignacion()], []);

        expect(courses).toHaveLength(1);
    });

    // --- LB-001B.1B / LB-001B.5A: sin docenteName ni room sintetizados ---

    it('no hardcodea docenteName al mapear los contratos reales', () => {
        const { courses } = loadCourses([asignacion()], [horario()]);

        expect(courses).toHaveLength(1);
        expect(courses[0].docenteName).not.toBe(['Docente', 'UCO'].join(' '));
        expect(courses[0].docenteName).toBeUndefined();
    });

    it('no genera room aunque el horario traiga campos extra', () => {
        const { courses } = loadCourses([asignacion()], [horario({ aula: 'AULA-FANTASMA' })]);

        expect(courses[0].room).toBeUndefined();
        expect('room' in courses[0]).toBe(false);
        expect(JSON.stringify(courses[0])).not.toContain('No disponible');
        expect(JSON.stringify(courses[0])).not.toContain('AULA-FANTASMA');
    });



    it('getTeacherCourses envuelve los grupos de getCurrentTeacherCourses', () => {
        let courses: Course[] = [];
        service.getTeacherCourses().subscribe((res) => (courses = res.datos));

        http
            .expectOne(`${environment.apiUrl}/docente/asignaturas`)
            .flush({ exitoso: true, total: 1, datos: [asignacion()] });
        http
            .expectOne(`${environment.apiUrl}/docente/horarios`)
            .flush({ exitoso: true, total: 0, datos: [] });

        expect(courses).toHaveLength(1);
        expect(courses[0].id).toBe(GRUPO_ARQ);
    });

    it('getAsignaturasDocente consulta asignaturas del docente con el DTO real', () => {
        let asignaturas: AsignaturaDocenteApiDto[] = [];
        service.getAsignaturasDocente().subscribe((res) => (asignaturas = res.datos));

        http.expectOne(`${environment.apiUrl}/docente/asignaturas`).flush({
            exitoso: true,
            datos: [asignacion()],
        });

        expect(asignaturas).toHaveLength(1);
        expect(asignaturas[0].idAsignatura).toBe(ASIG_ARQ);
        expect(asignaturas[0].nombreAsignatura).toBe('Arquitectura de Software');
    });

    it('F1: crearGrupo envía el contrato real de POST /grupos con las franjas del horario', () => {
        service
            .crearGrupo({
            idAsignatura: 'asig-1',
            idPeriodoAcademico: 'per-1',
            codigo: 3,
            nombre: 'Grupo 3',
            idDocente: 'doc-1',
            franjas: [{ dia: 'LU', nombreDia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' }],
        })
            .subscribe((res) => expect(res.exitoso).toBe(true));

        const postReq = http.expectOne(`${environment.apiUrl}/grupos`);
        expect(postReq.request.method).toBe('POST');
        expect(postReq.request.body).toEqual({
            idAsignatura: 'asig-1',
            idPeriodoAcademico: 'per-1',
            codigo: 3,
            nombre: 'Grupo 3',
            idDocente: 'doc-1',
            franjas: [{ dia: 'LU', horaInicio: '08:00', horaFin: '10:00' }],
        });
        postReq.flush({ exitoso: true, datos: { id: 'grp-nuevo', mensajeUsuario: 'ok' } });
    });

    it('crearGrupo no inventa el período ni el horario: el backend los exige (DEC-065 (4): solo el coordinador crea grupos)', () => {
        service
            .crearGrupo({ idAsignatura: 'asig-1', codigo: 4, nombre: 'Grupo 4', idDocente: 'doc-1' })
            .subscribe((res) => expect(res.exitoso).toBe(true));
        const postReq = http.expectOne(`${environment.apiUrl}/grupos`);
        expect(postReq.request.body.idPeriodoAcademico).toBeUndefined();
        expect(postReq.request.body.idDocente).toBe('doc-1');
        postReq.flush({ exitoso: true, datos: { id: 'grp-docente', mensajeUsuario: 'ok' } });
    });

    it('SES-GEN-01: previsualizarHorarioGrupo envía POST /coordinador/grupos/previsualizacion-horario con los datos del grupo y sus franjas', () => {
        service
            .previsualizarHorarioGrupo({
            idAsignatura: 'asig-1',
            idPeriodoAcademico: 'per-1',
            idDocente: 'doc-1',
            franjas: [{ dia: 'LU', horaInicio: '08:00', horaFin: '10:00' }, { dia: 'MI', horaInicio: '08:00', horaFin: '10:00' }],
        })
            .subscribe((res) => expect(res.datos?.resumenPeriodo.sesionesCalendario).toBe(32));
        const req = http.expectOne(`${environment.apiUrl}/coordinador/grupos/previsualizacion-horario`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body.idAsignatura).toBe('asig-1');
        expect(req.request.body.idGrupo).toBeUndefined();
        expect(req.request.body.franjas).toHaveLength(2);
        req.flush({ exitoso: true, datos: { resumenPeriodo: { sesionesCalendario: 32 } } });
    });

    it('F1: actualizarGrupo envía PUT /grupos/{id}; sin franjas el horario no viaja', () => {
        service.actualizarGrupo('grp-nuevo', { nombre: 'Grupo B', cupoMaximo: 40 }).subscribe((res) => {
            expect(res.exitoso).toBe(true);
        });
        const putReq = http.expectOne(`${environment.apiUrl}/grupos/grp-nuevo`);
        expect(putReq.request.method).toBe('PUT');
        expect(putReq.request.body.franjas).toBeUndefined();
        expect(putReq.request.body.nombre).toBe('Grupo B');
        expect(putReq.request.body.cupoMaximo).toBe(40);
        putReq.flush({ exitoso: true, datos: { id: 'grp-nuevo', mensajeUsuario: 'ok' } });
    });

    it('F1: el grupo del coordinador trae sus franjas y el texto del horario', () => {
        let courses: Course[] = [];
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush(paginaApi([grupoProgramaApi({
                franjas: [
                    { codigoDia: 'LU', nombreDia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' },
                    { codigoDia: 'MI', nombreDia: null, horaInicio: '14:00', horaFin: '16:00' },
                ],
            })]));

        expect(courses[0].franjas).toEqual([
            { dia: 'LU', nombreDia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' },
            { dia: 'MI', nombreDia: undefined, horaInicio: '14:00', horaFin: '16:00' },
        ]);
        expect(courses[0].schedule).toBe('Lunes 08:00-10:00, MI 14:00-16:00');
    });

    // --- Grupos por ambito (hallazgo del recorrido de vistas): decano y coordinador NO usan /docente/* ---

    /** Elemento de GET /coordinador/grupos (CIERRE-W2A). */
    const grupoProgramaApi = (over: Record<string, unknown> = {}) => ({
        id: 'g1',
        codigo: 12,
        nombre: 'Sección A',
        idAsignatura: 'asig-1',
        nombreAsignatura: 'Matemática Avanzada III',
        idDocente: 'doc-1',
        capacidadMaxima: 35,
        estudiantesActivos: 28,
        cuposDisponibles: 7,
        habilitado: true,
        inicioPeriodo: '2026-01-15',
        finPeriodo: '2026-06-15',
        franjas: [],
        ...over,
    });

    describe('getDeanCoursesPage (listado paginado en el servidor)', () => {
        const URL_GRUPOS = `${environment.apiUrl}/decano/grupos`;

        it('envía búsqueda, programa, periodo, página y tamaño al servidor y conserva el total real', () => {
            let resultado: {
                elementos: Course[];
                totalElementos: number;
                totalPaginas: number;
            } | null = null;
            service
                .getDeanCoursesPage({ busqueda: ' cálculo ', programaId: 'p-1', idPeriodoAcademico: 'per-1', pagina: 3, tamano: 10 })
                .subscribe((res) => (resultado = res));

            const req = http.expectOne(porUrl(URL_GRUPOS));
            expect(req.request.params.get('busqueda')).toBe('cálculo');
            expect(req.request.params.get('programaId')).toBe('p-1');
            expect(req.request.params.get('idPeriodoAcademico')).toBe('per-1');
            expect(req.request.params.get('pagina')).toBe('3');
            expect(req.request.params.get('tamano')).toBe('10');
            req.flush(paginaApi([grupoFacultadApi()], 3, 10, 41));

            expect(resultado!.elementos).toHaveLength(1);
            expect(resultado!.elementos[0].name).toBe('Matemática Avanzada III');
            expect(resultado!.totalElementos).toBe(41);
            expect(resultado!.totalPaginas).toBe(5);
        });

        it('N-07: el horario del grupo sale de sus franjas (columna Horario del directorio)', () => {
            let elementos: Course[] = [];
            service.getDeanCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (elementos = res.elementos));
            http.expectOne(porUrl(URL_GRUPOS)).flush(
                paginaApi([
                    grupoFacultadApi({
                        franjas: [
                            { codigoDia: 'LU', nombreDia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' },
                            { codigoDia: 'MI', nombreDia: 'Miércoles', horaInicio: '14:00', horaFin: '16:00' },
                        ],
                    }),
                    grupoFacultadApi({ idGrupo: 'sin-horario', franjas: [] }),
                ])
            );
            expect(elementos[0].schedule).toBe('Lunes 08:00-10:00, Miércoles 14:00-16:00');
            expect(elementos[0].franjas?.map((f) => f.dia)).toEqual(['LU', 'MI']);
            expect(elementos[1].schedule).toBe('');
        });

        it('omite la búsqueda y los filtros vacíos', () => {
            service.getDeanCoursesPage({ busqueda: '', pagina: 1, tamano: 10 }).subscribe();
            const req = http.expectOne(porUrl(URL_GRUPOS));
            expect(req.request.params.has('busqueda')).toBe(false);
            expect(req.request.params.has('programaId')).toBe(false);
            req.flush(paginaApi([]));
        });

        it('una página sin elementos produce una lista vacía', () => {
            let elementos: Course[] = [{ id: 'x' } as Course];
            service.getDeanCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (elementos = res.elementos));
            http.expectOne(porUrl(URL_GRUPOS)).flush({ exitoso: true, numeroPagina: 1, tamanoPagina: 10, totalElementos: 0, totalPaginas: 1 });
            expect(elementos).toEqual([]);
        });

        it('un 500 se propaga para que la pantalla ofrezca reintento', () => {
            let status = 0;
            service.getDeanCoursesPage({ pagina: 1, tamano: 10 }).subscribe({ error: (err) => (status = err.status) });
            http.expectOne(porUrl(URL_GRUPOS)).flush({}, { status: 500, statusText: 'Error' });
            expect(status).toBe(500);
        });
    });

    it('getCoordinatorCoursesPage lee GET /coordinador/grupos paginado y nunca los endpoints del docente', () => {
        let pagina: {
            elementos: Course[];
            totalElementos: number;
            totalPaginas: number;
        } | null = null;
        service.getCoordinatorCoursesPage({ busqueda: 'calc', idPeriodo: 'per-1', pagina: 2, tamano: 10 }).subscribe((res) => (pagina = res));

        const req = http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`));
        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('busqueda')).toBe('calc');
        expect(req.request.params.get('idPeriodo')).toBe('per-1');
        expect(req.request.params.get('pagina')).toBe('2');
        expect(req.request.params.get('tamano')).toBe('10');
        req.flush(paginaApi([grupoProgramaApi()], 2, 10, 31));

        // El total y las páginas son los del servidor, no el tamaño de la página recibida
        expect(pagina!.elementos).toHaveLength(1);
        expect(pagina!.totalElementos).toBe(31);
        expect(pagina!.totalPaginas).toBe(4);
        http.expectNone(`${environment.apiUrl}/docente/asignaturas`);
        http.expectNone(`${environment.apiUrl}/docente/horarios`);
    });

    it('getCoordinatorCoursesPage omite los filtros vacíos', () => {
        service.getCoordinatorCoursesPage({ busqueda: '  ', idPeriodo: null, pagina: 1, tamano: 12 }).subscribe();
        const req = http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`));
        expect(req.request.params.has('busqueda')).toBe(false);
        expect(req.request.params.has('idPeriodo')).toBe(false);
        expect(req.request.params.has('codigoCaracter')).toBe(false);
        req.flush(paginaApi([]));
    });

    it('E2E H-33: getCoordinatorCoursesPage envía el código del carácter para que el servidor filtre los grupos', () => {
        service.getCoordinatorCoursesPage({ codigoCaracter: 'OPT', pagina: 1, tamano: 12 }).subscribe();
        const req = http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`));
        expect(req.request.params.get('codigoCaracter')).toBe('OPT');
        req.flush(paginaApi([]));
    });

    it('E2E H-32: el grupo del coordinador conserva el período que entrega el servidor (o nulo si no lo trae)', () => {
        let courses: Course[] = [];
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush(paginaApi([
            grupoProgramaApi({ idPeriodoAcademico: 'per-2', nombrePeriodoAcademico: '2026-2' }),
            grupoProgramaApi({ id: 'g2' }),
        ]));

        expect(courses[0].idPeriodoAcademico).toBe('per-2');
        expect(courses[0].nombrePeriodoAcademico).toBe('2026-2');
        expect(courses[1].idPeriodoAcademico).toBeNull();
        expect(courses[1].nombrePeriodoAcademico).toBeNull();
    });

    it('getCoordinatorCoursesPage mapea cupo, docente, asignatura y código del grupo; los datos ausentes quedan sin definir', () => {
        let courses: Course[] = [];
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush(paginaApi([
            grupoProgramaApi(),
            grupoProgramaApi({ id: 'g2', codigo: null, idAsignatura: null, idDocente: null, capacidadMaxima: null, estudiantesActivos: null, franjas: undefined }),
        ]));

        expect(courses[0]).toEqual(expect.objectContaining({
            id: 'g1', code: '12', name: 'Matemática Avanzada III', section: 'Sección A', asignaturaId: 'asig-1', docenteId: 'doc-1',
            enrolledStudentsCount: 28, cupoMaximo: 35, schedule: '',
        }));
        expect(courses[1].code).toBeUndefined();
        expect(courses[1].asignaturaId).toBeUndefined();
        expect(courses[1].docenteId).toBeUndefined();
        expect(courses[1].cupoMaximo).toBeUndefined();
        expect(courses[1].franjas).toEqual([]);
        expect(courses[1].esResponsable).toBe(false);
        expect(courses[1].nombreProgramaResponsable).toBeNull();
    });

    it('getCoordinatorCoursesPage toma el nombre del docente que entrega el backend', () => {
        let courses: Course[] = [];
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush(paginaApi([
            grupoProgramaApi({ nombreDocente: 'Ana Pérez' }),
            grupoProgramaApi({ nombreDocente: null }),
        ]));
        expect(courses[0].docenteName).toBe('Ana Pérez');
        expect(courses[1].docenteName).toBeUndefined();
    });

    it('getCoordinatorCoursesPage mapea el programa responsable y esResponsable (DEC-077)', () => {
        let courses: Course[] = [];
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush(paginaApi([
            grupoProgramaApi({ idProgramaResponsable: 'p1', nombreProgramaResponsable: 'Derecho', esResponsable: true }),
        ]));
        expect(courses[0].nombreProgramaResponsable).toBe('Derecho');
        expect(courses[0].esResponsable).toBe(true);
    });

    it('getCoordinatorCoursesPage propaga el error HTTP sin inventar grupos', () => {
        let status = 0;
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe({ error: (err) => (status = err.status) });
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush({}, { status: 500, statusText: 'Error' });
        expect(status).toBe(500);
    });

    it('el mapeo del grupo conserva solo lo que entrega el contrato', () => {
        let courses: Course[] = [];
        service.getDeanCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/decano/grupos`)).flush(paginaApi([grupoFacultadApi()]));

        expect(courses[0]).toEqual(expect.objectContaining({
            id: 'g1',
            code: 'MAT-301',
            name: 'Matemática Avanzada III',
            section: 'Sección A',
            asignaturaId: 'asig-1',
            docenteId: 'doc-1',
            enrolledStudentsCount: 28,
            cupoMaximo: 35,
            schedule: '',
        }));
        expect('room' in courses[0]).toBe(false);
        expect('docenteName' in courses[0]).toBe(false);
    });

    it('asigna colores de categoria de forma cíclica y estable', () => {
        let courses: Course[] = [];
        service.getCoordinatorCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (courses = res.elementos));
        http.expectOne(porUrl(`${environment.apiUrl}/coordinador/grupos`)).flush(paginaApi([1, 2, 3, 4, 5].map((n) => grupoProgramaApi({ id: `g${n}` }))));

        expect(courses.map((c) => c.colorCategory)).toEqual(['emerald', 'amber', 'blue', 'purple', 'emerald']);
    });

    it('una respuesta sin datos produce una página vacía con total 0', () => {
        let resultado: {
            elementos: Course[];
            totalElementos: number;
        } | null = null;
        service.getDeanCoursesPage({ pagina: 1, tamano: 10 }).subscribe((res) => (resultado = res));
        http.expectOne(porUrl(`${environment.apiUrl}/decano/grupos`)).flush(paginaApi([]));

        expect(resultado!.elementos).toEqual([]);
        expect(resultado!.totalElementos).toBe(0);
    });

    it('un 403 del backend se propaga sin reintentar con otro endpoint', () => {
        let status = 0;
        service.getDeanCoursesPage({ pagina: 1, tamano: 10 }).subscribe({ error: (err) => (status = err.status) });
        http.expectOne(porUrl(`${environment.apiUrl}/decano/grupos`)).flush({ message: 'No autorizado' }, { status: 403, statusText: 'Forbidden' });

        expect(status).toBe(403);
        http.expectNone(`${environment.apiUrl}/docente/asignaturas`);
    });
    describe('getTeacherCoursesPage (PAG-SERVIDOR lote 1)', () => {
        const URL_GRUPOS = `${environment.apiUrl}/docente/grupos`;
        const esHorarios = (r: {
            url: string;
        }) => r.url.endsWith('/docente/horarios');

        it('envía búsqueda, nivel, grupo, página y tamaño; arma los cursos con el código de la asignatura y conserva el total', () => {
            let resultado: {
                elementos: Course[];
                totalElementos: number;
            } | null = null;
            service
                .getTeacherCoursesPage({ busqueda: ' arq ', idTipoPrograma: 'tp-1', grupoId: GRUPO_ARQ, pagina: 2, tamano: 5 })
                .subscribe((res) => (resultado = res));

            const req = http.expectOne(porUrl(URL_GRUPOS));
            expect(req.request.params.get('busqueda')).toBe('arq');
            expect(req.request.params.get('idTipoPrograma')).toBe('tp-1');
            expect(req.request.params.get('grupoId')).toBe(GRUPO_ARQ);
            expect(req.request.params.get('pagina')).toBe('2');
            expect(req.request.params.get('tamano')).toBe('5');
            req.flush(paginaApi([asignacion({ codigoAsignatura: 'ARQ-999' })], 2, 5, 6));
            http.expectOne(esHorarios).flush({ exitoso: true, datos: [horario()], total: 1 });

            expect(resultado!.elementos).toHaveLength(1);
            expect(resultado!.elementos[0].code).toBe('ARQ-999');
            expect(resultado!.totalElementos).toBe(6);
        });

        it('N-04: con soloPeriodoVigente pide al servidor solo los grupos del periodo vigente', () => {
            service.getTeacherCoursesPage({ soloPeriodoVigente: true, pagina: 1, tamano: 15 }).subscribe();
            const req = http.expectOne(porUrl(URL_GRUPOS));
            expect(req.request.params.get('soloPeriodoVigente')).toBe('true');
            req.flush({ exitoso: true, numeroPagina: 1, tamanoPagina: 15, totalElementos: 0, totalPaginas: 1 });
            http.expectOne(esHorarios).flush({ exitoso: true, datos: [], total: 0 });
        });

        it('omite filtros vacíos y muestra la página aunque fallen los horarios', () => {
            let resultado: {
                elementos: Course[];
            } | null = null;
            service.getTeacherCoursesPage({ busqueda: '', pagina: 1, tamano: 10 }).subscribe((res) => (resultado = res));
            const req = http.expectOne(porUrl(URL_GRUPOS));
            expect(req.request.params.has('busqueda')).toBe(false);
            expect(req.request.params.has('idTipoPrograma')).toBe(false);
            expect(req.request.params.has('grupoId')).toBe(false);
            expect(req.request.params.has('soloPeriodoVigente')).toBe(false);
            req.flush({ exitoso: true, numeroPagina: 1, tamanoPagina: 10, totalElementos: 0, totalPaginas: 1 });
            http.expectOne(esHorarios).flush({}, { status: 500, statusText: 'err' });
            expect(resultado!.elementos).toEqual([]);
        });

        it('getTeacherCourseById pide una fila con grupoId y devuelve el curso o null', () => {
            let curso: Course | null | undefined;
            service.getTeacherCourseById(GRUPO_ARQ).subscribe((c) => (curso = c));
            const req = http.expectOne(porUrl(URL_GRUPOS));
            expect(req.request.params.get('grupoId')).toBe(GRUPO_ARQ);
            expect(req.request.params.get('tamano')).toBe('1');
            req.flush(paginaApi([asignacion()], 1, 1, 1));
            http.expectOne(esHorarios).flush({ exitoso: true, datos: [], total: 0 });
            expect(curso?.id).toBe(GRUPO_ARQ);

            let ninguno: Course | null | undefined;
            service.getTeacherCourseById('otro').subscribe((c) => (ninguno = c));
            http.expectOne(porUrl(URL_GRUPOS)).flush(paginaApi([], 1, 1, 0));
            http.expectOne(esHorarios).flush({ exitoso: true, datos: [], total: 0 });
            expect(ninguno).toBeNull();
        });

        it('en modo mock filtra y pagina los cursos simulados sin ir a la red', async () => {
            vi.useFakeTimers();
            const prevEnv = (window as never)['env'];
            window.env = { USE_MOCKS: 'true' };
            try {
                const primero = MOCK_COURSES[0];
                let pagina: {
                    elementos: Course[];
                    totalElementos: number;
                } | null = null;
                service
                    .getTeacherCoursesPage({ busqueda: primero.name.slice(0, 4), grupoId: primero.id, pagina: 1, tamano: 5 })
                    .subscribe((res) => (pagina = res));
                await vi.advanceTimersByTimeAsync(300);
                expect(pagina!.elementos.map((c) => c.id)).toEqual([primero.id]);
                expect(pagina!.totalElementos).toBe(1);

                let todos: {
                    totalElementos: number;
                    totalPaginas: number;
                } | null = null;
                service.getTeacherCoursesPage({ idTipoPrograma: 'no-existe', pagina: 1, tamano: 5 }).subscribe((res) => (todos = res));
                await vi.advanceTimersByTimeAsync(300);
                expect(todos!.totalElementos).toBe(0);
                expect(todos!.totalPaginas).toBe(1);
                http.expectNone(porUrl(URL_GRUPOS));
            }
            finally {
                window.env = prevEnv;
            }
        });
    });
});
