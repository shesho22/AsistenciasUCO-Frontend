import type { MockedObject } from "vitest";
import { ObservedValueOf } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminFacultadesComponent } from './admin-facultades.component';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { of, Subject, throwError } from 'rxjs';

describe('AdminFacultadesComponent', () => {
    let fixture: ComponentFixture<AdminFacultadesComponent>;
    let component: AdminFacultadesComponent;
    let adminService: AdminManagementService;
    let toastService: MockedObject<ToastService>;
    let http: HttpTestingController;

    const mockFacultades = [
        {
            id: 'fac-1',
            codigo: '',
            nombre: 'Facultad de Ingeniería',
            decanoId: 'dec-1',
            decanoNombre: 'Dr. Roberto Gómez',
            estado: 'ACTIVO' as const,
            totalProgramas: 4,
            totalEstudiantes: 320,
        },
        {
            id: 'fac-2',
            codigo: '',
            nombre: 'Facultad de Ciencias Económicas',
            decanoId: 'dec-2',
            decanoNombre: 'Dra. María Pérez',
            estado: 'INACTIVO' as const,
            totalProgramas: 3,
            totalEstudiantes: 210,
        },
    ];

    const mockFacultadesApi = [
        {
            id: 'fac-1',
            nombreFacultad: 'Facultad de Ingeniería',
            idDecano: 'dec-1',
            nombreCompletoDecano: 'Dr. Roberto Gómez',
            estaActivaFacultad: true,
            totalProgramas: 4,
            totalEstudiantes: 320,
        },
        {
            id: 'fac-2',
            nombreFacultad: 'Facultad de Ciencias Económicas',
            idDecano: 'dec-2',
            nombreCompletoDecano: 'Dra. María Pérez',
            estaActivaFacultad: false,
            totalProgramas: 3,
            totalEstudiantes: 210,
        },
    ];

    const mockDecanos = [
        {
            id: 'dec-1',
            numeroIdentificacion: '12345678',
            nombres: 'Roberto',
            apellidos: 'Gómez',
            correo: 'rgomez@uco.edu.co',
            facultad: 'Facultad de Ingeniería',
            fechaAsignacion: '2026-01-01',
            estado: 'ACTIVO' as const,
        },
        {
            id: 'dec-2',
            numeroIdentificacion: '87654321',
            nombres: 'María',
            apellidos: 'Pérez',
            correo: 'mperez@uco.edu.co',
            facultad: 'Facultad de Ciencias Económicas',
            fechaAsignacion: '2026-01-01',
            estado: 'ACTIVO' as const,
        },
    ];

    /** E2E P3 F5: los indicadores que entrega `GET /admin/facultades/indicadores` para un conjunto de facultades de prueba. */
    const indicadoresDe = (facultades: {
        estaActivaFacultad?: boolean;
        idDecano?: string;
        nombreCompletoDecano?: string;
    }[]) => ({
        total: facultades.length,
        activas: facultades.filter((f) => f.estaActivaFacultad ?? true).length,
        inactivas: facultades.filter((f) => !(f.estaActivaFacultad ?? true)).length,
        conDecano: facultades.filter((f) => !!f.idDecano || !!f.nombreCompletoDecano).length,
    });

    beforeEach(() => {
        const toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        };

        TestBed.configureTestingModule({
            imports: [AdminFacultadesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ToastService, useValue: toastSpy },
            ],
        });

        adminService = TestBed.inject(AdminManagementService);
        toastService = TestBed.inject(ToastService) as MockedObject<ToastService>;
        http = TestBed.inject(HttpTestingController);

        fixture = TestBed.createComponent(AdminFacultadesComponent);
        component = fixture.componentInstance;
    });
    const URL_FACULTADES_PAGINA = `${environment.apiUrl}/admin/facultades/paginadas`;
    const paginaDe = <T>(elementos: T[], numeroPagina = 1, tamanoPagina = 15, totalElementos = elementos.length) => ({
        exitoso: true,
        elementos,
        numeroPagina,
        tamanoPagina,
        totalElementos,
        totalPaginas: Math.max(1, Math.ceil(totalElementos / tamanoPagina)),
    });
    /** PAG-SERVIDOR lote 3: la tabla pide su página al servidor; responde las solicitudes pendientes. */
    const flushPaginaFacultades = (datos: unknown[] = mockFacultadesApi, total = datos.length) => http.match((r) => r.method === 'GET' && r.url === URL_FACULTADES_PAGINA).forEach((r) => {
        const tamano = Number(r.request.params.get('tamano') ?? 15);
        r.flush(paginaDe(datos, Number(r.request.params.get('pagina') ?? 1), tamano, total));
    });
    const flushCoordinatorCatalogs = () => {
        flushPaginaFacultades();
        // ADM-16: el administrador no consulta rutas de coordinador (planes-estudio responde 403 sin alcance de programa).
        http.expectNone(`${environment.apiUrl}/coordinador/planes-estudio`);
        http.expectNone(`${environment.apiUrl}/coordinador/periodos-academicos`);
        http.expectNone(`${environment.apiUrl}/decano/programas`);
        // Los indicadores de la cabecera vienen de /admin/facultades/indicadores; la lista completa ya no se pide (E2E P3 F5).
        http.expectNone(`${environment.apiUrl}/admin/facultades`);
        http.expectNone(`${environment.apiUrl}/admin/comparativa-facultades`);
    };

    afterEach(() => {
        flushPaginaFacultades();
        // Tras crear, editar o cambiar estado/decano la pantalla vuelve a pedir los indicadores (E2E P3 F5).
        http.match(`${environment.apiUrl}/admin/facultades/indicadores`).forEach((r) => r.flush({ exitoso: true, datos: { total: 0, activas: 0, inactivas: 0, conDecano: 0 } }));
        http.verify();
    });

    it('debe inicializarse correctamente y cargar facultades y decanos', () => {
        fixture.detectChanges();

        const reqFac = http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`);
        reqFac.flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });

        const reqDec = http.expectOne(`${environment.apiUrl}/admin/decanos`);
        reqDec.flush({ exitoso: true, datos: mockDecanos });

        const reqInst = http.expectOne(`${environment.apiUrl}/admin/instituciones`);
        reqInst.flush({ exitoso: true, datos: [{ id: 'inst-uco', nombre: 'UCO' }] });
        flushCoordinatorCatalogs();

        expect(component).toBeTruthy();
        expect(component.indicadores()?.total).toBe(2);
    });

    it('E2E N9/N4: si la página de la tabla falla (503) muestra error con Reintentar, no «No se encontraron facultades» junto a un total de facultades', () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        http.match((r) => r.url === URL_FACULTADES_PAGINA).forEach((r) => r.flush(null, { status: 503, statusText: 'Service Unavailable' }));
        fixture.detectChanges();

        const html: HTMLElement = fixture.nativeElement;
        expect(html.querySelector('[data-testid="error-carga"]')).not.toBeNull();
        expect(html.textContent).toContain('Reintentar');
        expect(html.textContent).not.toContain('No se encontraron facultades');
    });

    it('F3-ADM-01: muestra los totales reales (incluido 0) y "—" si el backend no los entrega, sin cifras fijas', () => {
        const sinConteos = [
            { id: 'fac-0', nombreFacultad: 'Inactiva en cero', estaActivaFacultad: false, totalProgramas: 0, totalEstudiantes: 0 },
            { id: 'fac-x', nombreFacultad: 'Sin conteos', estaActivaFacultad: false },
        ];
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({
            exitoso: true,
            datos: indicadoresDe(sinConteos),
        });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushPaginaFacultades(sinConteos);
        flushCoordinatorCatalogs();
        fixture.detectChanges();

        const texto = (fixture.nativeElement.textContent as string).replace(/\s+/g, ' ');
        expect(texto).not.toContain('320');
        // Columnas de la tabla: Facultad, Decano(a), Programas, Estudiantes, ...
        const celdas = (fila: number) => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="facultad-fila"]')[fila].querySelectorAll('td')).map((td) => (td.textContent ?? '').trim());
        expect(celdas(0).slice(2, 4)).toEqual(['0', '0']);
        expect(celdas(1).slice(2, 4)).toEqual(['—', '—']);
    });

    it('los totales de programas y estudiantes llegan en la página de facultades, sin consultar indicadores aparte', () => {
        const conTotales = { id: 'fac-1', nombreFacultad: 'Ingeniería', estaActivaFacultad: true, totalProgramas: 5, totalEstudiantes: 120 };
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({
            exitoso: true,
            datos: indicadoresDe([conTotales]),
        });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushPaginaFacultades([conTotales]);
        flushCoordinatorCatalogs();
        fixture.detectChanges();

        const celdas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="facultad-fila"] td')).map((td) => (td.textContent ?? '').trim());
        expect(celdas.slice(2, 4)).toEqual(['5', '120']);
    });

    it('"Ver Programas" lista los programas de la facultad desde /admin/programas, no desde rutas de decano o coordinador', () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushCoordinatorCatalogs();

        component.verProgramasFacultad(component.listado.filas()[0]);
        const req = http.expectOne((r) => r.url === `${environment.apiUrl}/admin/programas`);
        expect(req.request.params.get('idFacultad')).toBe('fac-1');
        req.flush({
            exitoso: true,
            elementos: [{ id: 'p-1', codigo: 'SIS', nombre: 'Ingeniería de Sistemas', idFacultad: 'fac-1', nombreFacultad: 'Facultad de Ingeniería' }],
            numeroPagina: 1, tamanoPagina: 100, totalElementos: 1, totalPaginas: 1,
        });
        fixture.detectChanges();

        const lista = document.body.querySelector('[data-testid="programas-facultad"]');
        expect(lista?.textContent).toContain('Ingeniería de Sistemas');
        expect(lista?.querySelectorAll('tbody tr[data-testid="programa-facultad-fila"]')).toHaveLength(1);
        expect(lista?.querySelector('tbody tr')?.textContent).toContain('SIS');
        expect(component.cargandoProgramas()).toBe(false);
    });

    it('si /admin/programas falla, el modal muestra el mensaje en lugar de quedar vacío', () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushCoordinatorCatalogs();

        component.verProgramasFacultad(component.listado.filas()[0]);
        http.expectOne((r) => r.url === `${environment.apiUrl}/admin/programas`).flush({ message: 'x' }, { status: 500, statusText: 'Error' });
        fixture.detectChanges();

        expect(component.errorProgramas()).toBeTruthy();
        expect(component.programasFacultad()).toEqual([]);
    });

    it('calcula métricas Bento Grid correctamente (Totales, Activas, Inactivas, Con Decano)', () => {
        fixture.detectChanges();

        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushCoordinatorCatalogs();

        expect(component.totalActivas()).toBe(1);
        expect(component.totalInactivas()).toBe(1);
        expect(component.totalConDecano()).toBe(2);
    });

    it('el formulario de creación de facultad exige decano titular obligatorio (HU116)', () => {
        fixture.detectChanges();

        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe([]) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [{ id: 'inst-1', nombre: 'UCO' }] });
        flushCoordinatorCatalogs();

        component.abrirFormularioCrear();
        fixture.detectChanges();

        expect(component.vista()).toBe('FORM');
        expect(component.facultadEnEdicion).toBeNull();
        // Sin valores por defecto: ni el primer decano ni la primera institución se preseleccionan.
        expect(component.formFacultad.idDecano).toBe('');
        expect(component.formFacultad.idInstitucion).toBe('');
        const selectInstitucion = (fixture.nativeElement as HTMLElement).querySelector('[id="fac-institucion"]') as HTMLSelectElement;
        expect(selectInstitucion.options[0].textContent).toContain('Seleccionar institución');
    });

    it('crear sin elegir decano no llama al backend y pide seleccionarlo', () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe([]) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [{ id: 'inst-1', nombre: 'UCO' }] });
        flushCoordinatorCatalogs();
        component.abrirFormularioCrear();
        component.formFacultad.nombre = 'Facultad de Teología';
        const crear = vi.spyOn(adminService, 'crearFacultad').mockReturnValue(undefined as never);

        component.guardar();

        expect(crear).not.toHaveBeenCalled();
        expect(component.errorGuardado()).toBe('Selecciona el decano titular de la facultad.');
    });

    it('editar carga la institución y el decano reales de la facultad, no la primera institución', async () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe([]) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({
            exitoso: true,
            datos: [{ id: 'inst-1', nombre: 'UCO' }, { id: 'inst-2', nombre: 'Otra' }],
        });
        flushCoordinatorCatalogs();

        component.editarFacultad({ ...mockFacultades[0], idInstitucion: 'inst-2' });
        fixture.detectChanges();
        await fixture.whenStable();

        expect(component.formFacultad.idInstitucion).toBe('inst-2');
        expect(component.formFacultad.idDecano).toBe('dec-1');
        expect(((fixture.nativeElement as HTMLElement).querySelector('[id="fac-institucion"]') as HTMLSelectElement).disabled).toBe(true);
    });

    it('el listado conserva la institución de cada facultad que entrega el backend', () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({
            exitoso: true,
            datos: indicadoresDe([mockFacultadesApi[0]]),
        });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushPaginaFacultades([{ ...mockFacultadesApi[0], idInstitucion: 'inst-9' }]);
        expect(component.listado.filas()[0].idInstitucion).toBe('inst-9');
    });

    it('guarda una nueva facultad invocando el endpoint con nombre e idDecano', () => {
        fixture.detectChanges();

        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe([]) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [{ id: 'inst-1', nombre: 'UCO' }] });
        flushCoordinatorCatalogs();

        component.abrirFormularioCrear();
        component.formFacultad.nombre = 'Facultad de Teología';
        component.formFacultad.idDecano = 'dec-2';

        vi.spyOn(adminService, 'crearFacultad').mockReturnValue(of({ exitoso: true, datos: { id: 'fac-3', nombre: 'Facultad de Teología' } }));

        component.guardar();

        expect(adminService.crearFacultad).toHaveBeenCalledWith(expect.objectContaining({
            nombre: 'Facultad de Teología',
            idDecano: 'dec-2',
        }));
        expect(toastService.success).toHaveBeenCalledWith('Facultad registrada exitosamente.');
        expect(component.vista()).toBe('LISTA');
    });

    it('E2E P3 F5: la unicidad del nombre la decide el servidor; el formulario ya no la pre-valida con la lista completa', () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushCoordinatorCatalogs();

        component.abrirFormularioCrear();
        component.formFacultad.nombre = 'facultad de ingeniería';
        component.formFacultad.idDecano = 'dec-1';
        component.formFacultad.idInstitucion = 'inst-uco';
        vi.spyOn(adminService, 'crearFacultad').mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Ya existe una facultad con ese nombre.' } })));

        component.guardar();

        expect(adminService.crearFacultad).toHaveBeenCalled();
        expect(toastService.error).toHaveBeenCalledWith('Ya existe una facultad con ese nombre.');
    });

    const inicializar = () => {
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        flushCoordinatorCatalogs();
    };

    it('permite cambiar decano titular vía modal usando actualizarFacultad (HU117)', () => {
        inicializar();
        const fac = mockFacultades[0];
        component.abrirModalVincularDecano(fac);
        expect(component.facultadParaDecano()?.id).toBe(fac.id);

        component.decanoSeleccionadoId.set('dec-2');
        vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(of({ exitoso: true, datos: mockFacultades[0] }));

        component.confirmarAsignacionDecano();

        expect(adminService.actualizarFacultad).toHaveBeenCalledWith(fac.id, { idDecano: 'dec-2' });
        expect(toastService.success).toHaveBeenCalled();
        expect(component.facultadParaDecano()).toBeNull();
    });

    it('cambiar decano envia el decano elegido aunque la vista ya haya leido el decano actual (regresion del selector)', () => {
        inicializar();
        const fac = mockFacultades[0];
        component.abrirModalVincularDecano(fac);
        // La plantilla lee el detalle del decano actual al abrir el modal; antes, el computed quedaba fijado en ese valor.
        expect(component.decanoSeleccionadoObjeto()?.id).toBe(fac.decanoId);

        component.decanoSeleccionadoId.set('dec-2');
        expect(component.decanoSeleccionadoObjeto()?.id).toBe('dec-2');
        vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(of({ exitoso: true, datos: mockFacultades[0] }));

        component.confirmarAsignacionDecano();

        expect(adminService.actualizarFacultad).toHaveBeenCalledWith(fac.id, { idDecano: 'dec-2' });
    });

    it('cambiar decano: el toast de exito solo aparece tras la respuesta y el modal sigue abierto mientras tanto', () => {
        inicializar();
        component.abrirModalVincularDecano(mockFacultades[0]);
        component.decanoSeleccionadoId.set('dec-2');
        const pendiente = new Subject<ObservedValueOf<ReturnType<AdminManagementService['actualizarFacultad']>>>();
        vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(pendiente);

        component.confirmarAsignacionDecano();

        expect(component.guardandoDecano()).toBe(true);
        expect(toastService.success).not.toHaveBeenCalled();
        expect(component.facultadParaDecano()).not.toBeNull();

        component.confirmarAsignacionDecano(); // segundo clic ignorado
        expect(adminService.actualizarFacultad).toHaveBeenCalledTimes(1);

        pendiente.next({ exitoso: true, datos: mockFacultades[0] });
        pendiente.complete();
        expect(component.guardandoDecano()).toBe(false);
        expect(toastService.success).toHaveBeenCalled();
        expect(component.facultadParaDecano()).toBeNull();
    });

    it('cambiar decano: ante 409 muestra el mensaje del backend y mantiene el modal abierto', () => {
        inicializar();
        component.abrirModalVincularDecano(mockFacultades[0]);
        component.decanoSeleccionadoId.set('dec-2');
        vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(throwError(() => ({ status: 409, error: { message: 'El decano ya es titular de otra facultad activa.' } })));

        component.confirmarAsignacionDecano();

        expect(toastService.error).toHaveBeenCalledWith('El decano ya es titular de otra facultad activa.');
        expect(toastService.success).not.toHaveBeenCalled();
        expect(component.facultadParaDecano()).not.toBeNull();
        expect(component.guardandoDecano()).toBe(false);
    });

    it('editar facultad (HU110) llama actualizarFacultad con nombre e idDecano y confirma tras la respuesta', () => {
        inicializar();
        component.editarFacultad(mockFacultades[0]);
        component.formFacultad.nombre = 'Facultad de Ingeniería y Ciencias';
        component.formFacultad.idDecano = 'dec-1';
        const pendiente = new Subject<ObservedValueOf<ReturnType<AdminManagementService['actualizarFacultad']>>>();
        vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(pendiente);

        component.guardar();

        expect(adminService.actualizarFacultad).toHaveBeenCalledWith('fac-1', {
            nombre: 'Facultad de Ingeniería y Ciencias',
            idDecano: 'dec-1',
        });
        expect(toastService.success).not.toHaveBeenCalled();
        expect(component.guardando()).toBe(true);

        pendiente.next({ exitoso: true, datos: mockFacultades[0] });
        pendiente.complete();

        expect(toastService.success).toHaveBeenCalledWith('Facultad actualizada correctamente.');
        expect(component.guardando()).toBe(false);
        expect(component.vista()).toBe('LISTA');
    });

    it('editar facultad: un error muestra el mensaje del backend y no cierra el formulario', () => {
        inicializar();
        component.editarFacultad(mockFacultades[0]);
        component.formFacultad.nombre = 'Nombre Nuevo';
        vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(throwError(() => ({ status: 409, error: { message: 'Ya existe una facultad con ese nombre.' } })));

        component.guardar();

        expect(toastService.error).toHaveBeenCalledWith('Ya existe una facultad con ese nombre.');
        expect(toastService.success).not.toHaveBeenCalled();
        expect(component.vista()).toBe('FORM');
        expect(component.guardando()).toBe(false);
    });

    it('alternar estado (HU111) envia el estado deseado y confirma solo tras la respuesta', () => {
        inicializar();
        const activa = mockFacultades[0]; // ACTIVO -> se pide inactivar
        const pendiente = new Subject<ObservedValueOf<ReturnType<AdminManagementService['cambiarEstadoFacultad']>>>();
        vi.spyOn(adminService, 'cambiarEstadoFacultad').mockReturnValue(pendiente);

        component.toggleEstadoFacultad(activa);

        expect(adminService.cambiarEstadoFacultad).toHaveBeenCalledWith('fac-1', false);
        expect(component.facultadCambiandoEstado()).toBe('fac-1');
        expect(toastService.info).not.toHaveBeenCalled();
        expect(toastService.success).not.toHaveBeenCalled();

        component.toggleEstadoFacultad(activa); // clic repetido ignorado
        expect(adminService.cambiarEstadoFacultad).toHaveBeenCalledTimes(1);

        pendiente.next({ exitoso: true, datos: { ...activa, estado: 'INACTIVO' } });
        pendiente.complete();

        expect(component.facultadCambiandoEstado()).toBeNull();
        expect(toastService.success).toHaveBeenCalled();
    });

    it('alternar estado: una facultad inactiva se reactiva enviando activa=true', () => {
        inicializar();
        vi.spyOn(adminService, 'cambiarEstadoFacultad').mockReturnValue(of({ exitoso: true, datos: mockFacultades[1] }));

        component.toggleEstadoFacultad(mockFacultades[1]);

        expect(adminService.cambiarEstadoFacultad).toHaveBeenCalledWith('fac-2', true);
    });

    it('alternar estado: ante 409 muestra el mensaje del backend y libera el bloqueo', () => {
        inicializar();
        vi.spyOn(adminService, 'cambiarEstadoFacultad').mockReturnValue(throwError(() => ({ status: 409, error: { message: 'El decano ya titulariza otra facultad activa.' } })));

        component.toggleEstadoFacultad(mockFacultades[1]);

        expect(toastService.error).toHaveBeenCalledWith('El decano ya titulariza otra facultad activa.');
        expect(toastService.success).not.toHaveBeenCalled();
        expect(component.facultadCambiandoEstado()).toBeNull();
    });

    it('no existe la accion de desvincular decano (decano es obligatorio)', () => {
        inicializar();
        expect((component as unknown as Record<string, unknown>)['desvincularDecano']).toBeUndefined();
    });

    describe('rutas alternas de mensajes (HU110, HU111, HU117)', () => {
        it('editar: exitoso=false muestra mensajeUsuario del backend y mantiene el formulario', () => {
            inicializar();
            component.editarFacultad(mockFacultades[0]);
            component.formFacultad.nombre = 'Nombre Nuevo';
            vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(of({ exitoso: false, mensajeUsuario: 'No se pudo actualizar por regla de negocio.', datos: null as never }));

            component.guardar();

            expect(toastService.error).toHaveBeenCalledWith('No se pudo actualizar por regla de negocio.');
            expect(component.vista()).toBe('FORM');
            expect(component.guardando()).toBe(false);
        });

        it('editar: exitoso=false sin mensajeUsuario usa el texto de respaldo', () => {
            inicializar();
            component.editarFacultad(mockFacultades[0]);
            component.formFacultad.nombre = 'Nombre Nuevo';
            vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(of({ exitoso: false, datos: null as never }));

            component.guardar();

            expect(toastService.error).toHaveBeenCalledWith('No fue posible actualizar la facultad.');
        });

        it('editar: un error sin message usa error.mensajeUsuario o el texto de respaldo', () => {
            inicializar();
            component.editarFacultad(mockFacultades[0]);
            component.formFacultad.nombre = 'Nombre Nuevo';
            const spy = vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(undefined as never);

            spy.mockReturnValue(throwError(() => ({ status: 500, error: { mensajeUsuario: 'Falla controlada.' } })));
            component.guardar();
            expect(toastService.error).toHaveBeenCalledWith('Falla controlada.');

            spy.mockReturnValue(throwError(() => ({ status: 0 })));
            component.guardar();
            expect(toastService.error).toHaveBeenCalledWith('No fue posible actualizar la facultad.');
        });

        it('alternar estado: exitoso=false muestra mensajeUsuario o el texto de respaldo y libera el bloqueo', () => {
            inicializar();
            const spy = vi.spyOn(adminService, 'cambiarEstadoFacultad').mockReturnValue(undefined as never);

            spy.mockReturnValue(of({ exitoso: false, mensajeUsuario: 'Estado no modificable.', datos: null as never }));
            component.toggleEstadoFacultad(mockFacultades[0]);
            expect(toastService.error).toHaveBeenCalledWith('Estado no modificable.');
            expect(component.facultadCambiandoEstado()).toBeNull();

            spy.mockReturnValue(of({ exitoso: false, datos: null as never }));
            component.toggleEstadoFacultad(mockFacultades[0]);
            expect(toastService.error).toHaveBeenCalledWith('No fue posible cambiar el estado de la facultad.');
        });

        it('alternar estado: un error sin message usa el texto de respaldo', () => {
            inicializar();
            vi.spyOn(adminService, 'cambiarEstadoFacultad').mockReturnValue(throwError(() => ({ status: 0 })));

            component.toggleEstadoFacultad(mockFacultades[0]);

            expect(toastService.error).toHaveBeenCalledWith('No fue posible cambiar el estado de la facultad.');
            expect(component.facultadCambiandoEstado()).toBeNull();
        });

        it('cambiar decano: exitoso=false muestra mensajeUsuario o el respaldo y mantiene el modal', () => {
            inicializar();
            component.abrirModalVincularDecano(mockFacultades[0]);
            component.decanoSeleccionadoId.set('dec-2');
            const spy = vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(undefined as never);

            spy.mockReturnValue(of({ exitoso: false, mensajeUsuario: 'Decano no asignable.', datos: null as never }));
            component.confirmarAsignacionDecano();
            expect(toastService.error).toHaveBeenCalledWith('Decano no asignable.');
            expect(component.facultadParaDecano()).not.toBeNull();

            spy.mockReturnValue(of({ exitoso: false, datos: null as never }));
            component.confirmarAsignacionDecano();
            expect(toastService.error).toHaveBeenCalledWith('No se pudo asignar el decano.');
        });

        it('cambiar decano: un error sin message usa el texto de respaldo', () => {
            inicializar();
            component.abrirModalVincularDecano(mockFacultades[0]);
            component.decanoSeleccionadoId.set('dec-2');
            vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(throwError(() => ({ status: 0 })));

            component.confirmarAsignacionDecano();

            expect(toastService.error).toHaveBeenCalledWith('No se pudo asignar el decano en este momento.');
            expect(component.guardandoDecano()).toBe(false);
        });

        it('cambiar decano: sin facultad o decano seleccionado no llama al backend', () => {
            inicializar();
            vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(undefined as never);

            component.confirmarAsignacionDecano();

            expect(adminService.actualizarFacultad).not.toHaveBeenCalled();
        });
    });

    // F-ADM-S05 / F-ADM-S08 / F-ADM-S23
    describe('mensajes en pantalla del formulario de facultad', () => {
        it('S05/S08: un 409 al editar o crear muestra el message del backend junto al boton y libera "Guardando"', () => {
            inicializar();
            component.editarFacultad(mockFacultades[0]);
            component.formFacultad.nombre = 'Nombre Nuevo';
            const conflicto = new HttpErrorResponse({
                status: 409,
                error: { code: 'CONFLICT', message: 'El decano ya es titular de otra facultad.' },
            });
            vi.spyOn(adminService, 'actualizarFacultad').mockReturnValue(throwError(() => conflicto));
            component.guardar();
            fixture.detectChanges();

            expect(component.guardando()).toBe(false);
            expect(component.errorGuardado()).toBe('El decano ya es titular de otra facultad.');
            expect((fixture.nativeElement as HTMLElement).querySelector('[role="alert"]')?.textContent).toContain('El decano ya es titular de otra facultad.');
            expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Conflicto 409');

            component.abrirFormularioCrear();
            component.formFacultad.nombre = 'Facultad Distinta';
            component.formFacultad.idDecano = 'dec-1';
            vi.spyOn(adminService, 'crearFacultad').mockReturnValue(throwError(() => conflicto));
            component.guardar();
            expect(toastService.error).toHaveBeenCalledWith('El decano ya es titular de otra facultad.');
        });

        it('S23: un nombre de 2 caracteres muestra un error asociado al campo y el boton sigue habilitado', () => {
            inicializar();
            component.abrirFormularioCrear();
            component.formFacultad.nombre = 'ab';
            fixture.detectChanges();
            const el = fixture.nativeElement as HTMLElement;
            const campo = el.querySelector("[id=\"fac-nombre\"]") as HTMLInputElement;
            expect(campo.getAttribute('aria-invalid')).toBe('true');
            expect(campo.getAttribute('aria-describedby')).toBe('fac-nombre-error');
            expect(el.querySelector("[id=\"fac-nombre-error\"]")?.textContent).toContain('entre 3 y 50');
            const guardar = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Guardar Facultad')) as HTMLButtonElement;
            expect(guardar.disabled).toBe(false);
            expect(el.querySelector('label[for="fac-nombre"]')).toBeTruthy();
        });
    });

    describe('H-60 límite de 50 caracteres', () => {
        it('un nombre de más de 50 caracteres no se corta en silencio: avisa y no guarda', () => {
            inicializar();
            component.abrirFormularioCrear();
            component.formFacultad.nombre = 'F'.repeat(51);
            component.formFacultad.idDecano = 'dec-1';
            fixture.detectChanges();
            const el = fixture.nativeElement as HTMLElement;
            const campo = el.querySelector('[id="fac-nombre"]') as HTMLInputElement;
            expect(campo.hasAttribute('maxlength')).toBe(false);
            expect(campo.getAttribute('aria-invalid')).toBe('true');
            expect(el.querySelector('[id="fac-nombre-error"]')?.textContent).toContain('no puede superar los 50 caracteres (tiene 51)');

            const crear = vi.spyOn(adminService, 'crearFacultad').mockReturnValue(undefined as never);
            component.guardar();
            expect(crear).not.toHaveBeenCalled();
        });

        it('un nombre de exactamente 50 caracteres es válido', () => {
            inicializar();
            component.abrirFormularioCrear();
            component.formFacultad.nombre = 'F'.repeat(50);
            expect(component.errorNombre()).toBe('');
        });
    });

    describe('UX densidad: tarjeta de facultad con una accion primaria', () => {
        function iniciar(): HTMLElement {
            fixture.detectChanges();
            http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe(mockFacultadesApi) });
            http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: mockDecanos });
            http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [{ id: 'inst-uco', nombre: 'UCO' }] });
            flushCoordinatorCatalogs();
            fixture.detectChanges();
            return fixture.nativeElement as HTMLElement;
        }

        it('bloque E: las facultades se listan en una tabla, una fila por facultad, con estado y acciones en la fila', () => {
            const el = iniciar();
            const filas = el.querySelectorAll('app-tabla-datos tbody tr[data-testid="facultad-fila"]');
            expect(filas).toHaveLength(2);
            expect(filas[0].textContent).toContain('Facultad de Ingeniería');
            expect(filas[0].textContent).toContain('Dr. Roberto Gómez');
            expect(filas[0].textContent).toContain('320');
            expect(filas[0].querySelector('app-badge')?.textContent).toContain('ACTIVO');
            expect(filas[0].querySelector('[data-testid="acciones-facultad"]')).not.toBeNull();
            expect(component.listado.tamano()).toBe(15);
        });

        it('bloque E: pide la página al servidor de 15 en 15 y vuelve a la página 1 al cambiar el tamaño', () => {
            iniciar();
            expect(component.listado.tamano()).toBe(15);
            component.listado.irAPagina(2);
            const req2 = http.expectOne((r) => r.url === URL_FACULTADES_PAGINA);
            expect(req2.request.params.get('pagina')).toBe('2');
            expect(req2.request.params.get('tamano')).toBe('15');
            req2.flush(paginaDe([mockFacultadesApi[0], mockFacultadesApi[1]], 2, 15, 17));
            fixture.detectChanges();
            expect(component.listado.pagina()).toBe(2);
            expect(component.listado.total()).toBe(17);
            expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="facultad-fila"]')).toHaveLength(2);
            component.listado.cambiarTamano(30);
            const req3 = http.expectOne((r) => r.url === URL_FACULTADES_PAGINA);
            expect(req3.request.params.get('pagina')).toBe('1');
            expect(req3.request.params.get('tamano')).toBe('30');
            req3.flush(paginaDe(mockFacultadesApi, 1, 30, 17));
            expect(component.listado.pagina()).toBe(1);
        });

        it('cada tarjeta muestra "Ver Programas" y un menu; Editar, Cambiar decano y Activar/Desactivar no estan sueltos', () => {
            const el = iniciar();
            const tarjeta = el.querySelector('[data-testid="acciones-facultad"]') as HTMLElement;
            expect(tarjeta.querySelectorAll('button')).toHaveLength(2);
            expect(tarjeta.textContent).toContain('Ver Programas');
            expect(tarjeta.textContent).not.toContain('Editar');
            expect(el.textContent).not.toContain('Cambiar Decano(a)');
        });

        it('el menu ofrece Editar, Cambiar decano(a) y Desactivar y cada uno invoca su metodo', () => {
            const el = iniciar();
            const editar = vi.spyOn(component, 'editarFacultad').mockReturnValue(undefined);
            const cambiar = vi.spyOn(component, 'abrirModalVincularDecano').mockReturnValue(undefined);
            const toggle = vi.spyOn(component, 'toggleEstadoFacultad').mockReturnValue(undefined);
            const abrir = (): void => {
                el.querySelector<HTMLButtonElement>('[data-testid="acciones-facultad"] [data-testid="action-menu-trigger"]')!.click();
                fixture.detectChanges();
            };
            abrir();
            expect(el.querySelector('[data-testid="facultad-cambiar-decano"]')?.textContent).toContain('Cambiar decano(a)');
            (el.querySelector('[data-testid="facultad-editar"]') as HTMLButtonElement).click();
            fixture.detectChanges();
            abrir();
            (el.querySelector('[data-testid="facultad-cambiar-decano"]') as HTMLButtonElement).click();
            fixture.detectChanges();
            abrir();
            (el.querySelector('[data-testid="facultad-estado"]') as HTMLButtonElement).click();
            expect(editar).toHaveBeenCalledTimes(1);
            expect(cambiar).toHaveBeenCalledTimes(1);
            expect(toggle).toHaveBeenCalledTimes(1);
        });
    });
});
