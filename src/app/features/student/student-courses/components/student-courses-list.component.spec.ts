import { TestBed } from '@angular/core/testing';
import { StudentCoursesListComponent } from './student-courses-list.component';
import { crearMateria } from '../../../../core/testing/student-portal.fixtures';
import { IndicadoresAsistenciaResponse } from '../../../../core/models/indicadores-asistencia.model';
import { ResumenMateriasEstudiante } from '../../../../core/models/role-management.model';

const indicadores = (parcial: Partial<IndicadoresAsistenciaResponse> = {}): IndicadoresAsistenciaResponse => ({
    sesionesEjecutadas: 10, horasDictadas: 20, horasAsistidas: 16, horasFalta: 3, horasExcusa: 1, horasSinRegistro: 0,
    porcentajeInasistencia: 15, porcentajeAsistencia: 80, codigoPermanencia: 'RIESGO', umbralAdvertencia: 15, umbralPerdida: 20,
    ...parcial,
});

describe('StudentCoursesListComponent — indicadores por horas (CULM-001 B.2)', () => {
    function render(materias = [crearMateria({ indicadores: indicadores() })]) {
        const fixture = TestBed.configureTestingModule({ imports: [StudentCoursesListComponent] }).createComponent(StudentCoursesListComponent);
        fixture.componentRef.setInput('materias', materias);
        fixture.detectChanges();
        return fixture;
    }
    const texto = (f: {
        nativeElement: HTMLElement;
    }) => f.nativeElement.textContent!.replace(/\s+/g, ' ');

    it('H-18 una matrícula no activa muestra el nombre del estado del backend, sin acciones, y la activa conserva «Ver Detalle»', () => {
        const f = render([
            crearMateria({ nombre: 'Activa', claveGrupo: 'a:1', esMatriculaActiva: true, nombreEstadoMatricula: 'Activa' }),
            crearMateria({ nombre: 'Sin dato', claveGrupo: 'b:1' }),
            crearMateria({ nombre: 'Cancelada', claveGrupo: 'c:1', esMatriculaActiva: false, codigoEstadoMatricula: 'CI', nombreEstadoMatricula: 'Cancelada por inasistencia' }),
            crearMateria({ nombre: 'Retirada', claveGrupo: 'd:1', esMatriculaActiva: false }),
        ]);
        const filas = Array.from((f.nativeElement as HTMLElement).querySelectorAll('[data-testid="materia-fila"]'));
        expect(filas.length).toBe(4);
        expect(filas[0].textContent).toContain('Ver Detalle');
        expect(filas[0].querySelector('[data-testid="materia-estado-matricula"]')).toBeNull();
        expect(filas[1].textContent).toContain('Ver Detalle');
        expect(filas[2].textContent).not.toContain('Ver Detalle');
        expect(filas[2].querySelector('[data-testid="materia-estado-matricula"]')?.textContent).toContain('Cancelada por inasistencia');
        expect(filas[2].querySelector('[data-testid="materia-solo-lectura"]')).not.toBeNull();
        expect(filas[3].querySelector('[data-testid="materia-estado-matricula"]')?.textContent).toContain('Sin matrícula activa');
    });

    it('B2-F-16 muestra el % de inasistencia por horas y las horas de falta sobre las dictadas', () => {
        const t = texto(render());
        expect(t).toContain('15% de inasistencia');
        expect(t).toContain('3 h de falta de 20 h dictadas');
    });

    it('H-16: con horas programadas, la etiqueta usa la misma base que el porcentaje (programadas) y no las dictadas', () => {
        const t = texto(render([crearMateria({ indicadores: indicadores({ horasFalta: 2, horasDictadas: 62 }), horasProgramadas: 70 })]));
        expect(t).toContain('2 h de falta de 70 h programadas');
        expect(t).not.toContain('de falta de 62 h dictadas');
    });

    it('B2-F-16 el semaforo sale de codigoPermanencia y de los umbrales del backend', () => {
        const fixture = render();
        expect(fixture.nativeElement.querySelector('[data-testid="semaforo-asistencia"]')!.textContent).toContain('En riesgo');
        expect(texto(fixture)).toContain('Advertencia desde 15%');
        expect(texto(fixture)).toContain('pérdida desde 20%');
    });

    it('B2-F-16 un % por encima de 15 sin codigoPermanencia no inventa semaforo (sin umbrales 85/75 en el cliente)', () => {
        const fixture = render([crearMateria({ indicadores: indicadores({ codigoPermanencia: null, porcentajeInasistencia: 40 }) })]);
        expect(fixture.nativeElement.querySelector('[data-testid="semaforo-asistencia"]')).toBeNull();
        expect((fixture.componentInstance as unknown as Record<string, unknown>)['getProgressColor']).toBeUndefined();
    });

    it('B2-F-16 sin indicadores muestra "No disponible" sin NaN', () => {
        const fixture = render([crearMateria()]);
        expect(fixture.nativeElement.querySelector('[data-testid="asistencia-no-disponible"]')).not.toBeNull();
        expect(texto(fixture)).not.toContain('NaN');
    });

    it('F3-EST-02 muestra creditos y caracter de la asignatura cuando el backend los informa', () => {
        const fixture = render([crearMateria({ creditos: 3, caracter: 'Obligatoria' })]);
        expect(fixture.nativeElement.querySelector('[data-testid="materia-creditos-caracter"]')!.textContent.replace(/\s+/g, ' ')).toContain('3 créditos · Obligatoria');
    });

    it('F3-EST-02 sin creditos ni caracter no pinta la linea', () => {
        const fixture = render([crearMateria({ creditos: null, caracter: null })]);
        expect(fixture.nativeElement.querySelector('[data-testid="materia-creditos-caracter"]')).toBeNull();
    });

    it('B2-F-17 el boton "Registrar asistencia con PIN" emite registrarConPin y mide 44 px', () => {
        const fixture = render();
        const emitido = vi.fn().mockName('pin');
        fixture.componentInstance.registrarConPin.subscribe(emitido);
        const boton = fixture.nativeElement.querySelector('[data-testid="registrar-con-pin"]') as HTMLButtonElement;
        expect(boton.textContent).toContain('Registrar asistencia con PIN');
        expect(boton.className).toContain('min-h-[44px]');
        boton.click();
        expect(emitido).toHaveBeenCalledTimes(1);
    });
});

