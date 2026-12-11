import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminAuditoriaComponent } from './admin-auditoria.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';

describe('AdminAuditoriaComponent (filtros, metadatos y copiado desde el DOM)', () => {
  let fixture: ComponentFixture<AdminAuditoriaComponent>;
  let component: AdminAuditoriaComponent;
  let http: HttpTestingController;
  let toast: MockedObject<ToastService>;
  const url = `${environment.apiUrl}/admin/auditoria`;
  const el = () => fixture.nativeElement as HTMLElement;
  const consulta = () => http.expectOne((r) => r.url === url);

  const evento = (id: string, extra: Record<string, unknown> = {}) => ({
    id, ocurridoEn: '2026-11-04T14:05:00Z', idActor: 'U-1', tipoActor: 'USER', nombreActor: 'Carlos Pérez', accion: 'CREAR_SESION',
    tipoRecurso: 'SESION', idRecurso: 'S-1', resultado: 'SUCCESS', idTraza: 'C-1', idCorrelacion: 'COR-1', metodoHttp: 'POST',
    ruta: '/api/v1/sesiones', estadoHttp: 200, ipCliente: null, codigoError: null, metadatos: null, accionAsistencia: true, ...extra,
  });

  function escribir(selector: string, valor: string, evento = 'input'): void {
    const c = el().querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    c.value = valor;
    c.dispatchEvent(new Event(evento));
  }

  beforeEach(async () => {
    toast = { success: vi.fn(), error: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [AdminAuditoriaComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toast }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminAuditoriaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    consulta().flush({ exitoso: true, total: 1, datos: [evento('A1', { metadatos: '{"a":1}' })] });
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('los campos de fecha, acción, correlación y resultado actualizan el filtro y Consultar lo envía', () => {
    escribir('input[aria-label="Desde"]', '2026-11-01');
    escribir('input[aria-label="Hasta"]', '2026-11-05');
    escribir('input[aria-label="Acción"]', ' crear_sesion ');
    escribir('input[aria-label="ID de Correlación"]', ' COR-9 ');
    escribir('select[aria-label="Resultado"]', 'FAILURE', 'change');
    fixture.detectChanges();
    expect(component.desde()).toBe('2026-11-01');
    expect(component.hasta()).toBe('2026-11-05');

    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Consultar'))!.click();
    const req = consulta();
    expect(req.request.params.get('accion')).toBe('CREAR_SESION');
    expect(req.request.params.get('idCorrelacion')).toBe('COR-9');
    expect(req.request.params.get('resultado')).toBe('FAILURE');
    req.flush({ exitoso: true, total: 0, datos: [] });
    fixture.detectChanges();
    expect(el().textContent).toContain('No hay eventos de auditoría');
  });

  it('los filtros de ámbito son excluyentes entre sí', () => {
    const asistencia = el().querySelector('input[aria-label="Solo acciones de asistencia"]') as HTMLInputElement;
    const administracion = el().querySelector('input[aria-label="Solo acciones administrativas"]') as HTMLInputElement;
    asistencia.click();
    expect(component.soloAsistencia()).toBe(true);
    administracion.click();
    expect(component.soloAdministracion()).toBe(true);
    expect(component.soloAsistencia()).toBe(false);
    administracion.click();
    expect(component.soloAdministracion()).toBe(false);
    component.activarFiltroAsistencia();
    expect(component.soloAdministracion()).toBe(false);
    component.activarFiltroAdministracion();
    expect(component.soloAsistencia()).toBe(false);
  });

  it('Ver metadatos abre el visor con el JSON formateado y se cierra con Cerrar y con la X', () => {
    (el().querySelector('[data-testid="btn-ver-metadata"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(el().querySelector('pre')?.textContent).toContain('"a": 1');

    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cerrar')!.click();
    fixture.detectChanges();
    expect(el().querySelector('pre')).toBeNull();

    component.verMetadata('texto plano');
    fixture.detectChanges();
    expect(el().querySelector('pre')?.textContent).toContain('texto plano');
    (el().querySelector('[data-modal-cerrar]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(component.metadataVisualizada()).toBeNull();
  });

  it('el botón de copiar escribe la correlación en el portapapeles y avisa', async () => {
    const escribirPortapapeles = vi.fn().mockResolvedValue(undefined);
    Object.defineProperty(navigator, 'clipboard', { value: { writeText: escribirPortapapeles }, configurable: true });
    (el().querySelector('[data-testid="btn-copiar-correlacion"]') as HTMLButtonElement).click();
    await fixture.whenStable();
    expect(escribirPortapapeles).toHaveBeenCalledWith('COR-1');
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('la paginación y el reintento del pie consultan al servidor', () => {
    component.buscar();
    consulta().flush({ exitoso: true, total: 40, datos: [evento('A1')] });
    fixture.detectChanges();
    (el().querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    let req = consulta();
    expect(req.request.params.get('pagina')).toBe('2');
    req.flush({ exitoso: true, total: 40, datos: [evento('A2')] });
    fixture.detectChanges();

    const tamano = el().querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement;
    const otro = Array.from(tamano.options).find((o) => o.value !== tamano.value)!;
    tamano.value = otro.value;
    tamano.dispatchEvent(new Event('change'));
    req = consulta();
    expect(req.request.params.get('tamano')).toBe(otro.value);
    req.flush({ exitoso: false }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();

    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Reintentar'))!.click();
    consulta().flush({ exitoso: true, total: 1, datos: [evento('A3')] });
    fixture.detectChanges();
    expect(el().textContent).toContain('Carlos Pérez');
  });
});
