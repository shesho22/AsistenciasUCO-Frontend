import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeanComparativaComponent } from './dean-comparativa.component';
import { environment } from '../../../../environments/environment';
import { ComparativaPrograma } from '../../../core/models/dean-indicators.model';

describe('DeanComparativaComponent', () => {
  let fixture: ComponentFixture<DeanComparativaComponent>;
  let http: HttpTestingController;
  const url = (r: { url: string }) => r.url === `${environment.apiUrl}/decano/comparativa-programas/paginada`;
  /** PAG-SERVIDOR lote 5: el servidor entrega la página pedida con el total. */
  const pagina = (elementos: ComparativaPrograma[], total = elementos.length) =>
    ({ exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / 15)) });
  const programa = (id: string, nombre: string, extra: Partial<ComparativaPrograma> = {}): ComparativaPrograma => ({
    idPrograma: id, nombrePrograma: nombre, estaActivoPrograma: true, totalEstudiantes: 5, estudiantesRiesgo: 1, estudiantesPerdida: 2,
    tasaRetencion: 60, sesionesEjecutadas: 33, faltasSinJustaCausa: 5, porcentajeAusentismo: 15.15, horasDictadas: 120, horasFalta: 18, ...extra,
  });
  const el = () => fixture.nativeElement as HTMLElement;

  beforeEach(() => {
    TestBed.configureTestingModule({ imports: [DeanComparativaComponent], providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DeanComparativaComponent);
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('muestra el estado de carga hasta que responde el backend', () => {
    expect(el().querySelector('[data-testid="comparativa-cargando"]')).not.toBeNull();
    http.expectOne(url).flush(pagina([]));
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="comparativa-cargando"]')).toBeNull();
  });

  it('ATA D2: con horasPeriodo la etiqueta dice "del período" y usa esa base; sin él conserva "dictadas"', () => {
    http.expectOne(url).flush(pagina([
      programa('p-1', 'Sistemas', { horasPeriodo: 480 }),
      programa('p-2', 'Industrial'),
    ]));
    fixture.detectChanges();
    const celdas = Array.from(el().querySelectorAll('[data-testid="comparativa-fila"] td.text-xs')).map((c) => (c.textContent ?? '').replace(/\s+/g, ' ').trim());
    expect(celdas[0]).toContain('sobre 480 h del período');
    expect(celdas[0]).not.toContain('dictadas');
    expect(celdas[1]).toContain('sobre 120 h dictadas');
  });

  it('muestra los programas lado a lado en la tabla y como tarjetas en pantallas angostas', () => {
    http.expectOne(url).flush(pagina([programa('p-1', 'Sistemas'), programa('p-2', 'Industrial', { estaActivoPrograma: false, porcentajeAusentismo: null })]));
    fixture.detectChanges();
    expect(el().querySelectorAll('[data-testid="comparativa-fila"]').length).toBe(2);
    expect(el().querySelectorAll('[data-testid="comparativa-tarjeta"]').length).toBe(2);
    expect(el().textContent).toContain('Sistemas');
    expect(el().textContent).toContain('15.15%');
    expect(el().textContent).toContain('Sin datos');
    expect(el().textContent).toContain('Inactivo');
    expect(el().querySelector('[data-testid="comparativa-tarjetas"]')?.className).toContain('md:hidden');
  });

  it('H-17 muestra los cancelados por inasistencia y «—» cuando el campo falta o es null', () => {
    http.expectOne(url).flush(pagina([
      programa('p-1', 'Sistemas', { estudiantesCanceladosInasistencia: 3 }),
      programa('p-2', 'Industrial', { estudiantesCanceladosInasistencia: 0 }),
      programa('p-3', 'Civil', { estudiantesCanceladosInasistencia: null }),
      programa('p-4', 'Química'),
    ]));
    fixture.detectChanges();
    const celdas = Array.from(el().querySelectorAll('[data-testid="comparativa-cancelados"]')).map((c) => (c.textContent ?? '').trim());
    expect(celdas).toEqual(['3', '0', '—', '—']);
    const tarjetas = Array.from(el().querySelectorAll('[data-testid="comparativa-cancelados-tarjeta"]')).map((c) => (c.textContent ?? '').trim());
    expect(tarjetas).toEqual(['3', '0', '—', '—']);
    expect(el().textContent).toContain('Cancelados por inasistencia');
  });

  it('muestra el estado vacío cuando no hay programas', () => {
    http.expectOne(url).flush(pagina([]));
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="comparativa-vacia"]')).not.toBeNull();
  });

  it('muestra el error con reintento y vuelve a consultar', () => {
    http.expectOne(url).flush({ message: 'Fallo' }, { status: 500, statusText: 'Server Error' });
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="error-carga"]')).not.toBeNull();
    fixture.componentInstance.cargar();
    http.expectOne(url).flush(pagina([programa('p-1', 'Sistemas')]));
    fixture.detectChanges();
    expect(el().querySelector('[data-testid="error-carga"]')).toBeNull();
  });

  it('PAG-SERVIDOR lote 5: pide 15 por página, cambia de página en el servidor y reinicia la página al cambiar el tamaño', () => {
    const primera = http.expectOne(url);
    expect(primera.request.params.get('pagina')).toBe('1');
    expect(primera.request.params.get('tamano')).toBe('15');
    primera.flush(pagina(Array.from({ length: 15 }, (_, i) => programa(`p-${i}`, `Programa ${i}`)), 20));
    fixture.detectChanges();
    expect(el().querySelectorAll('[data-testid="comparativa-fila"]').length).toBe(15);

    fixture.componentInstance.listado.irAPagina(2);
    const segunda = http.expectOne(url);
    expect(segunda.request.params.get('pagina')).toBe('2');
    segunda.flush({ ...pagina(Array.from({ length: 5 }, (_, i) => programa(`p-${15 + i}`, `Programa ${15 + i}`)), 20), numeroPagina: 2 });
    fixture.detectChanges();
    expect(el().querySelectorAll('[data-testid="comparativa-fila"]').length).toBe(5);

    fixture.componentInstance.listado.cambiarTamano(30);
    const todo = http.expectOne(url);
    expect(todo.request.params.get('pagina')).toBe('1');
    expect(todo.request.params.get('tamano')).toBe('30');
    todo.flush(pagina(Array.from({ length: 20 }, (_, i) => programa(`p-${i}`, `Programa ${i}`))));
    expect(fixture.componentInstance.listado.pagina()).toBe(1);
  });
});
