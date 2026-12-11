import { ComponentFixture, TestBed } from '@angular/core/testing';
import { TeacherGruposListComponent } from './teacher-grupos-list.component';
import { Course } from '../../../../core/models/course.model';

// LB-001B.1B (DB source of truth cleanup, PLAN.md AS-IS #24): retiro de la lectura de
// Course.docenteName sintetizado en la tarjeta de listado de grupos.

describe('TeacherGruposListComponent', () => {
    let fixture: ComponentFixture<TeacherGruposListComponent>;

    const MARCADOR_DOCENTE = 'MARCADOR-DOCENTE-NO-DEBE-RENDERIZARSE';

    const course: Course = {
        id: 'crs-1',
        code: 'MAT-301',
        name: 'Matemática Avanzada III',
        section: 'Sección A',
        schedule: 'Lun, Mié 08:00 - 10:00 AM',
        room: 'Aula A-204',
        enrolledStudentsCount: 32,
        cupoMaximo: 35,
        docenteName: MARCADOR_DOCENTE,
        colorCategory: 'emerald',
    };

    /** PAG-SERVIDOR lote 1: la lista recibe la página y el total del servidor (aquí, todos los cursos en una página). */
    const ponerCursos = (cursos: Course[], total = cursos.length): void => {
        fixture.componentRef.setInput('courses', cursos);
        fixture.componentRef.setInput('totalGrupos', total);
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [TeacherGruposListComponent],
        });
        fixture = TestBed.createComponent(TeacherGruposListComponent);
    });

    it('no renderiza docenteName en la tarjeta del grupo', () => {
        ponerCursos([course]);
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(text).not.toContain(MARCADOR_DOCENTE);
    });

    describe('E2E H-32: columna de período', () => {
        it('dos grupos del mismo nombre se distinguen por su período; sin período muestra un guion', () => {
            ponerCursos([
                { ...course, id: 'crs-1', nombrePeriodoAcademico: '2026-2' },
                { ...course, id: 'crs-2', nombrePeriodoAcademico: '2026-1' },
                { ...course, id: 'crs-3', nombrePeriodoAcademico: null },
            ]);
            fixture.componentRef.setInput('isLoading', false);
            fixture.detectChanges();

            const el = fixture.nativeElement as HTMLElement;
            expect(Array.from(el.querySelectorAll('thead th')).map((th) => th.textContent?.trim())).toContain('Período');
            expect(Array.from(el.querySelectorAll('[data-testid="periodo-grupo"]')).map((td) => td.textContent?.trim())).toEqual(['2026-2', '2026-1', '—']);
        });
    });

    describe('CIERRE-W3I: total de estudiantes desde el servidor', () => {
        const total = (): string => ((fixture.nativeElement as HTMLElement).querySelector('[data-testid="total-estudiantes"]')?.textContent ?? '').trim();

        it('muestra el total que entrega el servidor, no la suma de enrolledStudentsCount de la lista', () => {
            ponerCursos([course, { ...course, id: 'crs-2', enrolledStudentsCount: 10 }]);
            fixture.componentRef.setInput('totalEstudiantes', 77);
            fixture.componentRef.setInput('isLoading', false);
            fixture.detectChanges();
            expect(total()).toBe('77');
        });

        it('un cero del servidor es un cero legitimo', () => {
            ponerCursos([course]);
            fixture.componentRef.setInput('totalEstudiantes', 0);
            fixture.componentRef.setInput('isLoading', false);
            fixture.detectChanges();
            expect(total()).toBe('0');
        });

        it('H-76: "Grupos Habilitados" muestra «—» mientras no llega el resumen y el total del servidor después', () => {
            const grupos = (): string => ((fixture.nativeElement as HTMLElement).querySelector('[data-testid="total-grupos"]')?.textContent ?? '').trim();
            ponerCursos([]);
            fixture.componentRef.setInput('gruposHabilitados', null);
            fixture.detectChanges();
            expect(grupos()).toBe('—');
            fixture.componentRef.setInput('gruposHabilitados', 0);
            fixture.detectChanges();
            expect(grupos()).toBe('0');
            fixture.componentRef.setInput('gruposHabilitados', 42);
            fixture.detectChanges();
            expect(grupos()).toBe('42');
        });

        it('mientras no llega o si falla muestra «—» y no una suma local', () => {
            ponerCursos([course]);
            fixture.componentRef.setInput('totalEstudiantes', null);
            fixture.componentRef.setInput('isLoading', false);
            fixture.detectChanges();
            expect(total()).toBe('—');
        });
    });

    it('DEC-065 (4): el docente no ve la acción "Nuevo grupo"', () => {
        ponerCursos([course]);
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[data-testid="nuevo-grupo"]')).toBeNull();
        expect(el.textContent).not.toContain('Nuevo grupo');
    });


    // LB-001B.5A: sin aula (HorarioDocente no la entrega) y sin QR de sesión (sin contrato).
    it('no presenta aula ni permite buscar por aula', () => {
        ponerCursos([course]);
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(text).not.toContain('A-204');
        expect(text).not.toContain('Aula');
    });

    it('tolera cursos sin room (Course.room opcional) sin lanzar', () => {
        const { room, ...sinAula } = course;
        ponerCursos([sinAula]);
        fixture.componentRef.setInput('isLoading', false);

        expect(() => fixture.detectChanges()).not.toThrow();
        expect((fixture.nativeElement as HTMLElement).querySelectorAll('tr[data-testid="grupo-fila"]')).toHaveLength(1);
    });

    it('emite seleccionarGrupo al pulsar el nombre del grupo o «Ver Grupo» en su fila', () => {
        vi.spyOn(fixture.componentInstance.seleccionarGrupo, 'emit').mockReturnValue(undefined);
        ponerCursos([course]);
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        const fila = (fixture.nativeElement as HTMLElement).querySelector('tr[data-testid="grupo-fila"]') as HTMLElement;
        (fila.querySelector('td button') as HTMLButtonElement).click();
        (fila.querySelector('[data-testid="ver-grupo-crs-1"] button') as HTMLButtonElement).click();

        expect(fixture.componentInstance.seleccionarGrupo.emit).toHaveBeenCalledTimes(2);
        expect(fixture.componentInstance.seleccionarGrupo.emit).toHaveBeenCalledWith(course);
    });

    describe('bloque E: tabla de grupos', () => {
        const filas = (): NodeListOf<HTMLTableRowElement> => (fixture.nativeElement as HTMLElement).querySelectorAll('tr[data-testid="grupo-fila"]');

        it('renderiza una tabla con una fila por grupo y sin tarjetas', () => {
            ponerCursos([course, { ...course, id: 'crs-2', name: 'Bases de Datos' }]);
            fixture.componentRef.setInput('isLoading', false);
            fixture.detectChanges();

            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('app-tabla-datos table')).toBeTruthy();
            expect(el.querySelector('app-card')).toBeNull();
            expect(filas().length).toBe(2);
            expect(filas()[0].textContent).toContain('MAT-301');
            expect(filas()[0].textContent).toContain('32 / 35 cupos');
            expect(filas()[0].textContent).toContain('Lun, Mié 08:00 - 10:00 AM');
        });

        it('PAG-SERVIDOR: pinta la página del servidor, usa su total y avisa los cambios de página, tamaño y búsqueda', () => {
            const pagina = Array.from({ length: 15 }, (_, i) => ({ ...course, id: `crs-${i}`, name: `Grupo ${i}` }));
            const paginas: number[] = [];
            const tamanos: number[] = [];
            const busquedas: string[] = [];
            fixture.componentInstance.paginaChange.subscribe((n) => paginas.push(n));
            fixture.componentInstance.tamanoPaginaChange.subscribe((n) => tamanos.push(n));
            fixture.componentInstance.searchQuery.subscribe((q: string) => busquedas.push(q));
            ponerCursos(pagina, 17);
            fixture.componentRef.setInput('isLoading', false);
            fixture.detectChanges();
            expect(filas().length).toBe(15);
            const tabla = fixture.debugElement.query((de) => de.name === 'app-tabla-datos');
            expect(tabla.componentInstance.totalItems()).toBe(17);

            tabla.triggerEventHandler('paginaChange', 2);
            tabla.triggerEventHandler('tamanoPaginaChange', 30);
            const input = (fixture.nativeElement as HTMLElement).querySelector('input[type="text"]') as HTMLInputElement;
            input.value = 'grupo 1';
            input.dispatchEvent(new Event('input'));
            fixture.detectChanges();

            expect(paginas).toEqual([2]);
            expect(tamanos).toEqual([30]);
            expect(busquedas).toEqual(['grupo 1']);
            // La lista no filtra en el navegador: sigue mostrando la página que entregó el servidor.
            expect(filas().length).toBe(15);
        });

        it('mientras carga no pinta filas de grupos', () => {
            ponerCursos([course]);
            fixture.componentRef.setInput('isLoading', true);
            fixture.detectChanges();
            expect(filas().length).toBe(0);
            expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="tabla-datos-esqueleto"]')).toBeTruthy();
        });
    });

    it('HU058: el nivel formativo usa el catálogo real, se avisa al padre y el tipo se muestra en la fila', () => {
        const pregrado: Course = { ...course, id: 'crs-pre', name: 'Cálculo', idTipoPrograma: 'TP-PRE', nombreTipoPrograma: 'pregrado' };
        const postgrado: Course = { ...course, id: 'crs-pos', name: 'Analítica', idTipoPrograma: 'TP-POS', nombreTipoPrograma: 'postgrado' };
        ponerCursos([pregrado, postgrado]);
        fixture.componentRef.setInput('tiposPrograma', [
            { id: 'TP-PRE', codigo: 'PRE', nombre: 'pregrado' },
            { id: 'TP-POS', codigo: 'POS', nombre: 'postgrado' },
        ]);
        const niveles: string[] = [];
        fixture.componentInstance.nivelFormativo.subscribe((n: string) => niveles.push(n));
        fixture.detectChanges();

        const host = fixture.nativeElement as HTMLElement;
        const select = host.querySelector('select[aria-label="Nivel formativo"]') as HTMLSelectElement;
        expect(Array.from(select.options).map((o) => o.textContent?.trim())).toEqual(['Todos los niveles', 'pregrado', 'postgrado']);
        expect(host.textContent).toContain('postgrado');

        select.value = select.options[2].value;
        select.dispatchEvent(new Event('change'));
        expect(niveles).toEqual(['TP-POS']);
    });

    it('HU058: sin catálogo de tipos de programa no muestra el filtro', () => {
        ponerCursos([course]);
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).querySelector('select[aria-label="Nivel formativo"]')).toBeNull();
    });

    it('F-DOC-S01: una busqueda sin resultados muestra el mensaje de estado vacio, no una lista en blanco', () => {
        ponerCursos([]);
        fixture.componentRef.setInput('searchQuery', 'zzqinexistente');
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        const vacio = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="grupos-vacio"]');
        expect(vacio?.textContent).toContain('Ningún grupo coincide');
        expect((fixture.nativeElement as HTMLElement).querySelectorAll('tr[data-testid="grupo-fila"]')).toHaveLength(0);
    });

    it('F-DOC-S01: sin grupos asignados indica que aun no hay grupos', () => {
        ponerCursos([]);
        fixture.componentRef.setInput('isLoading', false);
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="grupos-vacio"]')?.textContent).toContain('Aún no tienes grupos');
    });
    describe('decisiones por inasistencia pendientes', () => {
        const otro: Course = { ...course, id: 'crs-2', name: 'Bases de Datos', section: 'Grupo 02' };
        const el = (): HTMLElement => fixture.nativeElement as HTMLElement;
        const montar = (decisiones: Map<string, number>, grupos: {
            idGrupo: string;
            etiqueta: string;
            total: number;
        }[] = []) => {
            ponerCursos([course, otro]);
            fixture.componentRef.setInput('isLoading', false);
            fixture.componentRef.setInput('decisionesPorGrupo', decisiones);
            fixture.componentRef.setInput('gruposConDecisiones', grupos);
            fixture.detectChanges();
        };

        it('sin decisiones pendientes no muestra aviso ni marcas', () => {
            montar(new Map());
            expect(el().querySelector('[data-testid="aviso-decisiones-pendientes"]')).toBeNull();
            expect(el().querySelector('[data-testid^="decisiones-grupo-"]')).toBeNull();
        });

        it('el aviso nombra cada grupo con su total (aunque no esté en la página) y la fila del grupo lleva la marca', () => {
            montar(new Map([['crs-2', 1], ['crs-1', 3], ['otra-pagina', 5]]), [
                { idGrupo: 'crs-1', etiqueta: 'Matemática Avanzada III · Sección A', total: 3 },
                { idGrupo: 'otra-pagina', etiqueta: 'Física · Grupo 09', total: 5 },
            ]);
            const filasAviso = Array.from(el().querySelectorAll('tr[data-testid="aviso-decisiones-fila"]')).map((f) => Array.from(f.querySelectorAll('td')).slice(0, 2).map((td) => td.textContent?.replace(/\s+/g, ' ').trim()));
            expect(filasAviso).toEqual([['Matemática Avanzada III · Sección A', '3'], ['Física · Grupo 09', '5']]);
            expect(el().querySelector('[data-testid="ir-decisiones-crs-1"]')?.getAttribute('aria-label')).toBe('Decidir en Matemática Avanzada III · Sección A');
            expect(el().querySelector('[data-testid="decisiones-grupo-crs-1"]')?.textContent?.trim()).toBe('3 decisiones pendientes');
            expect(el().querySelector('[data-testid="decisiones-grupo-crs-2"]')?.textContent?.trim()).toBe('1 decisión pendiente');
        });

        it('el aviso emite el id del grupo y la marca de la fila emite el curso, sin abrir la toma de asistencia', () => {
            montar(new Map([['crs-1', 2]]), [{ idGrupo: 'crs-1', etiqueta: 'Matemática Avanzada III · Sección A', total: 2 }]);
            const ids: string[] = [];
            const vistos: Course[] = [];
            const seleccionados: Course[] = [];
            fixture.componentInstance.verDecisionesDeGrupo.subscribe((id) => ids.push(id));
            fixture.componentInstance.verDecisiones.subscribe((c) => vistos.push(c));
            fixture.componentInstance.seleccionarGrupo.subscribe((c) => seleccionados.push(c));

            (el().querySelector('[data-testid="ir-decisiones-crs-1"]') as HTMLButtonElement).click();
            (el().querySelector('[data-testid="decisiones-grupo-crs-1"]') as HTMLButtonElement).click();

            expect(ids).toEqual(['crs-1']);
            expect(vistos.map((c) => c.id)).toEqual(['crs-1']);
            expect(seleccionados).toEqual([]);
        });
    });
});
