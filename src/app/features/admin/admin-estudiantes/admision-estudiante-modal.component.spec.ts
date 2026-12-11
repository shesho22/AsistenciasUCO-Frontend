import type { MockedObject } from "vitest";
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { AdmisionEstudianteModalComponent } from './admision-estudiante-modal.component';
import { CatalogService } from '../../../core/services/catalog.service';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { AdmisionEstudianteDto, ProgramaInstitucionDto } from '../../../core/models/role-management.model';
import { TipoIdentificacionApiDto } from '../../../core/api/models/tipo-identificacion-api-dto.model';

const tiposMock: TipoIdentificacionApiDto[] = [
    { id: 't-cc', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' },
    { id: 't-ti', tipoIdentificacion: 'TI', nombre: 'Tarjeta de Identidad' },
];

const programasMock: ProgramaInstitucionDto[] = [
    { id: 'prog-1', codigo: 'SIS', nombre: 'Ingeniería de Sistemas', idFacultad: 'fac-1', nombreFacultad: 'Ingeniería' },
    { id: 'prog-2', codigo: 'IND', nombre: 'Ingeniería Industrial', idFacultad: 'fac-1', nombreFacultad: 'Ingeniería' },
];

/** Error con el contrato del golden path, igual al que envía el backend (code, message, details[].field). */
function errorApi(status: number, code: string, message: string, details?: {
    field: string;
    code: string;
    message: string;
}[]): HttpErrorResponse {
    return new HttpErrorResponse({
        status,
        error: {
            timestamp: '2026-11-10T00:00:00Z',
            status,
            error: status === 409 ? 'Conflict' : 'Bad Request',
            code,
            message,
            path: '/api/v1/admin/estudiantes/admision',
            correlationId: null,
            ...(details ? { details } : {}),
        },
    });
}

describe('AdmisionEstudianteModalComponent (HU156)', () => {
    let fixture: ComponentFixture<AdmisionEstudianteModalComponent>;
    let component: AdmisionEstudianteModalComponent;
    let catalogService: MockedObject<CatalogService>;
    let adminService: MockedObject<AdminManagementService>;
    let toastService: MockedObject<ToastService>;

    beforeEach(() => {
        catalogService = {
            getTiposIdentificacion: vi.fn().mockName("CatalogService.getTiposIdentificacion")
        } as unknown as MockedObject<CatalogService>;
        adminService = {
            getProgramasInstitucion: vi.fn().mockName("AdminManagementService.getProgramasInstitucion"),
            admitirEstudiante: vi.fn().mockName("AdminManagementService.admitirEstudiante")
        } as unknown as MockedObject<AdminManagementService>;
        toastService = {
            success: vi.fn().mockName("ToastService.success"),
            warning: vi.fn().mockName("ToastService.warning"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;

        catalogService.getTiposIdentificacion.mockReturnValue(of({ exitoso: true, datos: tiposMock }));
        adminService.getProgramasInstitucion.mockReturnValue(of({ exitoso: true, elementos: programasMock, numeroPagina: 1, tamanoPagina: 20, totalElementos: 2, totalPaginas: 1 }));

        TestBed.configureTestingModule({
            imports: [AdmisionEstudianteModalComponent],
            providers: [
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                { provide: CatalogService, useValue: catalogService },
                { provide: AdminManagementService, useValue: adminService },
                { provide: ToastService, useValue: toastService },
            ],
        });

        fixture = TestBed.createComponent(AdmisionEstudianteModalComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        // DEUDA-001 P4a TD-119: el alta empieza sin tipo (lo cubre admision-estudiante-modal.sin-tipo.spec.ts); aqui el usuario ya lo eligio.
        component.tipoIdentificacionId.set('t-cc');
    });

    it('inicializa cargando tipos de identificación y lista de programas institucional', () => {
        expect(catalogService.getTiposIdentificacion).toHaveBeenCalled();
        expect(adminService.getProgramasInstitucion).toHaveBeenCalledWith({ texto: '', pagina: 1, tamano: 20 });
        expect(component.tipos()).toHaveLength(2);
        expect(component.programas()).toHaveLength(2);
    });

    it('valida campos obligatorios y bloquea guardar si faltan campos', () => {
        expect(component.esValido()).toBe(false);

        component.numeroIdentificacion.set('1017000222');
        component.primerNombre.set('Carlos');
        component.primerApellido.set('Pérez');
        component.correo.set('carlos.perez@uco.edu.co');
        component.idPrograma.set('prog-1');

        expect(component.esValido()).toBe(true);
    });

    it('permite buscar programas en el servidor reactivamente', async () => {
        vi.useFakeTimers();
        adminService.getProgramasInstitucion.mockReturnValue(of({ exitoso: true, elementos: [programasMock[0]], numeroPagina: 1, tamanoPagina: 20, totalElementos: 1, totalPaginas: 1 }));

        component.buscarProgramas('Sistemas');
        await vi.advanceTimersByTimeAsync(300);

        expect(adminService.getProgramasInstitucion).toHaveBeenCalledWith({ texto: 'Sistemas', pagina: 1, tamano: 20 });
        expect(component.programas()).toHaveLength(1);
        expect(component.programas()[0].codigo).toBe('SIS');
    });

    it('combobox: escribir filtra con espera, elegir una opción fija idPrograma y muestra su etiqueta', async () => {
        vi.useFakeTimers();
        component.onBusquedaProgramaChange('Sis');
        expect(component.listaAbierta()).toBe(true);
        await vi.advanceTimersByTimeAsync(250);
        expect(adminService.getProgramasInstitucion).toHaveBeenCalledWith({ texto: 'Sis', pagina: 1, tamano: 20 });

        component.seleccionarPrograma(programasMock[0]);
        expect(component.idPrograma()).toBe(programasMock[0].id);
        expect(component.busquedaPrograma()).toBe(component.etiquetaPrograma(programasMock[0]));
        expect(component.listaAbierta()).toBe(false);

        // Editar el texto invalida la selección previa.
        component.onBusquedaProgramaChange('otro');
        expect(component.idPrograma()).toBe('');
        await vi.advanceTimersByTimeAsync(250);
    });

    it('combobox: la etiqueta omite el código cuando es nulo', () => {
        const sinCodigo = { ...programasMock[0], codigo: null as unknown as string };
        expect(component.etiquetaPrograma(sinCodigo)).toBe(`${sinCodigo.nombre} (${sinCodigo.nombreFacultad})`);
        expect(component.etiquetaPrograma(sinCodigo)).not.toContain('null');
    });

    it('combobox: navega con flechas y elige con Enter; Escape cierra', () => {
        const tecla = (key: string) => ({ key, preventDefault: () => undefined }) as KeyboardEvent;
        component.abrirLista();
        component.onTeclaPrograma(tecla('ArrowDown'));
        expect(component.indiceActivo()).toBe(0);
        component.onTeclaPrograma(tecla('ArrowDown'));
        component.onTeclaPrograma(tecla('ArrowUp'));
        component.onTeclaPrograma(tecla('Enter'));
        expect(component.idPrograma()).toBe(programasMock[0].id);

        component.abrirLista();
        component.onTeclaPrograma(tecla('Escape'));
        expect(component.listaAbierta()).toBe(false);
    });

    it('envía admisión exitosa con estadoCuenta ACTIVA, emite admitido y muestra toast de éxito', () => {
        const admitidoDto: AdmisionEstudianteDto = {
            idEstudiante: 'est-10',
            idUsuario: 'usr-10',
            esUsuarioNuevo: true,
            estadoCuenta: 'ACTIVA',
            cuentaReparada: false,
        };
        adminService.admitirEstudiante.mockReturnValue(of({ exitoso: true, datos: admitidoDto }));

        let resultado: AdmisionEstudianteDto | null = null;
        component.admitido.subscribe((dto: AdmisionEstudianteDto) => (resultado = dto));

        component.numeroIdentificacion.set('1017000222');
        component.primerNombre.set('Carlos');
        component.segundoNombre.set('Andrés');
        component.primerApellido.set('Pérez');
        component.segundoApellido.set('Gómez');
        component.correo.set('carlos.perez@uco.edu.co');
        component.idPrograma.set('prog-1');

        component.onGuardar();

        expect(adminService.admitirEstudiante).toHaveBeenCalledWith({
            tipoIdentificacionId: 't-cc',
            numeroIdentificacion: '1017000222',
            primerNombre: 'Carlos',
            segundoNombre: 'Andrés',
            primerApellido: 'Pérez',
            segundoApellido: 'Gómez',
            correo: 'carlos.perez@uco.edu.co',
            idPrograma: 'prog-1',
        });
        expect(resultado as unknown).toEqual(admitidoDto);
        expect(toastService.success).toHaveBeenCalledWith('Estudiante admitido exitosamente. Aparecerá en la lista de estudiantes cuando esté inscrito en un grupo.');
    });

    it('HU156: el formulario avisa que el admitido aparece en la lista cuando tenga grupo', () => {
        fixture.detectChanges();
        const aviso = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="aviso-admitido-sin-grupo"]');
        expect(aviso?.textContent?.trim()).toBe('Aparecerá en la lista de estudiantes cuando esté inscrito en un grupo.');
    });

    it('cuando estadoCuenta es PENDIENTE_SINCRONIZACION muestra aviso de estado al usuario', () => {
        const admitidoDto: AdmisionEstudianteDto = {
            idEstudiante: 'est-11',
            idUsuario: 'usr-11',
            esUsuarioNuevo: true,
            estadoCuenta: 'PENDIENTE_SINCRONIZACION',
            cuentaReparada: false,
        };
        adminService.admitirEstudiante.mockReturnValue(of({ exitoso: true, datos: admitidoDto }));

        let resultado: AdmisionEstudianteDto | null = null;
        component.admitido.subscribe((dto: AdmisionEstudianteDto) => (resultado = dto));

        component.numeroIdentificacion.set('1017000333');
        component.primerNombre.set('Laura');
        component.primerApellido.set('Ramírez');
        component.correo.set('laura.ramirez@uco.edu.co');
        component.idPrograma.set('prog-2');

        component.onGuardar();

        expect(resultado as unknown).toEqual(admitidoDto);
        expect(toastService.warning).toHaveBeenCalledWith('Estudiante admitido. La cuenta de acceso quedó en estado PENDIENTE_SINCRONIZACION. ' +
            'Aparecerá en la lista de estudiantes cuando esté inscrito en un grupo.');
    });

    it('H-53: el aviso usa nombreEstadoCuenta; si viene null cae al código', () => {
        const intentar = (nombreEstadoCuenta: string | null): void => {
            adminService.admitirEstudiante.mockReturnValue(of({
                exitoso: true,
                datos: {
                    idEstudiante: 'est-12', idUsuario: 'usr-12', esUsuarioNuevo: true,
                    estadoCuenta: 'PENDIENTE_SINCRONIZACION', nombreEstadoCuenta, cuentaReparada: false,
                } as AdmisionEstudianteDto,
            }));
            component.numeroIdentificacion.set('1017000444');
            component.primerNombre.set('Laura');
            component.primerApellido.set('Ramírez');
            component.correo.set('laura.ramirez@uco.edu.co');
            component.idPrograma.set('prog-2');
            component.onGuardar();
        };
        intentar('Pendiente de sincronización');
        expect(toastService.warning).toHaveBeenCalledWith(expect.stringContaining('quedó en estado Pendiente de sincronización.'));
        toastService.warning.mockClear();
        intentar(null);
        expect(toastService.warning).toHaveBeenCalledWith(expect.stringContaining('quedó en estado PENDIENTE_SINCRONIZACION.'));
    });

    it('IDENT-002: no hay campo de contraseña y el formulario explica la activación por correo', () => {
        fixture.detectChanges();
        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('input[type="password"]')).toBeNull();
        expect(host.querySelector('[data-testid="aviso-activacion-cuenta"]')?.textContent).toContain('activar la cuenta');
    });

    it('maneja error 400 con details mapeando errores a los campos respectivos', () => {
        const errorResponse = errorApi(400, 'VALIDATION_ERROR', 'Errores de validación en la solicitud.', [
            { field: 'correo', code: 'ADS_005', message: 'El correo debe ser institucional.' },
            { field: 'primerNombre', code: 'VAL_001', message: 'El primer nombre es obligatorio.' },
        ]);
        adminService.admitirEstudiante.mockReturnValue(throwError(() => errorResponse));

        component.numeroIdentificacion.set('1017000555');
        component.primerNombre.set('Juan');
        component.primerApellido.set('Gómez');
        // El formato es válido en el cliente; el 400 simulado prueba el mapeo de los detalles del backend a cada campo.
        component.correo.set('juan@uco.edu.co');
        component.idPrograma.set('prog-1');

        component.onGuardar();

        expect(component.erroresCampos()['correo']).toBe('El correo debe ser institucional.');
        expect(component.erroresCampos()['primerNombre']).toBe('El primer nombre es obligatorio.');
    });

    // DEC-073: el cliente avisa antes de enviar un correo no institucional o un nombre con números.
    it('DEC-073: bloquea correo no institucional y nombres con números antes de enviar', () => {
        component.numeroIdentificacion.set('1017000555');
        component.primerNombre.set('Juan');
        component.primerApellido.set('Gómez');
        component.correo.set('juan@gmail.com');
        component.idPrograma.set('prog-1');

        expect(component.errorLocal('correo')).toBe('El correo debe ser institucional y terminar en @uco.edu.co.');
        expect(component.esValido()).toBe(false);

        component.correo.set('juan@uco.edu.co');
        component.segundoNombre.set('Pabl0');
        expect(component.errorLocal('segundoNombre')).toContain('solo admite letras');
        expect(component.esValido()).toBe(false);

        component.segundoNombre.set('Pablo');
        expect(component.esValido()).toBe(true);
    });

    it('maneja error 409 de unicidad o ya admitido sin cerrar el modal', () => {
        const errorResponse = errorApi(409, 'ADS_002', 'El estudiante ya está admitido en este programa.');
        adminService.admitirEstudiante.mockReturnValue(throwError(() => errorResponse));

        component.numeroIdentificacion.set('1017000111');
        component.primerNombre.set('Ana');
        component.primerApellido.set('Ruiz');
        component.correo.set('ana@uco.edu.co');
        component.idPrograma.set('prog-1');

        component.onGuardar();

        expect(component.errorGeneral()).toBe('El estudiante ya está admitido en este programa.');
    });

    it('al cancelar emite cerrar', () => {
        let cancelado = false;
        component.cerrar.subscribe(() => (cancelado = true));

        component.onCancelar();

        expect(cancelado).toBe(true);
    });

    // CERT-CULM001 (HU156): hallazgos de la certificación en pantalla del 2026-11-09.
    it('TD-006: envía el documento como texto normalizado (recortado y en mayúsculas)', () => {
        adminService.admitirEstudiante.mockReturnValue(throwError(() => errorApi(409, 'ADS_002', 'Ya admitido.')));
        component.numeroIdentificacion.set(' ab0970301 ');
        component.primerNombre.set('QA');
        component.primerApellido.set('Admision');
        component.correo.set('qa.estudiante.admision@uco.edu.co');
        component.idPrograma.set('prog-1');

        component.onGuardar();

        const enviado = vi.mocked(adminService.admitirEstudiante).mock.lastCall![0];
        expect(enviado.numeroIdentificacion).toBe('AB0970301');
        expect(typeof enviado.numeroIdentificacion).toBe('string');
    });

    it('TD-006: no deja guardar con un documento que no es texto de 4 a 20 letras y números', () => {
        component.primerNombre.set('QA');
        component.primerApellido.set('Admision');
        component.correo.set('qa@uco.edu.co');
        component.idPrograma.set('prog-1');
        for (const invalido of ['abc', '12 34', '12-34', 'ÁB1234', 'A'.repeat(21)]) {
            component.numeroIdentificacion.set(invalido);
            expect(component.esValido(), invalido).toBe(false);
        }
        for (const valido of ['0123', '12a4', 'AB123456', 'A'.repeat(20)]) {
            component.numeroIdentificacion.set(valido);
            expect(component.esValido(), valido).toBe(true);
        }
    });

    it('muestra el error del documento que devuelve la API en el campo', () => {
        adminService.admitirEstudiante.mockReturnValue(throwError(() => errorApi(400, 'INVALID_REQUEST', 'La solicitud no es válida.', [
            { field: 'numeroIdentificacion', code: 'FIELD_INVALID_TYPE', message: 'El numero de identificacion debe contener un numero entero valido.' },
        ])));
        component.numeroIdentificacion.set('1017000666');
        component.primerNombre.set('QA');
        component.primerApellido.set('Admision');
        component.correo.set('qa@uco.edu.co');
        component.idPrograma.set('prog-1');

        component.onGuardar();

        expect(component.erroresCampos()['numeroIdentificacion']).toContain('entero');
        expect(component.errorGeneral()).toBeNull();
    });

    it('si los detalles no son de campos del formulario, muestra el mensaje general', () => {
        adminService.admitirEstudiante.mockReturnValue(throwError(() => errorApi(400, 'INVALID_REQUEST', 'La solicitud no es válida.', [
            { field: 'body', code: 'FIELD_REQUIRED', message: 'Falta el cuerpo.' },
        ])));
        component.numeroIdentificacion.set('1017000777');
        component.primerNombre.set('QA');
        component.primerApellido.set('Admision');
        component.correo.set('qa@uco.edu.co');
        component.idPrograma.set('prog-1');

        component.onGuardar();

        expect(component.erroresCampos()).toEqual({});
        expect(component.errorGeneral()).toBeTruthy();
    });

    it('IDENT-002: un error de un backend anterior que pida la clave se muestra arriba sin abrir ningún campo', () => {
        adminService.admitirEstudiante.mockReturnValue(throwError(() => errorApi(400, 'ERR_PASSWORD_REQUERIDO', 'La clave es obligatoria.')));
        component.numeroIdentificacion.set('970000301');
        component.primerNombre.set('QA');
        component.primerApellido.set('Admision');
        component.correo.set('qa.estudiante.admision@uco.edu.co');
        component.idPrograma.set('prog-1');
        expect(component.esValido()).toBe(true);

        component.onGuardar();
        fixture.detectChanges();

        expect(component.errorGeneral()).toBe('La clave es obligatoria.');
        expect(fixture.nativeElement.querySelector('input[type="password"]')).toBeNull();
    });

    it('explica por qué no se puede admitir cuando el documento no es válido (TD-006: letras y números, 4 a 20)', () => {
        const aviso = () => (Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="datos-persona"] [role="alert"]'))
            .find((a) => a.textContent?.includes('solo letras y números')) as HTMLElement | undefined) ?? null;
        fixture.detectChanges();
        expect(aviso()).toBeNull();

        component.numeroIdentificacion.set('12 4');
        fixture.detectChanges();
        expect(component.documentoInvalido()).toBe(true);
        expect(aviso()!.textContent).toContain('solo letras y números');

        component.numeroIdentificacion.set('1017000111');
        fixture.detectChanges();
        expect(aviso()).toBeNull();
    });
});
