import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeferBlockState } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { CoordinatorIndicatorsComponent } from './coordinator-indicators.component';
import { CoordinatorFichaModalComponent } from './components/coordinator-ficha-modal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { environment } from '../../../../environments/environment';
import { AlertaTemprana, KpisCoordinador } from '../../../core/models/coordinator-indicators.model';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';

describe('CoordinatorIndicatorsComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<CoordinatorIndicatorsComponent>;
  let component: CoordinatorIndicatorsComponent;
  let http: HttpTestingController;
  const base = `${environment.apiUrl}/coordinador`;

  const kpis: KpisCoordinador = {
    idPrograma: 'p-1',
    nombrePrograma: 'Sistemas',
    idPeriodoAcademico: 'per-1',
    nombrePeriodoAcademico: '2026-2',
    totalEstudiantes: 5,
    estudiantesRegulares: 2,
    estudiantesRiesgo: 1,
    estudiantesPerdida: 2,
    tasaPermanencia: 60,
    sesionesProgramadas: 15,
    sesionesVencidas: 10,
    sesionesEjecutadas: 9,
    sesionesVencidasSinRegistro: 1,
    sesionesSinProcedenciaTemporal: 1,
    porcentajeCumplimiento: 90,
    porcentajeProgresoCalendario: 66.67,
    umbralAdvertencia: 15,
    umbralPerdida: 20,
    totalDocentes: 4,
    gruposActivos: 3,
    cupoTotal: 90,
    matriculadosActivos: 60,
    tasaAforo: 66.67,
    estudiantesRegistrados: 120,
  };
  const alerta: AlertaTemprana = {
    idEstudiante: 'e-1',
    nombreCompleto: 'Ana Pérez',
    numeroIdentificacion: '1017000001',
    correo: 'ana@uco.edu.co',
    totalMatriculasActivas: 2,
    porcentajeInasistencia: 66.67,
    faltasSinJustaCausa: 2,
    codigoPermanencia: 'PERDIDA',
    semaforo: 'ROJO',
  };
  const alertasReq = () => http.match((r) => r.url === `${base}/alertas-tempranas`);

  function montar(periodosFallan = false) {
    sessionStorage.removeItem('coordinador.programaId');
    TestBed.configureTestingModule({ imports: [CoordinatorIndicatorsComponent], providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CoordinatorIndicatorsComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(porUrl(`${base}/planes-estudio`)).flush(paginaApi([{ id: 'plan-1', idPrograma: 'p-1', nombrePrograma: 'Sistemas', inp: '2024' }]));
    http.match((r) => r.url === `${base}/periodos-academicos`).forEach((r) => {
      if (periodosFallan) r.flush({ message: 'x' }, { status: 500, statusText: 'Error' });
      else r.flush({ exitoso: true, datos: [{ id: 'per-1', codigo: '2026-2', nombre: 'Segundo semestre 2026' }] });
    });
    http.expectOne((r) => r.url === `${base}/indicadores`).flush({ exitoso: true, datos: kpis });
    alertasReq().forEach((r) => r.flush({ exitoso: true, datos: [alerta], total: 12 }));
    fixture.detectChanges();
  }

  afterEach(() => {
    sessionStorage.removeItem('coordinador.programaId');
    http.match(() => true);
  });

  it('si la lista de períodos falla los indicadores siguen con el vigente y sin selector', () => {
    montar(true);
    expect(component.service.periodos()).toEqual([]);
    expect(fixture.debugElement.query(By.css('[data-testid="selector-periodo"]'))).toBeNull();
    expect(fixture.nativeElement.textContent).toContain('Sistemas');
  });

  it('el buscador filtra por nombre con Enter y el semáforo reinicia la página', () => {
    montar();
    const entrada = fixture.debugElement.query(By.css('input[aria-label="Buscar por nombre"]'));
    entrada.triggerEventHandler('input', { target: { value: 'Ana' } });
    expect(component.filtroNombre()).toBe('Ana');
    entrada.triggerEventHandler('keyup.enter', {});
    let reqs = alertasReq();
    expect(reqs).toHaveLength(1);
    expect(reqs[0].request.params.get('nombre')).toBe('Ana');
    reqs[0].flush({ exitoso: true, datos: [alerta], total: 12 });

    fixture.debugElement.query(By.css('select[aria-label="Semáforo"]')).triggerEventHandler('change', { target: { value: 'ROJO' } });
    reqs = alertasReq();
    expect(reqs[0].request.params.get('semaforo')).toBe('ROJO');
    reqs[0].flush({ exitoso: true, datos: [alerta], total: 12 });

    fixture.debugElement.query(By.css('select[aria-label="Semáforo"]')).triggerEventHandler('change', { target: { value: '' } });
    expect(component.filtroSemaforo()).toBeNull();
    alertasReq().forEach((r) => r.flush({ exitoso: true, datos: [], total: 0 }));
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No hay estudiantes con alerta');
  });

  it('la paginación pide la página elegida de alertas', () => {
    montar();
    fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageChange', 2);
    const reqs = alertasReq();
    expect(reqs[0].request.params.get('pagina')).toBe('2');
    reqs[0].flush({ exitoso: true, datos: [alerta], total: 12 });
  });

  it('el botón Ficha abre el modal del estudiante y su evento cerrar lo limpia', async () => {
    montar();
    const ficha = fixture.debugElement.queryAll(By.css('tbody button')).find((b) => b.nativeElement.textContent.includes('Ficha'));
    ficha?.nativeElement.click();
    fixture.detectChanges();
    expect(component.estudianteFicha()).toEqual(alerta);

    const bloques = await fixture.getDeferBlocks();
    for (const b of bloques) await b.render(DeferBlockState.Complete);
    fixture.detectChanges();
    http.match(() => true).forEach((r) => r.flush({ exitoso: true, datos: null }));

    const modal = fixture.debugElement.query(By.directive(CoordinatorFichaModalComponent));
    expect(modal).not.toBeNull();
    modal.triggerEventHandler('cerrar', undefined);
    expect(component.estudianteFicha()).toBeNull();
  });
});
