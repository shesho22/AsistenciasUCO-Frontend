import { HttpClient, HttpErrorResponse, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { Router } from '@angular/router';
import { environment } from '../../../environments/environment';
import { AuthService } from '../services/auth.service';
import { mockBackendInterceptor } from './mock-backend.interceptor';
import { MOCK_SOLICITUDES_REVISION } from '../mocks/role-management.mock';
import { RUTAS_GET_FRONTEND } from './rutas-get-frontend.generated';

/**
 * TD-112: el simulador debe atender cada GET que el frontend llama al backend real (la lista sale de
 * scripts/check-simulador-rutas.mjs --write; la divergencia con el backend la detecta ese mismo script contra el
 * access-catalog). Una ruta sin simular termina en 501 MOCK_ROUTE_NOT_IMPLEMENTED y la pantalla que la pide avisa al usuario.
 *
 * NO_SIMULADAS lista las que aun no se simulan y su motivo; al simular una ruta hay que quitarla de aqui (la prueba
 * falla si una ruta listada ya se atiende).
 */
const NO_SIMULADAS = new Map<string, string>([
    // El servicio responde con datos locales cuando `useMocks`/`useFrontendMocks` (la peticion no llega al interceptor).
    ['/api/v1/docente/grupos', 'course.service: datos locales con useMocks'],
    ['/api/v1/decano/grupos', 'course.service: datos locales con useMocks'],
    ['/api/v1/docente/asignaturas', 'course.service: datos locales con useMocks'],
    ['/api/v1/grupos/{p}/estudiantes', 'student.service: datos locales con useFrontendMocks'],
    ['/api/v1/grupos/{p}/estudiantes/busqueda', 'student.service: datos locales con useFrontendMocks'],
    // Sin pantalla que la pida (codigo muerto en el frontend): no vale simularla.
    ['/api/v1/grupos', 'GroupService.getAllGroups no lo usa ninguna pantalla'],
    ['/api/v1/estudiantes/{p}', 'StudentService.getEstudiante no lo usa ninguna pantalla'],
    // Se piden al abrir un detalle o descargar, no al cargar la pantalla; requieren cuerpos ricos o binarios (TD-112 abierta).
    ['/api/v1/docente/reclamos/{p}', 'detalle del reclamo (modal): falta la forma DetalleReclamoDocenteResponse'],
    ['/api/v1/coordinador/estudiantes/{p}/ficha', 'ficha del estudiante (modal): falta la forma FichaEstudiante'],
    ['/api/v1/archivos/{p}', 'descarga binaria de un soporte'],
    ['/api/v1/grupos/{p}/reportes/asistencia-excel', 'descarga binaria de la planilla'],
]);

const ID_EJEMPLO = '11111111-1111-4111-8111-111111111111';

describe('mockBackendInterceptor: cobertura de rutas GET del frontend (TD-112)', () => {
    beforeEach(() => {
        vi.useFakeTimers();
    });
    afterEach(() => {
        vi.useRealTimers();
    });
    let httpClient: HttpClient;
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
        auth = TestBed.inject(AuthService);
        auth.setMockMode(true);
        auth.loginAsMockUser('DOCENTE', false);
    });

    afterEach(() => localStorage.removeItem('USE_MOCKS'));

    /** URLs concretas de una ruta: el primer segmento `{p}` es el rol (`${segmento}/...`) y se prueba con cada uno. */
    function resolver(ruta: string): string[] {
        // `/api/v1/...` o `/api/v2/...` -> URL del entorno; la base de v1 y v2 es la misma en el simulador.
        const [, version, ...resto] = ruta.split('/').filter(Boolean);
        const base = version === 'v2' ? environment.apiV2Url : environment.apiUrl;
        const roles = resto[0] === '{p}' ? ['admin', 'coordinador', 'docente', 'estudiante'] : [resto[0]];
        return roles.map((rol) => `${base}/${[rol, ...resto.slice(1)].join('/').replace(/\{p\}/g, ID_EJEMPLO)}`);
    }

    function estadoDe(url: string): {
        status: number;
        code?: string;
    } {
        let resultado: {
            status: number;
            code?: string;
        } | undefined;
        httpClient.get(url, { observe: 'response' }).subscribe({
            next: (r) => (resultado = { status: r.status }),
            error: (e: HttpErrorResponse) => (resultado = { status: e.status, code: (e.error as {
                    code?: string;
                } | null)?.code }),
        });
        vi.advanceTimersByTime(1000);
        return resultado ?? { status: -1 };
    }

    function sinSimular(ruta: string): boolean {
        // Una ruta con rol dinamico esta atendida si alguno de sus roles lo esta.
        return resolver(ruta).every((url) => {
            const { status, code } = estadoDe(url);
            return status === 501 && code === 'MOCK_ROUTE_NOT_IMPLEMENTED';
        });
    }

    it('NO_SIMULADAS solo lista rutas que el frontend llama', () => {
        for (const ruta of NO_SIMULADAS.keys()) {
            expect(RUTAS_GET_FRONTEND, ruta).toContain(ruta);
        }
    });

    it('la lista generada no esta vacia', () => {
        expect(RUTAS_GET_FRONTEND.length).toBeGreaterThan(50);
    });

    for (const ruta of RUTAS_GET_FRONTEND) {
        it(`atiende GET ${ruta}`, async () => {
            const sinAtender = sinSimular(ruta);
            if (NO_SIMULADAS.has(ruta)) {
                expect(sinAtender, `GET ${ruta} ya se simula: quitala de NO_SIMULADAS`).toBe(true);
            }
            else {
                expect(sinAtender, `GET ${ruta} cae en 501 MOCK_ROUTE_NOT_IMPLEMENTED`).toBe(false);
            }
        });
    }

    describe('formas del backend real', () => {
        function obtener<T>(ruta: string, params: Record<string, string> = {}): {
            cuerpo?: T;
            error?: HttpErrorResponse;
        } {
            const salida: {
                cuerpo?: T;
                error?: HttpErrorResponse;
            } = {};
            httpClient.get<T>(ruta, { params }).subscribe({ next: (c) => (salida.cuerpo = c), error: (e: HttpErrorResponse) => (salida.error = e) });
            vi.advanceTimersByTime(1000);
            return salida;
        }

        it('GET /sesiones/grupo/{id} v2 devuelve la lista vacia del grupo y /sesiones/{id} un 404 con mensaje', async () => {
            const lista = obtener<{
                exitoso: boolean;
                datos: unknown[];
                total: number;
            }>(`${environment.apiV2Url}/sesiones/grupo/${ID_EJEMPLO}`);
            expect(lista.cuerpo?.exitoso).toBe(true);
            expect(lista.cuerpo?.datos).toEqual([]);
            expect(lista.cuerpo?.total).toBe(0);
            const una = obtener(`${environment.apiV2Url}/sesiones/${ID_EJEMPLO}`);
            expect(una.error?.status).toBe(404);
            expect((una.error?.error as {
                message: string;
            }).message).toContain('sesión');
        });

        it('GET /configuracion/reclamos trae los campos de ConfiguracionReclamosDTO', async () => {
            const r = obtener<{
                datos: Record<string, unknown>;
            }>(`${environment.apiUrl}/configuracion/reclamos`);
            expect(Object.keys(r.cuerpo?.datos ?? {}).sort()).toEqual(['diasLimiteJustificacion', 'limiteSubidasPorMinuto', 'maximoSoportes', 'tamanioMaximoBytes', 'tiposPermitidos']);
        });

        it('las bandejas de revision de cancelacion responden ApiPageResponse', async () => { for (const rol of ['docente', 'coordinador', 'decano']) {
            const r = obtener<{
                exitoso: boolean;
                elementos: unknown[];
                numeroPagina: number;
                totalElementos: number;
            }>(`${environment.apiUrl}/${rol}/revisiones-cancelacion`, { pagina: '1', tamano: '10' });
            expect(r.cuerpo?.exitoso, rol).toBe(true);
            expect(r.cuerpo?.elementos, rol).toEqual([]);
            expect(r.cuerpo?.numeroPagina, rol).toBe(1);
            expect(r.cuerpo?.totalElementos, rol).toBe(0);
        } });

        it('el padron del grupo trae el estado de matricula como el backend (A/I y nombre institucional)', async () => {
            const r = obtener<{
                elementos: {
                    codigoEstado: string;
                    nombreEstado: string;
                }[];
            }>(`${environment.apiUrl}/docente/grupos/crs-1/estudiantes`, { pagina: '1', tamano: '50' });
            expect(r.cuerpo?.elementos.length).toBeGreaterThan(0);
            for (const fila of r.cuerpo?.elementos ?? []) {
                expect(['A', 'I']).toContain(fila.codigoEstado);
                expect(['Activo', 'Inactivo']).toContain(fila.nombreEstado);
            }
        });

        it('los reclamos del docente se filtran por grupoId (cada reclamo del simulador trae el id del grupo)', async () => {
            // El mockStore es un singleton compartido con otras pruebas: se valida la semilla y el filtro, no el total.
            expect(MOCK_SOLICITUDES_REVISION.every((r) => !!r.grupoId)).toBe(true);
            const delGrupo = obtener<{
                datos: {
                    grupoId?: string;
                }[];
            }>(`${environment.apiUrl}/docente/reclamos`, { grupoId: 'crs-1', tamano: '50' });
            expect(delGrupo.cuerpo?.datos.length).toBeGreaterThan(0);
            expect(delGrupo.cuerpo?.datos.every((r) => r.grupoId === 'crs-1')).toBe(true);
            const ajeno = obtener<{
                datos: unknown[];
            }>(`${environment.apiUrl}/docente/reclamos`, { grupoId: 'crs-999', tamano: '50' });
            expect(ajeno.cuerpo?.datos).toEqual([]);
        });
    });
});
