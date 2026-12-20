import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OverviewTeacherComponent } from './overview-teacher.component';
import { Course } from '../../../../core/models/course.model';

describe('OverviewTeacherComponent (F-DOC-S02)', () => {
  const curso = (parcial: Partial<Course>): Course => ({
    id: 'g-1', name: 'Arq Software', section: 'Grupo 001', schedule: 'L 08:00', room: '-', enrolledStudentsCount: 3, colorCategory: 'emerald', ...parcial,
  } as Course);
  /** PAG-SERVIDOR lote 1: el componente recibe la página y el total del servidor (aquí, todos los cursos en una página). */
  const ponerCursos = (fixture: ComponentFixture<OverviewTeacherComponent>, cursos: Course[], total = cursos.length): void => {
    fixture.componentRef.setInput('courses', cursos);
    fixture.componentRef.setInput('totalCourses', total);
  };

  it('el subtitulo no muestra "undefined" cuando el grupo no trae codigo de asignatura', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    ponerCursos(fixture, [curso({ code: undefined }), curso({ id: 'g-2', code: 'IS-101' }), curso({ id: 'g-3', code: '-' })]);
    fixture.detectChanges();

    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).not.toContain('undefined');
    expect(texto).toContain('IS-101 • Grupo 001');
    expect(fixture.componentInstance.subtituloCurso(curso({ code: '-' }))).toBe('Grupo 001');
  });

  it('bloque E / PAG-SERVIDOR: pinta la página del servidor con su total y avisa los cambios de página y tamaño', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    const cursos = Array.from({ length: 15 }, (_, i) => curso({ id: `g-${i}`, name: `Curso ${i}` }));
    ponerCursos(fixture, cursos, 17);
    const paginas: number[] = [];
    const tamanos: number[] = [];
    fixture.componentInstance.paginaChange.subscribe((n) => paginas.push(n));
    fixture.componentInstance.tamanoPaginaChange.subscribe((n) => tamanos.push(n));
    fixture.detectChanges();

    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('app-tabla-datos table')).toBeTruthy();
    expect(el.querySelector('app-card')).toBeNull();
    expect(el.querySelectorAll('tr[data-testid="overview-docente-curso-fila"]').length).toBe(15);
    expect((el.querySelector('[data-testid="kpi-asignaturas"]')?.textContent ?? '').trim()).toBe('17');
    // Intencional: «Acceder a Sesiones y Asistencia» abre el grupo de la fila, no el primero de la lista.
    expect(el.querySelector('tr[data-testid="overview-docente-curso-fila"] a')?.getAttribute('href')).toBe('/app/asistencia?courseId=g-0');

    const tabla = fixture.debugElement.query((de) => de.name === 'app-tabla-datos');
    expect(tabla.componentInstance.totalItems()).toBe(17);
    tabla.triggerEventHandler('paginaChange', 2);
    tabla.triggerEventHandler('tamanoPaginaChange', 30);
    expect(paginas).toEqual([2]);
    expect(tamanos).toEqual([30]);
  });

  it('bloque E: mientras carga no pinta filas de cursos y sin cursos muestra el mensaje vacío', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    ponerCursos(fixture, [curso({})]);
    fixture.componentRef.setInput('isLoading', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelectorAll('tr[data-testid="overview-docente-curso-fila"]').length).toBe(0);
    expect(el.querySelector('[data-testid="tabla-datos-esqueleto"]')).toBeTruthy();

    ponerCursos(fixture, []);
    fixture.componentRef.setInput('isLoading', false);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="tabla-datos-vacia"]')?.textContent).toContain('No tienes asignaturas programadas');
  });

  it('H-76: mientras carga, "Asignaturas a Cargo" muestra «—» y no un 0 inventado', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    ponerCursos(fixture, []);
    fixture.componentRef.setInput('isLoading', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    const kpi = (): string => (el.querySelector('[data-testid="kpi-asignaturas"]')?.textContent ?? '').trim();
    expect(kpi()).toBe('—');

    fixture.componentRef.setInput('isLoading', false);
    fixture.detectChanges();
    expect(kpi()).toBe('0');

    ponerCursos(fixture, [curso({}), curso({ id: 'g-2' })]);
    fixture.detectChanges();
    expect(kpi()).toBe('2');
  });

  it('H-76: con reclamos sin respuesta (null) muestra «—» y no "Bandeja al día"', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    fixture.componentRef.setInput('pendingClaimsCount', null);
    fixture.detectChanges();
    const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
    expect(texto).not.toContain('Bandeja al día');
    expect(texto).not.toContain('Requieren revisión');
  });

  it('H-76: mientras carga el horario, "Próxima clase" dice "Cargando…" y no "Sin clases próximas"', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    fixture.componentRef.setInput('proximaClaseCargando', true);
    fixture.detectChanges();
    const el = fixture.nativeElement as HTMLElement;
    expect(el.querySelector('[data-testid="proxima-clase-cargando"]')?.textContent).toContain('Cargando…');
    expect(el.textContent).not.toContain('Sin clases próximas');

    fixture.componentRef.setInput('proximaClaseCargando', false);
    fixture.detectChanges();
    expect(el.querySelector('[data-testid="proxima-clase-cargando"]')).toBeNull();
    expect(el.textContent).toContain('Sin clases próximas');
  });

  it('DEC-065: muestra el KPI de revisiones pendientes de decisión con enlace a los grupos', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    fixture.detectChanges();
    const kpi = (fixture.nativeElement as HTMLElement).querySelector('app-revisiones-pendientes-kpi');
    expect(kpi).toBeTruthy();
    expect(kpi?.textContent).toContain('Revisiones pendientes de decisión');
    expect(kpi?.querySelector('a')?.getAttribute('href')).toBe('/app/docente/grupos');
  });

  it('N-04: cada grupo muestra su período para distinguir dos grupos con el mismo nombre', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    ponerCursos(fixture, [
      curso({ id: 'g-1', code: 'SIS-101', nombrePeriodoAcademico: '2026-1' }),
      curso({ id: 'g-2', code: 'SIS-101', nombrePeriodoAcademico: '2026-2' }),
    ]);
    fixture.detectChanges();

    const filas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('tr[data-testid="overview-docente-curso-fila"]'));
    expect(filas.map((f) => f.textContent ?? '').map((t) => t.includes('2026-1') ? '2026-1' : t.includes('2026-2') ? '2026-2' : '')).toEqual(['2026-1', '2026-2']);
  });

  it('«Tomar Asistencia →» de la próxima clase abre directamente la sesión (accion=tomar), sin un segundo clic', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    fixture.componentRef.setInput('proximaClase', {
      materia: 'Programación I', codigo: 'SIS-101', idGrupo: 'g-9', subtitulo: 'Grupo 01', dia: 'Jueves', horaInicio: '09:00', horaFin: '11:00',
      fechaProxima: new Date(), enCurso: true, tiempoRestanteTexto: '¡En curso ahora!', tiempoDetalleBadge: 'Finaliza en 30 min', minutosRestantes: 0,
    });
    fixture.detectChanges();

    const enlace = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('a')).find((a) => (a.textContent ?? '').includes('Tomar Asistencia'));
    expect(enlace?.getAttribute('href')).toBe('/app/asistencia?courseId=g-9&accion=tomar');
  });
  it('cosmeticos 2026-12-20: el aviso de reclamos usa singular con 1 y plural con varios', () => {
    TestBed.configureTestingModule({ imports: [OverviewTeacherComponent], providers: [provideRouter([])] });
    const fixture = TestBed.createComponent(OverviewTeacherComponent);
    ponerCursos(fixture, []);
    const aviso = (): string => (fixture.nativeElement as HTMLElement).querySelector('h3.text-warning-900')?.textContent?.replace(/\s+/g, ' ').trim() ?? '';

    fixture.componentRef.setInput('pendingClaimsCount', 1);
    fixture.detectChanges();
    expect(aviso()).toBe('Tienes 1 reclamo de asistencia pendiente');

    fixture.componentRef.setInput('pendingClaimsCount', 3);
    fixture.detectChanges();
    expect(aviso()).toBe('Tienes 3 reclamos de asistencia pendientes');
  });
});
