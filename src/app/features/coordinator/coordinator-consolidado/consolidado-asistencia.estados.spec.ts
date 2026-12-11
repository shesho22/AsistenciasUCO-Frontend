import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { ConsolidadoAsistenciaComponent } from './consolidado-asistencia.component';
import { ConsolidadoGrupoItem } from '../../../core/models/consultas-transversales.model';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';

describe('ConsolidadoAsistenciaComponent (filtros, paginación y errores)', () => {
  const api = environment.apiUrl;
  let http: HttpTestingController;
  let fixture: ComponentFixture<ConsolidadoAsistenciaComponent>;
  let toast: MockedObject<ToastService>;

  const grupo = (n: number): ConsolidadoGrupoItem => ({
    idGrupo: `G-${n}`, codigoGrupo: n, nombreGrupo: `Grupo ${n}`, idPeriodoAcademico: 'PER-1',
    nombrePeriodoAcademico: '2026-2', idPrograma: 'PRG-1', nombrePrograma: 'Sistemas', idAsignatura: `ASG-${n}`,
    nombreAsignatura: `Materia ${n}`, idDocente: 'DOC-1', nombreDocente: 'Ana', estudiantesActivos: 20,
    sesionesEjecutadas: 8, asistencias: 150, faltasSinJustaCausa: 10, excusas: 0, porcentajeAsistencia: 90,
    porcentajeInasistencia: 10, estudiantesRiesgo: 0, estudiantesPerdida: 0, horasDictadas: 16, porcentajeExcusa: 0,
    porcentajeSinRegistro: 0, codigoPermanencia: 'REGULAR',
  });
  const urlLista = `${api}/coordinador/consolidado-asistencia`;
  const select = (etiqueta: string) =>
    (fixture.nativeElement as HTMLElement).querySelector(`select[aria-label="${etiqueta}"]`) as HTMLSelectElement;

  function montar(erroresPeriodos = false): void {
    toast = { success: vi.fn(), error: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [ConsolidadoAsistenciaComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { data: {} } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(ConsolidadoAsistenciaComponent);
    fixture.detectChanges();
    const periodos = http.expectOne(`${api}/coordinador/periodos-academicos`);
    if (erroresPeriodos) periodos.flush({}, { status: 500, statusText: 'Error' });
    else periodos.flush({ exitoso: true, datos: [{ id: 'PER-1', codigo: '2026-2', nombre: '2026-2', fechaInicio: '2026-07-01', fechaFin: '2026-12-01', estado: 'ACTIVO' }] });
    http.expectOne((r) => r.url === `${api}/coordinador/consolidado-asistencia/opciones`).flush({
      exitoso: true,
      datos: { asignaturas: [{ id: 'ASG-1', nombre: 'Cálculo' }], docentes: [{ id: 'DOC-1', nombre: 'Ana' }] },
    });
  }

  afterEach(() => http.verify());

  it('si fallan los períodos la lista de cohortes queda vacía y la pantalla sigue operativa', () => {
    montar(true);
    http.expectOne((r) => r.url === urlLista).flush({ exitoso: true, datos: [grupo(1)], total: 1 });
    fixture.detectChanges();
    expect(fixture.componentInstance.periodos()).toEqual([]);
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('Materia 1');
  });

  it('elegir cohorte recarga opciones y lista, y limpia materia y docente', () => {
    montar();
    http.expectOne((r) => r.url === urlLista).flush({ exitoso: true, datos: [grupo(1)], total: 1 });
    fixture.detectChanges();
    fixture.componentInstance.idAsignatura.set('ASG-1');

    const combo = select('Cohorte (período académico)');
    combo.value = 'PER-1';
    combo.dispatchEvent(new Event('change'));
    fixture.detectChanges();

    expect(fixture.componentInstance.idPeriodo()).toBe('PER-1');
    expect(fixture.componentInstance.idAsignatura()).toBe('');
    const opciones = http.expectOne((r) => r.url === `${api}/coordinador/consolidado-asistencia/opciones`);
    expect(opciones.request.params.get('idPeriodoAcademico')).toBe('PER-1');
    opciones.flush({ exitoso: true, datos: { asignaturas: [], docentes: [] } });
    const lista = http.expectOne((r) => r.url === urlLista);
    expect(lista.request.params.get('idPeriodoAcademico')).toBe('PER-1');
    lista.flush({ exitoso: true, datos: [], total: 0 });
    fixture.detectChanges();
    expect((fixture.nativeElement as HTMLElement).textContent).toContain('No hay grupos con asistencia');
  });

  it('elegir materia y docente filtra la consulta con esos ids', () => {
    montar();
    http.expectOne((r) => r.url === urlLista).flush({ exitoso: true, datos: [grupo(1)], total: 1 });
    fixture.detectChanges();

    const materia = select('Materia');
    materia.value = 'ASG-1';
    materia.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const r1 = http.expectOne((r) => r.url === urlLista);
    expect(r1.request.params.get('idAsignatura')).toBe('ASG-1');
    r1.flush({ exitoso: true, datos: [grupo(1)], total: 1 });
    fixture.detectChanges();

    const docente = select('Docente');
    docente.value = 'DOC-1';
    docente.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    const r2 = http.expectOne((r) => r.url === urlLista);
    expect(r2.request.params.get('idDocente')).toBe('DOC-1');
    r2.flush({ exitoso: true, datos: [grupo(1)], total: 1 });
  });

  it('la paginación del pie cambia de página (cerrando la fila expandida) y de tamaño', () => {
    montar();
    http.expectOne((r) => r.url === urlLista).flush({ exitoso: true, datos: Array.from({ length: 15 }, (_, i) => grupo(i + 1)), total: 40 });
    fixture.detectChanges();
    fixture.componentInstance.expandido.set('G-1|PRG-1');

    ((fixture.nativeElement as HTMLElement).querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    expect(fixture.componentInstance.expandido()).toBeNull();
    const pag2 = http.expectOne((r) => r.url === urlLista);
    expect(pag2.request.params.get('pagina')).toBe('2');
    pag2.flush({ exitoso: true, datos: [grupo(16)], total: 40 });
    fixture.detectChanges();

    const tamano = (fixture.nativeElement as HTMLElement).querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement;
    const otro = Array.from(tamano.options).find((o) => o.value !== tamano.value)!;
    tamano.value = otro.value;
    tamano.dispatchEvent(new Event('change'));
    const r = http.expectOne((r) => r.url === urlLista);
    expect(r.request.params.get('tamano')).toBe(otro.value);
    r.flush({ exitoso: true, datos: [grupo(1)], total: 40 });
  });
});
