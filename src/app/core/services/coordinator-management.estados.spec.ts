import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CoordinatorManagementService, normalizarEstudianteDirectorio } from './coordinator-management.service';
import { environment } from '../../../environments/environment';
import { paginaApi, porUrl } from '../testing/pagina-api';
import { AsignaturaPlanItem, PeriodoAcademicoItem } from '../models/role-management.model';

describe('CoordinatorManagementService: cachés de períodos y asignaturas, recesos y directorio', () => {
    let service: CoordinatorManagementService;
    let http: HttpTestingController;

    const periodo = (id: string, nombre: string): PeriodoAcademicoItem => ({
        id, codigo: nombre, nombre, fechaInicio: '2026-02-01', fechaFin: '2026-06-30', estado: 'ACTIVO',
    });

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [CoordinatorManagementService, provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        service = TestBed.inject(CoordinatorManagementService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        vi.restoreAllMocks();
        http.verify();
    });

    it('cargarPeriodosAcademicosBase llena solo los períodos y tolera un error sin romper al llamador', () => {
        service.cargarPeriodosAcademicosBase();
        http.expectOne(`${environment.apiUrl}/coordinador/periodos-academicos`).flush({ exitoso: true, datos: [periodo('per-1', '2026-1')] });
        expect(service.periodos().map((p) => p.id)).toEqual(['per-1']);
        expect(service.planes()).toEqual([]);

        expect(() => service.cargarPeriodosAcademicosBase()).not.toThrow();
        http.expectOne(`${environment.apiUrl}/coordinador/periodos-academicos`).flush(null, { status: 403, statusText: 'Forbidden' });
        expect(service.periodos()).toHaveLength(1);
    });

    it('crear, actualizar y eliminar un período mantienen la lista compartida al día', () => {
        service.crearPeriodoAcademico({ nombre: '2027-1' }).subscribe();
        http.expectOne((r) => r.method === 'POST' && r.url === `${environment.apiUrl}/admin/periodos-academicos`)
            .flush({ exitoso: true, datos: periodo('per-1', '2027-1') });
        service.crearPeriodoAcademico({ nombre: '2027-2' }).subscribe();
        http.expectOne((r) => r.method === 'POST').flush({ exitoso: true, datos: periodo('per-2', '2027-2') });
        expect(service.periodos().map((p) => p.id)).toEqual(['per-2', 'per-1']);

        service.actualizarPeriodoAcademico('per-1', { nombre: 'Renombrado' }).subscribe();
        const put = http.expectOne((r) => r.method === 'PUT' && r.url === `${environment.apiUrl}/admin/periodos-academicos/per-1`);
        expect(put.request.body).toEqual({ nombre: 'Renombrado' });
        put.flush({ exitoso: true, datos: periodo('per-1', 'Renombrado') });
        expect(service.periodos().find((p) => p.id === 'per-1')?.nombre).toBe('Renombrado');

        service.eliminarPeriodoAcademico('per-2').subscribe();
        http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/per-2')).flush({ exitoso: true, datos: null });
        expect(service.periodos().map((p) => p.id)).toEqual(['per-1']);
    });

    it('una respuesta no exitosa no toca la lista compartida de períodos', () => {
        service.crearPeriodoAcademico({}).subscribe();
        http.expectOne((r) => r.method === 'POST').flush({ exitoso: false, datos: null });
        service.actualizarPeriodoAcademico('per-1', {}).subscribe();
        http.expectOne((r) => r.method === 'PUT').flush({ exitoso: false, datos: null });
        expect(service.periodos()).toEqual([]);
    });

    it('actualizarAsignaturaPlan reemplaza la asignatura en el caché del plan, y sin éxito no lo cambia', () => {
        const base = { codigo: 'IS-1', nombre: 'Arq', creditos: 3, semestre: 2, area: 'A', componente: 'C', codigoCaracter: 'OBL', horasSemanales: 4 };
        service.crearAsignaturaPlan('plan-1', base).subscribe();
        http.expectOne((r) => r.method === 'POST').flush({ exitoso: true, datos: { ...base, id: 'asig-1', planEstudioId: 'plan-1' } });
        expect(service.getAsignaturasPlan('plan-1').map((a) => a.id)).toEqual(['asig-1']);

        service.actualizarAsignaturaPlan('plan-1', 'asig-1', { nombre: 'Nueva' }).subscribe();
        const put = http.expectOne((r) => r.method === 'PUT' && r.url.endsWith('/plan-1/asignaturas/asig-1'));
        put.flush({ exitoso: true, datos: { ...base, id: 'asig-1', planEstudioId: 'plan-1', nombre: 'Nueva' } as AsignaturaPlanItem });
        expect(service.getAsignaturasPlan('plan-1')[0].nombre).toBe('Nueva');

        service.actualizarAsignaturaPlan('plan-1', 'asig-1', { nombre: 'Otra' }).subscribe();
        http.expectOne((r) => r.method === 'PUT').flush({ exitoso: false, datos: null });
        expect(service.getAsignaturasPlan('plan-1')[0].nombre).toBe('Nueva');
    });

    it('áreas de conocimiento y recesos del período usan la ruta de su rol', () => {
        service.getAreasConocimiento().subscribe((r) => expect(r.datos).toHaveLength(1));
        http.expectOne(`${environment.apiUrl}/admin/areas`).flush({ exitoso: true, datos: [{ id: 'a1', nombre: 'Software' }] });

        service.getRecesosPeriodo('per-1').subscribe();
        http.expectOne(`${environment.apiUrl}/admin/periodos-academicos/per-1/recesos`).flush({ exitoso: true, datos: [] });
        service.getRecesosPeriodo('per-1', true).subscribe();
        http.expectOne(`${environment.apiUrl}/coordinador/periodos-academicos/per-1/recesos`).flush({ exitoso: true, datos: [] });

        service.crearRecesoPeriodo('per-1', { fecha: '2026-03-01', motivo: 'Semana santa' }).subscribe();
        const post = http.expectOne((r) => r.method === 'POST' && r.url.endsWith('/per-1/recesos'));
        expect(post.request.body).toEqual({ fecha: '2026-03-01', motivo: 'Semana santa' });
        post.flush({ exitoso: true, datos: { id: 'r1' } });

        service.retirarRecesoPeriodo('per-1', 'r1').subscribe();
        http.expectOne((r) => r.method === 'DELETE' && r.url.endsWith('/per-1/recesos/r1')).flush({ exitoso: true, datos: null });
    });

    it('normalizarEstudianteDirectorio completa los vacíos y conserva el semestre solo si viene', () => {
        expect(normalizarEstudianteDirectorio(null)).toEqual({
            id: undefined, documento: '', codigo: '', nombreCompleto: '', correo: '', programa: '', idPrograma: undefined, estadoMatricula: 'ACTIVO',
        });
        const completo = normalizarEstudianteDirectorio({
            id: 'e1', numeroIdentificacion: 1017, nombreCompleto: 'Ana', correo: 'a@uco.edu.co', nombrePrograma: 'Sistemas', idPrograma: 'p1', semestreActual: 4, estadoMatricula: 'INACTIVO',
        } as never);
        expect(completo).toMatchObject({ id: 'e1', documento: '1017', programa: 'Sistemas', semestreActual: 4, estadoMatricula: 'INACTIVO' });
        const heredado = normalizarEstudianteDirectorio({ id: 'e2', documento: '55', programa: 'Industrial' } as never);
        expect(heredado).toMatchObject({ documento: '55', programa: 'Industrial' });
        expect('semestreActual' in heredado).toBe(false);
    });

    it('con datos simulados el directorio filtra por nombre y estado y pagina en el cliente', () => {
        vi.spyOn(environment, 'useFrontendMocks', 'get').mockReturnValue(true);
        let pagina: { items: { nombreCompleto: string; estaActivoUsuario: boolean; idPrograma?: string }[]; totalItems: number; totalPages: number } | undefined;
        service.getEstudiantesDirectorioPagina({ page: 0, size: 2, nombre: 'an', activo: true }).subscribe((p) => (pagina = p as never));
        const req = http.expectOne(porUrl(`${environment.apiUrl}/coordinador/estudiantes`));
        req.flush(paginaApi([
            { id: 'e1', numeroIdentificacion: 1, nombreCompleto: 'Ana Ruiz', correo: 'a@uco.edu.co', nombrePrograma: 'Sistemas', idPrograma: 'p1', semestreActual: 3, estadoMatricula: 'ACTIVO' },
            { id: 'e2', numeroIdentificacion: 2, nombreCompleto: 'Juan Mora', correo: 'j@uco.edu.co', estadoMatricula: 'ACTIVO' },
            { id: 'e3', numeroIdentificacion: 3, nombreCompleto: 'Diana Gil', correo: 'd@uco.edu.co', estadoMatricula: 'INACTIVO' },
            { id: 'e4', numeroIdentificacion: 4, nombreCompleto: 'Mariana Paz', correo: 'm@uco.edu.co', estadoMatricula: 'ACTIVO' },
        ]));
        expect(pagina?.items.map((i) => i.nombreCompleto)).toEqual(['Ana Ruiz', 'Juan Mora']);
        expect(pagina?.items[0].idPrograma).toBe('p1');
        expect(pagina?.items.every((i) => i.estaActivoUsuario)).toBe(true);
        expect(pagina?.totalItems).toBe(3);
        expect(pagina?.totalPages).toBe(2);
    });
});
