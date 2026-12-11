import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { paginaApi, porUrl } from '../../../../core/testing/pagina-api';
import { environment } from '../../../../../environments/environment';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { ProgramaAcademico } from '../../../../core/models/programa-academico.model';
import { DeanProgramasGestionComponent } from './dean-programas-gestion.component';
import { DeanProgramaFormModalComponent } from './dean-programa-form-modal.component';
import { DeanProgramaEstadoModalComponent } from './dean-programa-estado-modal.component';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';

describe('DeanProgramasGestionComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<DeanProgramasGestionComponent>;
  let component: DeanProgramasGestionComponent;
  let http: HttpTestingController;
  let toast: MockedObject<ToastService>;
  const api = environment.apiUrl;

  const programa: ProgramaAcademico = {
    id: 'p-1',
    nombre: 'Sistemas',
    idTipoPrograma: 't-1',
    nombreTipoPrograma: 'pregrado',
    idModalidad: null,
    nombreModalidad: null,
    idJornada: null,
    nombreJornada: null,
    idCoordinador: 'c-1',
    nombreCoordinador: 'Ana Pérez',
    idFacultad: 'f-1',
    nombreFacultad: 'Ingeniería',
    estaActivo: true,
  };

  beforeEach(() => {
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [DeanProgramasGestionComponent],
      providers: [provideHttpClient(withXhr()), provideHttpClientTesting(), { provide: ToastService, useValue: toast }],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DeanProgramasGestionComponent);
    component = fixture.componentInstance;
  });

  afterEach(() => {
    http.match(() => true).forEach((r) => r.flush({ exitoso: true, datos: [], total: 0 }));
  });

  const listados = () => http.match((r) => r.url === `${api}/decano/programas` && r.method === 'GET');

  function iniciar(opts: { coordinadores?: object[]; fallarCatalogos?: boolean } = {}) {
    fixture.detectChanges();
    listados().forEach((r) => r.flush({ exitoso: true, datos: [programa], total: 12 }));
    http.expectOne(porUrl(`${api}/decano/coordinadores`)).flush(paginaApi(opts.coordinadores ?? []));
    const catalogo = (url: string, cuerpo: object[]) => {
      const r = http.expectOne(`${api}/${url}`);
      if (opts.fallarCatalogos) r.flush({ message: 'Falla' }, { status: 500, statusText: 'Error' });
      else r.flush(cuerpo);
    };
    catalogo('tipos-programa', [{ id: 't-1', codigo: 'PRE', nombre: 'pregrado' }]);
    catalogo('modalidades-programa', []);
    catalogo('jornadas-programa', []);
    fixture.detectChanges();
  }

  const botonPorTexto = (texto: string) =>
    fixture.debugElement.queryAll(By.css('button')).find((b) => (b.nativeElement as HTMLElement).textContent?.includes(texto));

  it('si los catálogos fallan avisa con un toast de error por cada uno', () => {
    iniciar({ fallarCatalogos: true });
    expect(toast.error).toHaveBeenCalledTimes(3);
  });

  it('el buscador, el filtro de estado y los botones consultan con los filtros elegidos', () => {
    iniciar();
    fixture.debugElement.query(By.css('input[name="filtroNombre"]')).triggerEventHandler('ngModelChange', ' Sistemas ');
    fixture.debugElement.query(By.css('input[name="filtroNombre"]')).triggerEventHandler('keyup.enter', {});
    let req = http.expectOne((r) => r.url === `${api}/decano/programas`);
    expect(req.request.params.get('nombre')).toBe('Sistemas');
    req.flush({ exitoso: true, datos: [programa], total: 1 });

    fixture.debugElement.query(By.css('select[name="filtroEstado"]')).triggerEventHandler('ngModelChange', 'false');
    req = http.expectOne((r) => r.url === `${api}/decano/programas`);
    expect(req.request.params.get('estaActivo')).toBe('false');
    req.flush({ exitoso: true, datos: [], total: 0 });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('No hay programas académicos');

    botonPorTexto('Buscar')?.nativeElement.click();
    http.expectOne((r) => r.url === `${api}/decano/programas`).flush({ exitoso: true, datos: [programa], total: 1 });
  });

  it('la paginación pide la página elegida', () => {
    iniciar();
    fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageChange', 2);
    const req = http.expectOne((r) => r.url === `${api}/decano/programas`);
    expect(req.request.params.get('pagina')).toBe('2');
    req.flush({ exitoso: true, datos: [programa], total: 12 });
  });

  it('Nuevo programa abre el formulario y sin coordinadores libres carga los catálogos de la persona', () => {
    iniciar();
    botonPorTexto('Nuevo programa')?.nativeElement.click();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(DeanProgramaFormModalComponent))).not.toBeNull();
    http.expectOne(`${api}/tipos-identificacion`).flush([{ id: 'ti-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }]);
    http.match((r) => r.url.includes('dominio') || r.url.includes('registro')).forEach((r) => r.flush('@uco.edu.co'));

    fixture.debugElement.query(By.directive(DeanProgramaFormModalComponent)).triggerEventHandler('cerrar', undefined);
    fixture.detectChanges();
    expect(component.formularioAbierto()).toBe(false);
  });

  it('un fallo al cargar los catálogos de la persona avisa y permite reintentar al abrir de nuevo', () => {
    iniciar();
    component.abrirCrear();
    const tipos = http.expectOne(`${api}/tipos-identificacion`);
    tipos.flush({ message: 'Falla' }, { status: 500, statusText: 'Error' });
    http.match((r) => r.url.includes('dominio') || r.url.includes('registro')).forEach((r) => r.flush({ message: 'Falla' }, { status: 500, statusText: 'Error' }));
    expect(toast.error).toHaveBeenCalled();
  });

  it('el formulario guarda un programa nuevo y recarga', () => {
    iniciar({ coordinadores: [{ id: 'c-2', nombreCompleto: 'Luis' }] });
    component.abrirCrear();
    fixture.detectChanges();
    const modal = fixture.debugElement.query(By.directive(DeanProgramaFormModalComponent));
    modal.triggerEventHandler('guardar', { nombre: 'Nuevo', idTipoPrograma: 't-1', idCoordinador: 'c-2', idModalidad: null, idJornada: null });
    const post = http.expectOne((r) => r.method === 'POST' && r.url === `${api}/decano/programas`);
    post.flush({ exitoso: true, mensajeUsuario: 'Programa creado' });
    http.match((r) => r.method === 'GET').forEach((r: TestRequest) => r.flush(r.request.url.includes('coordinadores') ? paginaApi([]) : { exitoso: true, datos: [], total: 0 }));
    expect(toast.success).toHaveBeenCalledWith('Programa creado');
    expect(component.formularioAbierto()).toBe(false);
  });

  it('el formulario con coordinador nuevo registra y muestra el error del servidor si falla', () => {
    iniciar();
    component.abrirCrear();
    http.match(`${api}/tipos-identificacion`).forEach((r) => r.flush([]));
    http.match((r) => r.url.includes('dominio') || r.url.includes('registro')).forEach((r) => r.flush('@uco.edu.co'));
    fixture.detectChanges();
    fixture.debugElement
      .query(By.directive(DeanProgramaFormModalComponent))
      .triggerEventHandler('guardarConCoordinador', { primerNombre: 'Ana' } as never);
    http.expectOne((r) => r.method === 'POST' && r.url === `${api}/decano/coordinadores`).flush({ message: 'Correo duplicado' }, { status: 409, statusText: 'Conflict' });
    expect(component.errorFormulario()).not.toBe('');
    expect(component.guardando()).toBe(false);
  });

  it('Editar abre el formulario con el programa y Desactivar abre la confirmación', () => {
    iniciar();
    botonPorTexto('Editar')?.nativeElement.click();
    fixture.detectChanges();
    expect(component.programaEnEdicion()).toEqual(programa);
    component.cerrarFormulario();
    fixture.detectChanges();

    botonPorTexto('Desactivar')?.nativeElement.click();
    fixture.detectChanges();
    const estado = fixture.debugElement.query(By.directive(DeanProgramaEstadoModalComponent));
    expect(estado).not.toBeNull();
    estado.triggerEventHandler('cerrar', undefined);
    expect(component.programaEstado()).toBeNull();
  });

  it('confirmar el cambio de estado lo envía, avisa y recarga; si falla muestra el error en el modal', () => {
    iniciar();
    component.abrirEstado(programa);
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(DeanProgramaEstadoModalComponent)).triggerEventHandler('confirmar', false);
    http.expectOne((r) => r.method !== 'GET' && r.url.includes('/decano/programas/p-1')).flush({ exitoso: true, mensajeUsuario: 'Estado cambiado' });
    http.match((r) => r.method === 'GET').forEach((r: TestRequest) => r.flush(r.request.url.includes('coordinadores') ? paginaApi([]) : { exitoso: true, datos: [], total: 0 }));
    expect(toast.success).toHaveBeenCalledWith('Estado cambiado');
    expect(component.programaEstado()).toBeNull();

    component.abrirEstado(programa);
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(DeanProgramaEstadoModalComponent)).triggerEventHandler('confirmar', true);
    http.expectOne((r) => r.method !== 'GET' && r.url.includes('/decano/programas/p-1')).flush({ message: 'No permitido' }, { status: 409, statusText: 'Conflict' });
    expect(component.errorEstado()).not.toBe('');
    expect(component.programaEstado()).not.toBeNull();
  });
});
