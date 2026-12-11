import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { CoordinatorSolicitudesSesionComponent } from './coordinator-solicitudes-sesion.component';
import { SolicitudSesionItem } from '../../../core/models/coordinador-solicitud-sesion.model';
import { environment } from '../../../../environments/environment';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';

describe('CoordinatorSolicitudesSesionComponent (modales diferidos, paginación y reintento)', () => {
  const base = `${environment.apiUrl}/coordinador`;
  const urlSolicitudes = `${base}/sesiones/solicitudes`;
  let fixture: ComponentFixture<CoordinatorSolicitudesSesionComponent>;
  let component: CoordinatorSolicitudesSesionComponent;
  let http: HttpTestingController;
  const el = () => fixture.nativeElement as HTMLElement;

  const solicitud = (): SolicitudSesionItem => ({
    idSesion: 'ses-1', nombreSesion: 'Taller', codigoSesion: 'SES-01', idGrupo: 'g-1', nombreGrupo: 'Grupo 01',
    nombreAsignatura: 'Cálculo', idPrograma: 'p-1', nombrePrograma: 'Sistemas', idDocente: 'd-1', nombreDocente: 'Ana',
    fechaHoraInicio: '2026-11-20T13:00:00Z', fechaHoraFin: '2026-11-20T15:00:00Z', estadoSolicitud: 'PENDIENTE',
    nombreEstadoSolicitud: 'Pendiente', fechaSolicitudUtc: new Date().toISOString(), fechaResolucionUtc: null, observacion: null,
  });
  const listado = (): TestRequest => http.expectOne((r) => r.method === 'GET' && r.url === urlSolicitudes);

  async function resolverDefers(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      const bloques = await fixture.getDeferBlocks();
      for (const b of bloques) await b.render(DeferBlockState.Complete);
    }
    fixture.detectChanges();
  }

  beforeEach(() => {
    try { sessionStorage.removeItem('coordinador.programaId'); } catch { /* sin almacenamiento */ }
    TestBed.configureTestingModule({
      imports: [CoordinatorSolicitudesSesionComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting()],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CoordinatorSolicitudesSesionComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(porUrl(`${base}/planes-estudio`)).flush(paginaApi([{ id: 'pl-1', idPrograma: 'p-1', nombrePrograma: 'Sistemas' }]));
    listado().flush(paginaApi([solicitud()], 1, 20, 45));
    fixture.detectChanges();
  });

  afterEach(() => {
    try { sessionStorage.removeItem('coordinador.programaId'); } catch { /* sin almacenamiento */ }
    http.verify();
  });

  it('el modal de aprobación confirma con la observación escrita y se cierra con Cerrar', async () => {
    (el().querySelector('[data-testid="aprobar-solicitud"]') as HTMLButtonElement).click();
    await resolverDefers();
    const area = el().querySelector('[data-testid="aprobar-solicitud-sesion"] textarea') as HTMLTextAreaElement;
    area.value = 'Hay aula';
    area.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    (el().querySelector('[data-testid="confirmar-aprobacion"]') as HTMLButtonElement).click();
    const post = http.expectOne(`${base}/sesiones/ses-1/aprobacion`);
    expect(post.request.body).toEqual({ observacion: 'Hay aula' });
    post.flush({ exitoso: true, datos: null });
    listado().flush(paginaApi([], 1, 20, 0));
    fixture.detectChanges();
    expect(component.aAprobar()).toBeNull();

    component.abrirAprobar(solicitud());
    await resolverDefers();
    (el().querySelector('[data-accion="cerrar"]') as HTMLButtonElement).click();
    expect(component.aAprobar()).toBeNull();
  });

  it('el modal de rechazo exige el motivo, envía el rechazo y se cierra con Cerrar', async () => {
    (el().querySelector('[data-testid="rechazar-solicitud"]') as HTMLButtonElement).click();
    http.expectOne(`${base}/sesiones/motivos-cancelacion`).flush({ exitoso: true, datos: [{ codigo: 'SIN_AULA', nombre: 'Sin aula' }] });
    await resolverDefers();
    const motivo = el().querySelector('[data-testid="motivo-cancelacion"]') as HTMLSelectElement;
    motivo.value = 'SIN_AULA';
    motivo.dispatchEvent(new Event('change'));
    fixture.detectChanges();
    (el().querySelector('[data-testid="confirmar-cancelacion-coordinador"]') as HTMLButtonElement).click();
    const post = http.expectOne(`${base}/sesiones/ses-1/rechazo`);
    expect(post.request.body).toEqual({ codigoMotivo: 'SIN_AULA' });
    post.flush({ exitoso: true, datos: null });
    listado().flush(paginaApi([], 1, 20, 0));
    fixture.detectChanges();
    expect(component.aRechazar()).toBeNull();

    component.abrirRechazar(solicitud());
    await resolverDefers();
    (el().querySelector('[data-accion="cerrar"]') as HTMLButtonElement).click();
    expect(component.aRechazar()).toBeNull();
  });

  it('la paginación del pie pide la página siguiente y el nuevo tamaño', () => {
    (el().querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    let req = listado();
    expect(req.request.params.get('pagina')).toBe('2');
    req.flush(paginaApi([solicitud()], 2, 20, 45));
    fixture.detectChanges();

    const tamano = el().querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement;
    const otro = Array.from(tamano.options).find((o) => o.value !== tamano.value)!;
    tamano.value = otro.value;
    tamano.dispatchEvent(new Event('change'));
    req = listado();
    expect(req.request.params.get('tamano')).toBe(otro.value);
    expect(req.request.params.get('pagina')).toBe('1');
    req.flush(paginaApi([solicitud()], 1, Number(otro.value), 45));
  });

  it('el botón Reintentar de la alerta de error vuelve a pedir las solicitudes', () => {
    component.cargar();
    listado().flush({ message: 'Caída' }, { status: 500, statusText: 'Error' });
    fixture.detectChanges();
    const reintentar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Reintentar')) as HTMLButtonElement;
    reintentar.click();
    listado().flush(paginaApi([solicitud()], 1, 20, 1));
    fixture.detectChanges();
    expect(component.error()).toBeNull();
    expect(el().querySelector('[data-testid="solicitud-ses-1"]')).not.toBeNull();
  });
});
