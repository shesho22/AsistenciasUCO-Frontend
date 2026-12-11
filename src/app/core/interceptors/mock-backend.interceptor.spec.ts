import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpErrorResponse } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { mockBackendInterceptor } from './mock-backend.interceptor';
import { mockStore } from '../mocks/mock-data-store';
import { MOCK_ASIGNATURAS_PLAN } from '../mocks/role-management.mock';

/** Sobre que devuelve el backend simulado; cada prueba lee solo estos campos. */
interface Sobre {
    exitoso: boolean;
    mensaje?: string;
}
interface SobreDatos<T> extends Sobre {
    datos: T;
}
interface SobrePagina<T> extends Sobre {
    elementos: T[];
    numeroPagina: number;
    totalElementos: number;
    totalPaginas: number;
}
interface FichaDocenteMock {
    historial: unknown[];
    resumen: {
        gruposVigentes: number;
    };
}
interface ReclamoDocenteMock {
    id: string;
    idToma: string | null;
    numeroToma: number | null;
    fechaPuntoControlUtc: string | null;
}
interface PlanEstudianteMock {
    semestres: {
        numeroSemestre: number;
        asignaturas: {
            creditos: number;
            cursando: boolean;
        }[];
    }[];
    totalAsignaturas: number;
    totalCreditos: number;
    asignaturasCursando: number;
    creditosCursando: number;
    totalSemestres: number;
}

