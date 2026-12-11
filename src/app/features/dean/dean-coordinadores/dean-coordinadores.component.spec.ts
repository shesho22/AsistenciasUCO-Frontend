import type { MockedObject } from "vitest";
import { convertToParamMap } from '@angular/router';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { of } from 'rxjs';
import { ChangeDetectorRef } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeanCoordinadoresComponent } from './dean-coordinadores.component';
import { DeanManagementService } from '../../../core/services/dean-management.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { CoordinadorItem } from '../../../core/models/role-management.model';

describe('DeanCoordinadoresComponent', () => {
    let fixture: ComponentFixture<DeanCoordinadoresComponent>;
    let component: DeanCoordinadoresComponent;
    let toastService: MockedObject<ToastService>;
    let http: HttpTestingController;

    const mockCoordinadores: CoordinadorItem[] = [
        {
            id: 'coord-1',
            numeroIdentificacion: '1017001',
            nombres: 'Carlos',
            apellidos: 'Ramírez',
            correo: 'cramirez@uco.edu.co',
            facultad: 'Facultad de Ingeniería',
            programaAcademico: 'Ingeniería de Sistemas',
            estado: 'ACTIVO',
            totalDocentes: 10,
            totalGrupos: 15,
        },
        {
            id: 'coord-2',
            numeroIdentificacion: '1017002',
            nombres: 'Ana',
            apellidos: 'Gómez',
            correo: 'agomez@uco.edu.co',
            facultad: 'Facultad de Ingeniería',
            programaAcademico: 'Ingeniería Industrial',
            estado: 'INACTIVO',
            totalDocentes: 8,
            totalGrupos: 12,
        },
    ];

    const mockTiposPrograma = [{ id: 'tp-1', codigo: 'PRE', nombre: 'Pregrado' }];
    const mockModalidades = [{ id: 'mo-1', codigo: 'PRES', nombre: 'Presencial' }];
    const mockJornadas = [{ id: 'jo-1', codigo: 'DIU', nombre: 'Diurna' }];

    beforeEach(async () => {
        toastService = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;

        await TestBed.configureTestingModule({
            imports: [DeanCoordinadoresComponent],
            providers: [
                DeanManagementService,
                CatalogService,
                { provide: ToastService, useValue: toastService },
                provideHttpClient(withXhr()),
                // DEC-073: el formulario consulta el dominio institucional; aquí se fija sin pasar por HttpTestingController.
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                provideHttpClientTesting(),
            ],
        }).compileComponents();

        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanCoordinadoresComponent);
        component = fixture.componentInstance;
    });

    afterEach(() => http.verify());

    function flushInitialRequests() {
        fixture.detectChanges();

        const reqCoords = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        reqCoords.flush(paginaApi(mockCoordinadores));

        // GET /tipos-identificacion devuelve el arreglo del catálogo (CatalogService lo envuelve en { exitoso, datos }).
        http.match(`${environment.apiUrl}/tipos-identificacion`).forEach((r) => r.flush([{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' }]));
        http.match((r) => r.url === `${environment.apiUrl}/decano/programas`).forEach((r) => r.flush({
            exitoso: true,
            datos: [{ id: '7d0f6a52-0000-4000-8000-000000000001', nombre: 'Ingeniería de Sistemas', nombreFacultad: 'Facultad de Ingeniería' }],
            total: 1,
        }));

        http.match(`${environment.apiUrl}/tipos-programa`).forEach((r) => r.flush(mockTiposPrograma));
        http.match(`${environment.apiUrl}/modalidades-programa`).forEach((r) => r.flush(mockModalidades));
        http.match(`${environment.apiUrl}/jornadas-programa`).forEach((r) => r.flush(mockJornadas));

        http.match(`${environment.apiUrl}/coordinador/planes-estudio`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        http.match(`${environment.apiUrl}/coordinador/periodos-academicos`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        http.match(`${environment.apiUrl}/docentes`).forEach((r) => r.flush([]));
        http.match(`${environment.apiUrl}/coordinador/docentes`).forEach((r) => r.flush({ exitoso: true, datos: [] }));

        fixture.detectChanges();
    }

    it('acceso rápido del panel: ?busqueda=<correo> consulta la lista filtrada por ese coordinador', () => {
        (component as unknown as {
            route: unknown;
        }).route = {
            snapshot: { queryParamMap: convertToParamMap({ busqueda: 'coord@uco.edu.co' }) },
        };
        fixture.detectChanges();

        const req = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(req.request.params.get('busqueda')).toBe('coord@uco.edu.co');
        expect(component.searchQuery).toBe('coord@uco.edu.co');
        req.flush(paginaApi([mockCoordinadores[0]], 1, 6, 1));
        http.match(() => true).forEach((r) => r.flush([]));
    });

    it('debe crearse e inicializar lista de coordinadores', () => {
        flushInitialRequests();
        expect(component).toBeTruthy();
        expect(component.coordinadores()).toHaveLength(2);
        expect(component.isLoading()).toBe(false);
    });

    it('T-FE-06 el selector de programa muestra los programas reales del decano (sin ids quemados)', () => {
        flushInitialRequests();
        expect(component.programasAcademicos().map((p) => ({ id: p.id, nombre: p.nombre }))).toEqual([
            { id: '7d0f6a52-0000-4000-8000-000000000001', nombre: 'Ingeniería de Sistemas' },
        ]);
        expect(component.programasAcademicos().some((p) => p.id.startsWith('PROG-'))).toBe(false);
    });

    it('la búsqueda se envía al servidor al aplicar filtros y vuelve a la primera página', () => {
        flushInitialRequests();
        component.currentPage.set(3);
        component.searchQuery = 'carlos';

        component.aplicarFiltros();
        const req = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(req.request.params.get('busqueda')).toBe('carlos');
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.has('estaActivo')).toBe(false);
        req.flush(paginaApi([mockCoordinadores[0]], 1, 6, 1));

        expect(component.currentPage()).toBe(1);
        expect(component.coordinadores()).toHaveLength(1);
        expect(component.coordinadores()[0].nombres).toBe('Carlos');
        expect(component.totalCoordinadores()).toBe(1);
    });

    it('el filtro de estado se envía como estaActivo y el total sale del servidor', () => {
        flushInitialRequests();

        component.selectedEstado = 'INACTIVO';
        const inactivos = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(inactivos.request.params.get('estaActivo')).toBe('false');
        inactivos.flush(paginaApi([mockCoordinadores[1]], 1, 6, 1));
        expect(component.coordinadores()[0].nombres).toBe('Ana');
        expect(component.totalCoordinadores()).toBe(1);

        component.selectedEstado = 'ACTIVO';
        const activos = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(activos.request.params.get('estaActivo')).toBe('true');
        activos.flush(paginaApi([mockCoordinadores[0]], 1, 6, 1));

        component.selectedEstado = 'TODOS';
        const todos = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(todos.request.params.has('estaActivo')).toBe(false);
        todos.flush(paginaApi(mockCoordinadores, 1, 6, 2));
    });

    it('cambiar de página y de tamaño consulta al servidor y muestra el total real (sin truncar a 100)', () => {
        flushInitialRequests();

        component.irAPagina(2);
        const pagina2 = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(pagina2.request.params.get('pagina')).toBe('2');
        expect(pagina2.request.params.get('tamano')).toBe('15');
        pagina2.flush(paginaApi([mockCoordinadores[0]], 2, 6, 250));
        expect(component.totalCoordinadores()).toBe(250);

        component.onPageSizeChange(30);
        const tamano = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(tamano.request.params.get('pagina')).toBe('1');
        expect(tamano.request.params.get('tamano')).toBe('30');
        tamano.flush(paginaApi(mockCoordinadores, 1, 30, 250));
        expect(component.pageSize()).toBe(30);
    });

    it('abrirFormularioRegistro cambia la vista a REGISTRO', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        expect(component.vistaActual()).toBe('REGISTRO');
    });

    it('volverALista restablece la vista a LISTA', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.volverALista();
        expect(component.vistaActual()).toBe('LISTA');
    });

    // HU121-HU122 (CONTRACT §4, D6): antes `toggleEstado` enviaba PATCH …/toggle al instante (ruta inexistente en el
    // backend). Ahora abre una confirmación y, al confirmar, envía PATCH …/estado con el estado explícito.
    function expectRecarga(lista: CoordinadorItem[] = mockCoordinadores) {
        http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`)).flush(paginaApi(lista));
    }

    const resultadoOk = { exitoso: true, datos: { idCoordinador: 'coord-1', sincronizacionIdentidad: 'OK', mensajeUsuario: null } };

    it('toggleEstado solo abre la confirmación y no envía ninguna petición', () => {
        flushInitialRequests();

        component.toggleEstado(mockCoordinadores[0]);

        expect(component.coordinadorParaCambioEstado()).toEqual(mockCoordinadores[0]);
        http.expectNone(`${environment.apiUrl}/decano/coordinadores/coord-1/estado`);
        http.expectNone(`${environment.apiUrl}/decano/coordinadores/coord-1/toggle`);
    });

    it('confirmarCambioEstado desactiva a un coordinador activo con PATCH …/estado y recarga la lista', () => {
        flushInitialRequests();
        component.toggleEstado(mockCoordinadores[0]);

        component.confirmarCambioEstado();

        const req = http.expectOne(`${environment.apiUrl}/decano/coordinadores/coord-1/estado`);
        expect(req.request.method).toBe('PATCH');
        expect(req.request.body).toEqual({ estaActivo: false });
        req.flush(resultadoOk);
        expectRecarga();

        expect(toastService.success).toHaveBeenCalled();
        expect(component.coordinadorParaCambioEstado()).toBeNull();
    });

    it('confirmarCambioEstado reactiva a un coordinador inactivo con estaActivo=true', () => {
        flushInitialRequests();
        component.toggleEstado(mockCoordinadores[1]);

        component.confirmarCambioEstado();

        const req = http.expectOne(`${environment.apiUrl}/decano/coordinadores/coord-2/estado`);
        expect(req.request.body).toEqual({ estaActivo: true });
        req.flush({ exitoso: true, datos: { idCoordinador: 'coord-2', sincronizacionIdentidad: 'OK', mensajeUsuario: null } });
        expectRecarga();
    });

    it('cancelarCambioEstado cierra la confirmación sin enviar peticiones', () => {
        flushInitialRequests();
        component.toggleEstado(mockCoordinadores[0]);

        component.cancelarCambioEstado();

        expect(component.coordinadorParaCambioEstado()).toBeNull();
        http.expectNone(`${environment.apiUrl}/decano/coordinadores/coord-1/estado`);
    });

    it('con identidad pendiente muestra la advertencia del backend como warning', () => {
        flushInitialRequests();
        component.toggleEstado(mockCoordinadores[0]);
        component.confirmarCambioEstado();

        http.expectOne(`${environment.apiUrl}/decano/coordinadores/coord-1/estado`).flush({
            exitoso: true,
            datos: { idCoordinador: 'coord-1', sincronizacionIdentidad: 'PENDIENTE', mensajeUsuario: 'El cambio se guardó; la cuenta se sincronizará pronto.' },
        });
        expectRecarga();

        expect(toastService.warning).toHaveBeenCalledWith('El cambio se guardó; la cuenta se sincronizará pronto.');
        expect(toastService.success).not.toHaveBeenCalled();
    });

    it('un 409 del backend se muestra tal cual, sin interpretar su texto', () => {
        flushInitialRequests();
        component.toggleEstado(mockCoordinadores[0]);
        component.confirmarCambioEstado();

        http.expectOne(`${environment.apiUrl}/decano/coordinadores/coord-1/estado`).flush({ message: 'No se puede desactivar al coordinador mientras tenga un programa activo a cargo.' }, { status: 409, statusText: 'Conflict' });

        expect(toastService.error).toHaveBeenCalledWith('No se puede desactivar al coordinador mientras tenga un programa activo a cargo.');
        expect(component.coordinadorParaCambioEstado()).toBeNull();
    });

    it('abrirEdicion selecciona al coordinador y cerrarEdicion lo limpia', () => {
        flushInitialRequests();

        component.abrirEdicion(mockCoordinadores[0]);
        expect(component.coordinadorEnEdicion()).toEqual(mockCoordinadores[0]);

        component.cerrarEdicion();
        expect(component.coordinadorEnEdicion()).toBeNull();
    });

    it('guardarEdicion envía PUT con los datos editables, recarga y notifica', () => {
        flushInitialRequests();
        component.abrirEdicion(mockCoordinadores[0]);

        component.guardarEdicion({
            primerNombre: 'Carlos',
            segundoNombre: '',
            primerApellido: 'Ramírez',
            segundoApellido: '',
            correo: 'carlos.nuevo@uco.edu.co',
        });

        const req = http.expectOne(`${environment.apiUrl}/decano/coordinadores/coord-1`);
        expect(req.request.method).toBe('PUT');
        expect(req.request.body.correo).toBe('carlos.nuevo@uco.edu.co');
        req.flush(resultadoOk);
        expectRecarga();

        expect(toastService.success).toHaveBeenCalled();
        expect(component.coordinadorEnEdicion()).toBeNull();
    });

    it('guardarEdicion con correo duplicado (409) muestra el mensaje del backend y conserva el formulario abierto', () => {
        flushInitialRequests();
        component.abrirEdicion(mockCoordinadores[0]);

        component.guardarEdicion({
            primerNombre: 'Carlos',
            segundoNombre: '',
            primerApellido: 'Ramírez',
            segundoApellido: '',
            correo: 'agomez@uco.edu.co',
        });

        http.expectOne(`${environment.apiUrl}/decano/coordinadores/coord-1`).flush({ message: 'La dirección de correo electrónico ya se encuentra registrada.' }, { status: 409, statusText: 'Conflict' });

        expect(toastService.error).toHaveBeenCalledWith('La dirección de correo electrónico ya se encuentra registrada.');
        expect(component.coordinadorEnEdicion()).toEqual(mockCoordinadores[0]);
    });

    it('alCambiarDato aplica los cambios del bloque de datos personales y resuelve el tipo de documento', () => {
        flushInitialRequests();
        component.tiposIdentificacion.set([{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' }]);
        component.alCambiarDato({ campo: 'numeroIdentificacion', valor: '1017999' });
        component.alCambiarDato({ campo: 'primerNombre', valor: 'Jorge' });
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'tipo-1' });
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'no-existe' });

        expect(component.formData.numeroIdentificacion).toBe('1017999');
        expect(component.formData.primerNombre).toBe('Jorge');
        expect(component.formData.tipoIdentificacionId).toBe('tipo-1');
        expect(component.formData.tipoIdentificacion).toBe('CC');
    });

    // DEC-073: formato de nombres, correo institucional y nombre del programa nuevo.
    it('DEC-073: guardarCoordinador rechaza nombres con números y correos no institucionales', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.modoPrograma.set('VINCULAR');
        component.formData.tipoIdentificacionId = component.formData.tipoIdentificacionId || 'tipo-1';
        component.formData.numeroIdentificacion = '1017123456';
        component.formData.primerNombre = 'Jorge';
        component.formData.primerApellido = 'Henao3';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalledWith('El campo Primer Apellido solo admite letras, espacios, apóstrofo y guion (sin números ni otros signos).');
        expect(component.errorCampo('primerApellido')).toContain('solo admite letras');

        component.formData.primerApellido = 'Henao';
        component.formData.correo = 'jorge.henao@gmail.com';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalledWith('El correo debe ser institucional y terminar en @uco.edu.co.');
        expect(component.errorCampo('correo')).toBe('El correo debe ser institucional y terminar en @uco.edu.co.');
    });

    it('DEC-073: el nombre del programa nuevo no admite < > ni comillas', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.modoPrograma.set('CREAR');
        component.programaNuevo.nombre = 'Programa "X"';
        expect(component.errorPrograma()).toContain('solo admite');
    });

    it('guardarCoordinador valida campos obligatorios antes de enviar', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.modoPrograma.set('VINCULAR');

        // Sin documento
        component.formData.numeroIdentificacion = '';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalled();

        // Documento válido pero sin nombres
        component.formData.numeroIdentificacion = '1017123456';
        component.formData.primerNombre = '';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalled();

        // Con nombre pero sin apellido
        component.formData.primerNombre = 'Jorge';
        component.formData.primerApellido = '';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalled();

        // Con apellido pero correo inválido
        component.formData.primerApellido = 'Henao';
        component.formData.correo = 'invalido';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalled();

        // Con correo válido pero sin programa
        component.formData.correo = 'jorge.henao@uco.edu.co';
        component.formData.programaAcademico = '';
        component.guardarCoordinador();
        expect(toastService.warning).toHaveBeenCalled();

        // IDENT-002: con programa ya no se pide contraseña y el cuerpo no la incluye.
        component.formData.programaAcademico = 'Ingeniería de Sistemas';
        component.modoPrograma.set('VINCULAR');
        toastService.warning.mockClear();
        component.guardarCoordinador();
        expect(toastService.warning).not.toHaveBeenCalled();
        const post = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
        expect('password' in (post.request.body as Record<string, unknown>)).toBe(false);
        // El tipo de documento elegido viaja al backend (antes se omitia y la BD aplicaba siempre el tipo por defecto).
        expect(post.request.body.tipoIdentificacionId).toBe(component.formData.tipoIdentificacionId);
        post.flush({ message: 'Error' }, { status: 500, statusText: 'Server Error' });
    });

    it('tras registrar un coordinador consulta y muestra el estado de acceso real (pendiente, sin declarar acceso)', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.formData.numeroIdentificacion = '1017555444';
        component.formData.primerNombre = 'Jorge';
        component.formData.primerApellido = 'Henao';
        component.formData.correo = 'jorge.henao@uco.edu.co';
        component.formData.programaAcademico = 'Ingeniería de Sistemas';
        component.modoPrograma.set('VINCULAR');

        component.guardarCoordinador();
        http.expectOne(`${environment.apiUrl}/decano/coordinadores`).flush({ exitoso: true, mensajeUsuario: 'Coordinador creado.', datos: {} });
        http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`)).flush({ exitoso: true, elementos: mockCoordinadores });

        fixture.detectChanges();
        fixture.detectChanges();
        const consulta = http.expectOne(`${environment.apiUrl}/identidad/cuentas/acceso/consultas`);
        expect(consulta.request.body).toEqual({ correo: 'jorge.henao@uco.edu.co' });
        consulta.flush({
            exitoso: true,
            datos: { usuario: 'u-9', estado: 'PENDIENTE_SINCRONIZACION', detalle: 'COORDINADOR: perfil por asignar', roles: [] },
        });
        fixture.detectChanges();

        const panel = fixture.nativeElement.querySelector('[data-testid="account-access-status"]') as HTMLElement;
        expect(panel.textContent).toContain('PENDIENTE DE SINCRONIZACIÓN');
        expect(panel.textContent).not.toContain('ACTIVA');
    });

    it('guardarCoordinador envía POST y agrega el nuevo coordinador a la lista', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.formData.numeroIdentificacion = '1017555444';
        component.formData.primerNombre = 'Jorge';
        component.formData.primerApellido = 'Henao';
        component.formData.correo = 'jorge.henao@uco.edu.co';
        component.formData.programaAcademico = 'Ingeniería de Sistemas';
        component.modoPrograma.set('VINCULAR');

        component.guardarCoordinador();

        const req = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body.numeroIdentificacion).toBe('1017555444');
        expect(req.request.body.primerNombre).toBe('Jorge');
        expect(req.request.body.primerApellido).toBe('Henao');
        expect(req.request.body.correo).toBe('jorge.henao@uco.edu.co');
        req.flush({
            exitoso: true,
            mensajeUsuario: 'Coordinador creado.',
            datos: {
                id: 'coord-nuevo',
                ...component.formData,
                totalDocentes: 0,
                totalGrupos: 0,
            },
        });

        const getReq = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(getReq.request.method).toBe('GET');
        getReq.flush({
            exitoso: true,
            elementos: [
                ...mockCoordinadores,
                {
                    id: 'coord-nuevo',
                    ...component.formData,
                    totalDocentes: 0,
                    totalGrupos: 0,
                },
            ],
        });

        expect(component.coordinadores()).toHaveLength(3);
        expect(component.vistaActual()).toBe('LISTA');
        expect(toastService.success).toHaveBeenCalled();
    });

    it('bloquea el doble clic y libera el formulario tras el primer alta', () => {
        flushInitialRequests();
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.formData.numeroIdentificacion = '1017555444';
        component.formData.primerNombre = 'Jorge';
        component.formData.primerApellido = 'Valencia';
        component.formData.correo = 'coordinador231@uco.edu.co';
        component.formData.programaAcademico = 'Ingeniería de Sistemas';
        component.modoPrograma.set('VINCULAR');

        component.guardarCoordinador();
        component.guardarCoordinador();

        const posts = http.match(`${environment.apiUrl}/decano/coordinadores`);
        expect(posts).toHaveLength(1);
        expect(component.isSubmitting()).toBe(true);
        posts[0].flush({ exitoso: true, mensajeUsuario: 'Coordinador creado.', datos: {} });
        http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`)).flush({ exitoso: true, elementos: [
                ...mockCoordinadores,
                { ...mockCoordinadores[0], id: 'coord-nuevo', numeroIdentificacion: '1017555444', correo: 'coordinador231@uco.edu.co' },
            ] });

        expect(component.isSubmitting()).toBe(false);
    });

    it('ignora una respuesta antigua del listado de coordinadores', () => {
        flushInitialRequests();
        component.cargarCoordinadores();
        component.cargarCoordinadores();

        const requests = http.match(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(requests).toHaveLength(2);
        const nuevoListado = [
            ...mockCoordinadores,
            { ...mockCoordinadores[0], id: 'coord-nuevo', numeroIdentificacion: '1017555444' },
        ];
        requests[1].flush({ exitoso: true, elementos: nuevoListado });
        requests[0].flush({ exitoso: true, elementos: mockCoordinadores });

        expect(component.coordinadores().some((coord) => coord.id === 'coord-nuevo')).toBe(true);
    });

    it('abrirModalSeleccionarCoordinador y onSolicitarRegistroNuevo gestionan estado del modal', () => {
        flushInitialRequests();
        expect(component.isPickerModalOpen()).toBe(false);
        component.abrirModalSeleccionarCoordinador();
        expect(component.isPickerModalOpen()).toBe(true);
        component.onSolicitarRegistroNuevo();
        expect(component.isPickerModalOpen()).toBe(false);
        expect(component.vistaActual()).toBe('REGISTRO');
    });

    it('onCoordinadorSeleccionadoDelDirectorio no decide en el cliente si la persona ya coordina: abre el alta y el backend valida', () => {
        flushInitialRequests();
        component.onCoordinadorSeleccionadoDelDirectorio({
            id: 'coord-1',
            numeroIdentificacion: '1017001',
            primerNombre: 'Carlos',
            primerApellido: 'Aristizábal',
            nombres: 'Carlos',
            apellidos: 'Aristizábal',
            nombreCompleto: 'Carlos Aristizábal',
            correo: 'caristizabal@uco.edu.co',
        });

        // La lista visible es solo una página del servidor: no sirve para saber si la persona ya es coordinadora.
        expect(component.vistaActual()).toBe('REGISTRO');
        expect(component.formData.numeroIdentificacion).toBe('1017001');
        expect(component.formData.primerNombre).toBe('Carlos');
    });

    it('el alta desde el selector no parte nombres: sin primer nombre del backend deja el campo vacío', () => {
        flushInitialRequests();
        component.onCoordinadorSeleccionadoDelDirectorio({
            id: 'usr-sin-partir',
            numeroIdentificacion: '1017111222',
            nombres: 'Luisa Fernanda',
            apellidos: 'Ríos Mora',
            nombreCompleto: 'Luisa Fernanda Ríos Mora',
            correo: '',
        });

        expect(component.formData.primerNombre).toBe('');
        expect(component.formData.primerApellido).toBe('');
        expect(component.formData.correo).toBe('');
    });

    it('onCoordinadorSeleccionadoDelDirectorio precarga datos cuando es un nuevo coordinador', () => {
        flushInitialRequests();
        component.onCoordinadorSeleccionadoDelDirectorio({
            id: 'usr-nuevo-directorio',
            numeroIdentificacion: '1017998877',
            primerNombre: 'Valeria',
            primerApellido: 'Restrepo',
            nombres: 'Valeria',
            apellidos: 'Restrepo',
            nombreCompleto: 'Valeria Restrepo',
            correo: 'valeria.restrepo@uco.edu.co',
            tipoIdentificacion: 'CC',
        });

        expect(component.vistaActual()).toBe('REGISTRO');
        expect(component.formData.numeroIdentificacion).toBe('1017998877');
        expect(component.formData.primerNombre).toBe('Valeria');
        expect(component.formData.primerApellido).toBe('Restrepo');
        expect(component.formData.correo).toBe('valeria.restrepo@uco.edu.co');
        expect(component.modoPrograma()).toBe('CREAR');
        expect(toastService.info).toHaveBeenCalled();
    });

    it('guardarCoordinador permite registrar coordinador en modo "sin programa por ahora"', () => {
        flushInitialRequests();
        component.programasAcademicos.set([]);
        component.abrirFormularioRegistro();
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.formData.tipoIdentificacionId = 'tipo-1';
        component.modoPrograma.set('SIN');

        component.formData.numeroIdentificacion = '1017666777';
        component.formData.primerNombre = 'Elena';
        component.formData.primerApellido = 'Montoya';
        component.formData.correo = 'elena.montoya@uco.edu.co';

        component.guardarCoordinador();

        const req = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body.idPrograma).toBeNull();
        req.flush({
            exitoso: true,
            mensajeUsuario: 'Coordinador aprovisionado sin programa.',
            datos: {
                id: 'coord-sin-prog',
                ...component.formData,
                programaAcademico: 'Sin Programa Asignado',
                totalDocentes: 0,
                totalGrupos: 0,
            },
        });

        const getReq = http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`));
        expect(getReq.request.method).toBe('GET');
        getReq.flush({
            exitoso: true,
            elementos: [
                ...mockCoordinadores,
                {
                    id: 'coord-sin-prog',
                    ...component.formData,
                    programaAcademico: 'Sin Programa Asignado',
                    totalDocentes: 0,
                    totalGrupos: 0,
                },
            ],
        });

        expect(component.coordinadores().some((c) => c.id === 'coord-sin-prog')).toBe(true);
        expect(component.vistaActual()).toBe('LISTA');
        expect(toastService.success).toHaveBeenCalled();
    });

    describe('DEC-065: coordinador y programa en un solo formulario', () => {
        function llenarDatosPersonales() {
            component.formData.tipoIdentificacionId = 'tipo-1';
            component.formData.numeroIdentificacion = '1017555444';
            component.formData.primerNombre = 'Jorge';
            component.formData.primerApellido = 'Henao';
            component.formData.correo = 'jorge.henao@uco.edu.co';
        }

        function responderExito(post: TestRequest) {
            post.flush({
                exitoso: true,
                mensajeUsuario: 'Coordinador y programa registrados.',
                datos: { idCoordinador: 'c-9', idPrograma: 'p-9', nombrePrograma: 'Derecho' },
            });
            http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`)).flush({ exitoso: true, elementos: mockCoordinadores });
        }

        beforeEach(() => {
            flushInitialRequests();
            component.abrirFormularioRegistro();
            // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
            component.formData.tipoIdentificacionId = 'tipo-1';
            fixture.detectChanges();
        });

        it('carga los catálogos de tipo, modalidad y jornada y arranca en modo crear', () => {
            expect(component.tiposPrograma()).toEqual(mockTiposPrograma);
            expect(component.modalidades()).toEqual(mockModalidades);
            expect(component.jornadas()).toEqual(mockJornadas);
            expect(component.modoPrograma()).toBe('CREAR');
            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('[data-testid="programa-crear"]')).toBeTruthy();
            expect(el.textContent).not.toContain('SIN_PROGRAMA');
            expect(el.textContent).not.toContain('Aprovisionar para nuevo programa');
        });

        it('avisa con el mensaje del backend si falla la carga de cada catálogo', () => {
            const otro = TestBed.createComponent(DeanCoordinadoresComponent).componentInstance;
            toastService.warning.mockClear();
            otro.cargarCatalogosPrograma();
            for (const ruta of ['tipos-programa', 'modalidades-programa', 'jornadas-programa']) {
                http
                    .expectOne(`${environment.apiUrl}/${ruta}`)
                    .flush({ code: 'ERR', message: `Catálogo ${ruta} no disponible.`, correlationId: 'c' }, { status: 500, statusText: 'err' });
            }
            expect(toastService.warning).toHaveBeenCalledWith('Catálogo tipos-programa no disponible.');
            expect(toastService.warning).toHaveBeenCalledWith('Catálogo modalidades-programa no disponible.');
            expect(toastService.warning).toHaveBeenCalledWith('Catálogo jornadas-programa no disponible.');
        });

        it('cada modo muestra su sección', () => {
            const el = fixture.nativeElement as HTMLElement;
            component.modoPrograma.set('VINCULAR');
            fixture.detectChanges();
            expect(el.querySelector('[data-testid="programa-vincular"]')).toBeTruthy();
            expect(el.querySelector('[data-testid="programa-crear"]')).toBeNull();
            component.modoPrograma.set('SIN');
            fixture.detectChanges();
            expect(el.querySelector('[data-testid="programa-sin"]')).toBeTruthy();
        });

        it('errorPrograma valida cada modo', () => {
            expect(component.errorPrograma()).toBe('El nombre del programa es obligatorio.');
            component.programaNuevo.nombre = 'x'.repeat(51);
            expect(component.errorPrograma()).toContain('no puede superar 50');
            component.programaNuevo.nombre = 'Derecho';
            expect(component.errorPrograma()).toBe('Seleccione el tipo de programa.');
            component.programaNuevo.idTipoPrograma = 'tp-1';
            expect(component.errorPrograma()).toBeNull();
            component.modoPrograma.set('VINCULAR');
            expect(component.errorPrograma()).toBe('Seleccione el programa existente.');
            component.formData.programaAcademico = 'Ingeniería de Sistemas';
            expect(component.errorPrograma()).toBeNull();
            component.modoPrograma.set('SIN');
            expect(component.errorPrograma()).toBeNull();
        });

        it('errorCampo de programa solo reporta en el modo que corresponde tras intentar guardar', () => {
            component.intentoGuardar.set(true);
            expect(component.errorCampo('programaNuevoNombre')).toBe('El nombre del programa es obligatorio.');
            expect(component.errorCampo('programaNuevoTipo')).toBe('Seleccione el tipo de programa.');
            expect(component.errorCampo('programaAcademico')).toBe('');
            component.modoPrograma.set('VINCULAR');
            expect(component.errorCampo('programaAcademico')).toBe('Seleccione el programa existente.');
            expect(component.errorCampo('programaNuevoNombre')).toBe('');
            expect(component.errorCampo('programaNuevoTipo')).toBe('');
            component.modoPrograma.set('SIN');
            expect(component.errorCampo('programaAcademico')).toBe('');
        });

        it('Guardar queda deshabilitado mientras el formulario sea inválido o haya una petición en curso', () => {
            const boton = () => fixture.nativeElement.querySelector('button[type="submit"]') as HTMLButtonElement;
            expect(component.formularioValido()).toBe(false);
            fixture.detectChanges();
            expect(boton().disabled).toBe(true);

            llenarDatosPersonales();
            component.programaNuevo = { nombre: 'Derecho', idTipoPrograma: 'tp-1', idModalidad: '', idJornada: '' };
            expect(component.formularioValido()).toBe(true);
            fixture.componentRef.injector.get(ChangeDetectorRef).markForCheck();
            fixture.detectChanges();
            expect(boton().disabled).toBe(false);

            component.isSubmitting.set(true);
            fixture.detectChanges();
            expect(boton().disabled).toBe(true);
        });

        it('formularioValido exige cada dato personal (IDENT-002: no pide contraseña)', () => {
            component.modoPrograma.set('SIN');
            llenarDatosPersonales();
            expect(component.formularioValido()).toBe(true);
            const rotos: Array<() => void> = [
                () => (component.formData.tipoIdentificacionId = ''),
                () => (component.formData.numeroIdentificacion = 'abc'),
                () => (component.formData.primerNombre = ' '),
                () => (component.formData.primerApellido = ''),
                () => (component.formData.correo = 'no-es-correo'),
            ];
            for (const romper of rotos) {
                llenarDatosPersonales();
                romper();
                expect(component.formularioValido()).toBe(false);
            }
        });

        it('modo CREAR envía programaNuevo con modalidad y jornada e idPrograma nulo', () => {
            llenarDatosPersonales();
            component.programaNuevo = { nombre: ' Derecho ', idTipoPrograma: 'tp-1', idModalidad: 'mo-1', idJornada: 'jo-1' };
            component.guardarCoordinador();
            const post = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
            expect(post.request.body.idPrograma).toBeNull();
            expect(post.request.body.programaNuevo).toEqual({ nombre: 'Derecho', idTipoPrograma: 'tp-1', idModalidad: 'mo-1', idJornada: 'jo-1' });
            responderExito(post);
            expect(toastService.success).toHaveBeenCalledWith('Coordinador y programa registrados.');
            expect(component.vistaActual()).toBe('LISTA');
        });

        it('modo CREAR omite modalidad y jornada cuando no se definen', () => {
            llenarDatosPersonales();
            component.programaNuevo = { nombre: 'Derecho', idTipoPrograma: 'tp-1', idModalidad: '', idJornada: '' };
            component.guardarCoordinador();
            const post = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
            expect(post.request.body.programaNuevo).toEqual({ nombre: 'Derecho', idTipoPrograma: 'tp-1' });
            responderExito(post);
        });

        it('modo VINCULAR envía idPrograma y programaNuevo nulo', () => {
            llenarDatosPersonales();
            component.modoPrograma.set('VINCULAR');
            component.formData.programaAcademico = 'Ingeniería de Sistemas';
            component.guardarCoordinador();
            const post = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
            expect(post.request.body.idPrograma).toBe('7d0f6a52-0000-4000-8000-000000000001');
            expect(post.request.body.programaNuevo).toBeNull();
            responderExito(post);
        });

        it('modo VINCULAR con un programa que no está en el catálogo envía idPrograma nulo', () => {
            llenarDatosPersonales();
            component.modoPrograma.set('VINCULAR');
            component.formData.programaAcademico = 'Programa desconocido';
            component.guardarCoordinador();
            const post = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
            expect(post.request.body.idPrograma).toBeNull();
            responderExito(post);
        });

        it('modo SIN envía ambos nulos', () => {
            llenarDatosPersonales();
            component.modoPrograma.set('SIN');
            component.guardarCoordinador();
            const post = http.expectOne(`${environment.apiUrl}/decano/coordinadores`);
            expect(post.request.body.idPrograma).toBeNull();
            expect(post.request.body.programaNuevo).toBeNull();
            responderExito(post);
        });

        it('no envía nada si el programa es inválido y avisa el motivo', () => {
            llenarDatosPersonales();
            component.programaNuevo.nombre = '';
            component.guardarCoordinador();
            expect(toastService.warning).toHaveBeenCalledWith('El nombre del programa es obligatorio.');
            http.expectNone(`${environment.apiUrl}/decano/coordinadores`);
        });

        for (const caso of [
            { status: 400, message: 'El nombre del programa no es válido.' },
            { status: 404, message: 'El tipo de programa indicado no existe.' },
            { status: 409, message: 'Ya existe un programa con ese nombre.' },
            { status: 500, message: 'Error interno del servidor.' },
        ]) {
            it(`ante ${caso.status} muestra el mensaje del backend sin cerrar el formulario`, () => {
                llenarDatosPersonales();
                component.programaNuevo = { nombre: 'Derecho', idTipoPrograma: 'tp-1', idModalidad: '', idJornada: '' };
                component.guardarCoordinador();
                http
                    .expectOne(`${environment.apiUrl}/decano/coordinadores`)
                    .flush({ code: 'ERR', message: caso.message, correlationId: 'c' }, { status: caso.status, statusText: 'err' });
                expect(toastService.error).toHaveBeenCalledWith(caso.message);
                expect(component.vistaActual()).toBe('REGISTRO');
                expect(component.isSubmitting()).toBe(false);
            });
        }
    });
});
