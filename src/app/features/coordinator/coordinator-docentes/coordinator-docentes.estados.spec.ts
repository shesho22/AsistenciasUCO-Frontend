import type { Mock } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { CoordinatorDocentesComponent } from './coordinator-docentes.component';
import { CoordinatorDocenteEditModalComponent } from './components/coordinator-docente-edit-modal.component';
import { CoordinatorDocenteFichaModalComponent } from './components/coordinator-docente-ficha-modal.component';
import { CoordinatorDocenteFormModalComponent } from './components/coordinator-docente-form-modal.component';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { CatalogService } from '../../../core/services/catalog.service';
import { CorreccionIdentidadService } from '../../../core/services/correccion-identidad.service';
import { AccountAccessService } from '../../../core/services/account-access.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { DocentePrograma } from '../../../core/models/docente-programa.model';

describe('CoordinatorDocentesComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<CoordinatorDocentesComponent>;
    let component: CoordinatorDocentesComponent;
    let docentes: ReturnType<typeof signal<DocentePrograma[]>>;
    let servicio: Record<string, Mock> & { docentes: typeof docentes; totalDocentes: ReturnType<typeof signal<number>> };
    let catalogo: { getTiposIdentificacion: Mock };
    let toast: { success: Mock; error: Mock; info: Mock; warning: Mock };
    const el = () => fixture.nativeElement as HTMLElement;

    const fila = (id: string, nombre: string, activo = true): DocentePrograma => ({
        idDocentePrograma: `dp-${id}`, idDocente: id, idUsuario: `u-${id}`, codigoTipoIdentificacion: 'CC', numeroIdentificacion: String(1017000000 + Number(id.replace(/\D/g, '')) || 0),
        primerNombre: nombre, segundoNombre: null, primerApellido: 'Prueba', segundoApellido: null, nombreCompleto: `${nombre} Prueba`,
        correo: `${nombre.toLowerCase()}@uco.edu.co`, fechaVinculacionUtc: '2026-10-22T10:00:00Z', totalGruposPrograma: 2, estaActivo: activo,
    });

    async function pasarTiempo(ms = 300): Promise<void> {
        await vi.advanceTimersByTimeAsync(ms);
        fixture.detectChanges();
    }

    async function resolverDefers(): Promise<void> {
        for (let i = 0; i < 3; i++) {
            const bloques = await fixture.getDeferBlocks();
            for (const b of bloques) {
                await b.render(DeferBlockState.Complete);
            }
            fixture.detectChanges();
        }
    }

    beforeEach(async () => {
        vi.useFakeTimers();
        docentes = signal<DocentePrograma[]>([]);
        servicio = {
            docentes,
            totalDocentes: signal(0),
            getDocentesPrograma: vi.fn().mockImplementation(() => {
                docentes.set([fila('doc-1', 'Roberto'), fila('doc-2', 'Luisa', false)]);
                servicio.totalDocentes.set(40);
                return of({ exitoso: true, datos: docentes(), total: 40 });
            }),
            getCandidatosDocente: vi.fn().mockReturnValue(of({ exitoso: true, total: 1, datos: [{ idDocente: 'doc-9', nombreCompleto: 'Maria R' }] })),
            vincularDocente: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Vinculado', datos: fila('doc-3', 'Nuevo') })),
            actualizarDocente: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Actualizado', datos: fila('doc-1', 'Roberto') })),
            cambiarEstadoDocente: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Estado cambiado', datos: fila('doc-1', 'Roberto', false) })),
            getFichaDocente: vi.fn().mockReturnValue(of({ exitoso: true, datos: { docente: fila('doc-1', 'Roberto'), resumen: { totalGrupos: 0, totalPeriodos: 0, gruposVigentes: 0, estudiantesActivosVigentes: 0 }, historial: [], totalHistorial: 0 } })),
            getResumenDocentes: vi.fn().mockReturnValue(of({ exitoso: true, datos: { totalDocentes: 3, totalActivos: 2, totalInactivos: 1 } })),
        } as never;
        catalogo = { getTiposIdentificacion: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }] })) };
        toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
        TestBed.configureTestingModule({
            imports: [CoordinatorDocentesComponent],
            providers: [
                { provide: CoordinatorManagementService, useValue: servicio },
                { provide: CatalogService, useValue: catalogo },
                { provide: CorreccionIdentidadService, useValue: { permiteCorregirDocumento: () => of(false) } },
                { provide: ToastService, useValue: toast },
                { provide: AccountAccessService, useValue: { consult: vi.fn().mockReturnValue(of({ exitoso: true, datos: { usuario: 'u', estado: 'OK', detalle: '', roles: [] } })), reconcile: vi.fn() } },
            ],
        });
        fixture = TestBed.createComponent(CoordinatorDocentesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await pasarTiempo();
    });

    afterEach(() => vi.useRealTimers());

    it('muestra el consolidado y las filas; el buscador, el estado y la paginación reconsultan al servidor', async () => {
        expect(el().querySelector('[data-testid="resumen-docentes"]')?.textContent).toContain('3');
        expect(el().querySelectorAll('tbody tr')).toHaveLength(2);

        const input = el().querySelector<HTMLInputElement>('input[aria-label="Buscar docente por nombre, documento o correo"]')!;
        input.value = 'Rob';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        await pasarTiempo();
        expect(servicio['getDocentesPrograma']).toHaveBeenLastCalledWith(expect.objectContaining({ busqueda: 'Rob', pagina: 1 }));

        const select = el().querySelector<HTMLSelectElement>('select[aria-label="Filtrar docentes por estado"]')!;
        select.value = 'INACTIVO';
        select.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        await pasarTiempo();
        expect(servicio['getDocentesPrograma']).toHaveBeenLastCalledWith(expect.objectContaining({ estaActivo: false }));

        const pag = fixture.debugElement.query(By.directive(PaginationComponent));
        pag.triggerEventHandler('pageChange', 2);
        fixture.detectChanges();
        await pasarTiempo();
        expect(servicio['getDocentesPrograma']).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
        fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageSizeChange', 20);
        fixture.detectChanges();
        await pasarTiempo();
        expect(servicio['getDocentesPrograma']).toHaveBeenLastCalledWith(expect.objectContaining({ tamano: 20, pagina: 1 }));
    });

    it('Ver ficha abre la ficha del docente y su cierre la retira', async () => {
        el().querySelector<HTMLButtonElement>('[data-testid="ver-ficha-docente"]')!.click();
        fixture.detectChanges();
        await resolverDefers();
        const ficha = fixture.debugElement.query(By.directive(CoordinatorDocenteFichaModalComponent));
        expect(ficha).toBeTruthy();
        ficha.triggerEventHandler('cerrar', undefined);
        expect(component.docenteSeleccionado()).toBeNull();
    });

    it('Desactivar pide confirmación: Cancelar y el cierre del modal descartan; Inactivar confirma y recarga', async () => {
        el().querySelector<HTMLButtonElement>('[data-testid="toggle-estado"]')!.click();
        fixture.detectChanges();
        await resolverDefers();
        expect(component.docentePendienteEstado()?.idDocente).toBe('doc-1');
        fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
        expect(component.docentePendienteEstado()).toBeNull();

        component.solicitarCambioEstado(fila('doc-1', 'Roberto'));
        fixture.detectChanges();
        await resolverDefers();
        const cancelar = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancelar')!;
        cancelar.click();
        expect(component.docentePendienteEstado()).toBeNull();

        component.solicitarCambioEstado(fila('doc-2', 'Luisa', false));
        fixture.detectChanges();
        await resolverDefers();
        expect(document.body.textContent).toContain('volverá a poder ser asignado');
        const confirmar = document.querySelector<HTMLButtonElement>('[data-testid="confirmar-estado"]')!;
        confirmar.click();
        fixture.detectChanges();
        expect(servicio['cambiarEstadoDocente']).toHaveBeenCalledWith('doc-2', true);
        expect(toast.success).toHaveBeenCalledWith('Estado cambiado');
    });

    it('Editar datos abre el modal; guardar actualiza y cerrar lo retira', async () => {
        el().querySelector<HTMLButtonElement>('[data-testid="editar-docente"]')!.click();
        fixture.detectChanges();
        await resolverDefers();
        const edit = fixture.debugElement.query(By.directive(CoordinatorDocenteEditModalComponent));
        edit.triggerEventHandler('guardar', { primerNombre: 'Nuevo' });
        expect(servicio['actualizarDocente']).toHaveBeenCalledWith('doc-1', { primerNombre: 'Nuevo' });
        expect(component.docenteEnEdicion()).toBeNull();

        component.abrirEdicion(fila('doc-1', 'Roberto'));
        fixture.detectChanges();
        await resolverDefers();
        fixture.debugElement.query(By.directive(CoordinatorDocenteEditModalComponent)).triggerEventHandler('cerrar', undefined);
        expect(component.docenteEnEdicion()).toBeNull();
    });

    it('Vincular docente abre el formulario: busca candidatos, vincula nuevo y existente, y se cierra', async () => {
        fixture.debugElement.query(By.directive(ButtonComponent)).triggerEventHandler('clicked', new MouseEvent('click'));
        fixture.detectChanges();
        await resolverDefers();
        let form = fixture.debugElement.query(By.directive(CoordinatorDocenteFormModalComponent));
        form.triggerEventHandler('buscarCandidatos', 'Mar');
        expect(servicio['getCandidatosDocente']).toHaveBeenCalledWith('Mar');
        expect(component.candidatos()).toHaveLength(1);
        form.triggerEventHandler('buscarCandidatos', 'M');
        expect(component.candidatos()).toHaveLength(0);

        form.triggerEventHandler('guardarNuevo', { correo: 'nuevo@uco.edu.co' });
        expect(servicio['vincularDocente']).toHaveBeenCalledWith({ correo: 'nuevo@uco.edu.co' });
        expect(component.ultimaCuentaRegistrada()).toBe('nuevo@uco.edu.co');
        expect(component.formularioAbierto()).toBe(false);

        component.abrirFormulario();
        fixture.detectChanges();
        await resolverDefers();
        form = fixture.debugElement.query(By.directive(CoordinatorDocenteFormModalComponent));
        form.triggerEventHandler('guardarExistente', { idDocente: 'doc-9' });
        expect(servicio['vincularDocente']).toHaveBeenLastCalledWith({ idDocente: 'doc-9' });

        component.abrirFormulario();
        fixture.detectChanges();
        await resolverDefers();
        fixture.debugElement.query(By.directive(CoordinatorDocenteFormModalComponent)).triggerEventHandler('cerrar', undefined);
        expect(component.formularioAbierto()).toBe(false);
    });

    it('los errores del servidor se avisan con un toast sin cambiar el estado de la pantalla', () => {
        servicio['getCandidatosDocente'].mockReturnValue(throwError(() => new Error('falla')));
        component.buscarCandidatos('abc');
        expect(component.candidatos()).toEqual([]);

        servicio['vincularDocente'].mockReturnValue(throwError(() => new Error('falla')));
        component.guardarNuevo({ correo: 'x@uco.edu.co' } as never);
        component.abrirEdicion(fila('doc-1', 'Roberto'));
        servicio['actualizarDocente'].mockReturnValue(throwError(() => new Error('falla')));
        component.guardarEdicion({});
        expect(component.docenteEnEdicion()).not.toBeNull();

        component.solicitarCambioEstado(fila('doc-1', 'Roberto'));
        servicio['cambiarEstadoDocente'].mockReturnValue(throwError(() => new Error('falla')));
        component.confirmarCambioEstado();
        expect(toast.error).toHaveBeenCalledTimes(4);
    });

    it('si falla el catálogo de tipos de identificación se avisa con un toast', () => {
        catalogo.getTiposIdentificacion.mockReturnValue(throwError(() => new Error('falla')));
        toast.error.mockClear();
        component.ngOnInit();
        expect(toast.error).toHaveBeenCalledTimes(1);
    });
});