describe('StudentCoursesListComponent: paginacion y vacio (F-EST-013, F-EST-015, PAG-SERVIDOR lote 1)', () => {
    it('pinta la página del servidor con su total y el estado vacío es compacto, de ancho completo y sin columnas', () => {
        const fixture = TestBed.createComponent(StudentCoursesListComponent);
        fixture.componentRef.setInput('isLoading', false);
        fixture.componentRef.setInput('materias', []);
        fixture.detectChanges();
        const vacio = fixture.nativeElement.querySelector('[data-testid="materias-vacio"]') as HTMLElement;
        expect(vacio.className).toContain('py-6');
        expect(vacio.className).not.toContain('col-span');

        const paginas: number[] = [];
        const tamanos: number[] = [];
        fixture.componentInstance.paginaChange.subscribe((n) => paginas.push(n));
        fixture.componentInstance.tamanoChange.subscribe((n) => tamanos.push(n));
        fixture.componentRef.setInput('materias', Array.from({ length: 12 }, (_, i) => crearMateria({ claveGrupo: `g-${i}`, nombre: `Materia ${i}` })));
        fixture.componentRef.setInput('totalMaterias', 15);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelectorAll('[data-testid="materia-fila"]')).toHaveLength(12);
        const paginacion = fixture.debugElement.query((de) => de.name === 'app-pagination');
        expect(paginacion).not.toBeNull();
        paginacion.triggerEventHandler('pageChange', 2);
        paginacion.triggerEventHandler('pageSizeChange', 24);
        expect(paginas).toEqual([2]);
        expect(tamanos).toEqual([24]);
    });
});

