import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ESPERA_BUSQUEDA_DETALLE_MS, TeacherSesionDetalleModalComponent } from './teacher-sesion-detalle-modal.component';
import { ClassSession } from '../../../../../core/models/attendance.model';
import { RegistroSesion } from '../../../../../core/models/toma-asistencia.model';
import { TomaAsistenciaService } from '../../../../../core/services/toma-asistencia.service';
import { apiHttpError } from '../../../../../core/testing/api-error.fixture';

// LB-001B.1B (DB source of truth cleanup, PLAN.md AS-IS #26): el badge de estado de la
// sesión lee ClassSession.status (distinto de StudentAttendance.status / rec.status, que
// SÍ es un campo real y queda fuera de alcance). TARGET: se retira sin sustituto.

describe('TeacherSesionDetalleModalComponent', () => {
    let fixture: ComponentFixture<TeacherSesionDetalleModalComponent>;
    let tomas: MockedObject<TomaAsistenciaService>;
    let registros: RegistroSesion[];

    /** Servidor simulado de `GET /sesiones/{id}/registros/paginados`: busca por nombre o documento y pagina. */
    const servidor = (_s: string, busqueda: string, pagina: number, tamano: number) => {
        const q = busqueda.toLowerCase();
        const filtrados = registros.filter((r) => r.nombreCompleto.toLowerCase().includes(q) || r.documento.includes(q));
        return of({
            exitoso: true, elementos: filtrados.slice((pagina - 1) * tamano, pagina * tamano), numeroPagina: pagina,
            tamanoPagina: tamano, totalElementos: filtrados.length, totalPaginas: Math.ceil(filtrados.length / tamano),
        });
    };
    const filas = () => (fixture.nativeElement as HTMLElement).querySelectorAll('app-tabla-datos tbody tr[data-testid="sesion-detalle-registro"]');
    const el = (id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;

    const sesion: ClassSession = {
        id: 'ses-1',
        courseId: 'crs-1',
        sessionNumber: 1,
        title: 'Sesión 1',
        date: '2026-09-14',
        startTime: '08:00',
        endTime: '10:00',
        records: [],
    };

    beforeEach(() => {
        registros = [];
        tomas = {
            consultarRegistrosSesion: vi.fn().mockName("TomaAsistenciaService.consultarRegistrosSesion")
        } as unknown as MockedObject<TomaAsistenciaService>;
        tomas.consultarRegistrosSesion.mockImplementation(servidor);
        TestBed.configureTestingModule({
            imports: [TeacherSesionDetalleModalComponent],
            providers: [{ provide: TomaAsistenciaService, useValue: tomas }],
        });
        fixture = TestBed.createComponent(TeacherSesionDetalleModalComponent);
        fixture.componentRef.setInput('isOpen', true);
        fixture.componentRef.setInput('sesion', sesion);
        fixture.detectChanges();
    });

    it('no renderiza el status sintético de la sesión ("PROGRAMADA") en el header del modal', () => {
        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(text).not.toContain('PROGRAMADA');
    });

    it('no presenta aula ni estado de cierre: el contrato no los entrega (LB-001B.5A)', () => {
        const text = (fixture.nativeElement as HTMLElement).textContent || '';
        expect(text).not.toContain('Aula');
        expect(text).not.toContain('Inmutable');
        expect(text).not.toContain('consolidad');
        expect('room' in fixture.componentInstance).toBe(false);
    });

    it('bloque E: sin registros muestra el mensaje vacío de la tabla', () => {
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="tabla-datos-vacia"]')?.textContent)
            .toContain('Sin registros individuales para esta sesión.');
    });

    it('PAG-SERVIDOR lote 6: los registros son filas de una pagina pedida al servidor, de 15 en 15', () => {
        registros = Array.from({ length: 17 }, (_, i) => ({
            estudianteId: `e-${i}`, nombreCompleto: `Estudiante ${i}`, documento: `C${i}`, estado: i === 0 ? ('AN' as const) : null,
        }));
        fixture.componentRef.setInput('sesion', { ...sesion, id: 'ses-2' });
        fixture.detectChanges();

        expect(tomas.consultarRegistrosSesion).toHaveBeenCalledWith('ses-2', '', 1, 15);
        expect(filas().length).toBe(15);
        expect(filas()[0].textContent).toContain('Estudiante 0');
        expect(filas()[0].textContent).toContain('C0');
        expect(filas()[0].textContent).toContain('Presente');
        expect(el('sesion-detalle-total')!.textContent).toContain('17 estudiantes');

        fixture.componentInstance.pagina.set(2);
        fixture.detectChanges();
        expect(tomas.consultarRegistrosSesion).toHaveBeenCalledWith('ses-2', '', 2, 15);
        expect(filas().length).toBe(2);

        fixture.componentInstance.cambiarTamano(30);
        fixture.detectChanges();
        expect(tomas.consultarRegistrosSesion).toHaveBeenCalledWith('ses-2', '', 1, 30);
        expect(filas().length).toBe(17);
    });

    it('la busqueda por nombre o documento se pide al servidor tras la espera y el total del titulo no cambia', async () => {
        vi.useFakeTimers();
        registros = [
            { estudianteId: 'a', nombreCompleto: 'Ana', documento: '111', estado: 'AN' },
            { estudianteId: 'b', nombreCompleto: 'Beto', documento: '222', estado: null },
        ];
        fixture.componentRef.setInput('sesion', { ...sesion, id: 'ses-3' });
        fixture.detectChanges();
        const buscar = el('sesion-detalle-buscar') as HTMLInputElement;
        buscar.value = ' 222 ';
        buscar.dispatchEvent(new Event('input'));
        await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_DETALLE_MS);
        fixture.detectChanges();
        expect(tomas.consultarRegistrosSesion).toHaveBeenCalledWith('ses-3', '222', 1, 15);
        expect(filas().length).toBe(1);
        expect(filas()[0].textContent).toContain('Beto');
        expect(el('sesion-detalle-total')!.textContent).toContain('2 estudiantes');

        buscar.value = 'nadie';
        buscar.dispatchEvent(new Event('input'));
        await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_DETALLE_MS);
        fixture.detectChanges();
        expect(el('tabla-datos-vacia')?.textContent).toContain('Ningún estudiante coincide con la búsqueda.');
    });

    it('si la pagina pedida quedo vacia salta a la ultima que exista', () => {
        registros = Array.from({ length: 3 }, (_, i) => ({ estudianteId: `e-${i}`, nombreCompleto: `E ${i}`, documento: `${i}`, estado: null }));
        fixture.componentInstance.pagina.set(4);
        fixture.detectChanges();
        expect(vi.mocked(tomas.consultarRegistrosSesion).mock.lastCall![2]).toBe(1);
        expect(filas().length).toBe(3);
    });

    it('un error del servidor se muestra dentro del modal', () => {
        tomas.consultarRegistrosSesion.mockReturnValue(throwError(() => apiHttpError(403, 'No es titular.', 'SEC_002')));
        fixture.componentRef.setInput('sesion', { ...sesion, id: 'ses-4' });
        fixture.detectChanges();
        expect(el('sesion-detalle-error')!.textContent).toContain('No es titular.');
    });

    it('cerrado no consulta al servidor', () => {
        tomas.consultarRegistrosSesion.mockClear();
        fixture.componentRef.setInput('isOpen', false);
        fixture.componentRef.setInput('sesion', { ...sesion, id: 'ses-5' });
        fixture.detectChanges();
        expect(tomas.consultarRegistrosSesion).not.toHaveBeenCalled();
    });

    it('mapea explicitamente null y estados reales de asistencia', () => {
        expect(fixture.componentInstance.statusLabel(null)).toBe('Sin registrar');
        expect(fixture.componentInstance.statusLabel('AN')).toBe('Presente');
        expect(fixture.componentInstance.statusLabel('SJC')).toBe('Falta SJC');
        expect(fixture.componentInstance.statusLabel('EX')).toBe('Excusa');
        expect(fixture.componentInstance.statusBadgeClasses(null)).toContain('warm');
    });
});
