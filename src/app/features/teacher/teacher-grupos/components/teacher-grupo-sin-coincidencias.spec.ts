import { TestBed } from '@angular/core/testing';
import { of } from 'rxjs';
import { TeacherGrupoEstudiantesComponent } from './teacher-grupo-estudiantes.component';
import { TeacherGrupoSabanaComponent } from './teacher-grupo-sabana.component';
import { TeacherAttendanceSummaryService } from '../../../../core/services/teacher-attendance-summary.service';
import { TeacherMatrizAsistenciaService } from '../../../../core/services/teacher-matriz-asistencia.service';
import { MENSAJES_UI, CodigoMensajeUi } from '../../../../core/messages/mensajes-ui';
import { registrarTextoCatalogo, reiniciarCatalogoMensajesUi } from '../../../../core/messages/catalogo-mensajes-ui';

/**
 * DEUDA-001 P4a, TD-113: «Ningún estudiante del grupo coincide con la búsqueda.» sale de `MENSAJES_UI` tanto en la
 * lista de estudiantes como en la planilla (sábana) del docente; ningún literal queda en las plantillas.
 */
const TEXTO = 'Ningún estudiante del grupo coincide con la búsqueda.';
const SENTINELA = 'Sin coincidencias (texto del catálogo remoto)';

function codigoDelTexto(texto: string): CodigoMensajeUi | undefined {
    return (Object.keys(MENSAJES_UI) as CodigoMensajeUi[]).find((codigo) => MENSAJES_UI[codigo] === texto);
}

describe('DEUDA-001 P4a TD-113: texto de búsqueda sin coincidencias del docente', () => {
    afterEach(() => reiniciarCatalogoMensajesUi());

    it('MENSAJES_UI define el texto de «ningún estudiante coincide con la búsqueda»', () => {
        expect(codigoDelTexto(TEXTO), 'texto en MENSAJES_UI').toBeDefined();
    });

    describe('lista de estudiantes', () => {
        function crear() {
            TestBed.configureTestingModule({ imports: [TeacherGrupoEstudiantesComponent] });
            const fixture = TestBed.createComponent(TeacherGrupoEstudiantesComponent);
            fixture.componentRef.setInput('busqueda', 'zzz');
            fixture.componentRef.setInput('estudiantes', []);
            return fixture;
        }

        it('muestra el texto del catálogo cuando la búsqueda no tiene resultados', () => {
            const fixture = crear();
            fixture.detectChanges();
            expect((fixture.nativeElement as HTMLElement).textContent).toContain(TEXTO);
        });

        it('el texto viene del catálogo (no de un literal en la plantilla)', () => {
            const codigo = codigoDelTexto(TEXTO);
            expect(codigo, 'código en MENSAJES_UI').toBeDefined();
            registrarTextoCatalogo(codigo as string, SENTINELA);
            const fixture = crear();
            fixture.detectChanges();
            const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

            expect(texto).toContain(SENTINELA);
            expect(texto).not.toContain(TEXTO);
        });
    });

    describe('planilla (sábana)', () => {
        function crear() {
            const resumen = {
                consultarResumen: vi.fn().mockName("TeacherAttendanceSummaryService.consultarResumen")
            };
            resumen.consultarResumen.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 50, totalElementos: 0, totalPaginas: 0 }) as never);
            const matriz = {
                consultarMatriz: vi.fn().mockName("TeacherMatrizAsistenciaService.consultarMatriz")
            };
            matriz.consultarMatriz.mockReturnValue(of({ exitoso: true, sesiones: [], elementos: [], numeroPagina: 1, tamanoPagina: 50, totalElementos: 0, totalPaginas: 0 }) as never);
            TestBed.configureTestingModule({
                imports: [TeacherGrupoSabanaComponent],
                providers: [
                    { provide: TeacherAttendanceSummaryService, useValue: resumen },
                    { provide: TeacherMatrizAsistenciaService, useValue: matriz },
                ],
            });
            const fixture = TestBed.createComponent(TeacherGrupoSabanaComponent);
            fixture.componentRef.setInput('grupoId', 'grp-1');
            fixture.componentRef.setInput('sessions', []);
            fixture.componentRef.setInput('cargando', false);
            fixture.detectChanges();
            (fixture.componentInstance as unknown as {
                busqueda: {
                    set(v: string): void;
                };
            }).busqueda.set('zzz');
            return fixture;
        }

        it('muestra el texto del catálogo cuando la búsqueda no tiene resultados', () => {
            const fixture = crear();
            fixture.detectChanges();
            expect((fixture.nativeElement as HTMLElement).textContent).toContain(TEXTO);
        });

        it('el texto viene del catálogo (no de un literal en la plantilla)', () => {
            const codigo = codigoDelTexto(TEXTO);
            expect(codigo, 'código en MENSAJES_UI').toBeDefined();
            registrarTextoCatalogo(codigo as string, SENTINELA);
            const fixture = crear();
            fixture.detectChanges();
            const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';

            expect(texto).toContain(SENTINELA);
            expect(texto).not.toContain(TEXTO);
        });
    });
});
