import type { MockedObject } from 'vitest';
import { Observable, of, throwError } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminDecanosComponent } from './admin-decanos.component';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { UserPickerModalComponent } from '../../../shared/components/user-picker-modal/user-picker-modal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { SelectorModoComponent } from '../../../shared/components/selector-modo/selector-modo.component';
import { DatosPersonaComponent } from '../../../shared/components/datos-persona/datos-persona.component';
import { CorreccionIdentidadModalComponent } from '../../../shared/components/correccion-identidad-modal/correccion-identidad-modal.component';

describe('AdminDecanosComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<AdminDecanosComponent>;
  let component: AdminDecanosComponent;
  let http: HttpTestingController;
  let toast: MockedObject<ToastService>;
  let dominio: () => Observable<string>;
  const api = environment.apiUrl;

  const decano = {
    id: 'dec-1',
    idUsuario: 'u-1',
    tipoIdentificacion: 'CC',
    numeroIdentificacion: '1017000001',
    primerNombre: 'Roberto',
    primerApellido: 'Gómez',
    nombres: 'Roberto',
    apellidos: 'Gómez',
    nombreCompleto: 'Roberto Gómez',
    correo: 'rgomez@uco.edu.co',
    facultad: 'Facultad de Ingeniería',
    idFacultad: 'fac-1',
    fechaAsignacion: '2026-01-01',
    estado: 'ACTIVO' as const,
    estaActivoDecano: true,
  };
  const pagina = (elementos: object[], total = elementos.length) => ({
    exitoso: true,
    elementos,
    numeroPagina: 1,
    tamanoPagina: 10,
    totalElementos: total,
    totalPaginas: Math.max(1, Math.ceil(total / 10)),
  });
  const esPagina = (r: { method: string; url: string }) => r.method === 'GET' && r.url === `${api}/admin/decanos/paginados`;

  beforeEach(() => {
    dominio = () => of('@uco.edu.co');
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [AdminDecanosComponent],
      providers: [
        provideHttpClient(withXhr()),
        { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => dominio() } },
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AdminDecanosComponent);
    component = fixture.componentInstance;
  });
  afterEach(() => vi.useRealTimers());

  /** Responde la carga inicial; los sufijos de `fallar` responden 500. */
  function arrancar(decanos: object[] = [decano], fallar: string[] = []) {
    fixture.detectChanges();
    const resp = (r: TestRequest, cuerpo: object) => {
      if (fallar.some((f) => r.request.url.endsWith(f))) r.flush({ message: 'Falla' }, { status: 500, statusText: 'Error' });
      else r.flush(cuerpo);
    };
    http.match(`${api}/tipos-identificacion`).forEach((r) => resp(r, [{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }]));
    http.match(`${api}/admin/facultades`).forEach((r) => resp(r, { exitoso: true, datos: [{ id: 'fac-1', nombre: 'Ing', estado: 'ACTIVO' }] }));
    http.match(`${api}/admin/instituciones`).forEach((r) => resp(r, { exitoso: true, datos: [{ id: 'inst-1', nombre: 'UCO' }] }));
    http.match(esPagina).forEach((r) => resp(r, pagina(decanos)));
    fixture.detectChanges();
  }
  const css = (s: string) => fixture.debugElement.query(By.css(s));

  it('los catálogos que fallan avisan con advertencias y una lista vacía muestra su mensaje', () => {
    arrancar([], ['/tipos-identificacion', '/admin/facultades', '/admin/instituciones']);
    expect(toast.warning).toHaveBeenCalled();
    expect(component.errorFacultades()).toBe(true);
    expect(fixture.nativeElement.textContent).toContain('No hay decanos que coincidan');
  });

  it('si el dominio institucional no responde el formulario queda sin dominio', () => {
    dominio = () => throwError(() => new Error('sin dominio'));
    arrancar();
    expect(component.dominioCorreo()).toBeNull();
  });

  it('un error de carga muestra el componente de error y reintentar vuelve a consultar', () => {
    arrancar([], ['/admin/decanos/paginados']);
    expect(toast.error).toHaveBeenCalled();
    const error = fixture.debugElement.query(By.css('app-error-carga'));
    expect(error).not.toBeNull();
    error.triggerEventHandler('reintentar', undefined);
    http.expectOne(esPagina).flush(pagina([decano]));
    fixture.detectChanges();
    expect(component.decanos()).toHaveLength(1);
  });

  it('el estado, la paginación y el tamaño consultan al servidor y el buscador espera a que se deje de escribir', () => {
    arrancar();
    css('[data-testid="filtros-toggle"]').nativeElement.click();
    fixture.detectChanges();
    css('select[aria-label="Filtrar decanos por estado"]').triggerEventHandler('ngModelChange', 'INACTIVO');
    let req = http.expectOne(esPagina);
    expect(req.request.params.get('estaActivo')).toBe('false');
    req.flush(pagina([decano], 25));
    fixture.detectChanges();

    const paginacion = fixture.debugElement.query(By.directive(PaginationComponent));
    paginacion.triggerEventHandler('pageChange', 2);
    req = http.expectOne(esPagina);
    expect(req.request.params.get('pagina')).toBe('2');
    req.flush(pagina([decano], 25));
    fixture.detectChanges();

    fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageSizeChange', 20);
    req = http.expectOne(esPagina);
    expect(req.request.params.get('tamano')).toBe('20');
    expect(req.request.params.get('pagina')).toBe('1');
    req.flush(pagina([decano], 25));

    vi.useFakeTimers();
    css('input[type="search"]').triggerEventHandler('ngModelChange', 'roberto');
    http.expectNone(esPagina);
    vi.advanceTimersByTime(300);
    req = http.expectOne(esPagina);
    expect(req.request.params.get('busqueda')).toBe('roberto');
    req.flush(pagina([decano]));
  });

  it('Desactivar alterna el estado del decano y Corregir datos abre y cierra el modal', () => {
    arrancar();
    css('[data-accion="alternar-estado"]').nativeElement.click();
    // Pruebas finales 2026-12-15: desactivar pide confirmación antes de llamar al backend
    expect(component.decanoADesactivar()?.id).toBe(decano.id);
    component.confirmarDesactivacion();
    const patch = http.expectOne((r) => r.method !== 'GET' && r.url.includes('/admin/decanos/dec-1'));
    patch.flush({ exitoso: true, datos: { ...decano, estado: 'INACTIVO' }, mensajeUsuario: 'Hecho' });
    expect(toast.success).toHaveBeenCalledWith('Hecho');
    expect(component.decanos()[0].estado).toBe('INACTIVO');

    fixture.detectChanges();
    css('[data-accion="corregir-identidad"]').nativeElement.click();
    fixture.detectChanges();
    const modal = fixture.debugElement.query(By.directive(CorreccionIdentidadModalComponent));
    expect(modal).not.toBeNull();
    modal.triggerEventHandler('cancelar', undefined);
    fixture.detectChanges();
    expect(component.decanoACorregir()).toBeNull();
  });

  it('el modal de corrección guarda y recarga; si falla deja el error visible', () => {
    arrancar();
    component.decanoACorregir.set(decano);
    fixture.detectChanges();
    const payload = { primerNombre: 'Rob', primerApellido: 'Gómez' } as never;
    fixture.debugElement.query(By.directive(CorreccionIdentidadModalComponent)).triggerEventHandler('guardar', payload);
    http.expectOne((r) => r.method !== 'GET' && r.url.includes('dec-1')).flush({ exitoso: true, datos: { sincronizacionIdentidad: 'OK' } });
    http.match(esPagina).forEach((r) => r.flush(pagina([decano])));
    expect(toast.success).toHaveBeenCalled();
    expect(component.decanoACorregir()).toBeNull();

    component.decanoACorregir.set(decano);
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(CorreccionIdentidadModalComponent)).triggerEventHandler('guardar', payload);
    http.expectOne((r) => r.method !== 'GET' && r.url.includes('dec-1')).flush({ message: 'No se pudo' }, { status: 400, statusText: 'Bad' });
    expect(component.errorCorreccion()).not.toBeNull();
    expect(component.guardandoCorreccion()).toBe(false);
  });

  it('el directorio institucional abre el registro, precarga a la persona o se cancela', () => {
    arrancar();
    css('[data-testid="accion-registrar-decano"]').nativeElement.click();
    fixture.detectChanges();
    expect(component.vistaActual()).toBe('REGISTRO');
    fixture.debugElement.queryAll(By.css('app-button'))[0].triggerEventHandler('clicked', undefined);
    expect(component.isPickerModalOpen()).toBe(true);

    const picker = fixture.debugElement.query(By.directive(UserPickerModalComponent));
    picker.triggerEventHandler('cancelled', undefined);
    expect(component.isPickerModalOpen()).toBe(false);

    component.isPickerModalOpen.set(true);
    picker.triggerEventHandler('requestNew', undefined);
    expect(component.isPickerModalOpen()).toBe(false);

    picker.triggerEventHandler('userSelected', {
      id: 'u2',
      nombres: 'Laura',
      apellidos: 'Pérez',
      correo: 'lp@uco.edu.co',
      numeroIdentificacion: '123456789',
      tipoIdentificacion: 'CC',
    } as never);
    http.expectOne(esPagina).flush(pagina([]));
    expect(component.formData.correo).toBe('lp@uco.edu.co');
    expect(toast.info).toHaveBeenCalled();
  });

  describe('formulario de registro', () => {
    beforeEach(() => {
      arrancar();
      component.abrirFormularioRegistro();
      fixture.detectChanges();
    });

    it('Volver y Cancelar regresan a la lista', () => {
      fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.includes('Volver'))?.nativeElement.click();
      expect(component.vistaActual()).toBe('LISTA');
      component.abrirFormularioRegistro();
      fixture.detectChanges();
      fixture.debugElement.queryAll(By.css('app-button')).find((b) => b.nativeElement.textContent.includes('Cancelar'))?.triggerEventHandler('clicked', undefined);
      expect(component.vistaActual()).toBe('LISTA');
    });

    it('los datos personales y los modos de facultad actualizan el modelo', () => {
      const persona = fixture.debugElement.query(By.directive(DatosPersonaComponent));
      persona.triggerEventHandler('cambio', { campo: 'primerNombre', valor: 'Ana' });
      expect(component.formData.primerNombre).toBe('Ana');

      css('input[name="facultadNombre"]').triggerEventHandler('ngModelChange', 'Facultad Nueva');
      css('input[name="facultadCodigo"]').triggerEventHandler('ngModelChange', 'FN');
      css('select[name="facultadInstitucion"]').triggerEventHandler('ngModelChange', 'inst-1');
      expect(component.facultadNueva).toEqual({ nombre: 'Facultad Nueva', codigo: 'FN', idInstitucion: 'inst-1' });

      const selector = fixture.debugElement.query(By.directive(SelectorModoComponent));
      selector.triggerEventHandler('valorChange', 'VINCULAR');
      fixture.detectChanges();
      css('select[name="facultadExistente"]').triggerEventHandler('ngModelChange', 'fac-1');
      expect(component.idFacultadExistente).toBe('fac-1');

      selector.triggerEventHandler('valorChange', 'SIN');
      fixture.detectChanges();
      expect(css('[data-testid="facultad-sin"]')).not.toBeNull();
    });

    it('enviar incompleto avisa y completo crea el decano', () => {
      css('form').triggerEventHandler('ngSubmit', undefined);
      expect(toast.warning).toHaveBeenCalled();

      Object.assign(component.formData, {
        tipoIdentificacionId: 'tipo-1',
        numeroIdentificacion: '1017001234',
        primerNombre: 'Ana',
        primerApellido: 'Gómez',
        correo: 'agomez@uco.edu.co',
      });
      component.facultadNueva = { nombre: 'Facultad Nueva', codigo: '', idInstitucion: 'inst-1' };
      css('form').triggerEventHandler('ngSubmit', undefined);
      const post = http.expectOne((r) => r.method === 'POST' && r.url.includes('/admin/decanos'));
      post.flush({ exitoso: true, mensajeUsuario: 'Decano creado' });
      http.match(esPagina).forEach((r) => r.flush(pagina([decano])));
      http.match(`${api}/admin/facultades`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
      fixture.detectChanges();
      expect(toast.success).toHaveBeenCalled();
      expect(component.vistaActual()).toBe('LISTA');
    });
  });
});
