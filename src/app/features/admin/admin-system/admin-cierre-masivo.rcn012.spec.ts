import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { HttpErrorResponse } from '@angular/common/http';
import { signal } from '@angular/core';
import { AdminCierreMasivoComponent } from './admin-cierre-masivo.component';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';

describe('AdminCierreMasivoComponent - Cierre Masivo RCN_012 (C-F-57)', () => {
  let fixture: ComponentFixture<AdminCierreMasivoComponent>;
  let component: AdminCierreMasivoComponent;
  let adminServiceSpy: jasmine.SpyObj<AdminManagementService>;
  let coordServiceSpy: jasmine.SpyObj<CoordinatorManagementService>;
  let toastSpy: jasmine.SpyObj<ToastService>;

  beforeEach(async () => {
    toastSpy = jasmine.createSpyObj<ToastService>('ToastService', ['success', 'error', 'info', 'warning']);

    adminServiceSpy = jasmine.createSpyObj<AdminManagementService>(
      'AdminManagementService',
      ['cargarParametros', 'ejecutarCierreMasivo', 'getHistorialCierresPagina'],
      {
        parametros: signal([]).asReadonly(),
      }
    );
    adminServiceSpy.cargarParametros.and.returnValue(
      of<never>({
        exitoso: true,
        datos: [],
        elementos: [],
        numeroPagina: 1,
        tamanoPagina: 10,
        totalElementos: 0,
        totalPaginas: 0,
      } as never)
    );

    adminServiceSpy.getHistorialCierresPagina.and.returnValue(
      of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 10, totalElementos: 0, totalPaginas: 0 })
    );

    coordServiceSpy = jasmine.createSpyObj<CoordinatorManagementService>(
      'CoordinatorManagementService',
      ['cargarPeriodosAcademicosBase'],
      {
        periodos: signal([
          {
            id: 'per-2026-2',
            codigo: '2026-2',
            nombre: '2026-2',
            fechaInicio: '2026-08-01',
            fechaFin: '2026-12-15',
            estado: 'ACTIVO' as const,
          },
        ]).asReadonly(),
      }
    );

    await TestBed.configureTestingModule({
      imports: [AdminCierreMasivoComponent],
      providers: [
        provideRouter([]),
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: AdminManagementService, useValue: adminServiceSpy },
        { provide: CoordinatorManagementService, useValue: coordServiceSpy },
        { provide: ToastService, useValue: toastSpy },
      ],
    }).compileComponents();

    fixture = TestBed.createComponent(AdminCierreMasivoComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  it('C-F-57: cuando el backend responde 409 con RCN_012 (revisiones pendientes), muestra mensaje y desactiva procesando', () => {
    const errorMsg = 'No es posible ejecutar el cierre masivo porque existen revisiones de cancelación pendientes para el período.';
    const httpError = new HttpErrorResponse({
      status: 409,
      statusText: 'Conflict',
      error: {
        idResultado: 0,
        exitoso: false,
        codigoError: 'RCN_012',
        mensajeUsuario: errorMsg,
        mensajeTecnico: 'Hay 3 revisiones pendientes',
      },
    });

    adminServiceSpy.ejecutarCierreMasivo.and.returnValue(throwError(() => httpError));

    component.periodoSeleccionadoCierre = '2026-2';
    component.confirmarCierre();

    expect(component.isProcesandoCierre()).toBeFalse();
    expect(toastSpy.error).toHaveBeenCalledWith(errorMsg);
  });
});
