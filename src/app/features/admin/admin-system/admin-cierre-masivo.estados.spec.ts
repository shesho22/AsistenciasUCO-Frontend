import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { CierrePeriodoReporte } from '../../../core/models/role-management.model';
import { AdminCierreMasivoComponent } from './admin-cierre-masivo.component';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';

const reporte = (n: number): CierrePeriodoReporte => ({
  id: `r${n}`, periodoCodigo: `P-${n}`, fechaEjecucion: '2026-12-10T15:00:00Z', totalEstudiantesProcesados: 10,
  totalMateriasAfectadas: 2, totalAprobadosAsistencia: 8, totalReprobadosFallas: 2, estado: 'COMPLETADO', ejecutadoPor: 'admin',
});
const pagina = (elementos: CierrePeriodoReporte[], total: number, numeroPagina = 1, tamanoPagina = 10) => ({
  exitoso: true, elementos, numeroPagina, tamanoPagina, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / tamanoPagina)),
});

describe('AdminCierreMasivoComponent (interacción del template)', () => {
  let fixture: ComponentFixture<AdminCierreMasivoComponent>;
  let component: AdminCierreMasivoComponent;
  let admin: MockedObject<AdminManagementService>;
  let toast: MockedObject<ToastService>;
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(async () => {
    toast = { success: vi.fn(), error: vi.fn() } as unknown as MockedObject<ToastService>;
    admin = {
      ejecutarCierreMasivo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Cierre hecho' })),
      getHistorialCierresPagina: vi.fn().mockReturnValue(of(pagina(Array.from({ length: 10 }, (_, i) => reporte(i + 1)), 25))),
    } as unknown as MockedObject<AdminManagementService>;
    const periodos = signal([
      { id: 'per-1', codigo: '2026-2', nombre: 'Segundo Semestre 2026', fechaInicio: '2026-08-01', fechaFin: '2026-12-15', estado: 'ACTIVO' as const, esVigente: true },
    ]);
    await TestBed.configureTestingModule({
      imports: [AdminCierreMasivoComponent],
      providers: [
        provideRouter([]), provideHttpClient(withXhr()), provideHttpClientTesting(),
        { provide: AdminManagementService, useValue: admin },
        { provide: CoordinatorManagementService, useValue: { cargarPeriodosAcademicosBase: vi.fn(), periodos: periodos.asReadonly() } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminCierreMasivoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('elegir un período en el selector habilita el botón y al pulsarlo abre la confirmación; confirmar ejecuta el cierre', () => {
    const selector = el().querySelector('#cierre-periodo') as HTMLSelectElement;
    selector.value = selector.options[1].value;
    selector.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    expect(component.periodoSeleccionadoCierre).toBe('per-1');

    const ejecutar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Ejecutar cierre definitivo')) as HTMLButtonElement;
    expect(ejecutar.disabled).toBe(false);
    ejecutar.click();
    fixture.detectChanges();
    expect(component.cierrePendiente()).toBe(true);

    (el().querySelector('[data-accion="confirmar"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(admin.ejecutarCierreMasivo).toHaveBeenCalledWith('per-1');
    expect(toast.success).toHaveBeenCalledWith('Cierre hecho');
  });

  it('cancelar la confirmación cierra el diálogo sin ejecutar el cierre', () => {
    component.periodoSeleccionadoCierre = 'per-1';
    component.iniciarCierreSemestral();
    fixture.detectChanges();
    (el().querySelector('[data-accion="cancelar"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.cierrePendiente()).toBe(false);
    expect(admin.ejecutarCierreMasivo).not.toHaveBeenCalled();
  });

  it('la paginación del historial pide la página siguiente y cambia el tamaño al servidor', () => {
    (el().querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(admin.getHistorialCierresPagina).toHaveBeenCalledWith(2, 10);

    const tamano = el().querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement;
    const otro = Array.from(tamano.options).find((o) => o.value !== tamano.value)!;
    tamano.value = otro.value;
    tamano.dispatchEvent(new Event('change'));
    expect(admin.getHistorialCierresPagina).toHaveBeenCalledWith(1, Number(otro.value));
  });

  it('el botón Reintentar de la alerta de carga vuelve a consultar el historial', () => {
    admin.getHistorialCierresPagina.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500 })));
    component.cargarHistorial();
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="error-carga"]')).toBeTruthy();

    admin.getHistorialCierresPagina.mockReturnValue(of(pagina([reporte(1)], 1)));
    const reintentar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Reintentar')) as HTMLButtonElement;
    reintentar.click();
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="error-carga"]')).toBeNull();
    expect(el().textContent).toContain('P-1');
  });
});
