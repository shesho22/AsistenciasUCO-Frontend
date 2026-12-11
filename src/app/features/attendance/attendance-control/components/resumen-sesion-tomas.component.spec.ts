import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { ESPERA_BUSQUEDA_RESUMEN_MS, ResumenSesionTomasComponent } from './resumen-sesion-tomas.component';
import { TomaAsistenciaService } from '../../../../core/services/toma-asistencia.service';
import { EstadoRegistroToma, ResumenTomasEstudiante, ResumenTomasEstudiantePaginado, TomaAsistencia, } from '../../../../core/models/toma-asistencia.model';
import { TAMANO_PAGINA_TABLA } from '../../../../shared/components/tabla-datos/tabla-datos.component';
import { apiHttpError } from '../../../../core/testing/api-error.fixture';

function toma(id: string, numero: number, horasToma: number): TomaAsistencia {
    return {
        idToma: id, idSesion: 's-1', idGrupo: 'g-1', numero, modo: 'MANUAL', estado: 'CERRADA',
        esImplicita: false, fechaAperturaUtc: '2026-11-10T13:00:00Z', fechaCierreUtc: '2026-11-10T14:00:00Z', horasToma,
        fechaPuntoControlUtc: '2026-11-10T13:00:00Z', ordenPuntoControl: numero, minutosTramoAnterior: 0, minutosTramoSiguiente: 60, esEditable: true, editableHastaUtc: null,
        totalRegistros: 2, totalPresentes: 1, totalAusentes: 1, totalExcusas: 0, tieneQrActivo: false,
    };
}

function resumenEst(id: string, estados: (EstadoRegistroToma | null)[], parcial: Partial<ResumenTomasEstudiante> = {}): ResumenTomasEstudiantePaginado {
    return {
        estudianteId: id, nombreCompleto: `Estudiante ${id}`, minutosSesion: 120, minutosAsistidos: 120, minutosFalta: 0,
        minutosExcusa: 0, minutosSinRegistro: 0, estado: 'PRESENTE', tomasAusentes: 0, ...parcial,
        tomas: estados.map((estado, i) => ({ tomaId: `t-${i + 1}`, estado })),
    };
}

function pagina(elementos: ResumenTomasEstudiantePaginado[], numeroPagina = 1, totalElementos = elementos.length) {
    return {
        exitoso: true, elementos, numeroPagina, tamanoPagina: TAMANO_PAGINA_TABLA, totalElementos,
        totalPaginas: Math.ceil(totalElementos / TAMANO_PAGINA_TABLA),
    };
}

const FILAS = [
    resumenEst('a', ['AN', 'AN']),
    resumenEst('b', ['SJC', 'AN'], { minutosAsistidos: 40, minutosFalta: 80, estado: 'PARCIAL', tomasAusentes: 1 }),
    resumenEst('c', ['EX', null], { minutosAsistidos: 20, minutosExcusa: 100, estado: 'PARCIAL' }),
];

