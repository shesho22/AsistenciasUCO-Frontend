import type { Mock, MockedObject } from "vitest";
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';
import { CoordinatorDocentesComponent } from './coordinator-docentes.component';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { CorreccionIdentidadService } from '../../../core/services/correccion-identidad.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { AccountAccessService } from '../../../core/services/account-access.service';
import { DocentePrograma, DocenteCandidato } from '../../../core/models/docente-programa.model';

describe('CoordinatorDocentesComponent', () => {
    let fixture: ComponentFixture<CoordinatorDocentesComponent>;
    let component: CoordinatorDocentesComponent;
    let docentesSignal: ReturnType<typeof signal<DocentePrograma[]>>;
    let totalSignal: ReturnType<typeof signal<number>>;
    let coordService: {
        docentes: ReturnType<typeof signal<DocentePrograma[]>>;
        totalDocentes: ReturnType<typeof signal<number>>;
        getDocentesPrograma: Mock;
        getCandidatosDocente: Mock;
        vincularDocente: Mock;
        actualizarDocente: Mock;
        cambiarEstadoDocente: Mock;
        getFichaDocente: Mock;
        getResumenDocentes: Mock;
    };
    let catalogService: MockedObject<CatalogService>;
    let toast: MockedObject<ToastService>;
    let accountAccess: MockedObject<AccountAccessService>;

    const fila = (id: string, nombre: string, activo = true): DocentePrograma => ({
        idDocentePrograma: `dp-${id}`,
        idDocente: id,
        idUsuario: `u-${id}`,
        codigoTipoIdentificacion: 'CC',
    numeroIdentificacion: '1017000000' + Number(id.replace(/\D/g, '') || 0),
        primerNombre: nombre,
        segundoNombre: null,
        primerApellido: 'Prueba',
        segundoApellido: null,
        nombreCompleto: `${nombre} Prueba`,
        correo: `${nombre.toLowerCase()}@uco.edu.co`,
        fechaVinculacionUtc: '2026-10-22T10:00:00Z',
        totalGruposPrograma: 2,
        estaActivo: activo,
    });

    // Angular 19+: toObservable() corre como effect de la vista y solo emite en la deteccion de cambios;
    // por eso cada accion que cambia un filtro o la recarga va seguida de fixture.detectChanges() antes del tick.
    function crear(): void {
        fixture = TestBed.createComponent(CoordinatorDocentesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    async function esperarListaYRenderizarDialogo(): Promise<void> {
        await new Promise<void>((resolve) => setTimeout(resolve, 320));
        fixture.detectChanges();
        const deferBlocks = await fixture.getDeferBlocks();
        await Promise.all(deferBlocks.map((block) => block.render(DeferBlockState.Complete)));
        fixture.detectChanges();
    }

    beforeEach(() => {
        docentesSignal = signal<DocentePrograma[]>([]);
        totalSignal = signal(0);
        coordService = {
            docentes: docentesSignal,
            totalDocentes: totalSignal,
            getDocentesPrograma: vi.fn().mockName('getDocentesPrograma').mockImplementation(() => {
                docentesSignal.set([fila('doc-1', 'Roberto'), fila('doc-2', 'Luisa', false)]);
                totalSignal.set(12);
                return of({ exitoso: true, datos: docentesSignal(), total: 12 });
            }),
            getCandidatosDocente: vi.fn().mockName('getCandidatosDocente').mockReturnValue(of({ exitoso: true, total: 1, datos: [{ idDocente: 'doc-9', idUsuario: 'u-9', codigoTipoIdentificacion: 'CC', numeroIdentificacion: '5', nombreCompleto: 'Maria Rostagno' } as DocenteCandidato] })),
            vincularDocente: vi.fn().mockName('vincularDocente').mockReturnValue(of({ exitoso: true, mensajeUsuario: 'ok', datos: fila('doc-3', 'Nuevo') })),
            actualizarDocente: vi.fn().mockName('actualizarDocente').mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Docente actualizado.', datos: fila('doc-1', 'Roberto') })),
            cambiarEstadoDocente: vi.fn().mockName('cambiarEstadoDocente').mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Estado del docente actualizado.', datos: fila('doc-1', 'Roberto', false) })),
            getFichaDocente: vi.fn().mockName('getFichaDocente').mockReturnValue(of({ exitoso: true, datos: { docente: fila('doc-1', 'Roberto'), resumen: { totalGrupos: 0, totalPeriodos: 0, gruposVigentes: 0, estudiantesActivosVigentes: 0 }, historial: [], totalHistorial: 0 } })),
            getResumenDocentes: vi.fn().mockName('getResumenDocentes').mockReturnValue(of({
                exitoso: true,
                datos: {
                    totalDocentes: 3,
                    totalActivos: 2,
                    totalInactivos: 1,
                },
            })),
        };
        catalogService = {
            getTiposIdentificacion: vi.fn().mockName("CatalogService.getTiposIdentificacion")
        } as unknown as MockedObject<CatalogService>;
        catalogService.getTiposIdentificacion.mockReturnValue(of({ exitoso: true, datos: [{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }] }));
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            warning: vi.fn().mockName("ToastService.warning"),
            info: vi.fn().mockName("ToastService.info")
        } as unknown as MockedObject<ToastService>;
        accountAccess = {
            consult: vi.fn().mockName("AccountAccessService.consult"),
            reconcile: vi.fn().mockName("AccountAccessService.reconcile")
        } as unknown as MockedObject<AccountAccessService>;
        accountAccess.consult.mockReturnValue(of({ exitoso: true, datos: { usuario: 'u-3', estado: 'PENDIENTE_SINCRONIZACION', detalle: 'DOCENTE: perfil por asignar', roles: [] } }));

        TestBed.configureTestingModule({
            imports: [CoordinatorDocentesComponent],
            providers: [
                { provide: CoordinatorManagementService, useValue: coordService },
                { provide: CatalogService, useValue: catalogService },
                { provide: CorreccionIdentidadService, useValue: { permiteCorregirDocumento: () => of(false) } },
                { provide: ToastService, useValue: toast },
                { provide: AccountAccessService, useValue: accountAccess },
            ],
        });
    });

    // Un fallo de carga no puede verse como "No se encontraron docentes": alerta accesible y Reintentar.
    it('un fallo al cargar el directorio muestra una alerta con Reintentar y no el estado vacio', async () => {
        vi.useFakeTimers();
        coordService.getDocentesPrograma.mockReturnValue(throwError(() => new Error('falla')));
        crear();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[role="alert"]')).not.toBeNull();
        expect(el.textContent).not.toContain('No se encontraron docentes');
        expect(Array.from(el.querySelectorAll('button')).some((b) => /Reintentar/.test(b.textContent ?? ''))).toBe(true);
    });

    it('Reintentar vuelve a consultar el directorio y retira la alerta al responder', async () => {
        vi.useFakeTimers();
        coordService.getDocentesPrograma.mockReturnValue(throwError(() => new Error('falla')));
        crear();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        coordService.getDocentesPrograma.mockImplementation(() => {
            docentesSignal.set([fila('doc-1', 'Roberto')]);
            totalSignal.set(1);
            return of({ exitoso: true, datos: docentesSignal(), total: 1 });
        });
        const el = fixture.nativeElement as HTMLElement;
        (Array.from(el.querySelectorAll('button')).find((b) => /Reintentar/.test(b.textContent ?? '')) as HTMLButtonElement).click();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        expect(el.querySelector('[role="alert"]')).toBeNull();
        expect(el.textContent).toContain('Roberto');
    });

    it('T-FE-02: carga el directorio una sola vez tras el debounce y los catálogos', async () => {
        vi.useFakeTimers();
        crear();
        expect(coordService.getDocentesPrograma).not.toHaveBeenCalled(); // aún dentro del debounce
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        expect(coordService.getDocentesPrograma).toHaveBeenCalledTimes(1);
        expect(vi.mocked(coordService.getDocentesPrograma).mock.lastCall![0]).toEqual(expect.objectContaining({ pagina: 1, tamano: 10 }));
        expect(catalogService.getTiposIdentificacion).toHaveBeenCalled();
        expect(component.isLoading()).toBe(false);
        expect(fixture.nativeElement.textContent).toContain('Roberto Prueba');
    });

    it('T-FE-02: la búsqueda se filtra en el servidor con una sola llamada por término (debounce 300 ms)', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        coordService.getDocentesPrograma.mockClear();

        component.onBusquedaChange('r');
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(100);
        component.onBusquedaChange('ro');
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(100);
        component.onBusquedaChange('ros');
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(coordService.getDocentesPrograma).toHaveBeenCalledTimes(1);
        expect(vi.mocked(coordService.getDocentesPrograma).mock.lastCall![0]).toEqual(expect.objectContaining({ busqueda: 'ros', pagina: 1 }));
    });

    it('acceso rápido del panel: ?busqueda=<documento> abre la lista ya filtrada por ese docente', async () => {
        vi.useFakeTimers();
        TestBed.configureTestingModule({
            providers: [{ provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ busqueda: ' 1017000001 ' }) } } }],
        });
        crear();
        await vi.advanceTimersByTimeAsync(300);

        expect(component.busqueda()).toBe('1017000001');
        expect(vi.mocked(coordService.getDocentesPrograma).mock.lastCall![0]).toEqual(expect.objectContaining({ busqueda: '1017000001', pagina: 1 }));
    });

    it('sin ?busqueda la lista de docentes abre sin filtro', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);

        expect(component.busqueda()).toBe('');
        expect(vi.mocked(coordService.getDocentesPrograma).mock.lastCall![0].busqueda).toBeUndefined();
    });

    it('el filtro de estado se envía como estaActivo y reinicia la página', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.onPageChange(3);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);
        coordService.getDocentesPrograma.mockClear();

        component.onEstadoChange('INACTIVO');
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        const filtro = vi.mocked(coordService.getDocentesPrograma).mock.lastCall![0];
        expect(filtro.estaActivo).toBe(false);
        expect(filtro.pagina).toBe(1);
    });

    it('el cambio de página consulta la página pedida', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        coordService.getDocentesPrograma.mockClear();

        component.onPageChange(2);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(vi.mocked(coordService.getDocentesPrograma).mock.lastCall![0].pagina).toBe(2);
    });

    it('un error del directorio muestra el mensaje del backend y deja de cargar', async () => {
        vi.useFakeTimers();
        coordService.getDocentesPrograma.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 403, error: { message: 'Sin permiso' } })));
        crear();
        await vi.advanceTimersByTimeAsync(300);

        expect(toast.error).toHaveBeenCalled();
        expect(component.isLoading()).toBe(false);
    });

    it('el directorio vacío muestra el estado vacío', async () => {
        vi.useFakeTimers();
        coordService.getDocentesPrograma.mockImplementation(() => {
            docentesSignal.set([]);
            totalSignal.set(0);
            return of({ exitoso: true, datos: [], total: 0 });
        });
        crear();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        expect(fixture.nativeElement.textContent).toContain('No se encontraron docentes');
    });

    it('HU093: el botón de estado está habilitado y solo pide confirmación; no llama al servicio todavía', async () => {
        crear();
        await esperarListaYRenderizarDialogo();
        fixture.detectChanges();

        const boton = fixture.debugElement.query(By.css('[data-testid="toggle-estado"]'));
        expect(boton).toBeTruthy();
        expect((boton.nativeElement as HTMLButtonElement).disabled).toBe(false);

        (boton.nativeElement as HTMLButtonElement).click();
        await esperarListaYRenderizarDialogo();

        expect(component.docentePendienteEstado()).not.toBeNull();
        expect(coordService.cambiarEstadoDocente).not.toHaveBeenCalled();
        expect(fixture.nativeElement.querySelector('[data-testid="confirmar-estado"]')).toBeTruthy();
    });

    it('HU093: confirmar inactivación llama al servicio con el nuevo estado y recarga desde el servidor', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        const activo = fila('doc-1', 'Roberto', true);
        component.solicitarCambioEstado(activo);
        coordService.getDocentesPrograma.mockClear();

        component.confirmarCambioEstado();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(coordService.cambiarEstadoDocente).toHaveBeenCalledWith('doc-1', false);
        expect(toast.success).toHaveBeenCalledWith('Estado del docente actualizado.');
        expect(component.docentePendienteEstado()).toBeNull();
        expect(coordService.getDocentesPrograma).toHaveBeenCalledTimes(1);
    });

    it('HU093: confirmar sobre un docente inactivo lo reactiva (estaActivo=true)', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.solicitarCambioEstado(fila('doc-2', 'Luisa', false));

        component.confirmarCambioEstado();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(coordService.cambiarEstadoDocente).toHaveBeenCalledWith('doc-2', true);
    });

    it('HU093: cancelar la confirmación no llama al servicio', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.solicitarCambioEstado(fila('doc-1', 'Roberto'));

        component.cancelarCambioEstado();

        expect(component.docentePendienteEstado()).toBeNull();
        expect(coordService.cambiarEstadoDocente).not.toHaveBeenCalled();
    });

    it('HU093: confirmar sin docente pendiente no hace nada', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);

        component.confirmarCambioEstado();

        expect(coordService.cambiarEstadoDocente).not.toHaveBeenCalled();
    });

    it('HU093: un error del backend se muestra y la lista no se modifica localmente', async () => {
        vi.useFakeTimers();
        coordService.cambiarEstadoDocente.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 404,
            error: {
                timestamp: '2026-10-22T10:00:00Z', status: 404, error: 'Not Found', code: 'ERR_DOCENTE_NO_VINCULADO_PROGRAMA',
                message: 'El docente no está vinculado a este programa.', path: '/api/v1/coordinador/docentes/doc-1/estado', correlationId: null,
            },
        })));
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.solicitarCambioEstado(fila('doc-1', 'Roberto'));
        coordService.getDocentesPrograma.mockClear();

        component.confirmarCambioEstado();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(toast.error).toHaveBeenCalledWith('El docente no está vinculado a este programa.');
        expect(component.docentePendienteEstado()).toBeNull();
        expect(coordService.getDocentesPrograma).not.toHaveBeenCalled();
    });

    it('abre y cierra el formulario de vinculación', async () => {
        crear();
        await esperarListaYRenderizarDialogo();

        component.abrirFormulario();
        await esperarListaYRenderizarDialogo();
        expect(fixture.nativeElement.querySelector('app-coordinator-docente-form-modal')).toBeTruthy();

        component.cerrarFormulario();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('app-coordinator-docente-form-modal')).toBeNull();
    });

    it('T-FE-04: buscarCandidatos exige 3 caracteres y consulta al backend', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);

        component.buscarCandidatos('ab');
        expect(coordService.getCandidatosDocente).not.toHaveBeenCalled();
        expect(component.candidatos()).toEqual([]);

        component.buscarCandidatos('ros');
        expect(coordService.getCandidatosDocente).toHaveBeenCalledWith('ros');
        expect(component.candidatos()).toHaveLength(1);
    });

    it('buscarCandidatos con error muestra el mensaje y limpia la lista', async () => {
        vi.useFakeTimers();
        coordService.getCandidatosDocente.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 400, error: { message: 'corto' } })));
        crear();
        await vi.advanceTimersByTimeAsync(300);

        component.buscarCandidatos('ros');

        expect(toast.error).toHaveBeenCalled();
        expect(component.candidatos()).toEqual([]);
    });

    it('guardarNuevo vincula, recarga desde el servidor y NO inserta localmente', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.abrirFormulario();
        coordService.getDocentesPrograma.mockClear();
        const payload = {
            idTipoIdentificacion: 'tipo-1', numeroIdentificacion: '1017555444', primerNombre: 'Jorge', primerApellido: 'Henao',
            correo: 'jorge@uco.edu.co',
        };

        component.guardarNuevo(payload);
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(coordService.vincularDocente).toHaveBeenCalledWith(payload);
        expect(toast.success).toHaveBeenCalled();
        expect(component.formularioAbierto()).toBe(false);
        expect(coordService.getDocentesPrograma).toHaveBeenCalledTimes(1); // recarga del servidor
    });

    it('tras vincular un docente nuevo muestra el estado de acceso real de su cuenta y no declara éxito de acceso', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        expect(fixture.nativeElement.querySelector('[data-testid="account-access-status"]')).toBeNull();

        component.guardarNuevo({
            idTipoIdentificacion: 'tipo-1', numeroIdentificacion: '1017555444', primerNombre: 'Jorge', primerApellido: 'Henao',
            correo: 'jorge@uco.edu.co',
        });
        fixture.detectChanges();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(accountAccess.consult).toHaveBeenCalledTimes(1);

        expect(accountAccess.consult).toHaveBeenCalledWith('jorge@uco.edu.co');
        const panel = fixture.nativeElement.querySelector('[data-testid="account-access-status"]') as HTMLElement;
        expect(panel.textContent).toContain('PENDIENTE DE SINCRONIZACIÓN');
        expect(panel.textContent).not.toContain('ACTIVA');
    });

    it('vincular un docente existente no consulta el acceso de ninguna cuenta (no se crea cuenta)', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);

        component.guardarExistente({ idDocente: 'doc-9' });
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(accountAccess.consult).not.toHaveBeenCalled();
    });

    it('T-FE-04: guardarExistente envía solo idDocente (sin tipo de vinculación)', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);

        component.guardarExistente({ idDocente: 'doc-9' });

        expect(coordService.vincularDocente).toHaveBeenCalledWith({ idDocente: 'doc-9' });
        await vi.advanceTimersByTimeAsync(300); // vaciar el debounce de la recarga posterior al vinculo
    });

    it('T-FE-06: el 409 se muestra tal cual lo devuelve el backend y el formulario sigue abierto', async () => {
        vi.useFakeTimers();
        coordService.vincularDocente.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 409,
            error: {
                timestamp: '2026-10-22T10:00:00Z', status: 409, error: 'Conflict', code: 'ERR_DOCENTE_YA_VINCULADO_PROGRAMA',
                message: 'El docente ya está vinculado a este programa.', path: '/api/v1/coordinador/docentes', correlationId: null,
            },
        })));
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.abrirFormulario();

        component.guardarExistente({ idDocente: 'doc-1' });

        expect(toast.error).toHaveBeenCalledWith('El docente ya está vinculado a este programa.');
        expect(component.formularioAbierto()).toBe(true);
    });

    it('HU092: abrirEdicion/cerrarEdicion controlan el modal de edición', async () => {
        crear();
        await esperarListaYRenderizarDialogo();
        const docente = fila('doc-1', 'Roberto');

        component.abrirEdicion(docente);
        await esperarListaYRenderizarDialogo();
        expect(component.docenteEnEdicion()).toBe(docente);
        expect(fixture.nativeElement.querySelector('app-coordinator-docente-edit-modal')).toBeTruthy();

        component.cerrarEdicion();
        fixture.detectChanges();
        expect(component.docenteEnEdicion()).toBeNull();
        expect(fixture.nativeElement.querySelector('app-coordinator-docente-edit-modal')).toBeNull();
    });

    it('HU092: guardarEdicion actualiza, avisa, cierra y recarga desde el servidor (sin actualización optimista)', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.abrirEdicion(fila('doc-1', 'Roberto'));
        coordService.getDocentesPrograma.mockClear();

        component.guardarEdicion({ primerNombre: 'Nuevo' });
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);

        expect(coordService.actualizarDocente).toHaveBeenCalledWith('doc-1', { primerNombre: 'Nuevo' });
        expect(toast.success).toHaveBeenCalledWith('Docente actualizado.');
        expect(component.docenteEnEdicion()).toBeNull();
        expect(coordService.getDocentesPrograma).toHaveBeenCalledTimes(1);
    });

    it('HU092: un error al actualizar muestra el mensaje y mantiene el modal abierto', async () => {
        vi.useFakeTimers();
        coordService.actualizarDocente.mockReturnValue(throwError(() => new HttpErrorResponse({
            status: 404,
            error: {
                timestamp: '2026-10-22T10:00:00Z', status: 404, error: 'Not Found', code: 'ERR_DOCENTE_NO_VINCULADO_PROGRAMA',
                message: 'El docente no está vinculado a este programa.', path: '/api/v1/coordinador/docentes/doc-1', correlationId: null,
            },
        })));
        crear();
        await vi.advanceTimersByTimeAsync(300);
        component.abrirEdicion(fila('doc-1', 'Roberto'));

        component.guardarEdicion({ primerNombre: 'Nuevo' });

        expect(toast.error).toHaveBeenCalledWith('El docente no está vinculado a este programa.');
        expect(component.docenteEnEdicion()).not.toBeNull();
    });

    it('HU092: guardarEdicion sin docente seleccionado no llama al servicio', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);

        component.guardarEdicion({ primerNombre: 'Nuevo' });

        expect(coordService.actualizarDocente).not.toHaveBeenCalled();
    });

    it('HU094: la ficha se consulta al servidor solo al abrirla y cerrarFichaDocente la oculta', async () => {
        crear();
        await esperarListaYRenderizarDialogo();
        expect(coordService.getFichaDocente).not.toHaveBeenCalled();
        const docente = fila('doc-1', 'Roberto');

        component.verFichaDocente(docente);
        await esperarListaYRenderizarDialogo();
        expect(component.docenteSeleccionado()).toBe(docente);
        expect(coordService.getFichaDocente).toHaveBeenCalledWith('doc-1', { pagina: 1, tamano: 15 });
        expect(fixture.nativeElement.querySelector('app-coordinator-docente-ficha-modal')).not.toBeNull();

        component.cerrarFichaDocente();
        fixture.detectChanges();
        expect(component.docenteSeleccionado()).toBeNull();
        expect(fixture.nativeElement.querySelector('app-coordinator-docente-ficha-modal')).toBeNull();
    });

    it('HU095: muestra el consolidado del programa (total, activos e inactivos) sin tipos de vinculación', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        expect(coordService.getResumenDocentes).toHaveBeenCalledTimes(1);
        expect(component.resumen()?.totalDocentes).toBe(3);
        const texto = fixture.nativeElement.querySelector('[data-testid="resumen-docentes"]').textContent;
        expect(texto).toContain('3');
        expect(texto).toContain('2');
        expect(texto).toContain('1');
        // MEJORAS-SERGIO-2026-11-18: se retiró el tipo de vinculación (chips, filtro y columna)
        expect(fixture.nativeElement.querySelector('[data-testid="chip-tipo-vinculacion"]')).toBeNull();
        expect(fixture.nativeElement.querySelector('select[name="tipoVinculacionDocentes"]')).toBeNull();
        expect(fixture.nativeElement.textContent).not.toContain('tipo de vinculación');
    });

    it('MEJORAS-SERGIO 12: el directorio es una tabla con una fila por docente y sus acciones', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        const tabla = fixture.nativeElement.querySelector('[data-testid="tabla-docentes"]') as HTMLTableElement;
        expect(tabla).not.toBeNull();
        const filas = tabla.querySelectorAll('tbody tr');
        expect(filas.length).toBe(component.docentes().length);
        const primera = filas[0] as HTMLElement;
        expect(primera.querySelector('[data-testid="ver-ficha-docente"]')).not.toBeNull();
        expect(primera.querySelector('[data-testid="editar-docente"]')).not.toBeNull();
        expect(primera.querySelector('[data-testid="toggle-estado"]')).not.toBeNull();
        expect(fixture.nativeElement.querySelector('app-card')).toBeNull();

        (primera.querySelector('[data-testid="ver-ficha-docente"]') as HTMLButtonElement).click();
        expect(component.docenteSeleccionado()).not.toBeNull();
        await vi.advanceTimersByTimeAsync(300);
    });

    it('MEJORAS-SERGIO 12: los botones repetidos de cada fila nombran al docente en su aria-label', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        fixture.detectChanges();

        const filas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="tabla-docentes"] tbody tr'));
        expect(filas.length).toBeGreaterThan(0);
        component.docentes().forEach((docente, i) => {
            const fila = filas[i] as HTMLElement;
            const etiqueta = (id: string) => fila.querySelector(`[data-testid="${id}"]`)?.getAttribute('aria-label');
            expect(etiqueta('ver-ficha-docente')).toBe(`Ver ficha de ${docente.nombreCompleto}`);
            expect(etiqueta('editar-docente')).toBe(`Editar datos de ${docente.nombreCompleto}`);
            expect(etiqueta('toggle-estado')).toBe(`${docente.estaActivo ? 'Desactivar' : 'Reactivar'} a ${docente.nombreCompleto}`);
        });
        await vi.advanceTimersByTimeAsync(300);
    });

    it('HU095: el consolidado se relee tras un cambio de estado y un error lo deja sin mostrar', async () => {
        vi.useFakeTimers();
        crear();
        await vi.advanceTimersByTimeAsync(300);
        expect(coordService.getResumenDocentes).toHaveBeenCalledTimes(1);

        component.solicitarCambioEstado(fila('doc-1', 'Roberto'));
        component.confirmarCambioEstado();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);
        expect(coordService.getResumenDocentes).toHaveBeenCalledTimes(2);

        coordService.getResumenDocentes.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
        component.solicitarCambioEstado(fila('doc-1', 'Roberto'));
        component.confirmarCambioEstado();
        fixture.detectChanges();
        await vi.advanceTimersByTimeAsync(300);
        expect(coordService.getResumenDocentes).toHaveBeenCalledTimes(3);
        expect(component.resumen()?.totalDocentes).toBe(3);
    });

    it('DEC-074: no ofrece carga masiva por CSV; el docente se vincula uno por uno', () => {
        crear();
        expect(fixture.nativeElement.textContent).not.toContain('Carga masiva');
        expect(fixture.nativeElement.querySelector('app-carga-masiva-usuarios')).toBeNull();
    });
});
