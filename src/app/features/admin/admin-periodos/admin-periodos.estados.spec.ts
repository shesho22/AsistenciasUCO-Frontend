import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminPeriodosComponent } from './admin-periodos.component';
import { environment } from '../../../../environments/environment';
import { PeriodoAcademicoItem } from '../../../core/models/role-management.model';
import { AcademicPeriodsTabComponent } from '../../coordinator/coordinator-study-plans/components/academic-periods-tab.component';
import { ConfirmDialogComponent } from '../../../shared/components/confirm-dialog/confirm-dialog.component';
import { ToastService } from '../../../shared/components/toast/toast.component';

const api = environment.apiUrl;
const esTabla = (r: HttpRequest<unknown>) => r.url === `${api}/coordinador/periodos-academicos/paginados` && !r.params.has('estado');
const paginaDe = (elementos: unknown[], total = elementos.length) => ({
  exitoso: true,
  elementos,
  numeroPagina: 1,
  tamanoPagina: 15,
  totalElementos: total,
  totalPaginas: 1,
});

describe('AdminPeriodosComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<AdminPeriodosComponent>;
  let component: AdminPeriodosComponent;
  let http: HttpTestingController;
  let toast: MockedObject<ToastService>;

  const periodo: PeriodoAcademicoItem = {
    id: 'per-1',
    codigo: '2026-2',
    nombre: 'Período 2026-2',
    fechaInicio: '2026-08-01',
    fechaFin: '2026-12-15',
    estado: 'ACTIVO',
    esActual: true,
  };

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [AdminPeriodosComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toast }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminPeriodosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  afterEach(() => {
    http.match(() => true);
  });

  const iniciar = () => {
    http.match(`${api}/coordinador/planes-estudio`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
    http.expectOne(esTabla).flush(paginaDe([periodo], 30));
    fixture.detectChanges();
  };
  const tab = () => fixture.debugElement.query(By.directive(AcademicPeriodsTabComponent));

  it('si la carga falla avisa con el error del servidor', () => {
    http.match(`${api}/coordinador/planes-estudio`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
    http.expectOne(esTabla).flush({ message: 'Falla de carga' }, { status: 500, statusText: 'Error' });
    expect(toast.error).toHaveBeenCalled();
  });

  it('la tabla de períodos cambia de página y de tamaño consultando al servidor', () => {
    iniciar();
    tab().triggerEventHandler('paginaChange', 2);
    let req = http.expectOne(esTabla);
    expect(req.request.params.get('pagina')).toBe('2');
    req.flush(paginaDe([periodo], 30));
    tab().triggerEventHandler('tamanoPaginaChange', 30);
    req = http.expectOne(esTabla);
    expect(req.request.params.get('tamano')).toBe('30');
    expect(req.request.params.get('pagina')).toBe('1');
    req.flush(paginaDe([periodo], 30));
  });

  it('guardar desde la tabla crea el período y registra los días de receso, mostrando los que fallan', () => {
    iniciar();
    const datos = { nombre: '2027-1', fechaInicio: '2027-02-01', fechaFin: '2027-06-30' };
    tab().triggerEventHandler('savePeriodo', {
      modo: 'CREAR',
      datos,
      recesos: [
        { fecha: '2027-03-01', descripcion: 'Receso A' },
        { fecha: '2027-03-02', descripcion: 'Receso B' },
      ],
    });
    http.expectOne(`${api}/admin/periodos-academicos`).flush({ exitoso: true, datos: { id: 'per-9' } });
    http.expectOne(esTabla).flush(paginaDe([periodo]));
    http
      .expectOne(`${api}/admin/periodos-academicos/per-9/recesos`)
      .flush({ exitoso: true, mensajeUsuario: 'Receso A registrado' });
    http
      .expectOne(`${api}/admin/periodos-academicos/per-9/recesos`)
      .flush({ message: 'Fecha fuera del período' }, { status: 400, statusText: 'Bad Request' });
    fixture.detectChanges();

    expect(toast.warning).toHaveBeenCalled();
    const filas = fixture.debugElement.queryAll(By.css('[data-testid="resultado-receso-fila"]'));
    expect(filas).toHaveLength(2);
    expect(filas[0].nativeElement.textContent).toContain('Receso A registrado');
    expect(filas[1].nativeElement.textContent).toContain('Fecha fuera del período');

    fixture.debugElement.query(By.css('[data-testid="cerrar-resultado-recesos"]')).nativeElement.click();
    fixture.detectChanges();
    expect(component.resultadosRecesos()).toEqual([]);
  });

  it('si todos los recesos se registran avisa el éxito sin tabla de resultados', () => {
    iniciar();
    tab().triggerEventHandler('savePeriodo', {
      modo: 'CREAR',
      datos: { nombre: '2027-1', fechaInicio: '2027-02-01', fechaFin: '2027-06-30' },
      recesos: [{ fecha: '2027-03-01', descripcion: 'Receso A' }],
    });
    http.expectOne(`${api}/admin/periodos-academicos`).flush({ exitoso: true, datos: { id: 'per-9' } });
    http.expectOne(esTabla).flush(paginaDe([periodo]));
    http.expectOne(`${api}/admin/periodos-academicos/per-9/recesos`).flush({ exitoso: true });
    expect(toast.success).toHaveBeenCalled();
    expect(component.resultadosRecesos()).toEqual([]);
  });

  it('eliminar desde la tabla abre la confirmación; confirmar elimina y cancelar cierra', () => {
    iniciar();
    tab().triggerEventHandler('deletePeriodo', periodo);
    fixture.detectChanges();
    expect(component.periodoPorEliminar()).toEqual(periodo);
    const dialogo = fixture.debugElement.query(By.directive(ConfirmDialogComponent));
    dialogo.triggerEventHandler('cancelled', undefined);
    expect(component.periodoPorEliminar()).toBeNull();

    tab().triggerEventHandler('deletePeriodo', periodo);
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(ConfirmDialogComponent)).triggerEventHandler('confirmed', undefined);
    http.expectOne(`${api}/admin/periodos-academicos/per-1`).flush({ exitoso: true, mensajeUsuario: 'Eliminado' });
    http.expectOne(esTabla).flush(paginaDe([]));
    expect(toast.success).toHaveBeenCalledWith('Eliminado');

    tab().triggerEventHandler('deletePeriodo', periodo);
    fixture.debugElement.query(By.directive(ConfirmDialogComponent)).triggerEventHandler('confirmed', undefined);
    http
      .expectOne(`${api}/admin/periodos-academicos/per-1`)
      .flush({ message: 'Tiene grupos' }, { status: 409, statusText: 'Conflict' });
    expect(toast.error).toHaveBeenCalled();
  });
});
