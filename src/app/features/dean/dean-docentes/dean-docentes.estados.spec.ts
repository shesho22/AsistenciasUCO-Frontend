import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute } from '@angular/router';
import { DeanDocentesComponent } from './dean-docentes.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { environment } from '../../../../environments/environment';

const api = environment.apiUrl;

describe('DeanDocentesComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<DeanDocentesComponent>;
  let component: DeanDocentesComponent;
  let http: HttpTestingController;
  let toast: MockedObject<ToastService>;

  const docente = (extra: object = {}) => ({
    idDocente: 'd-1',
    numeroIdentificacion: '43000111',
    codigoTipoIdentificacion: 'CC',
    nombreCompleto: 'María Rostagno',
    correo: 'maria@uco.edu.co',
    activo: true,
    programas: 'Sistemas',
    totalProgramas: 1,
    totalGrupos: 2,
    ...extra,
  });

  function montar(comoAdministrador: boolean) {
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [DeanDocentesComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { data: comoAdministrador ? { comoAdministrador: true } : {} } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DeanDocentesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  }

  const css = (s: string) => fixture.debugElement.query(By.css(s));

  describe('decano', () => {
    beforeEach(() => {
      montar(false);
      http.expectOne((r) => r.url === `${api}/decano/docentes`).flush({ exitoso: true, datos: [docente()], total: 40 });
      http.expectOne(`${api}/decano/estructura`).flush({
        exitoso: true,
        datos: [{ id: 'f-1', nombre: 'Ingeniería', nombreDecano: null, activa: true, programas: [{ id: 'p-1', nombre: 'Sistemas', planes: [] }] }],
      });
      fixture.detectChanges();
    });
    afterEach(() => http.verify());

    it('Enter en el buscador consulta con el texto escrito', () => {
      css('input[aria-label="Buscar docente"]').triggerEventHandler('ngModelChange', 'maria');
      css('input[aria-label="Buscar docente"]').triggerEventHandler('keyup.enter', {});
      const req = http.expectOne((r) => r.url === `${api}/decano/docentes`);
      expect(req.request.params.get('busqueda')).toBe('maria');
      req.flush({ exitoso: true, datos: [docente()], total: 1 });
    });

    it('los selectores de programa y estado consultan con su filtro', () => {
      css('select[aria-label="Programa"]').triggerEventHandler('ngModelChange', 'p-1');
      let req = http.expectOne((r) => r.url === `${api}/decano/docentes`);
      expect(req.request.params.get('idPrograma')).toBe('p-1');
      req.flush({ exitoso: true, datos: [], total: 0 });

      css('select[aria-label="Estado"]').triggerEventHandler('ngModelChange', 'ACTIVO');
      req = http.expectOne((r) => r.url === `${api}/decano/docentes`);
      expect(req.request.params.get('estaActivo')).toBe('true');
      req.flush({ exitoso: true, datos: [], total: 0 });
    });

    it('la paginación cambia de página y de tamaño', () => {
      fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageChange', 2);
      let req = http.expectOne((r) => r.url === `${api}/decano/docentes`);
      expect(req.request.params.get('pagina')).toBe('2');
      req.flush({ exitoso: true, datos: [docente()], total: 40 });
      fixture.detectChanges();
      fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageSizeChange', 25);
      req = http.expectOne((r) => r.url === `${api}/decano/docentes`);
      expect(req.request.params.get('tamano')).toBe('25');
      expect(req.request.params.get('pagina')).toBe('1');
      req.flush({ exitoso: true, datos: [docente()], total: 40 });
    });

    it('no ofrece los filtros de administrador', () => {
      expect(css('select[aria-label="Facultad"]')).toBeNull();
      expect(css('select[aria-label="Vínculo"]')).toBeNull();
    });
  });

  describe('decano con fallo del catálogo', () => {
    it('sigue sin el filtro de programas', () => {
      montar(false);
      http.expectOne((r) => r.url === `${api}/decano/docentes`).flush({ exitoso: true, datos: [], total: 0 });
      http.expectOne(`${api}/decano/estructura`).flush({ message: 'x' }, { status: 500, statusText: 'Error' });
      expect(component.programas()).toEqual([]);
      http.verify();
    });
  });

  describe('administrador', () => {
    function responderInicio(facultadesFallan = false, programasFallan = false) {
      http.expectOne((r) => r.url === `${api}/admin/docentes`).flush({ exitoso: true, datos: [docente({ tieneVinculoActivo: false })], total: 1 });
      const fac = http.expectOne(`${api}/admin/facultades`);
      if (facultadesFallan) fac.flush({ message: 'x' }, { status: 500, statusText: 'Error' });
      else fac.flush({ exitoso: true, datos: [{ id: 'f-1', nombre: 'Ingeniería' }, { id: 'f-2', nombre: 'Salud' }] });
      const prog = http.expectOne((r) => r.url === `${api}/admin/programas`);
      if (programasFallan) prog.flush({ message: 'x' }, { status: 500, statusText: 'Error' });
      else
        prog.flush({
          exitoso: true,
          elementos: [
            { id: 'p-1', nombre: 'Sistemas', nombreFacultad: 'Ingeniería' },
            { id: 'p-2', nombre: 'Enfermería', nombreFacultad: 'Salud' },
          ],
          numeroPagina: 1,
          tamanoPagina: 100,
          totalElementos: 2,
          totalPaginas: 1,
        });
      fixture.detectChanges();
    }

    it('los fallos de facultades y programas dejan los selectores vacíos', () => {
      montar(true);
      responderInicio(true, true);
      expect(component.facultades()).toEqual([]);
      expect(component.programas()).toEqual([]);
      http.verify();
    });

    it('la facultad acota los programas y el vínculo se envía al servidor', () => {
      montar(true);
      responderInicio();
      expect(fixture.nativeElement.textContent).toContain('Sin vínculo activo');
      expect(component.programasVisibles()).toHaveLength(2);

      css('select[aria-label="Facultad"]').triggerEventHandler('ngModelChange', 'f-1');
      let req = http.expectOne((r) => r.url === `${api}/admin/docentes`);
      expect(req.request.params.get('idFacultad')).toBe('f-1');
      req.flush({ exitoso: true, datos: [], total: 0 });
      fixture.detectChanges();
      expect(component.programasVisibles().map((p) => p.nombre)).toEqual(['Sistemas']);

      css('select[aria-label="Vínculo"]').triggerEventHandler('ngModelChange', 'SIN_VINCULO');
      req = http.expectOne((r) => r.url === `${api}/admin/docentes`);
      expect(req.request.params.get('estadoVinculo')).toBe('SIN_VINCULO');
      req.flush({ exitoso: true, datos: [], total: 0 });
      http.verify();
    });
  });
});