describe('StudentCoursesListComponent: busqueda de materias (HU007, CERT-CULM001, PAG-SERVIDOR lote 1)', () => {
    function render(busqueda = '', materias = [crearMateria({ claveGrupo: 'g-1', nombre: 'Cálculo Diferencial', codigo: 'MAT-101' })]) {
        const fixture = TestBed.createComponent(StudentCoursesListComponent);
        fixture.componentRef.setInput('isLoading', false);
        fixture.componentRef.setInput('materias', materias);
        fixture.componentRef.setInput('totalMaterias', materias.length);
        fixture.componentRef.setInput('busqueda', busqueda);
        fixture.detectChanges();
        return fixture;
    }

    it('muestra el campo de busqueda con su etiqueta accesible y un tope de 100 caracteres', () => {
        const fixture = render();
        const input = fixture.nativeElement.querySelector('[data-testid="buscar-materia"]') as HTMLInputElement;
        expect(input).not.toBeNull();
        expect(input.getAttribute('aria-label')).toContain('Buscar materia');
        expect(input.getAttribute('maxlength')).toBe('100');
    });

    it('el texto se avisa al padre (el servidor busca sin tildes) y la lista no filtra en el navegador', () => {
        const fixture = render();
        const textos: string[] = [];
        fixture.componentInstance.busquedaChange.subscribe((q) => textos.push(q));
        const input = fixture.nativeElement.querySelector('[data-testid="buscar-materia"]') as HTMLInputElement;
        input.value = 'quimica';
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(textos).toEqual(['quimica']);
        expect(fixture.nativeElement.querySelectorAll('[data-testid="materia-fila"]')).toHaveLength(1);
    });

    it('con búsqueda muestra el total del servidor y, sin coincidencias, un aviso en lugar de "sin asignaturas"', () => {
        const conResultado = render('calculo');
        expect(conResultado.nativeElement.querySelector('[data-testid="resultado-busqueda"]').textContent).toContain('1 materia encontrada');

        const sinResultado = render('quimica', []);
        expect(sinResultado.nativeElement.querySelector('[data-testid="sin-coincidencias"]').textContent).toContain('quimica');
        expect(sinResultado.nativeElement.querySelector('[data-testid="materias-vacio"]')).toBeNull();
        // El campo sigue visible para poder corregir la búsqueda.
        expect(sinResultado.nativeElement.querySelector('[data-testid="buscar-materia"]')).not.toBeNull();
    });
});

describe('StudentCoursesListComponent: barra de horas de la materia (HU019)', () => {
    function render(materia: ReturnType<typeof crearMateria>) {
        const fixture = TestBed.createComponent(StudentCoursesListComponent);
        fixture.componentRef.setInput('isLoading', false);
        fixture.componentRef.setInput('materias', [materia]);
        fixture.detectChanges();
        return fixture;
    }
    const el = (fixture: ReturnType<typeof render>, testid: string) => fixture.nativeElement.querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
    const ancho = (fixture: ReturnType<typeof render>, testid: string) => Number.parseFloat(el(fixture, testid)!.style.width);

    it('muestra las horas asistidas, dictadas y programadas con una barra proporcional', () => {
        // 16 h asistidas de 20 h dictadas; el grupo tiene 40 h programadas.
        const fixture = render(crearMateria({ creditos: 3, indicadores: indicadores(), horasProgramadas: 40, sesionesProgramadas: 20 }));

        const leyenda = el(fixture, 'leyenda-horas')!.textContent!.replace(/\s+/g, ' ');
        expect(leyenda).toContain('16 h asistidas');
        expect(leyenda).toContain('20 h dictadas a la fecha');
        expect(leyenda).toContain('40 h programadas');
        expect(ancho(fixture, 'tramo-dictadas')).toBe(50);
        expect(ancho(fixture, 'tramo-asistidas')).toBe(40);
        expect(el(fixture, 'avance-curso')!.textContent).toContain('50% del curso dictado');
        // Los créditos siguen en la misma tarjeta.
        expect(el(fixture, 'materia-creditos-caracter')!.textContent).toContain('3 créditos');
    });

    it('la barra tiene texto alternativo con los tres valores y no depende del color', () => {
        const fixture = render(crearMateria({ indicadores: indicadores({ horasAsistidas: 0.33, horasDictadas: 4.97 }), horasProgramadas: 8.97 }));

        const barra = el(fixture, 'barra-horas-tramos')!;
        expect(barra.getAttribute('role')).toBe('img');
        expect(barra.getAttribute('aria-label')).toBe('Asististe a 20 min de 4 h 58 min dictadas. El grupo tiene 8 h 58 min programadas.');
        expect(el(fixture, 'avance-curso')!.textContent).toContain('55% del curso dictado');
        expect(el(fixture, 'leyenda-horas')!.querySelectorAll('li')).toHaveLength(3);
    });

    it('los tramos nunca pasan de 100 % ni el asistido sobresale del dictado', () => {
        const fixture = render(crearMateria({ indicadores: indicadores({ horasAsistidas: 30, horasDictadas: 25 }), horasProgramadas: 20 }));

        expect(ancho(fixture, 'tramo-dictadas')).toBe(100);
        expect(ancho(fixture, 'tramo-asistidas')).toBe(100);
        expect(el(fixture, 'avance-curso')!.textContent).toContain('100% del curso dictado');

        const parcial = render(crearMateria({ indicadores: indicadores({ horasAsistidas: 12, horasDictadas: 10 }), horasProgramadas: 40 }));
        expect(ancho(parcial, 'tramo-dictadas')).toBe(25);
        expect(ancho(parcial, 'tramo-asistidas')).toBe(25);
    });

    it('sin horas programadas no dibuja la barra y lo dice; con cero explica que no hay sesiones', () => {
        const sinDato = render(crearMateria({ indicadores: indicadores() }));
        expect(el(sinDato, 'barra-horas-tramos')).toBeNull();
        expect(el(sinDato, 'avance-curso')).toBeNull();
        expect(el(sinDato, 'horas-programadas-no-disponible')!.textContent).toContain('no disponible');

        const sinSesiones = render(crearMateria({ indicadores: indicadores({ horasAsistidas: 0, horasDictadas: 0 }), horasProgramadas: 0 }));
        expect(el(sinSesiones, 'barra-horas-tramos')).toBeNull();
        expect(el(sinSesiones, 'horas-sin-sesiones')!.textContent).toContain('aún no tiene sesiones programadas');
        expect(sinSesiones.nativeElement.textContent).not.toContain('NaN');
    });

    it('sin indicadores no muestra el bloque de horas', () => {
        const fixture = render(crearMateria({ horasProgramadas: 40 }));

        expect(el(fixture, 'barra-horas')).toBeNull();
        expect(el(fixture, 'asistencia-no-disponible')).not.toBeNull();
    });
});

