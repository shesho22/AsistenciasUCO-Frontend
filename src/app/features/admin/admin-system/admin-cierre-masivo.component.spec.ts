import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { CierrePeriodoReporte } from '../../../core/models/role-management.model';
import { AdminCierreMasivoComponent } from './admin-cierre-masivo.component';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';

const paginaDe = (elementos: CierrePeriodoReporte[], total = elementos.length, numeroPagina = 1, tamanoPagina = 10) => ({
    exitoso: true,
    elementos,
    numeroPagina,
    tamanoPagina,
    totalElementos: total,
    totalPaginas: Math.max(1, Math.ceil(total / tamanoPagina)),
});

describe('AdminCierreMasivoComponent (F-ADM-006, F-ADM-007, F-ADM-014)', () => {
    let fixture: ComponentFixture<AdminCierreMasivoComponent>;
    let component: AdminCierreMasivoComponent;
    let adminServiceSpy: MockedObject<AdminManagementService>;
    let coordServiceSpy: MockedObject<CoordinatorManagementService>;
    let toastServiceSpy: MockedObject<ToastService>;
    const el = () => fixture.nativeElement as HTMLElement;

    beforeEach(async () => {
        toastServiceSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        adminServiceSpy = {
            ejecutarCierreMasivo: vi.fn().mockName("AdminManagementService.ejecutarCierreMasivo"),
            getHistorialCierresPagina: vi.fn().mockName("AdminManagementService.getHistorialCierresPagina")
        } as unknown as MockedObject<AdminManagementService>;
        adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe([])));
        const periodosSignal = signal([
            {
                id: 'per-1',
                codigo: '2026-2',
                nombre: 'Segundo Semestre 2026',
                fechaInicio: '2026-08-01',
                fechaFin: '2026-12-15',
                estado: 'ACTIVO' as const,
                esVigente: true,
            },
        ]);
        coordServiceSpy = {
            cargarPeriodosAcademicosBase: vi.fn().mockName('cargarPeriodosAcademicosBase'),
            periodos: periodosSignal.asReadonly(),
            _periodosSignal: periodosSignal,
        } as unknown as MockedObject<CoordinatorManagementService>;

        await TestBed.configureTestingModule({
            imports: [AdminCierreMasivoComponent],
            providers: [
                provideRouter([]),
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: AdminManagementService, useValue: adminServiceSpy },
                { provide: CoordinatorManagementService, useValue: coordServiceSpy },
                { provide: ToastService, useValue: toastServiceSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(AdminCierreMasivoComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('A2 F-23: una sola fuente, cierreEjecutado de la base; el historial cargado no cambia el selector', () => {
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([
            { id: 'p-a', codigo: '2026-1', nombre: '2026-1', fechaInicio: '', fechaFin: '', estado: 'CERRADO', esActual: false, cierreEjecutado: true },
            { id: 'p-b', codigo: '2026-2', nombre: '2026-2', fechaInicio: '', fechaFin: '', estado: 'ACTIVO', esActual: true, cierreEjecutado: false },
            { id: 'p-c', codigo: '2025-2', nombre: '2025-2', fechaInicio: '', fechaFin: '', estado: 'CERRADO', esActual: false, cierreEjecutado: false },
        ]);
        adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe([
            { id: 'r1', periodoCodigo: '2026-2', fechaEjecucion: '2026-12-10T15:00:00Z', totalEstudiantesProcesados: 1, totalMateriasAfectadas: 1, totalAprobadosAsistencia: 1, totalReprobadosFallas: 0, estado: 'COMPLETADO', ejecutadoPor: 'admin' },
        ])));
        component.cargarHistorial();
        fixture.detectChanges();

        expect(component.periodosCerrables().map((p) => p.codigo)).toEqual(['2026-2', '2025-2']);
        const opciones = Array.from((el().querySelector('#cierre-periodo') as HTMLSelectElement).options).map((o) => o.value);
        expect(opciones).toEqual(['', 'p-b', 'p-c']);
    });

    it('A2 F-23: tras un cierre exitoso se vuelven a pedir los periodos para leer cierreEjecutado', () => {
        adminServiceSpy.ejecutarCierreMasivo.mockReturnValue(of({ exitoso: true, datos: undefined }));
        coordServiceSpy.cargarPeriodosAcademicosBase.mockClear();
        component.periodoSeleccionadoCierre = 'per-1';
        component.confirmarCierre();
        expect(coordServiceSpy.cargarPeriodosAcademicosBase).toHaveBeenCalledTimes(1);
    });

    it('carga los períodos al abrirse', () => {
        expect(coordServiceSpy.cargarPeriodosAcademicosBase).toHaveBeenCalled();
    });

    it('E2E P3 F-23: el selector no ofrece los períodos cuyo cierre masivo ya se ejecutó', () => {
        const base = { fechaInicio: '2026-02-01', fechaFin: '2026-06-30', estado: 'CERRADO' as const, esVigente: false };
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([
            { ...base, id: 'per-cerrado', codigo: '2025-2', nombre: 'Período 2025-2', cierreEjecutado: true },
            { ...base, id: 'per-pendiente', codigo: '2026-1', nombre: 'Período 2026-1', cierreEjecutado: false },
            { ...base, id: 'per-sin-dato', codigo: '2026-2', nombre: 'Período 2026-2' },
        ]);
        fixture.detectChanges();

        expect(component.periodosCerrables().map((p) => p.id)).toEqual(['per-pendiente', 'per-sin-dato']);
        const opciones = Array.from(el().querySelectorAll('#cierre-periodo option')).map((o) => (o.getAttribute('value') ?? ''));
        expect(opciones).toEqual(['', 'per-pendiente', 'per-sin-dato']);
    });

    it('E2E P3 F-23: si todos los períodos ya se cerraron avisa que no hay pendientes y no deja ejecutar', () => {
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([
            { id: 'p', codigo: '2025-2', nombre: 'Período 2025-2', fechaInicio: '2025-08-01', fechaFin: '2025-12-15', estado: 'CERRADO', cierreEjecutado: true },
        ]);
        fixture.detectChanges();

        expect(el().textContent).toContain('No hay períodos académicos pendientes de cierre.');
        expect(el().querySelector('#cierre-periodo')).toBeNull();
    });

    it('los rotulos no dicen "Simulador" porque el cierre es real e irreversible', () => {
        expect(el().textContent).not.toContain('Simulador');
        expect(el().textContent).toContain('irreversible');
    });

    it('ejecutar pide confirmacion en un alertdialog y no usa window.confirm', () => {
        const nativo = vi.spyOn(window, 'confirm').mockReturnValue(undefined as never);
        adminServiceSpy.ejecutarCierreMasivo.mockReturnValue(of({ exitoso: true, datos: undefined }));
        component.periodoSeleccionadoCierre = 'per-1';
        component.iniciarCierreSemestral();
        fixture.detectChanges();
        expect(el().querySelector('[role="alertdialog"]')).toBeTruthy();
        expect(adminServiceSpy.ejecutarCierreMasivo).not.toHaveBeenCalled();
        expect(nativo).not.toHaveBeenCalled();
        component.confirmarCierre();
        expect(adminServiceSpy.ejecutarCierreMasivo).toHaveBeenCalledWith('per-1');
        expect(component.cierrePendiente()).toBe(false);
    });

    it('FE-1: el diálogo de confirmación nombra el período y no muestra su identificador', () => {
        component.periodoSeleccionadoCierre = 'per-1';
        component.iniciarCierreSemestral();
        fixture.detectChanges();
        const texto = el().querySelector('[role="alertdialog"]')?.textContent ?? '';
        expect(texto).toContain(component.nombrePeriodoSeleccionado());
        expect(texto).not.toContain('per-1');
    });

    it('el nombre del período elegido no repite el nombre ni el código', () => {
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([
            { id: 'per-x', codigo: 'VAL-ADM A', nombre: 'Período VAL-ADM A', fechaInicio: '', fechaFin: '', estado: 'ACTIVO', esActual: true },
        ]);
        component.periodoSeleccionadoCierre = 'per-x';
        expect(component.nombrePeriodoSeleccionado()).toBe('Período VAL-ADM A');
    });

    it('la confirmación no repite la palabra "período" cuando el nombre ya la trae', () => {
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([
            { id: 'per-x', codigo: 'VAL-ADM A', nombre: 'Período VAL-ADM A', fechaInicio: '', fechaFin: '', estado: 'ACTIVO', esActual: true },
            { id: 'per-y', codigo: '2026-9', nombre: '2026-9', fechaInicio: '', fechaFin: '', estado: 'ACTIVO', esActual: false },
        ]);
        component.periodoSeleccionadoCierre = 'per-x';
        component.iniciarCierreSemestral();
        fixture.detectChanges();
        const texto = el().querySelector('[role="alertdialog"]')?.textContent ?? '';
        expect(texto).toContain('para el Período VAL-ADM A?');
        expect(texto).not.toMatch(/per[ií]odo per[ií]odo/i);
        component.periodoSeleccionadoCierre = 'per-y';
        expect(component.periodoEnConfirmacion()).toBe('período 2026-9');
    });

    it('H-70: aunque haya un período vigente, el cierre abre con la opción vacía y sin poder ejecutarse', () => {
        const periodosConVigente = [
            { id: '3f0c1d2e-0000-4000-8000-000000000001', codigo: '2026-1', nombre: 'P1', fechaInicio: '2026-01-01', fechaFin: '2026-06-01', estado: 'FINALIZADO' as const, esVigente: false },
            { id: '3f0c1d2e-0000-4000-8000-000000000002', codigo: '2026-2', nombre: 'P2', fechaInicio: '2026-08-01', fechaFin: '2026-12-01', estado: 'ACTIVO' as const, esVigente: true },
        ];
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set(periodosConVigente);
        fixture = TestBed.createComponent(AdminCierreMasivoComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(component.periodoSeleccionadoCierre).toBe('');
        const select = el().querySelector('#cierre-periodo') as HTMLSelectElement;
        expect(select.options[0].textContent).toContain('Seleccione un período');
        expect(select.options.length).toBe(3);
        const ejecutar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Ejecutar cierre definitivo')) as HTMLButtonElement;
        expect(ejecutar.disabled).toBe(true);

        component.iniciarCierreSemestral();
        fixture.detectChanges();
        expect(el().querySelector('[role="alertdialog"]')).toBeNull();
    });

    it('H-70: una selección que ya no está en la lista de períodos se vacía', () => {
        component.periodoSeleccionadoCierre = 'per-1';
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([
            { id: 'per-otro', codigo: '2026-3', nombre: 'P3', fechaInicio: '', fechaFin: '', estado: 'ACTIVO' as const },
        ]);
        fixture.detectChanges();
        expect(component.periodoSeleccionadoCierre).toBe('');
    });

    it('F-ADM-005: si la lista de períodos está vacía muestra mensaje claro y no deja ejecutar cierre', () => {
        (coordServiceSpy as unknown as {
            _periodosSignal: {
                set(v: unknown): void;
            };
        })._periodosSignal.set([]);
        fixture = TestBed.createComponent(AdminCierreMasivoComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();

        expect(el().textContent).toContain('No hay períodos académicos registrados');
        const boton = el().querySelector('button[type="button"][disabled]') as HTMLButtonElement;
        expect(boton).toBeTruthy();
    });

    it('el porcentaje no produce NaN con total 0 y el historial vacio lo explica con overflow horizontal', () => {
        expect(component.porcentaje(0, 0)).toBe('—');
        expect(component.porcentaje(1, 4)).toBe('25.0%');
        expect(el().textContent).not.toContain('NaN');
        expect(el().querySelector('table')?.parentElement?.className).toContain('tabla-scroll');
        expect(el().textContent).toContain('Aún no hay cierres masivos');
    });

    it('no repite accesos que ya existen en otras vistas (correo SMTP, pestañas internas)', () => {
        expect(el().querySelector('a[href*="configuracion/correo"]')).toBeNull();
        expect(el().querySelector('[role="tablist"]')).toBeNull();
    });

    describe('historial de cierres (GET /admin/cierre-masivo/historial/paginado)', () => {
        const reporte = (n: number): CierrePeriodoReporte => ({
            id: `rep-${n}`,
            periodoCodigo: `2026-${n}`,
            fechaEjecucion: '2026-11-01T10:00:00Z',
            totalEstudiantesProcesados: 100,
            totalMateriasAfectadas: 8,
            totalAprobadosAsistencia: 90,
            totalReprobadosFallas: 10,
            estado: 'COMPLETADO',
            ejecutadoPor: 'Admin',
        });

        it('pide al servidor la primera página del historial al abrirse', () => {
            expect(adminServiceSpy.getHistorialCierresPagina).toHaveBeenCalledTimes(1);
            expect(adminServiceSpy.getHistorialCierresPagina).toHaveBeenCalledWith(1, 10);
        });

        it('muestra las filas del historial con porcentajes y sin el estado vacio', () => {
            adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe([reporte(1), reporte(2)])));
            component.cargarHistorial();
            fixture.detectChanges();
            const filas = el().querySelectorAll('tbody tr');
            expect(filas.length).toBe(2);
            expect(filas[0].textContent).toContain('2026-1');
            expect(filas[0].textContent).toContain('90 (90.0%)');
            expect(el().textContent).not.toContain('Aún no hay cierres masivos');
            expect(el().querySelector('app-pagination')).toBeNull();
        });

        it('pagina el historial en el servidor', () => {
            adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe(Array.from({ length: 10 }, (_, i) => reporte(i + 1)), 12)));
            component.cargarHistorial();
            fixture.detectChanges();
            expect(el().querySelectorAll('tbody tr').length).toBe(10);
            expect(el().querySelector('app-pagination')).toBeTruthy();

            adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe([reporte(11), reporte(12)], 12, 2)));
            component.listado.irAPagina(2);
            fixture.detectChanges();
            expect(adminServiceSpy.getHistorialCierresPagina).toHaveBeenCalledWith(2, 10);
            expect(el().querySelectorAll('tbody tr').length).toBe(2);

            adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe(Array.from({ length: 12 }, (_, i) => reporte(i + 1)), 12, 1, 20)));
            component.listado.cambiarTamano(20);
            fixture.detectChanges();
            expect(adminServiceSpy.getHistorialCierresPagina).toHaveBeenCalledWith(1, 20);
            expect(component.listado.pagina()).toBe(1);
            expect(el().querySelectorAll('tbody tr').length).toBe(12);
            expect(el().querySelector('app-pagination')).toBeNull();
        });

        it('un error al consultar el historial se muestra como alerta de carga y permite reintentar', () => {
            adminServiceSpy.getHistorialCierresPagina.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
            component.cargarHistorial();
            fixture.detectChanges();
            expect(el().querySelector('[data-testid="error-carga"]')).toBeTruthy();
            adminServiceSpy.getHistorialCierresPagina.mockReturnValue(of(paginaDe([])));
            component.listado.reintentar();
            fixture.detectChanges();
            expect(el().querySelector('[data-testid="error-carga"]')).toBeNull();
        });

        it('recarga el historial desde la primera página tras un cierre exitoso', () => {
            adminServiceSpy.ejecutarCierreMasivo.mockReturnValue(of({ exitoso: true, datos: undefined, mensajeUsuario: 'Listo' }));
            component.listado.pagina.set(3);
            adminServiceSpy.getHistorialCierresPagina.mockClear();
            component.periodoSeleccionadoCierre = 'per-1';
            component.confirmarCierre();
            expect(adminServiceSpy.getHistorialCierresPagina).toHaveBeenCalledTimes(1);
            expect(adminServiceSpy.getHistorialCierresPagina).toHaveBeenCalledWith(1, 10);
            expect(toastServiceSpy.success).toHaveBeenCalledWith('Listo');
        });

        it('no recarga el historial si el cierre falla', () => {
            adminServiceSpy.ejecutarCierreMasivo.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 409 })));
            adminServiceSpy.getHistorialCierresPagina.mockClear();
            component.periodoSeleccionadoCierre = 'per-1';
            component.confirmarCierre();
            expect(adminServiceSpy.getHistorialCierresPagina).not.toHaveBeenCalled();
            expect(toastServiceSpy.error).toHaveBeenCalled();
        });
    });
});
