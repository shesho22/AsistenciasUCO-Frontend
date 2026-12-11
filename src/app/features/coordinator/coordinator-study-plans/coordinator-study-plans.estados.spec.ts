import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { HttpRequest, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Router } from '@angular/router';
import { CoordinatorStudyPlansComponent } from './coordinator-study-plans.component';
import { StudyPlansListComponent } from './components/study-plans-list.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { PlanEstudioItem } from '../../../core/models/role-management.model';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';

describe('CoordinatorStudyPlansComponent (interacción con la lista)', () => {
  let fixture: ComponentFixture<CoordinatorStudyPlansComponent>;
  let component: CoordinatorStudyPlansComponent;
  let http: HttpTestingController;
  let router: MockedObject<Router>;

  const plan: PlanEstudioItem = {
    id: 'PLAN-1',
    codigo: 'PLAN-1',
    nombre: 'Plan Sistemas',
    anioVigencia: 2024,
    programa: 'Sistemas',
    facultad: 'Ingeniería',
    totalSemestres: 10,
    totalCreditos: 160,
    totalAsignaturas: 5,
    estado: 'VIGENTE',
    descripcion: 'd',
  };
  const urlPlanes = `${environment.apiUrl}/coordinador/planes-estudio`;
  const listaPlanes = (req: HttpRequest<unknown>) => porUrl(urlPlanes)(req) && !req.params.has('estaActivo');
  const vigentes = (req: HttpRequest<unknown>) => porUrl(urlPlanes)(req) && req.params.get('estaActivo') === 'true';
  const vinculos = (req: HttpRequest<unknown>) => porUrl(`${environment.apiUrl}/coordinador/asignaturas`)(req);

  function responder(): void {
    http.expectOne(listaPlanes).flush(paginaApi([plan], 1, 15, 40));
    http.expectOne(vigentes).flush(paginaApi([], 1, 1, 3));
    http.expectOne(vinculos).flush(paginaApi([], 1, 1, 9));
  }

  const lista = () =>
    fixture.debugElement.query(By.directive(StudyPlansListComponent)).componentInstance as StudyPlansListComponent;

  beforeEach(() => {
    router = { navigate: vi.fn() } as unknown as MockedObject<Router>;
    TestBed.configureTestingModule({
      imports: [CoordinatorStudyPlansComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: ToastService, useValue: { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(CoordinatorStudyPlansComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    responder();
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  it('el botón de períodos académicos navega a la vista de períodos', () => {
    const boton = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) =>
      b.textContent?.includes('Períodos Académicos'),
    ) as HTMLButtonElement;
    boton.click();
    expect(router.navigate).toHaveBeenCalledWith(['/app/coordinador/programa/periodos']);
  });

  it('crear, editar y ver malla desde la lista navegan a sus rutas', () => {
    lista().createPlan.emit();
    lista().editPlan.emit(plan);
    lista().viewMalla.emit(plan);
    expect(router.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio/nuevo']);
    expect(router.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio', 'PLAN-1', 'editar']);
    expect(router.navigate).toHaveBeenCalledWith(['/app/coordinador/planes-estudio', 'PLAN-1', 'malla']);
  });

  it('cambiar de página y de tamaño pide al servidor la página correspondiente', () => {
    lista().paginaChange.emit(2);
    const siguiente = http.expectOne(listaPlanes);
    expect(siguiente.request.params.get('pagina')).toBe('2');
    siguiente.flush(paginaApi([plan], 2, 15, 40));

    lista().tamanoPaginaChange.emit(25);
    const nuevoTamano = http.expectOne(listaPlanes);
    expect(nuevoTamano.request.params.get('tamano')).toBe('25');
    nuevoTamano.flush(paginaApi([plan], 1, 25, 40));
    expect(component.listado.tamano()).toBe(25);
  });

  it('toggleEstado desde la lista deja el plan pendiente de confirmación', () => {
    lista().toggleEstado.emit(plan);
    expect(component.planACambiarEstado()).toEqual(plan);
  });
});