describe('mockBackendInterceptor', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });
    let httpClient: HttpClient;
    let http: HttpTestingController;
    let auth: AuthService;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [
                { provide: Router, useValue: {
                        navigate: vi.fn().mockName("Router.navigate")
                    } },
                provideHttpClient(withXhr(), withInterceptors([mockBackendInterceptor])),
                provideHttpClientTesting(),
            ],
        });
        httpClient = TestBed.inject(HttpClient);
        http = TestBed.inject(HttpTestingController);
        auth = TestBed.inject(AuthService);
        auth.setMockMode(false);
    });

    afterEach(() => {
        localStorage.removeItem('USE_MOCKS');
        http.verify();
    });

    it('en modo mock no deja pasar a red una ruta API sin simulación', () => {
        auth.setMockMode(true);
        let error: HttpErrorResponse | undefined;
        httpClient.get(`${environment.apiUrl}/ruta-no-simulada`).subscribe({ error: (value) => (error = value) });

        expect(error?.status).toBe(501);
        expect(error?.error?.code).toBe('MOCK_ROUTE_NOT_IMPLEMENTED');
        http.expectNone(`${environment.apiUrl}/ruta-no-simulada`);
    });

    it('el cambio a real en runtime deja continuar la petición y no conserva el token mock', () => {
        auth.setMockMode(true);
        auth.loginAsMockUser('DOCENTE', false);
        auth.setMockMode(false);

        httpClient.get(`${environment.apiUrl}/probe`).subscribe();
        const request = http.expectOne(`${environment.apiUrl}/probe`);
        expect(request.request.headers.has('Authorization')).toBe(false);
        request.flush({ exitoso: true, datos: [] });
    });

    it('en modo mock no intercepta recursos externos', () => {
        auth.setMockMode(true);
        httpClient.get('https://cdn.example.test/font.css').subscribe();
        const request = http.expectOne('https://cdn.example.test/font.css');
        expect(request.request.method).toBe('GET');
        request.flush('body');
    });

    it('simula endpoints de administración (decanos, facultades, áreas)', async () => {
        auth.setMockMode(true);

        // Decanos
        let decanosRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/admin/decanos`).subscribe((r) => (decanosRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(decanosRes?.exitoso).toBe(true);

        let postDecanoRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/admin/decanos`, { nombres: 'Nuevo', apellidos: 'Decano' }).subscribe((r) => (postDecanoRes = r));
        await vi.advanceTimersByTimeAsync(350);
        expect(postDecanoRes?.exitoso).toBe(true);

        const decanoId = mockStore.decanos[0].id;
        let toggleDecanoRes: Sobre | undefined;
        httpClient.patch<Sobre>(`${environment.apiUrl}/admin/decanos/${decanoId}/toggle`, {}).subscribe((r) => (toggleDecanoRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(toggleDecanoRes?.exitoso).toBe(true);

        // Facultades
        let facRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/admin/facultades`).subscribe((r) => (facRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(facRes?.exitoso).toBe(true);

        let postFacRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/admin/facultades`, { nombre: 'Facultad Nueva' }).subscribe((r) => (postFacRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(postFacRes?.exitoso).toBe(true);

        const facId = mockStore.facultades[0].id;
        let putFacRes: Sobre | undefined;
        httpClient.put<Sobre>(`${environment.apiUrl}/admin/facultades/${facId}`, { nombre: 'Facultad Editada' }).subscribe((r) => (putFacRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(putFacRes?.exitoso).toBe(true);

        let patchFacRes: Sobre | undefined;
        httpClient.patch<Sobre>(`${environment.apiUrl}/admin/facultades/${facId}/estado`, {}).subscribe((r) => (patchFacRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(patchFacRes?.exitoso).toBe(true);

        // Áreas
        let areasRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/admin/areas`).subscribe((r) => (areasRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(areasRes?.exitoso).toBe(true);
    });

    it('simula parámetros, auditoría, cierre masivo e instituciones', async () => {
        auth.setMockMode(true);

        let paramRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/admin/parametros`).subscribe((r) => (paramRes = r));
        await vi.advanceTimersByTimeAsync(200);
        expect(paramRes?.exitoso).toBe(true);

        const paramId = mockStore.parametros[0].id;
        let patchParamRes: Sobre | undefined;
        httpClient.patch<Sobre>(`${environment.apiUrl}/admin/parametros/${paramId}`, { valor: '99' }).subscribe((r) => (patchParamRes = r));
        await vi.advanceTimersByTimeAsync(200);
        expect(patchParamRes?.exitoso).toBe(true);

        let audRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/admin/auditoria`).subscribe((r) => (audRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(audRes?.exitoso).toBe(true);

        let cierreRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/admin/cierre-masivo`, { idPeriodoAcademico: 'per-2026' }).subscribe((r) => (cierreRes = r));
        await vi.advanceTimersByTimeAsync(400);
        expect(cierreRes?.exitoso).toBe(true);

        let instRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/admin/instituciones`).subscribe((r) => (instRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(instRes?.exitoso).toBe(true);

        // HU161/HU162/HU164 descartadas: el mock ya no simula escrituras de instituciones.
    });

    it('simula endpoints de decano, estudiante y coordinador', async () => {
        auth.setMockMode(true);

        // Decano
        let coordRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/decano/coordinadores`).subscribe((r) => (coordRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(coordRes?.exitoso).toBe(true);

        // CIERRE-W1B: el simulador filtra y pagina como el SP (busqueda, estaActivo, sinPrograma, pagina y tamano).
        const total = mockStore.coordinadores.length;
        let paginaRes: {
            elementos: unknown[];
            totalElementos: number;
            numeroPagina: number;
            tamanoPagina: number;
            totalPaginas: number;
        } | undefined;
        httpClient.get<typeof paginaRes>(`${environment.apiUrl}/decano/coordinadores`, { params: { pagina: 1, tamano: 2 } }).subscribe((r) => (paginaRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(paginaRes?.elementos.length).toBe(2);
        expect(paginaRes?.totalElementos).toBe(total);
        expect(paginaRes?.tamanoPagina).toBe(2);
        expect(paginaRes?.totalPaginas).toBe(Math.ceil(total / 2));

        let busquedaRes: typeof paginaRes;
        httpClient.get<typeof paginaRes>(`${environment.apiUrl}/decano/coordinadores`, { params: { busqueda: 'zzz-no-existe' } }).subscribe((r) => (busquedaRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(busquedaRes?.totalElementos).toBe(0);
        expect(busquedaRes?.elementos).toEqual([]);

        let inactivosRes: typeof paginaRes;
        httpClient.get<typeof paginaRes>(`${environment.apiUrl}/decano/coordinadores`, { params: { estaActivo: 'false' } }).subscribe((r) => (inactivosRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(inactivosRes?.totalElementos).toBe(mockStore.coordinadores.filter((c) => c.estado === 'INACTIVO').length);

        let sinProgramaRes: typeof paginaRes;
        httpClient.get<typeof paginaRes>(`${environment.apiUrl}/decano/coordinadores`, { params: { sinPrograma: 'true' } }).subscribe((r) => (sinProgramaRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(sinProgramaRes?.totalElementos).toBe(0);

        let postCoordRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/decano/coordinadores`, { nombres: 'Coord', apellidos: 'Nuevo' }).subscribe((r) => (postCoordRes = r));
        await vi.advanceTimersByTimeAsync(350);
        expect(postCoordRes?.exitoso).toBe(true);

        const coordId = mockStore.coordinadores[0].id;
        let toggleCoordRes: Sobre | undefined;
        // HU121-HU122 D6: la ruta del estado del coordinador es PATCH .../estado con estaActivo explicito (antes /toggle).
        httpClient.patch<Sobre>(`${environment.apiUrl}/decano/coordinadores/${coordId}/estado`, { estaActivo: false }).subscribe((r) => (toggleCoordRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(toggleCoordRes?.exitoso).toBe(true);

        let putCoordRes: Sobre | undefined;
        httpClient.put<Sobre>(`${environment.apiUrl}/decano/coordinadores/${coordId}`, { telefono: '123' }).subscribe((r) => (putCoordRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(putCoordRes?.exitoso).toBe(true);

        let patchCoordFacRes: Sobre | undefined;
        httpClient.patch<Sobre>(`${environment.apiUrl}/decano/coordinadores/${coordId}/facultad`, { nuevaFacultad: 'Ingeniería' }).subscribe((r) => (patchCoordFacRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(patchCoordFacRes?.exitoso).toBe(true);

        // Estudiante
        let horEstRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/estudiante/horarios`).subscribe((r) => (horEstRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(horEstRes?.exitoso).toBe(true);

        // ATA D6/D7: calendario semanal y solicitudes de sesión simulados
        let calEstRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/estudiante/sesiones/calendario`, { params: { desde: '2026-11-16', hasta: '2026-11-22' } }).subscribe((r) => (calEstRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(calEstRes?.exitoso).toBe(true);

        let calDocRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/docente/sesiones/calendario`, { params: { desde: '2026-11-16', hasta: '2026-11-22' } }).subscribe((r) => (calDocRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(calDocRes?.exitoso).toBe(true);

        for (const ruta of ['coordinador', 'docente']) {
            let solRes: Sobre | undefined;
            httpClient.get<Sobre>(`${environment.apiUrl}/${ruta}/sesiones/solicitudes`, { params: { soloPendientes: 'true', pagina: '1', tamano: '1' } }).subscribe((r) => (solRes = r));
            await vi.advanceTimersByTimeAsync(300);
            expect(solRes?.exitoso).toBe(true);
        }

        let matEstRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/estudiante/materias`).subscribe((r) => (matEstRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(matEstRes?.exitoso).toBe(true);

        let sesMatRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/estudiante/materias/mat-1/sesiones`).subscribe((r) => (sesMatRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(sesMatRes?.exitoso).toBe(true);


        let matrGrupoRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/estudiante/matricular-grupo`, { codigo: 'G-1' }).subscribe((r) => (matrGrupoRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(matrGrupoRes?.exitoso).toBe(true);

        // Coordinador
        let docCoordRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/coordinador/docentes`).subscribe((r) => (docCoordRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(docCoordRes?.exitoso).toBe(true);

        let postDocRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/coordinador/docentes`, { nombres: 'Docente', apellidos: 'Nuevo' }).subscribe((r) => (postDocRes = r));
        await vi.advanceTimersByTimeAsync(350);
        expect(postDocRes?.exitoso).toBe(true);

        const docId = mockStore.docentes[0].id;
        let resumenDocRes: SobreDatos<{
            totalDocentes: number;
        }> | undefined;
        httpClient.get<SobreDatos<{
            totalDocentes: number;
        }>>(`${environment.apiUrl}/coordinador/docentes/resumen`).subscribe((r) => (resumenDocRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(resumenDocRes?.datos.totalDocentes).toBe(mockStore.docentes.length);

        let fichaDocRes: SobreDatos<FichaDocenteMock> | undefined;
        httpClient.get<SobreDatos<FichaDocenteMock>>(`${environment.apiUrl}/coordinador/docentes/${docId}/ficha`).subscribe((r) => (fichaDocRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(fichaDocRes?.datos.historial.length).toBe(2);
        expect(fichaDocRes?.datos.resumen.gruposVigentes).toBe(1);

        let toggleDocRes: Sobre | undefined;
        httpClient.patch<Sobre>(`${environment.apiUrl}/coordinador/docentes/${docId}/toggle`, {}).subscribe((r) => (toggleDocRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(toggleDocRes?.exitoso).toBe(true);

        let planesRes: Sobre | undefined;
        httpClient.get<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio`).subscribe((r) => (planesRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(planesRes?.exitoso).toBe(true);

        let postPlanRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio`, { codigo: 'PLAN-2027', nombre: 'Plan 2027' }).subscribe((r) => (postPlanRes = r));
        await vi.advanceTimersByTimeAsync(350);
        expect(postPlanRes?.exitoso).toBe(true);

        const planId = mockStore.planesEstudio[0].id;
        let putPlanRes: Sobre | undefined;
        httpClient.put<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}`, { nombre: 'Plan 2027 Modificado' }).subscribe((r) => (putPlanRes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(putPlanRes?.exitoso).toBe(true);

        let patchPlanRes: Sobre | undefined;
        httpClient.patch<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/toggle-estado`, {}).subscribe((r) => (patchPlanRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(patchPlanRes?.exitoso).toBe(true);

        const semestresIniciales = mockStore.planesEstudio[0].totalSemestres;
        let postSemRes: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/semestres`, {}).subscribe((r) => (postSemRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(postSemRes?.exitoso).toBe(true);
        expect(mockStore.planesEstudio[0].totalSemestres).toBe(semestresIniciales + 1);

        let delSemRes: Sobre | undefined;
        httpClient.delete<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/semestres/${semestresIniciales + 1}`).subscribe((r) => (delSemRes = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(delSemRes?.exitoso).toBe(true);
        expect(mockStore.planesEstudio[0].totalSemestres).toBe(semestresIniciales);
    });

    it('HU096-HU098: el administrador crea, modifica y elimina períodos en el mock', async () => {
        auth.setMockMode(true);
        const total = mockStore.periodosAcademicos.length;
        let creado: Sobre | undefined;
        httpClient
            .post<Sobre>(`${environment.apiUrl}/admin/periodos-academicos`, { nombre: 'QA-2099-1', fechaInicio: '2099-02-01', fechaFin: '2099-06-30' })
            .subscribe((r) => (creado = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(creado?.exitoso).toBe(true);
        expect(mockStore.periodosAcademicos).toHaveLength(total + 1);

        const id = mockStore.periodosAcademicos[0].id;
        let editado: Sobre | undefined;
        httpClient.put<Sobre>(`${environment.apiUrl}/admin/periodos-academicos/${id}`, { nombre: 'QA-2099-2' }).subscribe((r) => (editado = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(editado?.exitoso).toBe(true);

        let eliminado: Sobre | undefined;
        httpClient.delete<Sobre>(`${environment.apiUrl}/admin/periodos-academicos/${id}`).subscribe((r) => (eliminado = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(eliminado?.exitoso).toBe(true);
        expect(mockStore.periodosAcademicos).toHaveLength(total);
    });

    it('F-RED-05 los endpoints de solicitudes de ingreso ya no los resuelve el mock', async () => {
        auth.setMockMode(true);
        const rutas = [
            ['GET', `${environment.apiUrl}/estudiante/solicitudes-` + 'matricula'],
            ['GET', `${environment.apiUrl}/docente/grupos/grp-mock/solicitudes-` + 'ingreso'],
            ['GET', `${environment.apiUrl}/coordinador/solicitudes-` + 'matricula'],
        ];
        for (const [metodo, url] of rutas) {
            let resultado: unknown;
            let error: HttpErrorResponse | undefined;
            httpClient.request(metodo, url).subscribe({ next: (r) => (resultado = r), error: (e) => (error = e) });
            await vi.advanceTimersByTimeAsync(300);
            // El mock ya no tiene la ruta: responde 501 "Mock route not implemented" (patron del interceptor).
            expect(resultado).toBeUndefined();
            expect([404, 501]).toContain(error?.status ?? 0);
        }
    });

    it('A2-F-08 el mock ya no resuelve POST /estudiante/reclamos (el flujo real es /asistencias/revisiones)', async () => {
        auth.setMockMode(true);
        let resultado: unknown;
        let error: HttpErrorResponse | undefined;
        httpClient
            .post(`${environment.apiUrl}/estudiante/reclamos`, { sesionId: 'ses-1' })
            .subscribe({ next: (r) => (resultado = r), error: (e) => (error = e) });
        await vi.advanceTimersByTimeAsync(400);
        expect(resultado).toBeUndefined();
        expect(error?.status).toBe(501);

        let revision: Sobre | undefined;
        httpClient.post<Sobre>(`${environment.apiUrl}/asistencias/revisiones`, { sesionId: 'ses-1' }).subscribe((r) => (revision = r));
        await vi.advanceTimersByTimeAsync(400);
        expect(revision?.exitoso).toBe(true);
    });

    it('ATA D10: GET /estudiante/faltas-reclamables responde una página con tomas de una misma sesión (sin 501)', async () => {
        auth.setMockMode(true);
        let res: {
            exitoso: boolean;
            elementos: {
                idSesion: string;
                numeroToma: number;
            }[];
            totalElementos: number;
        } | undefined;
        httpClient
            .get<typeof res>(`${environment.apiUrl}/estudiante/faltas-reclamables`, { params: { pagina: 1, tamano: 1 } })
            .subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(400);
        expect(res?.exitoso).toBe(true);
        expect(res?.totalElementos).toBe(2);
        expect(res?.elementos.length).toBe(1);

        httpClient.get<typeof res>(`${environment.apiUrl}/estudiante/faltas-reclamables`).subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(400);
        expect(res?.elementos.map((f) => f.numeroToma)).toEqual([1, 3]);
        expect(new Set(res?.elementos.map((f) => f.idSesion)).size).toBe(1);
    });

    it('PC: GET /docente/reclamos trae numero y punto de control de la toma reclamada y null en los de la sesión completa', async () => {
        auth.setMockMode(true);
        let res: SobreDatos<ReclamoDocenteMock[]> | undefined;
        httpClient.get<SobreDatos<ReclamoDocenteMock[]>>(`${environment.apiUrl}/docente/reclamos`).subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(300);
        const porToma = res!.datos.find((r) => r.id === 'REC-001')!;
        expect(porToma.idToma).toBeTruthy();
        expect(porToma.numeroToma).toBe(2);
        expect(porToma.fechaPuntoControlUtc).toBe('2026-08-10T09:00:00Z');
        const deSesion = res!.datos.find((r) => r.id === 'REC-002')!;
        expect(deSesion.numeroToma).toBeNull();
        expect(deSesion.fechaPuntoControlUtc).toBeNull();
    });

    // CIERRE-W1A: el simulador respeta los parámetros nuevos y entrega el folio como el backend real.
    describe('CIERRE-W1A GET /docente/reclamos filtra y pagina como el backend', () => {
        interface ReclamoFiltrado extends ReclamoDocenteMock {
            nombre: string;
            estadoSolicitud: string;
            estudianteNombre: string;
        }

        function pedir(params: Record<string, string>): SobreDatos<ReclamoFiltrado[]> & {
            total: number;
        } {
            let res: (SobreDatos<ReclamoFiltrado[]> & {
                total: number;
            }) | undefined;
            httpClient
                .get<SobreDatos<ReclamoFiltrado[]> & {
                total: number;
            }>(`${environment.apiUrl}/docente/reclamos`, { params })
                .subscribe((r) => (res = r));
            vi.advanceTimersByTime(300);
            return res!;
        }

        it('entrega el folio en `nombre` (el del backend, no uno armado en la UI)', async () => {
            auth.setMockMode(true);
            const res = pedir({});
            expect(res.datos.length).toBeGreaterThan(0);
            expect(res.datos.every((r) => !!r.nombre)).toBe(true);
            expect(res.datos.find((r) => r.id === 'REC-001')!.nombre).toBe('REC-001');
        });

        it('filtra por estado P/A/R y devuelve el total filtrado', async () => {
            auth.setMockMode(true);
            const total = pedir({}).total;
            const pendientes = pedir({ estado: 'P' });
            expect(pendientes.datos.every((r) => r.estadoSolicitud === 'PENDIENTE')).toBe(true);
            expect(pendientes.total).toBe(pendientes.datos.length);
            expect(pendientes.total).toBeLessThan(total);
        });

        it('filtra por texto (estudiante, asignatura o justificación) sin distinguir mayúsculas', async () => {
            auth.setMockMode(true);
            const res = pedir({ busqueda: 'ZAPATA' });
            expect(res.datos.map((r) => r.id)).toEqual(['REC-001']);
            expect(res.total).toBe(1);
            expect(pedir({ busqueda: 'zzz-sin-coincidencias' }).total).toBe(0);
        });

        it('pagina con pagina y tamano y mantiene el total', async () => {
            auth.setMockMode(true);
            const total = pedir({}).total;
            const primera = pedir({ pagina: '1', tamano: '2' });
            const segunda = pedir({ pagina: '2', tamano: '2' });
            expect(primera.datos).toHaveLength(2);
            expect(segunda.datos).toHaveLength(total - 2);
            expect(primera.total).toBe(total);
            expect(segunda.total).toBe(total);
            expect(primera.datos.map((r) => r.id)).not.toEqual(segunda.datos.map((r) => r.id));
        });

        it('filtra por grupoId: un grupo sin reclamos devuelve lista vacía', async () => {
            auth.setMockMode(true);
            const res = pedir({ grupoId: '3f0c1d2e-0000-4000-8000-0000000000ff' });
            expect(res.datos).toEqual([]);
            expect(res.total).toBe(0);
        });
    });

    describe('CIERRE-W1A GET /docente/grupos/{id}/estudiantes pagina y busca como el backend', () => {
        interface Matricula {
            id: string;
            idEstudiante: string;
            nombreCompleto: string;
            documento: string;
        }

        it('devuelve ApiPageResponse con la página y el total filtrado', async () => {
            auth.setMockMode(true);
            const grupo = mockStore.estudiantesDirectorio.find((e) => e.gruposInscritos?.length)!.gruposInscritos![0];
            const matriculados = mockStore.estudiantesDirectorio.filter((e) => e.gruposInscritos?.includes(grupo));
            let res: SobrePagina<Matricula> | undefined;
            httpClient
                .get<SobrePagina<Matricula>>(`${environment.apiUrl}/docente/grupos/${grupo}/estudiantes`, { params: { pagina: '1', tamano: '1' } })
                .subscribe((r) => (res = r));
            await vi.advanceTimersByTimeAsync(300);

            expect(res!.elementos).toHaveLength(1);
            expect(res!.totalElementos).toBe(matriculados.length);
            expect(res!.totalPaginas).toBe(matriculados.length);
            expect(res!.elementos[0].idEstudiante).toBe(matriculados[0].id);
        });

        it('filtra por nombre o documento y un texto sin coincidencias da cero', async () => {
            auth.setMockMode(true);
            const estudiante = mockStore.estudiantesDirectorio.find((e) => e.gruposInscritos?.length)!;
            const grupo = estudiante.gruposInscritos![0];
            let porDocumento: SobrePagina<Matricula> | undefined;
            let sinResultados: SobrePagina<Matricula> | undefined;
            httpClient
                .get<SobrePagina<Matricula>>(`${environment.apiUrl}/docente/grupos/${grupo}/estudiantes`, { params: { busqueda: estudiante.documento } })
                .subscribe((r) => (porDocumento = r));
            httpClient
                .get<SobrePagina<Matricula>>(`${environment.apiUrl}/docente/grupos/${grupo}/estudiantes`, { params: { busqueda: 'zzz-sin-coincidencias' } })
                .subscribe((r) => (sinResultados = r));
            await vi.advanceTimersByTimeAsync(300);

            expect(porDocumento!.elementos.some((m) => m.idEstudiante === estudiante.id)).toBe(true);
            expect(sinResultados!.elementos).toEqual([]);
            expect(sinResultados!.totalElementos).toBe(0);
        });
    });

    describe('CIERRE-W3M matriz de asistencia, resumen de sesiones y resumen por horas del docente', () => {
        interface FilaMock {
            idEstudiante: string;
            nombreCompleto: string;
            codigoEstadoEstudiante: string;
            celdas: unknown[];
        }
        interface MatrizMock extends SobrePagina<FilaMock> {
            sesiones: unknown[];
            tamanoPagina: number;
        }
        interface ResumenMock {
            estudianteId: string;
            codigoPermanencia: string;
            marca: unknown;
        }

        const grupoConEstudiantes = () => {
            const estudiante = mockStore.estudiantesDirectorio.find((e) => e.gruposInscritos?.length)!;
            const grupo = estudiante.gruposInscritos![0];
            return { estudiante, grupo, matriculados: mockStore.estudiantesDirectorio.filter((e) => e.gruposInscritos?.includes(grupo)) };
        };

        it('la matriz pagina por estudiante con la forma real: encabezado de sesiones, filas con celdas y total filtrado', async () => {
            auth.setMockMode(true);
            const { grupo, matriculados } = grupoConEstudiantes();
            let res: MatrizMock | undefined;
            httpClient
                .get<MatrizMock>(`${environment.apiUrl}/docente/grupos/${grupo}/matriz-asistencia`, { params: { pagina: '1', tamano: '1' } })
                .subscribe((r) => (res = r));
            await vi.advanceTimersByTimeAsync(300);

            expect(res!.exitoso).toBe(true);
            expect(res!.sesiones).toEqual([]);
            expect(res!.elementos).toHaveLength(1);
            expect(res!.elementos[0].celdas).toEqual([]);
            expect(res!.elementos[0].idEstudiante).toBe(matriculados[0].id);
            expect(res!.totalElementos).toBe(matriculados.length);
            expect(res!.tamanoPagina).toBe(1);
        });

        it('la matriz usa pagina 1 de 50 por defecto, filtra por nombre o documento y traduce la matricula activa a A', async () => {
            auth.setMockMode(true);
            const { estudiante, grupo } = grupoConEstudiantes();
            let porDefecto: MatrizMock | undefined;
            let filtrada: MatrizMock | undefined;
            let vacia: MatrizMock | undefined;
            httpClient.get<MatrizMock>(`${environment.apiUrl}/docente/grupos/${grupo}/matriz-asistencia`).subscribe((r) => (porDefecto = r));
            httpClient
                .get<MatrizMock>(`${environment.apiUrl}/docente/grupos/${grupo}/matriz-asistencia`, { params: { busqueda: estudiante.documento } })
                .subscribe((r) => (filtrada = r));
            httpClient
                .get<MatrizMock>(`${environment.apiUrl}/docente/grupos/${grupo}/matriz-asistencia`, { params: { busqueda: 'zzz-sin-coincidencias' } })
                .subscribe((r) => (vacia = r));
            await vi.advanceTimersByTimeAsync(300);

            expect(porDefecto!.numeroPagina).toBe(1);
            expect(porDefecto!.tamanoPagina).toBe(50);
            const fila = filtrada!.elementos.find((e) => e.idEstudiante === estudiante.id)!;
            expect(fila.codigoEstadoEstudiante).toBe(estudiante.estadoMatricula === 'ACTIVO' ? 'A' : 'I');
            expect(vacia!.elementos).toEqual([]);
            expect(vacia!.totalElementos).toBe(0);
        });

        it('el resumen de sesiones entrega ceros y promedio nulo (el mock no tiene sesiones del docente) con los estudiantes activos', async () => {
            auth.setMockMode(true);
            const { grupo, matriculados } = grupoConEstudiantes();
            let res: SobreDatos<Record<string, unknown>> | undefined;
            httpClient.get<SobreDatos<Record<string, unknown>>>(`${environment.apiUrl}/docente/grupos/${grupo}/resumen-sesiones`).subscribe((r) => (res = r));
            await vi.advanceTimersByTimeAsync(300);

            expect(res!.exitoso).toBe(true);
            expect(res!.datos['sesionesProgramadas']).toBe(0);
            expect(res!.datos['idSesionEnCurso']).toBeNull();
            expect(res!.datos['promedioAsistencia']).toBeNull();
            expect(res!.datos['sesiones']).toEqual([]);
            expect(res!.datos['estudiantesActivos']).toBe(matriculados.filter((e) => e.estadoMatricula === 'ACTIVO').length);
        });

        it('el resumen por horas pagina y busca con la misma regla que la matriz', async () => {
            auth.setMockMode(true);
            const { estudiante, grupo } = grupoConEstudiantes();
            let res: SobrePagina<ResumenMock> | undefined;
            httpClient
                .get<SobrePagina<ResumenMock>>(`${environment.apiUrl}/docente/grupos/${grupo}/resumen-asistencia`, { params: { busqueda: estudiante.documento } })
                .subscribe((r) => (res = r));
            await vi.advanceTimersByTimeAsync(300);

            const fila = res!.elementos.find((e) => e.estudianteId === estudiante.id)!;
            expect(fila.codigoPermanencia).toBe('REGULAR');
            expect(fila.marca).toBeNull();
            expect(res!.numeroPagina).toBe(1);
        });
    });

    it('A2-F-08 DELETE /estudiante/reclamos/{id} retira un reclamo pendiente y lo deja RETIRADA', async () => {
        auth.setMockMode(true);
        const copia = JSON.parse(JSON.stringify(mockStore.solicitudesRevision));
        const pendiente = mockStore.solicitudesRevision.find((r) => r.estadoSolicitud === 'PENDIENTE')!;
        let res: Sobre | undefined;
        httpClient.delete<Sobre>(`${environment.apiUrl}/estudiante/reclamos/${pendiente.id}`).subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(res?.exitoso).toBe(true);
        expect(res?.mensaje).toBe('La solicitud de revisión fue retirada.');
        expect(mockStore.solicitudesRevision.find((r) => r.id === pendiente.id)?.estadoSolicitud as string).toBe('RETIRADA');

        let error: HttpErrorResponse | undefined;
        httpClient.delete(`${environment.apiUrl}/estudiante/reclamos/${pendiente.id}`).subscribe({ error: (e) => (error = e) });
        await vi.advanceTimersByTimeAsync(300);
        expect(error?.status).toBe(409);
        mockStore.solicitudesRevision = copia;
    });

    it('HU006 MK-06 simula el perfil propio con sus vínculos', async () => {
        auth.setMockMode(true);
        let perfil: SobreDatos<{
            correo: string;
            vinculos: unknown[];
        }> | undefined;
        httpClient.get<SobreDatos<{
            correo: string;
            vinculos: unknown[];
        }>>(`${environment.apiUrl}/usuarios/perfil`).subscribe((r) => (perfil = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(perfil!.datos.correo).toBe('usuario.mock@uco.edu.co');
        expect(perfil!.datos.vinculos).toHaveLength(1);
    });

    it('HU018 simula el plan de estudios del estudiante con totales coherentes y un semestre vacío', async () => {
        auth.setMockMode(true);
        let planes: SobreDatos<PlanEstudianteMock[]> & {
            total: number;
        } | undefined;
        httpClient.get<SobreDatos<PlanEstudianteMock[]> & {
            total: number;
        }>(`${environment.apiUrl}/estudiante/plan-estudio`).subscribe((r) => (planes = r));
        await vi.advanceTimersByTimeAsync(300);

        expect(planes!.total).toBe(1);
        const plan = planes!.datos[0];
        expect(plan.semestres.map((s) => s.numeroSemestre)).toEqual([1, 2, 3]);
        expect(plan.semestres[1].asignaturas).toEqual([]);
        const asignaturas = plan.semestres.flatMap((s) => s.asignaturas);
        expect(plan.totalAsignaturas).toBe(asignaturas.length);
        expect(plan.totalCreditos).toBe(asignaturas.reduce((suma: number, a) => suma + a.creditos, 0));
        expect(plan.asignaturasCursando).toBe(asignaturas.filter((a) => a.cursando).length);
        expect(plan.creditosCursando).toBe(3);
        expect(plan.totalSemestres).toBe(3);
    });

    describe('HU074 estado de la asignatura en el mock', () => {
        let copia: typeof mockStore.asignaturasPlan;
        const api = environment.apiUrl;
        type Resultado = SobreDatos<{
            estaActivaAsignatura: boolean;
        }> & {
            mensajeUsuario?: string;
        };

        beforeEach(() => {
            auth.setMockMode(true);
            copia = structuredClone(mockStore.asignaturasPlan);
            // Otra prueba (B2NM, desvincular) quita la primera asignatura del plan; se parte de la malla semilla.
            mockStore.asignaturasPlan = structuredClone(MOCK_ASIGNATURAS_PLAN);
        });

        // Se restaura aunque falle una expectativa, para no contaminar las demás pruebas del mock.
        afterEach(() => {
            mockStore.asignaturasPlan = copia;
        });

        const malla = () => {
            let pagina: SobrePagina<{
                idAsignatura: string;
                estaActivaAsignatura: boolean;
            }> | undefined;
            httpClient
                .get<SobrePagina<{
                idAsignatura: string;
                estaActivaAsignatura: boolean;
            }>>(`${api}/coordinador/planes-estudio/PLAN-SIS-2024/asignaturas`, { params: { tamano: 100 } })
                .subscribe((r) => (pagina = r));
            vi.advanceTimersByTime(300);
            return pagina!.elementos.find((a) => a.idAsignatura === 'ASIG-01-02');
        };
        const pedir = (id: string, cuerpo: object) => {
            let resultado: Resultado | undefined;
            httpClient.patch<Resultado>(`${api}/coordinador/asignaturas/${id}/estado`, cuerpo).subscribe((r) => (resultado = r));
            vi.advanceTimersByTime(300);
            return resultado!;
        };

        it('deja el estado pedido, lo refleja en la malla y rechaza la compartida con ASI_006', async () => {
            let resultado = pedir('ASIG-01-02', { estaActiva: false });
            expect(resultado.datos.estaActivaAsignatura).toBe(false);
            expect(resultado.mensajeUsuario).toBe('La asignatura quedó inactiva.');
            expect(malla()?.estaActivaAsignatura).toBe(false);

            resultado = pedir('ASIG-01-02', { estaActiva: true });
            expect(resultado.datos.estaActivaAsignatura).toBe(true);
            expect(resultado.mensajeUsuario).toBe('La asignatura quedó activa.');
            expect(malla()?.estaActivaAsignatura).toBe(true);

            let error: HttpErrorResponse | undefined;
            httpClient.patch(`${api}/coordinador/asignaturas/ASIG-01-01/estado`, { estaActiva: false }).subscribe({ error: (e) => (error = e) });
            await vi.advanceTimersByTimeAsync(300);
            expect(error?.status).toBe(409);
            expect(error?.error.code).toBe('ASI_006');
        });

        it('es idempotente: pedir dos veces el mismo estado no lo revierte', async () => {
            pedir('ASIG-01-02', { estaActiva: false });
            const segunda = pedir('ASIG-01-02', { estaActiva: false });
            expect(segunda.datos.estaActivaAsignatura).toBe(false);
            expect(segunda.mensajeUsuario).toBe('La asignatura quedó inactiva.');
            expect(malla()?.estaActivaAsignatura).toBe(false);
        });

        it('sin cuerpo alterna el estado, como el backend', async () => {
            expect(pedir('ASIG-01-02', {}).datos.estaActivaAsignatura).toBe(false);
            expect(pedir('ASIG-01-02', {}).datos.estaActivaAsignatura).toBe(true);
        });
    });

    it('B2NM el mock responde páginas, asociables, carácter y programas del grupo con la forma del backend', async () => {
        auth.setMockMode(true);
        const api = environment.apiUrl;
        let planes: SobrePagina<{
            id: string;
            idPrograma: string;
        }> | undefined;
        httpClient.get<SobrePagina<{
            id: string;
            idPrograma: string;
        }>>(`${api}/coordinador/planes-estudio`, { params: { pagina: 1, tamano: 100 } }).subscribe((r) => (planes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(planes!.exitoso).toBe(true);
        expect(Array.isArray(planes!.elementos)).toBe(true);
        expect(planes!.totalPaginas).toBe(1);
        expect(planes!.elementos[0].idPrograma).toBe('PRG-MOCK-1');

        const planId = planes!.elementos[0].id;
        let malla: SobrePagina<{
            idAsignatura: string;
            codigoCaracter: string;
        }> | undefined;
        httpClient.get<SobrePagina<{
            idAsignatura: string;
            codigoCaracter: string;
        }>>(`${api}/coordinador/planes-estudio/${planId}/asignaturas`).subscribe((r) => (malla = r));
        await vi.advanceTimersByTimeAsync(300);
        if (malla!.elementos.length > 0) {
            expect(malla!.elementos[0].idAsignatura).toBeTruthy();
            expect(['OBL', 'OPT']).toContain(malla!.elementos[0].codigoCaracter);
        }

        let caracteres: SobreDatos<{
            codigo: string;
        }[]> | undefined;
        httpClient.get<SobreDatos<{
            codigo: string;
        }[]>>(`${api}/coordinador/caracteres-asignatura`).subscribe((r) => (caracteres = r));
        await vi.advanceTimersByTimeAsync(200);
        expect(caracteres!.datos.map((c) => c.codigo)).toEqual(['OBL', 'OPT']);

        let asociables: SobrePagina<unknown> | undefined;
        httpClient.get<SobrePagina<unknown>>(`${api}/coordinador/planes-estudio/${planId}/asignaturas-asociables`, { params: { busqueda: 'prueb' } }).subscribe((r) => (asociables = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(asociables!.elementos).toHaveLength(1);

        let asociada: Sobre | undefined;
        httpClient.post<Sobre>(`${api}/coordinador/planes-estudio/${planId}/asignaturas-asociadas`, { idAsignatura: 'ASG-EXT-1', semestreNumero: 1, codigoCaracter: 'OBL' }).subscribe((r) => (asociada = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(asociada!.exitoso).toBe(true);

        let programas: SobreDatos<{
            idPrograma: string;
        }[]> | undefined;
        httpClient.get<SobreDatos<{
            idPrograma: string;
        }[]>>(`${api}/grupos/grp-1/programas`).subscribe((r) => (programas = r));
        await vi.advanceTimersByTimeAsync(200);
        expect(programas!.datos[0].idPrograma).toBe('PRG-MOCK-1');

        let estudiantes: SobrePagina<{
            nombrePrograma: string;
        }> | undefined;
        httpClient.get<SobrePagina<{
            nombrePrograma: string;
        }>>(`${api}/coordinador/estudiantes`).subscribe((r) => (estudiantes = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(estudiantes!.elementos[0].nombrePrograma).toBeTruthy();

        let decano: SobrePagina<{
            codigoCaracter: string;
        }> | undefined;
        httpClient.get<SobrePagina<{
            codigoCaracter: string;
        }>>(`${api}/decano/planes-estudio/PLAN-1/asignaturas`, { params: { caracter: 'OPT', pagina: 1, tamano: 9 } }).subscribe((r) => (decano = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(decano!.elementos.map((a) => a.codigoCaracter)).toEqual(['OPT']);
        expect(decano!.totalElementos).toBe(1);
    });

    it('B2NM el mock desvincula una asignatura del plan', async () => {
        auth.setMockMode(true);
        const planId = Object.keys(mockStore.asignaturasPlan)[0];
        const asig = mockStore.asignaturasPlan[planId][0];
        let res: Sobre | undefined;
        httpClient.delete<Sobre>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas/${asig.id}`).subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(res!.exitoso).toBe(true);
        expect(mockStore.asignaturasPlan[planId].some((a) => a.id === asig.id)).toBe(false);
    });

    it('HU051 RT-09 simula el retiro de un estudiante por el docente', async () => {
        auth.setMockMode(true);
        let res: Sobre | undefined;
        httpClient
            .post<Sobre>(`${environment.apiUrl}/docente/grupos/grp-1/estudiantes/est-1/retiro`, { motivo: 'Motivo QA' })
            .subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(res?.exitoso).toBe(true);
    });

    it('F-DEC-003 & §11.3: /decano/sesiones devuelve ApiPageResponse y filtra por idGrupo', async () => {
        auth.setMockMode(true);
        let res: SobrePagina<{
            idGrupo: string;
        }> | undefined;
        httpClient.get<SobrePagina<{
            idGrupo: string;
        }>>(`${environment.apiUrl}/decano/sesiones?idGrupo=GRP-MOCK-1`).subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(res!.elementos).toBeDefined();
        expect(res!.numeroPagina).toBe(1);
        expect(res!.totalElementos).toBeDefined();
        expect(res!.elementos.length).toBeGreaterThan(0);
        expect(res!.elementos[0].idGrupo).toBe('GRP-MOCK-1');
    });

    it('F-DEC-003: GET /decano/grupos/{id} devuelve el detalle del grupo', async () => {
        auth.setMockMode(true);
        let res: SobreDatos<{
            id: string;
        }> | undefined;
        httpClient.get<SobreDatos<{
            id: string;
        }>>(`${environment.apiUrl}/decano/grupos/GRP-MOCK-1`).subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(res!.exitoso).toBe(true);
        expect(res!.datos.id).toBe('GRP-MOCK-1');
    });
    it('simula los programas del decano y los catálogos de programa que consulta su inicio', async () => {
        auth.setMockMode(true);

        let programas: (SobreDatos<{
            id: string;
            estaActivo: boolean;
            nombreFacultad: string | null;
        }[]> & {
            total?: number;
        }) | undefined;
        httpClient
            .get<typeof programas>(`${environment.apiUrl}/decano/programas`, { params: { estaActivo: true, pagina: 1, tamano: 100 } })
            .subscribe((r) => (programas = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(programas!.exitoso).toBe(true);
        expect(programas!.datos.length).toBeGreaterThan(0);
        expect(programas!.datos.every((p) => p.estaActivo)).toBe(true);
        expect(programas!.total).toBe(programas!.datos.length);

        // Los catálogos son arreglos simples (sin sobre), como los entrega el backend real.
        for (const catalogo of ['tipos-programa', 'modalidades-programa', 'jornadas-programa']) {
            let lista: {
                id: string;
                codigo: string;
                nombre: string;
            }[] | undefined;
            httpClient.get<{
                id: string;
                codigo: string;
                nombre: string;
            }[]>(`${environment.apiUrl}/${catalogo}`).subscribe((r) => (lista = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(Array.isArray(lista), catalogo).toBe(true);
            expect(lista!.length, catalogo).toBeGreaterThan(0);
            expect(Object.keys(lista![0]).sort(), catalogo).toEqual(['codigo', 'id', 'nombre']);
        }
    });

    it('el filtro de programas del decano respeta nombre, estado y paginación', async () => {
        auth.setMockMode(true);
        let porNombre: SobreDatos<{
            nombre: string;
        }[]> | undefined;
        httpClient
            .get<SobreDatos<{
            nombre: string;
        }[]>>(`${environment.apiUrl}/decano/programas`, { params: { nombre: 'industrial', pagina: 1, tamano: 10 } })
            .subscribe((r) => (porNombre = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(porNombre!.datos.map((p) => p.nombre)).toEqual(['Ingeniería Industrial']);

        let inactivos: SobreDatos<unknown[]> | undefined;
        httpClient.get<SobreDatos<unknown[]>>(`${environment.apiUrl}/decano/programas`, { params: { estaActivo: false } }).subscribe((r) => (inactivos = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(inactivos!.datos).toEqual([]);

        let pagina: (SobreDatos<unknown[]> & {
            total?: number;
        }) | undefined;
        httpClient.get<typeof pagina>(`${environment.apiUrl}/decano/programas`, { params: { pagina: 2, tamano: 1 } }).subscribe((r) => (pagina = r));
        await vi.advanceTimersByTimeAsync(250);
        expect(pagina!.datos).toHaveLength(1);
        expect(pagina!.total).toBeGreaterThan(1);
    });

    describe('CIERRE-W2A: el simulador respeta los parámetros nuevos del coordinador', () => {
        it('GET /coordinador/grupos responde ApiPageResponse con franjas y filtra por búsqueda', async () => {
            auth.setMockMode(true);
            let todos: SobrePagina<{
                nombreAsignatura: string;
                franjas: unknown[];
                nombreProgramaResponsable: string;
                esResponsable: boolean;
            }> | undefined;
            httpClient.get<typeof todos>(`${environment.apiUrl}/coordinador/grupos`, { params: { pagina: 1, tamano: 10 } }).subscribe((r) => (todos = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(todos!.totalElementos).toBe(1);
            expect(todos!.elementos[0].franjas).toHaveLength(1);
            expect(todos!.elementos[0].nombreProgramaResponsable).toBe('Ingeniería de Sistemas');
            expect(todos!.elementos[0].esResponsable).toBe(true);

            let ninguno: SobrePagina<unknown> | undefined;
            httpClient.get<typeof ninguno>(`${environment.apiUrl}/coordinador/grupos`, { params: { busqueda: 'zzz' } }).subscribe((r) => (ninguno = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(ninguno!.totalElementos).toBe(0);
        });

        it('GET /coordinador/asignaturas filtra por carácter (código) y búsqueda y pagina', async () => {
            auth.setMockMode(true);
            let todas: SobrePagina<{
                codigoCaracter: string;
                codigo: string;
            }> | undefined;
            httpClient.get<typeof todas>(`${environment.apiUrl}/coordinador/asignaturas`, { params: { pagina: 1, tamano: 100 } }).subscribe((r) => (todas = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(todas!.totalElementos).toBeGreaterThan(0);

            let optativas: typeof todas;
            httpClient.get<typeof todas>(`${environment.apiUrl}/coordinador/asignaturas`, { params: { caracter: 'OPT', pagina: 1, tamano: 100 } }).subscribe((r) => (optativas = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(optativas!.elementos.every((a) => a.codigoCaracter === 'OPT')).toBe(true);
            expect(optativas!.totalElementos).toBeLessThan(todas!.totalElementos);

            let porCodigo: typeof todas;
            const codigo = todas!.elementos[0].codigo;
            httpClient.get<typeof todas>(`${environment.apiUrl}/coordinador/asignaturas`, { params: { busqueda: codigo.toLowerCase() } }).subscribe((r) => (porCodigo = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(porCodigo!.elementos.every((a) => a.codigo === codigo || a.codigo.toLowerCase().includes(codigo.toLowerCase()))).toBe(true);
        });

        it('GET /coordinador/periodos-academicos trae estado en cada período y filtra por estado', async () => {
            auth.setMockMode(true);
            let todos: SobreDatos<{
                estado: string;
            }[]> | undefined;
            httpClient.get<typeof todos>(`${environment.apiUrl}/coordinador/periodos-academicos`).subscribe((r) => (todos = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(todos!.datos.every((p) => ['PLANEACION', 'ACTIVO', 'CERRADO'].includes(p.estado))).toBe(true);

            let activos: typeof todos;
            httpClient.get<typeof todos>(`${environment.apiUrl}/coordinador/periodos-academicos`, { params: { estado: 'activo' } }).subscribe((r) => (activos = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(activos!.datos.length).toBeGreaterThan(0);
            expect(activos!.datos.every((p) => p.estado === 'ACTIVO')).toBe(true);
        });

        it('DEC-081: GET/POST/DELETE de recesos del período (409 si ya canceló clases, 400 fuera del período, 409 repetido)', async () => {
            auth.setMockMode(true);
            interface Receso {
                id: string;
                fecha: string;
                motivo: string;
                estaAplicado: boolean;
                puedeRetirarse: boolean;
            }
            const base = `${environment.apiUrl}/admin/periodos-academicos/PER-2027-1/recesos`;
            let lista: SobreDatos<Receso[]> | undefined;
            httpClient.get<typeof lista>(base).subscribe((r) => (lista = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(lista!.datos.some((r) => r.puedeRetirarse && !r.estaAplicado)).toBe(true);

            let creado: (SobreDatos<{
                id: string;
                sesionesCanceladas: number;
            }> & {
                mensajeUsuario?: string;
            }) | undefined;
            httpClient.post<typeof creado>(base, { fecha: '2027-04-02', motivo: 'Viernes Santo' }).subscribe((r) => (creado = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(creado!.datos.id).toBeTruthy();

            let rechazo: HttpErrorResponse | undefined;
            httpClient.post(base, { fecha: '2027-04-02', motivo: 'Otra vez' }).subscribe({ error: (e) => (rechazo = e) });
            await vi.advanceTimersByTimeAsync(250);
            expect(rechazo!.status).toBe(409);
            httpClient.post(base, { fecha: '2030-01-01', motivo: 'Lejos' }).subscribe({ error: (e) => (rechazo = e) });
            await vi.advanceTimersByTimeAsync(250);
            expect(rechazo!.status).toBe(400);
            httpClient.post(base, { fecha: '2027-04-05', motivo: '   ' }).subscribe({ error: (e) => (rechazo = e) });
            await vi.advanceTimersByTimeAsync(250);
            expect(rechazo!.status).toBe(400);

            httpClient.delete(`${base}/${creado!.datos.id}`).subscribe();
            await vi.advanceTimersByTimeAsync(250);
            httpClient.delete(`${environment.apiUrl}/admin/periodos-academicos/PER-2026-2/recesos/REC-MOCK-1`).subscribe({ error: (e) => (rechazo = e) });
            await vi.advanceTimersByTimeAsync(250);
            expect(rechazo!.status).toBe(409);
            httpClient.delete(`${base}/no-existe`).subscribe({ error: (e) => (rechazo = e) });
            await vi.advanceTimersByTimeAsync(250);
            expect(rechazo!.status).toBe(404);
            httpClient.get(`${environment.apiUrl}/coordinador/periodos-academicos/PER-NO/recesos`).subscribe({ error: (e) => (rechazo = e) });
            await vi.advanceTimersByTimeAsync(250);
            expect(rechazo!.status).toBe(404);

            let consulta: typeof lista;
            httpClient.get<typeof lista>(`${environment.apiUrl}/coordinador/periodos-academicos/PER-2026-2/recesos`).subscribe((r) => (consulta = r));
            await vi.advanceTimersByTimeAsync(250);
            expect(consulta!.datos.map((r) => r.id)).toContain('REC-MOCK-1');
        });

        it('DEC-081: la previsualización simulada marca CANCELADA_POR_RECESO con motivo y aviso informativo REC_011', async () => {
            auth.setMockMode(true);
            interface Previsualizacion {
                resumenPeriodo: {
                    sesionesEnReceso: number;
                };
                recesos: {
                    fecha: string;
                    motivo: string;
                }[];
                sesiones: {
                    estado: string;
                    motivoReceso: string | null;
                }[];
                conflictos: {
                    codigo: string;
                    severidad: string;
                }[];
            }
            let r: SobreDatos<Previsualizacion> | undefined;
            httpClient
                .post<typeof r>(`${environment.apiUrl}/coordinador/grupos/previsualizacion-horario`, {
                idPeriodoAcademico: 'PER-2026-2',
                franjas: [{ dia: 'JU', horaInicio: '07:00', horaFin: '09:00' }],
            })
                .subscribe((x) => (r = x));
            await vi.advanceTimersByTimeAsync(300);
            expect(r!.datos.resumenPeriodo.sesionesEnReceso).toBe(r!.datos.recesos.length);
            const canceladas = r!.datos.sesiones.filter((s) => s.estado === 'CANCELADA_POR_RECESO');
            expect(canceladas.length).toBe(r!.datos.resumenPeriodo.sesionesEnReceso);
            expect(canceladas.every((s) => !!s.motivoReceso?.startsWith('Receso académico: '))).toBe(true);
            expect(r!.datos.conflictos.length > 0 ? r!.datos.conflictos[0].severidad : 'INFORMATIVO').toBe('INFORMATIVO');

            // Sin recesos en el período: sin conflicto y sin sesiones canceladas.
            let sin: typeof r;
            httpClient.post<typeof sin>(`${environment.apiUrl}/coordinador/grupos/previsualizacion-horario`, { idPeriodoAcademico: 'PER-2026-1' }).subscribe((x) => (sin = x));
            await vi.advanceTimersByTimeAsync(300);
            expect(sin!.datos.resumenPeriodo.sesionesEnReceso).toBe(0);
            expect(sin!.datos.conflictos).toEqual([]);
        });

        it('GET /coordinador/planes-estudio filtra por estaActivo con el total del filtro', async () => {
            auth.setMockMode(true);
            let todos: SobrePagina<unknown> | undefined;
            httpClient.get<typeof todos>(`${environment.apiUrl}/coordinador/planes-estudio`).subscribe((r) => (todos = r));
            await vi.advanceTimersByTimeAsync(300);
            let inactivos: typeof todos;
            httpClient.get<typeof todos>(`${environment.apiUrl}/coordinador/planes-estudio`, { params: { estaActivo: false } }).subscribe((r) => (inactivos = r));
            await vi.advanceTimersByTimeAsync(300);
            let activos: typeof todos;
            httpClient.get<typeof todos>(`${environment.apiUrl}/coordinador/planes-estudio`, { params: { estaActivo: true, pagina: 1, tamano: 1 } }).subscribe((r) => (activos = r));
            await vi.advanceTimersByTimeAsync(300);
            expect(activos!.totalElementos + inactivos!.totalElementos).toBe(todos!.totalElementos);
        });
    });

    it('TD-112: el catálogo de tipos de programa del administrador se simula con la forma del backend (antes caía en 501)', async () => {
        auth.setMockMode(true);
        let respuesta: SobreDatos<{
            id: string;
            codigo: string;
            nombre: string;
            activo: boolean;
        }[]> | undefined;
        httpClient.get<SobreDatos<{
            id: string;
            codigo: string;
            nombre: string;
            activo: boolean;
        }[]>>(`${environment.apiUrl}/admin/tipos-programa`)
            .subscribe((r) => (respuesta = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(respuesta?.exitoso).toBe(true);
        expect(respuesta?.datos.map((t) => t.codigo)).toEqual(['PREGRADO', 'POSGRADO']);
    });

    it('PAG-SERVIDOR lote 1: simula «Mis materias» paginado con búsqueda sin tildes', async () => {
        auth.setMockMode(true);
        const primera = mockStore.materiasEstudiante[0];
        let todas: SobrePagina<{
            nombreAsignatura: string;
        }> | undefined;
        httpClient.get<SobrePagina<{
            nombreAsignatura: string;
        }>>(`${environment.apiUrl}/estudiante/materias/paginadas`, { params: { pagina: 1, tamano: 1 } })
            .subscribe((r) => (todas = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(todas?.elementos).toHaveLength(1);
        expect(todas?.totalElementos).toBe(mockStore.materiasEstudiante.length);

        let filtradas: SobrePagina<{
            nombreAsignatura: string;
        }> | undefined;
        const busqueda = primera.nombre.normalize('NFD').replace(/[̀-ͯ]/g, '').toLowerCase();
        httpClient.get<SobrePagina<{
            nombreAsignatura: string;
        }>>(`${environment.apiUrl}/estudiante/materias/paginadas`, { params: { busqueda, pagina: 1, tamano: 50 } })
            .subscribe((r) => (filtradas = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(filtradas?.elementos.map((m) => m.nombreAsignatura)).toContain(primera.nombre);

        let ninguna: SobrePagina<unknown> | undefined;
        httpClient.get<SobrePagina<unknown>>(`${environment.apiUrl}/estudiante/materias/paginadas`, { params: { busqueda: 'zzz-no-existe' } })
            .subscribe((r) => (ninguna = r));
        await vi.advanceTimersByTimeAsync(300);
        expect(ninguna?.totalElementos).toBe(0);
    });
    it('PAG-SERVIDOR lote 4: simula períodos paginados (búsqueda, estado, más reciente primero) e historial de cierres', async () => {
        auth.setMockMode(true);
        const pedir = <T>(ruta: string, params: Record<string, string>): SobrePagina<T> | undefined => {
            let res: SobrePagina<T> | undefined;
            httpClient.get<SobrePagina<T>>(`${environment.apiUrl}${ruta}`, { params }).subscribe((r) => (res = r));
            vi.advanceTimersByTime(300);
            return res;
        };
        const total = mockStore.periodosAcademicos.length;
        const todos = pedir<{
            fechaInicio: string;
        }>('/coordinador/periodos-academicos/paginados', { pagina: '1', tamano: '100' });
        expect(todos?.totalElementos).toBe(total);
        const fechas = (todos?.elementos ?? []).map((p) => p.fechaInicio ?? '');
        expect(fechas).toEqual([...fechas].sort((a, b) => b.localeCompare(a)));
        const activos = mockStore.periodosAcademicos.filter((p) => p.estado === 'ACTIVO').length;
        expect(pedir('/coordinador/periodos-academicos/paginados', { estado: 'activo' })?.totalElementos).toBe(activos);
        expect(pedir('/coordinador/periodos-academicos/paginados', { busqueda: 'zzz-no-existe' })?.totalElementos).toBe(0);

        expect(pedir('/admin/cierre-masivo/historial/paginado', { pagina: '1', tamano: '10' })?.totalElementos).toBe(mockStore.reportesCierre.length);
    });
    it('E2E P3 F5: simula los indicadores de facultades coherentes con el almacén', async () => {
        auth.setMockMode(true);
        let res: {
            datos: {
                total: number;
                activas: number;
                inactivas: number;
                conDecano: number;
            };
        } | undefined;
        httpClient
            .get<{
            datos: {
                total: number;
                activas: number;
                inactivas: number;
                conDecano: number;
            };
        }>(`${environment.apiUrl}/admin/facultades/indicadores`)
            .subscribe((r) => (res = r));
        await vi.advanceTimersByTimeAsync(300);
        const activas = mockStore.facultades.filter((f) => f.estado === 'ACTIVO').length;
        expect(res?.datos.total).toBe(mockStore.facultades.length);
        expect(res?.datos.activas).toBe(activas);
        expect(res?.datos.inactivas).toBe(mockStore.facultades.length - activas);
        expect(res?.datos.conDecano).toBeLessThanOrEqual(mockStore.facultades.length);
    });
    it('PAG-SERVIDOR lote 3: simula facultades, decanos y áreas paginados con búsqueda y estado', async () => {
        auth.setMockMode(true);
        const pedir = <T>(ruta: string, params: Record<string, string>): SobrePagina<T> | undefined => {
            let res: SobrePagina<T> | undefined;
            httpClient.get<SobrePagina<T>>(`${environment.apiUrl}${ruta}`, { params }).subscribe((r) => (res = r));
            vi.advanceTimersByTime(300);
            return res;
        };
        const facultad = mockStore.facultades.find((f) => !!f.nombre)!;
        const facultades = pedir<{
            nombre: string;
        }>('/admin/facultades/paginadas', { pagina: '1', tamano: '1' });
        expect(facultades?.elementos).toHaveLength(Math.min(1, mockStore.facultades.length));
        expect(facultades?.totalElementos).toBe(mockStore.facultades.length);
        const busquedaFacultad = facultad.nombre.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase();
        expect(pedir<{
            nombre: string;
        }>('/admin/facultades/paginadas', { busqueda: busquedaFacultad })?.totalElementos).toBeGreaterThan(0);
        const activas = mockStore.facultades.filter((f) => f.estado === 'ACTIVO').length;
        expect(pedir('/admin/facultades/paginadas', { estaActiva: 'true' })?.totalElementos).toBe(activas);
        expect(pedir('/admin/facultades/paginadas', { estaActiva: 'false' })?.totalElementos).toBe(mockStore.facultades.length - activas);

        const decano = mockStore.decanos.find((d) => !!d.numeroIdentificacion)!;
        expect(pedir('/admin/decanos/paginados', {})?.totalElementos).toBe(mockStore.decanos.length);
        expect(pedir('/admin/decanos/paginados', { busqueda: String(decano.numeroIdentificacion) })?.totalElementos).toBeGreaterThan(0);
        const decanosActivos = mockStore.decanos.filter((d) => d.estado === 'ACTIVO').length;
        expect(pedir('/admin/decanos/paginados', { estaActivo: 'true' })?.totalElementos).toBe(decanosActivos);

        expect(pedir('/admin/areas/paginadas', {})?.totalElementos).toBe(mockStore.areasConocimiento.length);
        expect(pedir('/admin/areas/paginadas', { busqueda: 'zzz-no-existe' })?.totalElementos).toBe(0);
    });
});