describe('StudentCoursesListComponent — tarjetas del resumen del backend (CIERRE-W2B)', () => {
    function render(resumen: ResumenMateriasEstudiante | null) {
        const fixture = TestBed.configureTestingModule({ imports: [StudentCoursesListComponent] }).createComponent(StudentCoursesListComponent);
        fixture.componentRef.setInput('materias', [crearMateria(), crearMateria({ idGrupo: 'g-2', claveGrupo: 'a:g-2' })]);
        fixture.componentRef.setInput('resumen', resumen);
        fixture.detectChanges();
        return fixture;
    }
    const el = (f: {
        nativeElement: HTMLElement;
    }, id: string) => f.nativeElement.querySelector(`[data-testid="${id}"]`);

    it('muestra las cifras que entrega el backend, aunque difieran de las filas visibles (no las recuenta)', () => {
        const fixture = render({ totalMaterias: 5, materiasEnRiesgo: 2, totalHorasFalta: 7.25, totalCreditos: 14 });

        expect(el(fixture, 'resumen-total-materias')!.textContent!.trim()).toBe('5');
        expect(fixture.nativeElement.textContent).toContain('7 h 15 min');
        expect(el(fixture, 'riesgo-no-disponible')).toBeNull();
        expect(el(fixture, 'horas-falta-no-disponible')).toBeNull();
    });

    it('sin resumen todas las tarjetas dicen "No disponible" (ni 0 ni el numero de filas)', () => {
        const fixture = render(null);

        expect(el(fixture, 'materias-no-disponible')).not.toBeNull();
        expect(el(fixture, 'riesgo-no-disponible')).not.toBeNull();
        expect(el(fixture, 'horas-falta-no-disponible')).not.toBeNull();
        expect(el(fixture, 'resumen-total-materias')).toBeNull();
    });

    it('con materias en riesgo nulo (sin umbrales) solo esa tarjeta dice "No disponible"', () => {
        const fixture = render({ totalMaterias: 2, materiasEnRiesgo: null, totalHorasFalta: 0, totalCreditos: 6 });

        expect(el(fixture, 'riesgo-no-disponible')).not.toBeNull();
        expect(el(fixture, 'horas-falta-no-disponible')).toBeNull();
        expect(el(fixture, 'resumen-total-materias')!.textContent!.trim()).toBe('2');
    });

    it('cero en riesgo es un dato real, no "No disponible"', () => {
        const fixture = render({ totalMaterias: 2, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 6 });

        expect(el(fixture, 'riesgo-no-disponible')).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('0 min');
    });
});
