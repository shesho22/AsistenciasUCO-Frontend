import type { MockedObject } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { CambioParametroDto, ParametroAdminDto } from '../../../core/models/role-management.model';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ErrorCargaComponent } from '../../../shared/components/error-carga/error-carga.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ParametrosRespaldoComponent } from './parametros-respaldo.component';

const param = (n: number): ParametroAdminDto => ({
    id: `p-${n}`, grupo: 'ASISTENCIA', clave: `clave.${n}`, valor: String(n * 10), tipoDato: 'INT', esEditable: true,
    etiqueta: `Etiqueta ${n}`, fechaModificacion: '2026-11-01T10:00:00Z',
});

const cambio = (n: number): CambioParametroDto => ({
    id: `c-${n}`, fechaCambioUtc: '2026-11-02T10:00:00Z', valorAnterior: '1', valorNuevo: '2', motivo: 'Ajuste', nombreEjecutor: 'Admin',
}) as CambioParametroDto;

const pagina = (elementos: unknown[], extra: Record<string, number> = {}): never => ({
    exitoso: true, elementos, datos: elementos, numeroPagina: 1, tamanoPagina: 10, totalElementos: elementos.length, totalPaginas: 1, ...extra,
}) as never;

describe('ParametrosRespaldoComponent: reintentos, paginación y cierres de modal', () => {
    let fixture: ComponentFixture<ParametrosRespaldoComponent>;
    let component: ParametrosRespaldoComponent;
    let admin: MockedObject<AdminManagementService>;

    beforeEach(async () => {
        admin = {
            cargarParametros: vi.fn().mockReturnValue(of<never>(pagina([param(1)], { totalElementos: 25, totalPaginas: 3 }))),
            actualizarParametro: vi.fn(),
            consultarCambiosParametro: vi.fn().mockReturnValue(of<never>(pagina([cambio(1)], { totalElementos: 25, totalPaginas: 3 }))),
        } as unknown as MockedObject<AdminManagementService>;
        await TestBed.configureTestingModule({
            imports: [ParametrosRespaldoComponent],
            providers: [
                { provide: AdminManagementService, useValue: admin },
                { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
            ],
        }).compileComponents();
        fixture = TestBed.createComponent(ParametrosRespaldoComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('la paginación de la lista pide la página y el tamaño elegidos', () => {
        const pag = fixture.debugElement.queryAll(By.directive(PaginationComponent))[0];
        admin.cargarParametros.mockClear();
        pag.triggerEventHandler('pageChange', 2);
        expect(admin.cargarParametros).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2, tamano: 10 }));
        pag.triggerEventHandler('pageSizeChange', 20);
        expect(admin.cargarParametros).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 1, tamano: 20 }));
    });

    it('si la carga de la lista falla muestra el error y Reintentar vuelve a pedirla', () => {
        admin.cargarParametros.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
        component.cargar();
        fixture.detectChanges();
        const err = fixture.debugElement.query(By.directive(ErrorCargaComponent));
        expect(err).toBeTruthy();

        admin.cargarParametros.mockReturnValue(of<never>(pagina([param(1)])));
        err.triggerEventHandler('reintentar', undefined);
        fixture.detectChanges();
        expect(component.errorCarga()).toBeNull();
        expect(fixture.debugElement.query(By.directive(ErrorCargaComponent))).toBeNull();
        expect(component.parametros()).toHaveLength(1);
    });

    it('Cancelar y el cierre del modal de edición lo cierran', () => {
        component.abrirEdicion(param(1));
        fixture.detectChanges();
        const cancelar = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancelar')!;
        cancelar.click();
        fixture.detectChanges();
        expect(component.edicion()).toBeNull();

        component.abrirEdicion(param(1));
        fixture.detectChanges();
        fixture.debugElement.queryAll(By.directive(ModalComponent))[0].triggerEventHandler('closed', undefined);
        expect(component.edicion()).toBeNull();
    });

    it('el historial pagina, reintenta ante un error y se cierra con el modal', () => {
        component.abrirHistorial(param(1));
        fixture.detectChanges();
        expect(component.cambios()).toHaveLength(1);

        const pags = fixture.debugElement.queryAll(By.directive(PaginationComponent));
        expect(pags).toHaveLength(2);
        admin.consultarCambiosParametro.mockClear();
        pags[1].triggerEventHandler('pageChange', 2);
        expect(admin.consultarCambiosParametro).toHaveBeenCalledWith('p-1', 2, 10);

        admin.consultarCambiosParametro.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
        component.cargarHistorial(1);
        fixture.detectChanges();
        const err = fixture.debugElement.queryAll(By.directive(ErrorCargaComponent))[0];
        expect(err).toBeTruthy();
        admin.consultarCambiosParametro.mockReturnValue(of<never>(pagina([cambio(1)])));
        err.triggerEventHandler('reintentar', undefined);
        fixture.detectChanges();
        expect(component.errorHistorial()).toBeNull();

        fixture.debugElement.queryAll(By.directive(ModalComponent))[1].triggerEventHandler('closed', undefined);
        expect(component.historialDe()).toBeNull();
    });
});
