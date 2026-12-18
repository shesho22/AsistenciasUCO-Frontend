import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OverviewStudentComponent } from './overview-student.component';
import { MateriaEstudianteItem } from '../../../../core/models/role-management.model';

/**
 * PF-20261215 (H-16 en el tablero): el porcentaje se calcula sobre las horas de todas las sesiones no canceladas
 * (programadas); la etiqueta de horas debe usar la misma base. En la prueba final el tablero decía «2 h de falta de
 * 74 h» (dictadas) junto a «2.63 %», que sale de 2/76 h programadas.
 */
function materia(horasProgramadas: number | null): MateriaEstudianteItem {
    return {
        id: 'asig-1',
        idGrupo: 'grp-1',
        claveGrupo: 'asig-1|grp-1',
        nombre: 'Desarrollo Web',
        grupo: 'Grupo 01',
        codigo: 'SIS-301',
        docente: 'Docente',
        aula: null,
        horario: null,
        creditos: 3,
        indicadores: {
            horasFalta: 2,
            horasDictadas: 74,
            porcentajeInasistencia: 2.63,
            codigoPermanencia: 'REGULAR',
        } as MateriaEstudianteItem['indicadores'],
        estado: 'Al día',
        horasProgramadas,
    };
}

describe('PF-20261215 tablero del estudiante: base de horas de la inasistencia', () => {
    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [OverviewStudentComponent], providers: [provideRouter([])] });
    });

    function texto(m: MateriaEstudianteItem): string {
        const fixture = TestBed.createComponent(OverviewStudentComponent);
        fixture.componentRef.setInput('materias', [m]);
        fixture.detectChanges();
        return ((fixture.nativeElement as HTMLElement).textContent ?? '').replace(/\s+/g, ' ');
    }

    it('con horas programadas usa esa base, la misma del porcentaje', () => {
        const t = texto(materia(76));
        expect(t).toContain('2 h de falta de 76 h programadas');
        expect(t).not.toContain('de falta de 74 h');
    });

    it('sin horas programadas cae a las dictadas y lo dice', () => {
        expect(texto(materia(null))).toContain('2 h de falta de 74 h dictadas');
    });
});
