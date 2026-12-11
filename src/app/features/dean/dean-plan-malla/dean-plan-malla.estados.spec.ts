import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { DeanPlanMallaComponent } from './dean-plan-malla.component';
import { TablaDatosComponent } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { environment } from '../../../../environments/environment';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';

const API = environment.apiUrl;
const urlMalla = `${API}/decano/planes-estudio/PLAN-1/asignaturas`;

const estructura = [
  {
    id: 'FAC-1',
    nombre: 'Facultad de Ingeniería',
    nombreDecano: 'Decano',
    activa: true,
    programas: [
      {
        id: 'PRG-1',
        nombre: 'Ingeniería de Sistemas',
        nombreCoordinador: 'Coord',
        activo: true,
        nombreTipoPrograma: 'Pregrado',
        nombreModalidad: 'Presencial',
        nombreJornada: 'Diurna',
        planes: [{ id: 'PLAN-1', inp: 20241, activo: true, totalSemestres: 10 }],
      },
    ],
  },
];

const vinculo = (id: string, codigo: string, nombre: string, semestre: number, caracter: 'OBL' | 'OPT', over: object = {}) => ({
  idAsignatura: id,
  codigo,
  nombre,
  credito: 3,
  idArea: 'ar-1',
  nombreArea: 'Software',
  idComponente: 'cmp-1',
  nombreComponente: 'Obligatoria',
  idPlanEstudio: 'PLAN-1',
  inpPlanEstudio: '20241',
  idPrograma: 'PRG-1',
  nombrePrograma: 'Ingeniería de Sistemas',
  idSemestrePlanEstudio: `sem-${semestre}`,
  numeroSemestre: semestre,
  codigoSemestre: `S${semestre}`,
  codigoCaracter: caracter,
  nombreCaracter: caracter === 'OBL' ? 'Obligatoria' : 'Optativa',
  estaActivoVinculo: true,
  estaActivaAsignatura: true,
  compartida: false,
  ...over,
});

describe('DeanPlanMallaComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<DeanPlanMallaComponent>;
  let component: DeanPlanMallaComponent;
  let http: HttpTestingController;
  let router: MockedObject<Router>;

  beforeEach(() => {
    router = { navigate: vi.fn() } as unknown as MockedObject<Router>;
    TestBed.configureTestingModule({
      imports: [DeanPlanMallaComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: Router, useValue: router },
        { provide: ActivatedRoute, useValue: { snapshot: { paramMap: convertToParamMap({ planId: 'PLAN-1' }) } } },
      ],
    });
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(DeanPlanMallaComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    http.expectOne(`${API}/decano/estructura`).flush({ exitoso: true, datos: estructura });
    http
      .expectOne(porUrl(urlMalla))
      .flush(
        paginaApi(
          [
            vinculo('a-1', 'SIS-101', 'Algoritmos I', 1, 'OBL', { compartida: true }),
            vinculo('a-2', 'SIS-201', 'Electiva', 2, 'OPT', { estaActivaAsignatura: false }),
          ],
          1,
          15,
          40,
        ),
      );
    fixture.detectChanges();
  });

  afterEach(() => http.verify());

  const css = (s: string) => fixture.debugElement.query(By.css(s));

  it('Volver a Programas y Planes navega a la lista de programas', () => {
    fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.includes('Volver'))?.nativeElement.click();
    expect(router.navigate).toHaveBeenCalledWith(['/app/decano/mi-facultad/programas']);
  });

  it('muestra las insignias de carácter, compartida e inactiva de cada asignatura', () => {
    const filas = fixture.debugElement.queryAll(By.css('[data-testid="asignatura-plan-fila"]')).map((f) => f.nativeElement.textContent);
    expect(filas[0]).toContain('Obligatoria');
    expect(filas[0]).toContain('Compartida');
    expect(filas[1]).toContain('Optativa');
    expect(filas[1]).toContain('Inactiva');
  });

  it('el buscador espera a que se deje de escribir y consulta con el texto', () => {
    vi.useFakeTimers();
    try {
      css('input[aria-label="Buscar asignatura del plan por código o nombre"]').triggerEventHandler('ngModelChange', 'algo');
      http.expectNone(porUrl(urlMalla));
      vi.advanceTimersByTime(300);
      const req = http.expectOne(porUrl(urlMalla));
      expect(req.request.params.get('busqueda')).toBe('algo');
      expect(req.request.params.get('pagina')).toBe('1');
      req.flush(paginaApi([], 1, 15, 0));
    } finally {
      vi.useRealTimers();
    }
  });

  it('el semestre y el carácter consultan al servidor con su filtro', () => {
    css('select[aria-label="Filtrar el plan por semestre"]').triggerEventHandler('ngModelChange', '2');
    let req = http.expectOne(porUrl(urlMalla));
    expect(req.request.params.get('semestre')).toBe('2');
    req.flush(paginaApi([vinculo('a-2', 'SIS-201', 'Electiva', 2, 'OPT')], 1, 15, 1));
    fixture.detectChanges();

    css('select[aria-label="Filtrar el plan por carácter"]').triggerEventHandler('ngModelChange', 'OPT');
    req = http.expectOne(porUrl(urlMalla));
    expect(req.request.params.get('caracter')).toBe('OPT');
    req.flush(paginaApi([], 1, 15, 0));
  });

  it('la tabla cambia de página y de tamaño', () => {
    fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('paginaChange', 3);
    let req = http.expectOne(porUrl(urlMalla));
    expect(req.request.params.get('pagina')).toBe('3');
    req.flush(paginaApi([], 3, 15, 40));
    fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('tamanoPaginaChange', 30);
    req = http.expectOne(porUrl(urlMalla));
    expect(req.request.params.get('tamano')).toBe('30');
    expect(req.request.params.get('pagina')).toBe('1');
    req.flush(paginaApi([], 1, 30, 40));
  });

  it('un plan inexistente muestra "Plan no encontrado"', () => {
    component.cargarMalla();
    http.expectOne(porUrl(urlMalla)).flush({ message: 'x' }, { status: 404, statusText: 'Not Found' });
    fixture.detectChanges();
    expect(fixture.nativeElement.textContent).toContain('Plan no encontrado');
  });
});
