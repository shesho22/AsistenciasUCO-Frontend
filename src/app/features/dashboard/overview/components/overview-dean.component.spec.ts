import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OverviewDeanComponent } from './overview-dean.component';
import { CoordinadorItem } from '../../../../core/models/role-management.model';
import { SIN_PROGRAMA_ASIGNADO } from '../../../../core/services/dean-management.service';

describe('OverviewDeanComponent (H-77 coordinadores sin programa)', () => {
    let fixture: ComponentFixture<OverviewDeanComponent>;

    const coord = (id: string, programaAcademico: string): CoordinadorItem => ({
        id,
        numeroIdentificacion: id,
        nombres: `Nombre ${id}`,
        apellidos: 'Apellido',
        correo: `${id}@uco.edu.co`,
        programaAcademico,
        facultad: 'Ingeniería',
        estado: 'ACTIVO',
    }) as CoordinadorItem;

    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;

    /** PAG-SERVIDOR lote 5: el padre entrega por separado la página con programa y la lista sin programa (filtro del servidor). */
    function crear(coordinadores: CoordinadorItem[]): void {
        const conPrograma = coordinadores.filter((c) => c.programaAcademico !== SIN_PROGRAMA_ASIGNADO);
        const sinPrograma = coordinadores.filter((c) => c.programaAcademico === SIN_PROGRAMA_ASIGNADO);
        fixture = TestBed.createComponent(OverviewDeanComponent);
        fixture.componentRef.setInput('coordinadores', conPrograma);
        fixture.componentRef.setInput('totalCoordinadores', conPrograma.length);
        fixture.componentRef.setInput('coordinadoresSinPrograma', sinPrograma);
        fixture.componentRef.setInput('totalSinPrograma', sinPrograma.length);
        fixture.detectChanges();
    }

    beforeEach(() => TestBed.configureTestingModule({ imports: [OverviewDeanComponent], providers: [provideRouter([])] }));

    it('la tabla de programas no incluye la fila «Sin Programa Asignado»; se presenta aparte', () => {
        crear([coord('a', 'Sistemas'), coord('b', SIN_PROGRAMA_ASIGNADO)]);

        const filas = Array.from(root().querySelectorAll('[data-testid="programa-coordinador-fila"]'));
        expect(filas).toHaveLength(1);
        expect(filas[0].textContent).toContain('Sistemas');
        expect(root().querySelector('[data-testid="programa-coordinador-fila"]')?.textContent).not.toContain(SIN_PROGRAMA_ASIGNADO);

        const aparte = root().querySelector('[data-testid="coordinadores-sin-programa"]');
        expect(aparte?.textContent).toContain('Coordinadores sin programa asignado (1)');
        expect(aparte?.textContent).toContain('b@uco.edu.co');
    });

    it('si todos los coordinadores tienen programa no aparece el bloque aparte', () => {
        crear([coord('a', 'Sistemas')]);
        expect(root().querySelector('[data-testid="coordinadores-sin-programa"]')).toBeNull();
    });

    it('si solo hay coordinadores sin programa la tabla muestra el estado vacío y el bloque aparte', () => {
        crear([coord('b', SIN_PROGRAMA_ASIGNADO)]);
        expect(root().querySelector('[data-testid="programa-coordinador-fila"]')).toBeNull();
        expect(root().textContent).toContain('No hay coordinadores asignados en esta facultad.');
        expect(root().querySelector('[data-testid="coordinadores-sin-programa"]')).not.toBeNull();
    });

    it('PAG-SERVIDOR lote 5: muestra el total del servidor en el paginador y reenvía página y tamaño al padre', () => {
        fixture = TestBed.createComponent(OverviewDeanComponent);
        fixture.componentRef.setInput('coordinadores', Array.from({ length: 15 }, (_, i) => coord(`c${i}`, `Programa ${i}`)));
        fixture.componentRef.setInput('totalCoordinadores', 40);
        fixture.detectChanges();
        const paginas: number[] = [];
        const tamanos: number[] = [];
        fixture.componentInstance.paginaChange.subscribe((p) => paginas.push(p));
        fixture.componentInstance.tamanoPaginaChange.subscribe((t) => tamanos.push(t));

        expect(root().querySelector('app-pagination')).not.toBeNull();
        expect(root().querySelectorAll('[data-testid="programa-coordinador-fila"]')).toHaveLength(15);
        const tabla = root().querySelector('app-tabla-datos') as HTMLElement;
        expect(tabla).not.toBeNull();
        const instancia = fixture.debugElement.query((d) => d.name === 'app-tabla-datos').componentInstance as {
            paginaChange: {
                emit(v: number): void;
            };
            tamanoPaginaChange: {
                emit(v: number): void;
            };
        };
        instancia.paginaChange.emit(2);
        instancia.tamanoPaginaChange.emit(30);
        expect(paginas).toEqual([2]);
        expect(tamanos).toEqual([30]);
    });
});
