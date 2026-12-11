import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { Subject, of, throwError } from 'rxjs';
import { AdminAreasComponent } from './admin-areas.component';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { AreaConocimientoItem } from '../../../core/models/role-management.model';

const isw: AreaConocimientoItem = { id: 'a-1', codigo: 'ISW', nombre: 'Ingeniería de Software', activa: true };
const old: AreaConocimientoItem = { id: 'a-2', codigo: 'OLD', nombre: 'Área antigua', activa: false };

const pagina = (elementos: AreaConocimientoItem[], total = elementos.length, numeroPagina = 1, tamanoPagina = 15) => ({
    exitoso: true,
    elementos,
    numeroPagina,
    tamanoPagina,
    totalElementos: total,
    totalPaginas: Math.max(1, Math.ceil(total / tamanoPagina)),
});

describe('AdminAreasComponent - áreas de conocimiento (HU150, solo consulta, paginada en servidor)', () => {
    let fixture: ComponentFixture<AdminAreasComponent>;
    let service: MockedObject<AdminManagementService>;
    let toast: MockedObject<ToastService>;
    const host = () => fixture.nativeElement as HTMLElement;

    function crear(): void {
        TestBed.configureTestingModule({
            imports: [AdminAreasComponent],
            providers: [
                { provide: AdminManagementService, useValue: service },
                { provide: ToastService, useValue: toast },
            ],
        });
        fixture = TestBed.createComponent(AdminAreasComponent);
        fixture.detectChanges();
    }

    beforeEach(() => {
        service = {
            getAreasPagina: vi.fn().mockName("AdminManagementService.getAreasPagina")
        } as unknown as MockedObject<AdminManagementService>;
        service.getAreasPagina.mockReturnValue(of(pagina([isw, old])));
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error")
        } as unknown as MockedObject<ToastService>;
    });

    it('E2E F4: pide una página al servidor (15 por página) y no el catálogo completo', () => {
        crear();
        expect(service.getAreasPagina).toHaveBeenCalledTimes(1);
        expect(service.getAreasPagina).toHaveBeenCalledWith({ busqueda: null, pagina: 1, tamano: 15 });
        const filas = host().querySelectorAll('[data-testid="area-fila"]');
        expect(filas).toHaveLength(2);
        expect(host().textContent).toContain('ISW');
        expect(host().textContent).toContain('Ingeniería de Software');
        expect(host().textContent).toContain('Inactivo');
        expect(host().textContent).toContain('solo consulta');
        expect(host().querySelectorAll('form')).toHaveLength(0);
    });

    it('E2E F4: el buscador pide al servidor (con espera de 300 ms) y vuelve a la primera página', async () => {
        vi.useFakeTimers();
        crear();
        service.getAreasPagina.mockClear();
        const input = host().querySelector('[data-testid="areas-buscador"]') as HTMLInputElement;
        input.value = 'ingenieria';
        input.dispatchEvent(new Event('input'));
        await vi.advanceTimersByTimeAsync(299);
        expect(service.getAreasPagina).not.toHaveBeenCalled();
        await vi.advanceTimersByTimeAsync(1);
        expect(service.getAreasPagina).toHaveBeenCalledTimes(1);
        expect(service.getAreasPagina).toHaveBeenCalledWith({ busqueda: 'ingenieria', pagina: 1, tamano: 15 });
    });

    it('E2E F4: cambiar de página y de tamaño consulta al servidor', () => {
        service.getAreasPagina.mockReturnValue(of(pagina([isw], 40)));
        crear();
        service.getAreasPagina.mockClear();
        fixture.componentInstance.listado.irAPagina(2);
        expect(service.getAreasPagina).toHaveBeenCalledTimes(1);
        expect(service.getAreasPagina).toHaveBeenCalledWith({ busqueda: null, pagina: 2, tamano: 15 });
        service.getAreasPagina.mockClear();
        fixture.componentInstance.listado.cambiarTamano(30);
        expect(service.getAreasPagina).toHaveBeenCalledTimes(1);
        expect(service.getAreasPagina).toHaveBeenCalledWith({ busqueda: null, pagina: 1, tamano: 30 });
    });

    it('F-ADM-019: mientras llega la respuesta no afirma que no hay áreas', () => {
        const respuesta = new Subject<ReturnType<typeof pagina>>();
        service.getAreasPagina.mockReturnValue(respuesta);
        crear();
        expect(host().textContent).not.toContain('No hay áreas');
        respuesta.next(pagina([]));
        fixture.detectChanges();
        expect(host().textContent).toContain('No hay áreas de conocimiento registradas.');
    });

    it('un fallo muestra el error con Reintentar (no la lista vacía) y el aviso con el mensaje del backend', () => {
        service.getAreasPagina.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 503, error: { message: 'Servicio caído' } })));
        crear();
        expect(toast.error).toHaveBeenCalled();
        expect(host().textContent).not.toContain('No hay áreas');
        const reintentar = Array.from(host().querySelectorAll('button')).find((b) => /reintentar/i.test(b.textContent ?? ''));
        expect(reintentar).toBeTruthy();

        service.getAreasPagina.mockReturnValue(of(pagina([isw])));
        reintentar!.click();
        fixture.detectChanges();
        expect(host().querySelectorAll('[data-testid="area-fila"]')).toHaveLength(1);
    });
});
