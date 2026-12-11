import type { MockedObject } from 'vitest';
import { of } from 'rxjs';
import { DebugElement } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, TestRequest, provideHttpClientTesting } from '@angular/common/http/testing';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';
import { environment } from '../../../../environments/environment';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { CoordinadorItem } from '../../../core/models/role-management.model';
import { DeanCoordinadoresComponent } from './dean-coordinadores.component';
import { DeanCoordinadorEditModalComponent } from './components/dean-coordinador-edit-modal.component';
import { DeanCoordinadorEstadoModalComponent } from './components/dean-coordinador-estado-modal.component';
import { UserPickerModalComponent } from '../../../shared/components/user-picker-modal/user-picker-modal.component';
import { TablaDatosComponent } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { SelectorModoComponent } from '../../../shared/components/selector-modo/selector-modo.component';
import { DatosPersonaComponent } from '../../../shared/components/datos-persona/datos-persona.component';

describe('DeanCoordinadoresComponent: estados de la plantilla', () => {
  let fixture: ComponentFixture<DeanCoordinadoresComponent>;
  let component: DeanCoordinadoresComponent;
  let http: HttpTestingController;
  let toast: MockedObject<ToastService>;
  const api = environment.apiUrl;

  const coord: CoordinadorItem = {
    id: 'coord-1',
    numeroIdentificacion: '1017001',
    nombres: 'Carlos',
    apellidos: 'Ramírez',
    correo: 'cramirez@uco.edu.co',
    facultad: 'Facultad de Ingeniería',
    programaAcademico: 'Ingeniería de Sistemas',
    estado: 'ACTIVO',
    totalDocentes: 10,
    totalGrupos: 15,
  };

  beforeEach(async () => {
    toast = {
      success: vi.fn(),
      error: vi.fn(),
      info: vi.fn(),
      warning: vi.fn(),
    } as unknown as MockedObject<ToastService>;
    await TestBed.configureTestingModule({
      imports: [DeanCoordinadoresComponent],
      providers: [
        { provide: ToastService, useValue: toast },
        provideHttpClient(withXhr()),
        { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
        provideHttpClientTesting(),
      ],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DeanCoordinadoresComponent);
    component = fixture.componentInstance;
  });

  /** Responde todas las peticiones iniciales; las URLs de `fallar` responden 500. */
  function arrancar(lista: CoordinadorItem[] = [coord], fallar: string[] = []) {
    fixture.detectChanges();
    const responder = (req: TestRequest, cuerpo: object) => {
      if (fallar.some((f) => req.request.url.endsWith(f))) {
        req.flush({ message: 'Fallo simulado' }, { status: 500, statusText: 'Error' });
      } else {
        req.flush(cuerpo);
      }
    };
    http.match(porUrl(`${api}/decano/coordinadores`)).forEach((r) => responder(r, paginaApi(lista)));
    http.match(`${api}/tipos-identificacion`).forEach((r) => responder(r, [{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }]));
    http.match((r) => r.url === `${api}/decano/programas`).forEach((r) =>
      responder(r, { exitoso: true, datos: [{ id: '7d0f6a52-0000-4000-8000-000000000001', nombre: 'Ingeniería de Sistemas' }], total: 1 }),
    );
    http.match(`${api}/tipos-programa`).forEach((r) => responder(r, [{ id: 'tp-1', codigo: 'PRE', nombre: 'Pregrado' }]));
    http.match(`${api}/modalidades-programa`).forEach((r) => responder(r, [{ id: 'mo-1', codigo: 'PRES', nombre: 'Presencial' }]));
    http.match(`${api}/jornadas-programa`).forEach((r) => responder(r, [{ id: 'jo-1', codigo: 'DIU', nombre: 'Diurna' }]));
    fixture.detectChanges();
  }

  const css = (s: string): DebugElement => fixture.debugElement.query(By.css(s));
  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

  it('los catálogos que fallan avisan con un toast de advertencia cada uno', () => {
    arrancar([coord], ['/tipos-identificacion', '/decano/programas', '/tipos-programa', '/modalidades-programa', '/jornadas-programa']);
    expect(toast.warning).toHaveBeenCalledTimes(5);
    expect(component.tiposPrograma()).toEqual([]);
    expect(component.programasAcademicos()).toEqual([]);
  });

  it('con error de carga muestra el aviso y Reintentar vuelve a consultar la lista', () => {
    arrancar([coord], ['/decano/coordinadores']);
    expect(css('[role="alert"]')).not.toBeNull();
    expect(texto()).toContain('No fue posible cargar los coordinadores');
    const boton = fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.includes('Reintentar'));
    boton?.nativeElement.click();
    const req = http.expectOne(porUrl(`${api}/decano/coordinadores`));
    req.flush(paginaApi([coord]));
    fixture.detectChanges();
    expect(component.errorCarga()).toBeNull();
    expect(component.coordinadores()).toHaveLength(1);
  });

  it('sin resultados muestra el estado vacío', () => {
    arrancar([]);
    expect(texto()).toContain('No se encontraron coordinadores');
  });

  it('la cabecera abre el selector del directorio y sus eventos lo cierran o abren el registro', () => {
    arrancar();
    const botonNombrar = fixture.debugElement.queryAll(By.css('app-button'))[0];
    botonNombrar.triggerEventHandler('clicked', undefined);
    expect(component.isPickerModalOpen()).toBe(true);

    const picker = fixture.debugElement.query(By.directive(UserPickerModalComponent));
    picker.triggerEventHandler('cancelled', undefined);
    expect(component.isPickerModalOpen()).toBe(false);

    component.isPickerModalOpen.set(true);
    picker.triggerEventHandler('requestNew', undefined);
    expect(component.isPickerModalOpen()).toBe(false);
    expect(component.vistaActual()).toBe('REGISTRO');
  });

  it('elegir una persona del directorio abre el registro con sus datos y avisa', () => {
    arrancar();
    const picker = fixture.debugElement.query(By.directive(UserPickerModalComponent));
    picker.triggerEventHandler('userSelected', {
      id: 'u1',
      nombres: 'Laura',
      apellidos: 'Pérez',
      correo: 'lpere@uco.edu.co',
      numeroIdentificacion: '99887766',
      tipoIdentificacion: 'CC',
    } as never);
    fixture.detectChanges();
    expect(component.vistaActual()).toBe('REGISTRO');
    expect(toast.info).toHaveBeenCalled();
    expect(component.formData.correo).toBe('lpere@uco.edu.co');
  });

  it('el buscador, el filtro de estado y la tabla disparan consultas al servidor', () => {
    arrancar();
    css('#dean-coord-busqueda').triggerEventHandler('ngModelChange', 'carlos');
    expect(component.searchQuery).toBe('carlos');

    css('#dean-coord-estado').triggerEventHandler('ngModelChange', 'ACTIVO');
    let req = http.expectOne(porUrl(`${api}/decano/coordinadores`));
    expect(req.request.params.get('estaActivo')).toBe('true');
    expect(req.request.params.get('busqueda')).toBe('carlos');
    req.flush(paginaApi([coord]));
    fixture.detectChanges();

    const tabla = fixture.debugElement.query(By.directive(TablaDatosComponent));
    tabla.triggerEventHandler('paginaChange', 3);
    req = http.expectOne(porUrl(`${api}/decano/coordinadores`));
    expect(req.request.params.get('pagina')).toBe('3');
    req.flush(paginaApi([coord], 3, 15, 50));
    fixture.detectChanges();

    fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('tamanoPaginaChange', 30);
    req = http.expectOne(porUrl(`${api}/decano/coordinadores`));
    expect(req.request.params.get('tamano')).toBe('30');
    req.flush(paginaApi([coord], 1, 30, 50));
  });

  it('los botones de la fila abren la edición y la confirmación de estado, y los modales cierran', () => {
    arrancar();
    const botones = fixture.debugElement.queryAll(By.css('[data-testid="coordinador-fila"] button'));
    botones[0].nativeElement.click();
    fixture.detectChanges();
    const edicion = fixture.debugElement.query(By.directive(DeanCoordinadorEditModalComponent));
    expect(edicion).not.toBeNull();
    edicion.triggerEventHandler('cancelar', undefined);
    fixture.detectChanges();
    expect(component.coordinadorEnEdicion()).toBeNull();

    botones[1].nativeElement.click();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.directive(DeanCoordinadorEstadoModalComponent))).not.toBeNull();
    fixture.debugElement.query(By.directive(DeanCoordinadorEstadoModalComponent)).triggerEventHandler('cancelar', undefined);
    expect(component.coordinadorParaCambioEstado()).toBeNull();
  });

  it('el modal de edición envía los cambios y el de estado confirma el cambio', () => {
    arrancar();
    component.abrirEdicion(coord);
    fixture.detectChanges();
    fixture.debugElement
      .query(By.directive(DeanCoordinadorEditModalComponent))
      .triggerEventHandler('guardar', { primerNombre: 'Carla' } as never);
    const patch = http.expectOne((r) => r.method !== 'GET' && r.url.includes('/decano/coordinadores/coord-1'));
    patch.flush({ exitoso: true, datos: { idCoordinador: 'coord-1', sincronizacionIdentidad: 'OK', mensajeUsuario: null } });
    http.match(porUrl(`${api}/decano/coordinadores`)).forEach((r) => r.flush(paginaApi([coord])));
    expect(toast.success).toHaveBeenCalled();
    fixture.detectChanges();

    component.toggleEstado(coord);
    fixture.detectChanges();
    fixture.debugElement.query(By.directive(DeanCoordinadorEstadoModalComponent)).triggerEventHandler('confirmar', undefined);
    const estado = http.expectOne(`${api}/decano/coordinadores/coord-1/estado`);
    estado.flush({ exitoso: true, datos: { idCoordinador: 'coord-1', sincronizacionIdentidad: 'PENDIENTE', mensajeUsuario: null } });
    http.match(porUrl(`${api}/decano/coordinadores`)).forEach((r) => r.flush(paginaApi([coord])));
    expect(toast.warning).toHaveBeenCalled();
  });

  describe('vista de registro', () => {
    beforeEach(() => {
      arrancar();
      component.abrirFormularioRegistro();
      fixture.detectChanges();
    });

    it('el botón Volver regresa a la lista', () => {
      const volver = fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.includes('Volver'));
      volver?.nativeElement.click();
      fixture.detectChanges();
      expect(component.vistaActual()).toBe('LISTA');
    });

    it('Buscar Persona abre el directorio y Cancelar vuelve a la lista', () => {
      const botones = fixture.debugElement.queryAll(By.css('app-button'));
      botones[0].triggerEventHandler('clicked', undefined);
      expect(component.isPickerModalOpen()).toBe(true);
      const cancelar = botones.find((b) => b.nativeElement.textContent.includes('Cancelar'));
      cancelar?.triggerEventHandler('clicked', undefined);
      expect(component.vistaActual()).toBe('LISTA');
    });

    it('los datos personales y el modo de programa se actualizan desde sus componentes', () => {
      const persona = fixture.debugElement.query(By.directive(DatosPersonaComponent));
      persona.triggerEventHandler('cambio', { campo: 'primerNombre', valor: 'Ana' });
      persona.triggerEventHandler('cambio', { campo: 'tipoIdentificacionId', valor: 'tipo-1' });
      expect(component.formData.primerNombre).toBe('Ana');
      expect(component.formData.tipoIdentificacion).toBe('CC');

      const selector = fixture.debugElement.query(By.directive(SelectorModoComponent));
      selector.triggerEventHandler('valorChange', 'VINCULAR');
      fixture.detectChanges();
      expect(css('[data-testid="programa-vincular"]')).not.toBeNull();
      css('select[name="programaAcademico"]').triggerEventHandler('ngModelChange', 'Ingeniería de Sistemas');
      expect(component.formData.programaAcademico).toBe('Ingeniería de Sistemas');

      selector.triggerEventHandler('valorChange', 'SIN');
      fixture.detectChanges();
      expect(css('[data-testid="programa-sin"]')).not.toBeNull();
    });

    it('en modo crear los campos del programa nuevo escriben en el modelo', () => {
      css('input[name="programaNombre"]').triggerEventHandler('ngModelChange', 'Programa X');
      css('select[name="programaTipo"]').triggerEventHandler('ngModelChange', 'tp-1');
      css('select[name="programaModalidad"]').triggerEventHandler('ngModelChange', 'mo-1');
      css('select[name="programaJornada"]').triggerEventHandler('ngModelChange', 'jo-1');
      expect(component.programaNuevo).toEqual({ nombre: 'Programa X', idTipoPrograma: 'tp-1', idModalidad: 'mo-1', idJornada: 'jo-1' });
    });

    it('enviar el formulario incompleto avisa y completo crea el coordinador', () => {
      css('form').triggerEventHandler('ngSubmit', undefined);
      expect(toast.warning).toHaveBeenCalled();
      expect(component.intentoGuardar()).toBe(true);

      Object.assign(component.formData, {
        tipoIdentificacionId: 'tipo-1',
        numeroIdentificacion: '1017001234',
        primerNombre: 'Ana',
        primerApellido: 'Gómez',
        correo: 'agomez@uco.edu.co',
      });
      component.programaNuevo = { nombre: 'Programa X', idTipoPrograma: 'tp-1', idModalidad: 'mo-1', idJornada: 'jo-1' };
      css('form').triggerEventHandler('ngSubmit', undefined);
      const req = http.expectOne((r) => r.method === 'POST' && r.url.includes('/decano/coordinadores'));
      expect(req.request.body.programaNuevo.nombre).toBe('Programa X');
      req.flush({ exitoso: true, mensajeUsuario: 'Creado' });
      http.match(porUrl(`${api}/decano/coordinadores`)).forEach((r) => r.flush(paginaApi([coord])));
      fixture.detectChanges();
      expect(toast.success).toHaveBeenCalledWith('Creado');
      expect(component.vistaActual()).toBe('LISTA');
    });
  });
});