describe('ResumenSesionTomasComponent (CULM-001 UX toma)', () => {
    let fixture: ComponentFixture<ResumenSesionTomasComponent>;
    let service: MockedObject<TomaAsistenciaService>;

    const el = (id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    const texto = (id: string) => (el(id)?.textContent ?? '').replace(/\s+/g, ' ').trim();

    function crear(tomas: TomaAsistencia[] = [toma('t-1', 1, 1), toma('t-2', 2, 0.5)]) {
        fixture = TestBed.createComponent(ResumenSesionTomasComponent);
        fixture.componentRef.setInput('tomas', tomas);
        fixture.componentRef.setInput('sesionId', 's-1');
        fixture.detectChanges();
        fixture.detectChanges();
    }

    beforeEach(() => {
        service = {
            consultarResumenSesionPaginado: vi.fn().mockName("TomaAsistenciaService.consultarResumenSesionPaginado")
        } as unknown as MockedObject<TomaAsistenciaService>;
        service.consultarResumenSesionPaginado.mockImplementation((_s, busqueda) => of(pagina(FILAS.filter((f) => f.nombreCompleto.toLowerCase().includes(busqueda.toLowerCase())))));
        TestBed.configureTestingModule({
            imports: [ResumenSesionTomasComponent],
            providers: [{ provide: TomaAsistenciaService, useValue: service }],
        });
    });

    afterEach(() => fixture?.destroy());

    it('PAG-SERVIDOR lote 6: pide una pagina del resumen y arma la matriz con el estado de cada toma', () => {
        crear();
        expect(service.consultarResumenSesionPaginado).toHaveBeenCalledTimes(1);
        expect(service.consultarResumenSesionPaginado).toHaveBeenCalledWith('s-1', '', 1, TAMANO_PAGINA_TABLA);
        expect(el('celda-a-t-1')!.getAttribute('data-estado')).toBe('AN');
        expect(el('celda-b-t-1')!.getAttribute('data-estado')).toBe('SJC');
        expect(el('celda-c-t-1')!.getAttribute('data-estado')).toBe('EX');
        expect(el('celda-c-t-2')!.getAttribute('data-estado')).toBe('SIN');
        expect(texto('columna-t-1')).toContain('Toma 1');
        expect(texto('columna-t-2')).toContain('Toma 2');
    });

    it('cada celda tiene texto accesible con el estado', () => {
        crear();
        expect(el('celda-a-t-1')!.textContent).toContain('Presente');
        expect(el('celda-b-t-1')!.textContent).toContain('Falta');
        expect(el('celda-c-t-1')!.textContent).toContain('Excusa');
        expect(el('celda-c-t-2')!.textContent).toContain('Sin registro');
    });

    it('muestra los minutos y el estado que calcula el backend, sin recalcular horas', () => {
        crear();
        expect(texto('asistencia-a')).toBe('Presente · 120 de 120 min');
        expect(texto('asistencia-b')).toBe('Parcial: 40 de 120 minutos');
        expect(texto('asistencia-c')).toContain('Parcial: 20 de 120 minutos');
        expect(texto('asistencia-c')).toContain('100 min justificados');
    });

    it('los otros estados se muestran como Ausente, Justificada o No disponible', () => {
        service.consultarResumenSesionPaginado.mockReturnValue(of(pagina([
            resumenEst('a', ['SJC', 'SJC'], { minutosAsistidos: 0, minutosFalta: 120, estado: 'AUSENTE' }),
            resumenEst('b', ['EX', 'EX'], { minutosAsistidos: 0, minutosExcusa: 120, estado: 'JUSTIFICADA' }),
            resumenEst('c', [null, null], { minutosAsistidos: 0, minutosSinRegistro: 120, estado: 'NO_DISPONIBLE' }),
        ])));
        crear();
        expect(texto('asistencia-a')).toBe('Ausente');
        expect(texto('asistencia-b')).toContain('Justificada');
        expect(texto('asistencia-c')).toBe('No disponible');
    });

    it('la cabecera de cada toma muestra su numero y su hora de punto de control', () => {
        crear();
        expect(texto('columna-t-1')).toMatch(/Toma 1 · \d{2}:\d{2}/);
        expect(texto('columna-t-2')).toMatch(/Toma 2 · \d{2}:\d{2}/);
        expect(texto('columna-t-1')).not.toContain(' h');
    });

    it('muestra la leyenda de los cuatro estados', () => {
        crear();
        const leyenda = texto('leyenda');
        for (const etiqueta of ['Presente', 'Falta', 'Excusa', 'Sin registro']) {
            expect(leyenda).toContain(etiqueta);
        }
    });

    it('la busqueda se pide al servidor tras la espera y vuelve a la pagina 1', async () => {
        vi.useFakeTimers();
        crear();
        const buscar = el('buscar-resumen') as HTMLInputElement;
        buscar.value = ' estudiante c ';
        buscar.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(el('fila-resumen-a')).not.toBeNull();
        await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_RESUMEN_MS);
        fixture.detectChanges();
        expect(service.consultarResumenSesionPaginado).toHaveBeenCalledWith('s-1', 'estudiante c', 1, TAMANO_PAGINA_TABLA);
        expect(el('fila-resumen-a')).toBeNull();
        expect(el('fila-resumen-c')).not.toBeNull();
        buscar.value = 'nadie';
        buscar.dispatchEvent(new Event('input'));
        await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_RESUMEN_MS);
        fixture.detectChanges();
        expect(texto('resumen-vacio')).toBe('Ningún estudiante coincide con la búsqueda.');
    });

    it('una toma que el servidor no trae para el estudiante se muestra como sin registro', () => {
        service.consultarResumenSesionPaginado.mockReturnValue(of(pagina([resumenEst('z', ['AN'])])));
        crear();
        expect(el('celda-z-t-1')!.getAttribute('data-estado')).toBe('AN');
        expect(el('celda-z-t-2')!.getAttribute('data-estado')).toBe('SIN');
    });

    it('pagina en el servidor: cambiar de pagina o de tamaño vuelve a consultar', () => {
        service.consultarResumenSesionPaginado.mockImplementation((_s, _b, p) => of(pagina(p === 1 ? FILAS : [resumenEst('z', ['AN', 'AN'])], p, 20)));
        crear();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[aria-label="Página 2"]')!.click();
        fixture.detectChanges();
        expect(service.consultarResumenSesionPaginado).toHaveBeenCalledWith('s-1', '', 2, TAMANO_PAGINA_TABLA);
        expect(el('fila-resumen-z')).not.toBeNull();
        const tamano = (fixture.nativeElement as HTMLElement).querySelector<HTMLSelectElement>('[aria-label="Resultados por página"]')!;
        tamano.value = tamano.options[1].value;
        tamano.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(vi.mocked(service.consultarResumenSesionPaginado).mock.lastCall![2]).toBe(1);
    });

    it('si la pagina pedida quedo vacia salta a la ultima que exista', () => {
        service.consultarResumenSesionPaginado.mockImplementation((_s, _b, p) => of(p === 2 ? pagina([], 2, 3) : pagina(FILAS, p, 3)));
        crear();
        (fixture.componentInstance as unknown as {
            pagina: {
                set(n: number): void;
            };
        }).pagina.set(2);
        fixture.detectChanges();
        fixture.detectChanges();
        expect(vi.mocked(service.consultarResumenSesionPaginado).mock.lastCall![2]).toBe(1);
        expect(el('fila-resumen-a')).not.toBeNull();
    });

    it('E2E F2: pagina vacia con totalPaginas 0 vuelve a la primera en vez de dejar la lista vacia', () => {
        service.consultarResumenSesionPaginado.mockImplementation((_s, _b, p) => of(p === 2 ? { ...pagina([], 2, 0), totalPaginas: 0 } : pagina(FILAS, p, 3)));
        crear();
        (fixture.componentInstance as unknown as {
            pagina: {
                set(n: number): void;
            };
        }).pagina.set(2);
        fixture.detectChanges();
        fixture.detectChanges();
        expect(vi.mocked(service.consultarResumenSesionPaginado).mock.lastCall![2]).toBe(1);
        expect(el('fila-resumen-a')).not.toBeNull();
    });

    it('sin tomas no consulta ni muestra filas', () => {
        crear([]);
        expect(service.consultarResumenSesionPaginado).not.toHaveBeenCalled();
        expect(el('fila-resumen-a')).toBeNull();
    });

    it('si cambian las tomas del backend vuelve a consultar', () => {
        crear();
        service.consultarResumenSesionPaginado.mockClear();
        fixture.componentRef.setInput('tomas', [toma('t-1', 1, 1), toma('t-2', 2, 0.5), toma('t-3', 3, 0.5)]);
        fixture.detectChanges();
        expect(service.consultarResumenSesionPaginado).toHaveBeenCalledTimes(1);
        expect(el('celda-a-t-3')!.getAttribute('data-estado')).toBe('SIN');
    });

    it('un error muestra el mensaje del backend', () => {
        service.consultarResumenSesionPaginado.mockReturnValue(throwError(() => apiHttpError(403, 'No es titular.', 'SEC_002')));
        crear();
        expect(texto('resumen-error')).toContain('No es titular.');
        expect(el('resumen-vacio')).toBeNull();
    });

    it('el contenedor de la matriz se desplaza solo, sin ensanchar la pagina', () => {
        crear();
        expect(el('matriz-scroll')!.className).toContain('tabla-scroll');
    });
});
