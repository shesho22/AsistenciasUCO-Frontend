import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { OverviewStudentComponent } from './overview-student.component';
import { OverviewHeroComponent } from './overview-hero.component';
import { TeacherGruposListComponent } from '../../../teacher/teacher-grupos/components/teacher-grupos-list.component';
import { OverviewTeacherComponent } from './overview-teacher.component';
import { MENSAJES_UI, CodigoMensajeUi } from '../../../../core/messages/mensajes-ui';
import { registrarTextoCatalogo, reiniciarCatalogoMensajesUi } from '../../../../core/messages/catalogo-mensajes-ui';

/**
 * DEUDA-001 P4a, TD-113: el rótulo del período de los tableros del estudiante y del docente sale del catálogo
 * (`MENSAJES_UI`) y ya no es el literal "Semestre 2026-II". Por la decisión del plan (2.2) el texto es
 * «Periodo académico vigente» mientras el resumen no traiga el nombre del período.
 */
const ROTULO_PERIODO = 'Periodo académico vigente';

function codigoDelTexto(texto: string): CodigoMensajeUi | undefined {
    return (Object.keys(MENSAJES_UI) as CodigoMensajeUi[]).find((codigo) => MENSAJES_UI[codigo] === texto);
}

describe('DEUDA-001 P4a TD-113: rótulo del período en los tableros', () => {
    afterEach(() => reiniciarCatalogoMensajesUi());

    it('el catálogo MENSAJES_UI define «Periodo académico vigente»', () => {
        expect(codigoDelTexto(ROTULO_PERIODO), 'texto del rótulo en MENSAJES_UI').toBeDefined();
    });

    const casos = [
        { nombre: 'estudiante', crear: () => TestBed.createComponent(OverviewStudentComponent) },
        { nombre: 'docente', crear: () => TestBed.createComponent(OverviewTeacherComponent) },
    ];

    for (const caso of casos) {
        describe(`tablero del ${caso.nombre}`, () => {
            beforeEach(() => {
                TestBed.configureTestingModule({
                    imports: [OverviewStudentComponent, OverviewTeacherComponent],
                    providers: [provideRouter([])],
                });
            });

            it('muestra «Periodo académico vigente» y no el literal «Semestre 2026-II»', () => {
                const fixture = caso.crear();
                fixture.detectChanges();
                const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

                expect(texto).toContain(ROTULO_PERIODO);
                expect(texto).not.toContain('Semestre 2026-II');
            });

            it('el rótulo viene del catálogo: si el catálogo entrega otro texto, es el que se pinta', () => {
                const codigo = codigoDelTexto(ROTULO_PERIODO);
                expect(codigo, 'código del rótulo en MENSAJES_UI').toBeDefined();
                registrarTextoCatalogo(codigo as string, 'Texto del catálogo remoto del período');

                const fixture = caso.crear();
                fixture.detectChanges();
                const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

                expect(texto).toContain('Texto del catálogo remoto del período');
                expect(texto).not.toContain(ROTULO_PERIODO);
            });
        });
    }
});

/** PB-01: sin periodo vigente (o en el siguiente) un semestre escrito a mano en la cabecera sería falso. */
describe('PB-01: las cabeceras no llevan un semestre escrito a mano', () => {
    const SEMESTRE_FIJO = /20\d{2}\s*-\s*(?:I{1,2}|[12])\b/;

    it('bienvenida del panel principal', () => {
        TestBed.configureTestingModule({ imports: [OverviewHeroComponent], providers: [provideRouter([])] });
        const fixture = TestBed.createComponent(OverviewHeroComponent);
        fixture.componentRef.setInput('userName', 'Ana');
        fixture.componentRef.setInput('userRole', 'DOCENTE');
        fixture.componentRef.setInput('institutionName', 'UCO');
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).textContent).not.toMatch(SEMESTRE_FIJO);
    });

    it('listado de grupos del docente', () => {
        TestBed.configureTestingModule({ imports: [TeacherGruposListComponent] });
        const fixture = TestBed.createComponent(TeacherGruposListComponent);
        fixture.componentRef.setInput('courses', []);
        fixture.componentRef.setInput('totalGrupos', 0);
        fixture.detectChanges();

        expect((fixture.nativeElement as HTMLElement).textContent).not.toMatch(SEMESTRE_FIJO);
    });
});
