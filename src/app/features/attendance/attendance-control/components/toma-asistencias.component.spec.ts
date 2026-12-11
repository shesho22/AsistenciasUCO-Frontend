import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { ESPERA_BUSQUEDA_TOMA_MS, TomaAsistenciasComponent } from './toma-asistencias.component';
import { CambiosSinGuardarService } from '../../../../core/services/cambios-sin-guardar.service';
import { TomaAsistenciaService } from '../../../../core/services/toma-asistencia.service';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { AccionMasivaToma, AsistenciaTomaFiltrada, FiltroEstadoToma, PaginaTomaFiltrada, RegistroTomaRequest, TomaAsistencia, } from '../../../../core/models/toma-asistencia.model';
import { apiHttpError } from '../../../../core/testing/api-error.fixture';
import { TAMANO_PAGINA_TABLA } from '../../../../shared/components/tabla-datos/tabla-datos.component';

function toma(parcial: Partial<TomaAsistencia> = {}): TomaAsistencia {
    return {
        idToma: 't-1', idSesion: 's-1', idGrupo: 'g-1', numero: 1, modo: 'MANUAL', estado: 'ABIERTA',
        esImplicita: false, fechaAperturaUtc: '2026-11-10T13:00:00Z', fechaCierreUtc: null, horasToma: 1,
        fechaPuntoControlUtc: '2026-11-10T13:00:00Z', ordenPuntoControl: 1, minutosTramoAnterior: 0, minutosTramoSiguiente: 60, esEditable: true, editableHastaUtc: null,
        totalRegistros: 3, totalPresentes: 1, totalAusentes: 1, totalExcusas: 0, tieneQrActivo: false, ...parcial,
    };
}

function fila(id: string, estado: AsistenciaTomaFiltrada['estado'], parcial: Partial<AsistenciaTomaFiltrada> = {}): AsistenciaTomaFiltrada {
    return {
        estudianteId: id, nombreCompleto: `Estudiante ${id}`, estado,
        registradoPorEstudiante: false, fechaRegistroUtc: estado ? '2026-11-10T13:05:00Z' : null,
        esFaltante: estado === null || estado === 'SJC', fueMarcadoAlCerrar: false, ...parcial,
    };
}

/** Servidor simulado de la toma (PAG-SERVIDOR lote 6): filtra, busca, pagina y cuenta como el SP. */
class ServidorToma {
    filas: AsistenciaTomaFiltrada[] = [];

    consultar(filtro: {
        estado: FiltroEstadoToma;
        busqueda: string;
    }, pagina: number, tamano: number): PaginaTomaFiltrada {
        const consulta = filtro.busqueda.toLowerCase();
        const filtradas = this.filas.filter((f) => (filtro.estado === 'TODOS' ||
            (filtro.estado === 'POR_VALIDAR' ? f.esFaltante : filtro.estado === 'SIN' ? f.estado === null : f.estado === filtro.estado)) &&
            f.nombreCompleto.toLowerCase().includes(consulta));
        const cuenta = (estado: AsistenciaTomaFiltrada['estado']) => this.filas.filter((f) => f.estado === estado).length;
        return {
            exitoso: true,
            elementos: filtradas.slice((pagina - 1) * tamano, pagina * tamano),
            numeroPagina: pagina,
            tamanoPagina: tamano,
            totalElementos: filtradas.length,
            totalPaginas: Math.ceil(filtradas.length / tamano),
            conteos: {
                totalEstudiantes: this.filas.length,
                totalPresentes: cuenta('AN'),
                totalAusentes: cuenta('SJC'),
                totalExcusas: cuenta('EX'),
                totalSinRegistro: cuenta(null),
                totalMarcadosAlCerrar: this.filas.filter((f) => f.fueMarcadoAlCerrar).length,
            },
        };
    }

    registrar(registros: RegistroTomaRequest[]): void {
        for (const r of registros)
            this.fijar(r.estudianteId, r.estado);
    }

    masiva(accion: AccionMasivaToma): number {
        const afectadas = this.filas.filter((f) => (accion === 'PRESENTES' ? f.estado !== 'AN' && f.estado !== 'EX' : f.estado === null));
        for (const f of afectadas)
            this.fijar(f.estudianteId, accion === 'PRESENTES' ? 'AN' : 'SJC');
        return afectadas.length;
    }

    private fijar(id: string, estado: AsistenciaTomaFiltrada['estado']): void {
        this.filas = this.filas.map((f) => f.estudianteId === id ? { ...f, estado, registradoPorEstudiante: false, esFaltante: estado === 'SJC', fueMarcadoAlCerrar: false } : f);
    }
}

describe('TomaAsistenciasComponent (CULM-001 UX toma)', () => {
    let fixture: ComponentFixture<TomaAsistenciasComponent>;
    let tomas: MockedObject<TomaAsistenciaService>;
    let servidor: ServidorToma;
    const datos = (filas: AsistenciaTomaFiltrada[]) => (servidor.filas = filas);

    const el = (id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
    const boton = (id: string) => el(id) as HTMLButtonElement;
    const texto = (id: string) => (el(id)?.textContent ?? '').replace(/\s+/g, ' ').trim();
    const marcado = (id: string, estado: string) => el(`estado-${id}-${estado}`)!.getAttribute('aria-pressed') === 'true';

    function crear(opciones: {
        toma?: TomaAsistencia;
        ventanaAbierta?: boolean;
    } = {}) {
        fixture = TestBed.createComponent(TomaAsistenciasComponent);
        fixture.componentRef.setInput('toma', opciones.toma ?? toma());
        fixture.componentRef.setInput('ventanaAbierta', opciones.ventanaAbierta ?? true);
        fixture.detectChanges();
        fixture.detectChanges();
    }

    const clic = (id: string) => {
        boton(id).click();
        fixture.detectChanges();
    };
    /** Las acciones secundarias de la toma viven en el menu "Mas acciones": se abre y se busca la accion. */
    const itemMenu = (id: string): HTMLButtonElement | null => {
        const raiz = fixture.nativeElement as HTMLElement;
        if (!raiz.querySelector('[role="menu"]')) {
            raiz.querySelector<HTMLButtonElement>('[data-testid="action-menu-trigger"]')?.click();
            fixture.detectChanges();
        }
        return raiz.querySelector<HTMLButtonElement>(`[role="menuitem"][data-testid="${id}"]`);
    };
    const clicMenu = (id: string) => {
        itemMenu(id)!.click();
        fixture.detectChanges();
    };
    const abrirFiltros = () => {
        if (!el('filtros-panel'))
            clic('filtros-toggle');
    };

    function confirmar(accion: 'confirmar' | 'cancelar') {
        (document.querySelector(`[data-accion="${accion}"]`) as HTMLButtonElement).click();
        fixture.detectChanges();
    }

    beforeEach(() => {
        tomas = {
            consultarAsistenciasFiltradas: vi.fn().mockName("TomaAsistenciaService.consultarAsistenciasFiltradas"),
            registrarAsistencias: vi.fn().mockName("TomaAsistenciaService.registrarAsistencias"),
            marcarMasivo: vi.fn().mockName("TomaAsistenciaService.marcarMasivo")
        } as unknown as MockedObject<TomaAsistenciaService>;
        servidor = new ServidorToma();
        datos([fila('a', 'AN', { registradoPorEstudiante: true }), fila('b', 'SJC'), fila('c', null)]);
        tomas.consultarAsistenciasFiltradas.mockImplementation((_t, filtro, p, tam) => of(servidor.consultar(filtro, p, tam)));
        tomas.registrarAsistencias.mockImplementation((_t, registros) => {
            servidor.registrar(registros);
            return of({ exitoso: true, datos: { idToma: 't-1', idSesion: 's-1', totalRegistros: registros.length } });
        });
        tomas.marcarMasivo.mockImplementation((_t, accion) => {
            const total = servidor.masiva(accion);
            return of({ exitoso: true, datos: { idToma: 't-1', idSesion: 's-1', totalRegistros: total } });
        });
        TestBed.configureTestingModule({
            imports: [TomaAsistenciasComponent],
            providers: [
                { provide: TomaAsistenciaService, useValue: tomas },
                { provide: RealtimeService, useValue: { listenType: () => NEVER } },
            ],
        });
    });

    afterEach(() => fixture?.destroy());

    it('lista a los estudiantes de SU toma con estado, origen y hora', () => {
        crear();
        expect(tomas.consultarAsistenciasFiltradas).toHaveBeenCalledWith('t-1', { estado: 'TODOS', busqueda: '' }, 1, TAMANO_PAGINA_TABLA);
        expect(texto('fila-a')).toContain('Estudiante a');
        expect(marcado('a', 'AN')).toBe(true);
        expect(marcado('b', 'SJC')).toBe(true);
        expect(texto('fila-c')).toContain('Sin registro');
        expect(texto('origen-a')).toContain('QR / PIN');
        expect(texto('origen-b')).toContain('Manual');
        expect(el('origen-c')).toBeNull();
        expect(texto('hora-a')).not.toBe('');
    });

    it('B2-F-06 la cabecera de la toma muestra numero, modo, estado, punto de control y conteos', () => {
        crear({ toma: toma({ modo: 'QR', minutosTramoAnterior: 20, minutosTramoSiguiente: 40, totalPresentes: 8, totalAusentes: 1, totalExcusas: 1 }) });
        const cabecera = texto('toma-t-1');
        expect(cabecera).toContain('Toma 1');
        expect(cabecera).toContain('Código QR');
        expect(cabecera).toContain('Abierta');
        expect(cabecera).toMatch(/Punto de control: \d{2}:\d{2}/);
        expect(cabecera).toContain('20 min antes');
        expect(cabecera).toContain('40 min después');
        expect(cabecera).not.toContain(' h ·');
        // H-44: mismo vocabulario que los botones de la fila (Presente / Falta / Excusa).
        expect(cabecera).toContain('Presentes: 8');
        expect(cabecera).toContain('Faltas: 1');
        expect(cabecera).toContain('Excusas: 1');
        expect(cabecera).not.toContain('ausente');
    });

    it('PAG-SERVIDOR lote 6: pagina en el servidor y conserva lo marcado al cambiar de pagina', () => {
        datos(Array.from({ length: 20 }, (_, i) => fila(`e${String(i).padStart(2, '0')}`, null)));
        crear();
        expect(el('fila-e00')).not.toBeNull();
        expect(el('fila-e15')).toBeNull();
        clic('estado-e00-AN');
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[aria-label="Página 2"]')!.click();
        fixture.detectChanges();
        expect(tomas.consultarAsistenciasFiltradas).toHaveBeenCalledWith('t-1', { estado: 'TODOS', busqueda: '' }, 2, TAMANO_PAGINA_TABLA);
        expect(el('fila-e15')).not.toBeNull();
        expect(el('fila-e00')).toBeNull();
        expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
        expect(texto('contador-marcados')).toContain('1 de 20');
    });

    it('si la pagina pedida quedo vacia, salta a la ultima que exista', () => {
        datos(Array.from({ length: 20 }, (_, i) => fila(`e${String(i).padStart(2, '0')}`, null)));
        crear();
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[aria-label="Página 2"]')!.click();
        fixture.detectChanges();
        datos(servidor.filas.slice(0, 10));
        fixture.componentRef.setInput('toma', toma({ totalRegistros: 10 }));
        fixture.detectChanges();
        expect(el('fila-e00')).not.toBeNull();
        expect(vi.mocked(tomas.consultarAsistenciasFiltradas).mock.lastCall![2]).toBe(1);
    });

    it('E2E F2: si la pagina quedo vacia y el servidor informa totalPaginas 0, vuelve a la primera', () => {
        datos(Array.from({ length: 20 }, (_, i) => fila(`e${String(i).padStart(2, '0')}`, null)));
        crear();
        tomas.consultarAsistenciasFiltradas.mockImplementation((_t, filtro, p, tam) => {
            const r = servidor.consultar(filtro, p, tam);
            return of(p === 2 ? { ...r, elementos: [], totalPaginas: 0 } : r);
        });
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[aria-label="Página 2"]')!.click();
        fixture.detectChanges();
        fixture.detectChanges();
        expect(vi.mocked(tomas.consultarAsistenciasFiltradas).mock.lastCall![2]).toBe(1);
    });

    it('muestra el contador de marcados sobre el total', () => {
        crear();
        expect(texto('contador-marcados')).toContain('2 de 3');
    });

    it('la barra de acciones es fija (sticky) y contiene Guardar arriba', () => {
        crear();
        expect(el('barra-acciones')!.className).toContain('sticky');
        expect(el('barra-acciones')!.contains(el('guardar-toma'))).toBe(true);
    });

    it('Guardar queda deshabilitado sin cambios y sin indicador de pendientes', () => {
        crear();
        expect(boton('guardar-toma').disabled).toBe(true);
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    });

    it('marcar un estudiante habilita Guardar, indica cambios sin guardar y emite el conteo', () => {
        crear();
        const conteos: number[] = [];
        fixture.componentInstance.sinGuardar.subscribe((n) => conteos.push(n));
        clic('estado-c-AN');
        expect(boton('guardar-toma').disabled).toBe(false);
        expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
        expect(texto('contador-marcados')).toContain('3 de 3');
        expect(conteos.at(-1)).toBe(1);
    });

    it('E2E F-03: las marcas sin guardar se registran para que la sesión no se renueve por redirección, y se liberan al destruir la toma', () => {
        const registro = TestBed.inject(CambiosSinGuardarService);
        crear();
        expect(registro.hayCambios()).toBe(false);
        clic('estado-c-AN');
        expect(registro.hayCambios()).toBe(true);
        fixture.destroy();
        expect(registro.hayCambios()).toBe(false);
    });

    it('volver al estado guardado deja de contar como cambio', () => {
        crear();
        clic('estado-b-AN');
        expect(boton('guardar-toma').disabled).toBe(false);
        clic('estado-b-SJC');
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    });

    it('"Marcar todos presentes" sin sobrescribir faltas se resuelve y guarda en el servidor sin confirmar', () => {
        datos([fila('a', null), fila('b', null)]);
        crear();
        let actualizado = 0;
        fixture.componentInstance.actualizado.subscribe(() => actualizado++);
        clic('marcar-todos-presentes');
        expect(document.querySelector('[data-accion="confirmar"]')).toBeNull();
        expect(tomas.marcarMasivo).toHaveBeenCalledTimes(1);
        expect(tomas.marcarMasivo).toHaveBeenCalledWith('t-1', 'PRESENTES');
        expect(marcado('a', 'AN')).toBe(true);
        expect(marcado('b', 'AN')).toBe(true);
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
        expect(actualizado).toBe(1);
    });

    it('"Marcar todos presentes" pide confirmacion si sobrescribe una falta, y respeta las excusas', () => {
        datos([fila('a', 'SJC'), fila('b', 'EX'), fila('c', null)]);
        crear();
        clic('marcar-todos-presentes');
        expect(document.querySelector('[data-accion="confirmar"]')).not.toBeNull();
        expect(document.body.textContent).toContain('Se marcarán como presentes 2 estudiante(s)');
        expect(tomas.marcarMasivo).not.toHaveBeenCalled();
        confirmar('confirmar');
        expect(tomas.marcarMasivo).toHaveBeenCalledTimes(1);
        expect(tomas.marcarMasivo).toHaveBeenCalledWith('t-1', 'PRESENTES');
        expect(marcado('a', 'AN')).toBe(true);
        expect(marcado('c', 'AN')).toBe(true);
        expect(marcado('b', 'EX')).toBe(true);
    });

    it('"Marcar todos presentes" con todos presentes o excusados avisa y no llama al servidor', () => {
        datos([fila('a', 'AN'), fila('b', 'EX')]);
        crear();
        const avisos: string[] = [];
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(n.tipo));
        clic('marcar-todos-presentes');
        expect(avisos).toEqual(['info']);
        expect(tomas.marcarMasivo).not.toHaveBeenCalled();
    });

    it('cancelar la confirmacion no cambia nada', () => {
        datos([fila('a', 'SJC')]);
        crear();
        clic('marcar-todos-presentes');
        confirmar('cancelar');
        expect(tomas.marcarMasivo).not.toHaveBeenCalled();
        expect(marcado('a', 'SJC')).toBe(true);
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    });

    it('"Marcar faltantes" confirma y el servidor marca falta solo a quienes no tienen registro', () => {
        crear();
        clicMenu('marcar-faltantes');
        expect(document.querySelector('[data-accion="confirmar"]')).not.toBeNull();
        confirmar('confirmar');
        expect(tomas.marcarMasivo).toHaveBeenCalledTimes(1);
        expect(tomas.marcarMasivo).toHaveBeenCalledWith('t-1', 'FALTANTES');
        expect(marcado('c', 'SJC')).toBe(true);
        expect(marcado('a', 'AN')).toBe(true);
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    });

    it('una accion masiva guarda primero lo marcado a mano y luego la aplica en el servidor', () => {
        crear();
        clic('estado-b-EX');
        clic('marcar-todos-presentes');
        expect(document.querySelector('[data-accion="confirmar"]')).not.toBeNull();
        confirmar('confirmar');
        expect(tomas.registrarAsistencias).toHaveBeenCalledTimes(1);
        expect(tomas.registrarAsistencias).toHaveBeenCalledWith('t-1', [{ estudianteId: 'b', estado: 'EX' }]);
        expect(Math.min(...vi.mocked(tomas.registrarAsistencias).mock.invocationCallOrder)).toBeLessThan(Math.min(...vi.mocked(tomas.marcarMasivo).mock.invocationCallOrder));
        expect(marcado('b', 'EX')).toBe(true);
        expect(marcado('c', 'AN')).toBe(true);
    });

    it('un 409 de ventana en la accion masiva descarta lo marcado y pide recargar las tomas', () => {
        tomas.marcarMasivo.mockReturnValue(throwError(() => apiHttpError(409, 'La sesión ya cerró.', 'ERR_SESION_CERRADA')));
        datos([fila('a', null)]);
        crear();
        let actualizado = 0;
        const avisos: string[] = [];
        fixture.componentInstance.actualizado.subscribe(() => actualizado++);
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(`${n.tipo}:${n.texto}`));
        clic('marcar-todos-presentes');
        expect(avisos).toEqual(['error:La sesión ya cerró.']);
        expect(actualizado).toBe(1);
    });

    it('"Marcar faltantes" sin estudiantes sin registro avisa y no abre confirmacion', () => {
        datos([fila('a', 'AN')]);
        crear();
        const avisos: string[] = [];
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(n.tipo));
        clicMenu('marcar-faltantes');
        expect(document.querySelector('[data-accion="confirmar"]')).toBeNull();
        expect(avisos).toEqual(['info']);
    });

    it('Guardar envia solo los cambios al lote de la toma, limpia pendientes y notifica con el mensaje del backend', () => {
        tomas.registrarAsistencias.mockImplementation((_t, registros) => {
            servidor.registrar(registros);
            return of({ exitoso: true, mensajeUsuario: 'Asistencia de la toma guardada.', datos: { idToma: 't-1', idSesion: 's-1', totalRegistros: 2 } });
        });
        crear();
        const eventos: string[] = [];
        let actualizado = 0;
        fixture.componentInstance.notificacion.subscribe((n) => eventos.push(`${n.tipo}:${n.texto}`));
        fixture.componentInstance.actualizado.subscribe(() => actualizado++);
        clic('estado-c-AN');
        clic('estado-b-AN');
        clic('guardar-toma');
        expect(tomas.registrarAsistencias).toHaveBeenCalledTimes(1);
        expect(tomas.registrarAsistencias).toHaveBeenCalledWith('t-1', [
            { estudianteId: 'c', estado: 'AN' }, { estudianteId: 'b', estado: 'AN' },
        ]);
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
        expect(eventos).toEqual(['success:Asistencia de la toma guardada.']);
        expect(actualizado).toBe(1);
        expect(marcado('c', 'AN')).toBe(true);
    });

    it('el Guardar del final de la lista hace lo mismo que el de arriba', () => {
        crear();
        clic('estado-c-AN');
        clic('guardar-toma');
        expect(tomas.registrarAsistencias).toHaveBeenCalledTimes(1);
        expect(tomas.registrarAsistencias).toHaveBeenCalledWith('t-1', [{ estudianteId: 'c', estado: 'AN' }]);
    });

    it('divide el guardado en lotes de 200 registros (maximo del contrato)', () => {
        datos(Array.from({ length: 201 }, (_, i) => fila(`e${i}`, null)));
        crear();
        const componente = fixture.componentInstance as unknown as {
            cambiarTamano(t: number): void;
            fijar(id: string, e: 'AN'): void;
        };
        componente.cambiarTamano(300);
        fixture.detectChanges();
        servidor.filas.forEach((f) => componente.fijar(f.estudianteId, 'AN'));
        fixture.detectChanges();
        clic('guardar-toma');
        expect(tomas.registrarAsistencias).toHaveBeenCalledTimes(2);
        expect(vi.mocked(tomas.registrarAsistencias).mock.calls[0][1]).toHaveLength(200);
        expect(vi.mocked(tomas.registrarAsistencias).mock.calls[1][1]).toHaveLength(1);
    });

    it('un error al guardar muestra el mensaje del backend y conserva los cambios', () => {
        tomas.registrarAsistencias.mockReturnValue(throwError(() => apiHttpError(400, 'Estado inválido.', 'ATT_001')));
        crear();
        const avisos: string[] = [];
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(`${n.tipo}:${n.texto}`));
        clic('estado-c-AN');
        clic('guardar-toma');
        expect(avisos).toEqual(['error:Estado inválido.']);
        expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
    });

    it('un 409 de ventana descarta los cambios, avisa con el mensaje del backend y pide recargar las tomas', () => {
        tomas.registrarAsistencias.mockReturnValue(throwError(() => apiHttpError(409, 'La sesión ya cerró.', 'ERR_SESION_CERRADA')));
        crear();
        let actualizado = 0;
        const avisos: string[] = [];
        fixture.componentInstance.actualizado.subscribe(() => actualizado++);
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(`${n.tipo}:${n.texto}`));
        clic('estado-c-AN');
        clic('guardar-toma');
        expect(avisos).toEqual(['error:La sesión ya cerró.']);
        expect(actualizado).toBe(1);
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    });

    it('una toma cerrada que ya no es editable deshabilita los controles y explica que se corrige por justificación', () => {
        crear({ toma: toma({ estado: 'CERRADA', esEditable: false }) });
        expect(boton('marcar-todos-presentes').disabled).toBe(true);
        expect(itemMenu('marcar-faltantes')!.disabled).toBe(true);
        expect(boton('estado-c-AN').disabled).toBe(true);
        expect(boton('guardar-toma').disabled).toBe(true);
        expect(texto('toma-aviso-edicion')).toBe('La sesión terminó: las tomas quedaron cerradas. Las correcciones se hacen por justificación.');
    });

    it('una toma cerrada editable con plazo informa hasta cuándo se puede corregir y deja marcar', () => {
        crear({ toma: toma({ estado: 'CERRADA', esEditable: true, editableHastaUtc: '2026-11-10T15:30:00Z' }) });
        expect(boton('estado-c-AN').disabled).toBe(false);
        expect(texto('toma-aviso-edicion')).toMatch(/^Puedes corregir las tomas de esta sesión hasta las \d{2}:\d{2}\.$/);
    });

    it('D4: una toma cerrada editable sin plazo explica que se corrige mientras dure la sesión, no hasta abrir otra toma', () => {
        crear({ toma: toma({ estado: 'CERRADA', esEditable: true, editableHastaUtc: null }) });
        expect(texto('toma-aviso-edicion')).toBe('Puedes corregir las tomas de esta sesión mientras la sesión siga abierta.');
        expect(texto('toma-aviso-edicion')).not.toContain('siguiente toma');
    });

    it('D4: una toma abierta no editable porque terminó la sesión muestra que las tomas quedaron cerradas', () => {
        crear({ toma: toma({ estado: 'ABIERTA', esEditable: false }) });
        expect(texto('toma-aviso-edicion')).toBe('La sesión terminó: las tomas quedaron cerradas. Las correcciones se hacen por justificación.');
    });

    it('una toma abierta editable no muestra aviso de edición', () => {
        crear();
        expect(el('toma-aviso-edicion')).toBeNull();
    });

    it('D4: TOM_012 ya no lo emite ningún SP y el cliente no lo trata aparte: lo marcado se conserva para reintentar', () => {
        tomas.registrarAsistencias.mockReturnValue(throwError(() => apiHttpError(409, 'Conflicto genérico.', 'TOM_012')));
        crear({ toma: toma({ estado: 'CERRADA', esEditable: true }) });
        let actualizado = 0;
        const avisos: string[] = [];
        fixture.componentInstance.actualizado.subscribe(() => actualizado++);
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(`${n.tipo}:${n.texto}`));
        clic('estado-c-AN');
        clic('guardar-toma');
        expect(avisos).toEqual(['error:Conflicto genérico.']);
        expect(actualizado).toBe(0);
        expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
    });

    it('si la toma deja de ser editable con cambios sin guardar, los descarta y avisa', () => {
        crear();
        const avisos: string[] = [];
        fixture.componentInstance.notificacion.subscribe((n) => avisos.push(n.tipo));
        clic('estado-c-AN');
        fixture.componentRef.setInput('toma', toma({ estado: 'CERRADA', esEditable: false }));
        fixture.detectChanges();
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
        expect(avisos).toEqual(['warning']);
    });

    it('PAG-SERVIDOR lote 6: la busqueda y el filtro de estado se piden al servidor y vuelven a la pagina 1', async () => {
        vi.useFakeTimers();
        crear();
        const buscar = el('buscar-estudiante') as HTMLInputElement;
        buscar.value = ' estudiante b ';
        buscar.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(el('fila-a')).not.toBeNull();
        await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_TOMA_MS);
        fixture.detectChanges();
        expect(tomas.consultarAsistenciasFiltradas).toHaveBeenCalledWith('t-1', { estado: 'TODOS', busqueda: 'estudiante b' }, 1, TAMANO_PAGINA_TABLA);
        expect(el('fila-a')).toBeNull();
        expect(el('fila-b')).not.toBeNull();
        buscar.value = '';
        buscar.dispatchEvent(new Event('input'));
        await vi.advanceTimersByTimeAsync(ESPERA_BUSQUEDA_TOMA_MS);
        fixture.detectChanges();
        abrirFiltros();
        clic('filtro-SIN');
        expect(tomas.consultarAsistenciasFiltradas).toHaveBeenCalledWith('t-1', { estado: 'SIN', busqueda: '' }, 1, TAMANO_PAGINA_TABLA);
        expect(el('fila-a')).toBeNull();
        expect(el('fila-c')).not.toBeNull();
        clic('filtro-TODOS');
        expect(el('fila-a')).not.toBeNull();
    });

    it('sin coincidencias muestra el aviso del filtro, no el de toma vacia', () => {
        crear();
        abrirFiltros();
        clic('filtro-EX');
        expect(texto('toma-vacia')).toContain('Ningún estudiante coincide con el filtro.');
    });

    it('un cambio de toma del backend recarga la lista y conserva lo marcado sin guardar', () => {
        crear();
        clic('estado-c-AN');
        tomas.consultarAsistenciasFiltradas.mockClear();
        fixture.componentRef.setInput('toma', toma({ totalPresentes: 2 }));
        fixture.detectChanges();
        expect(tomas.consultarAsistenciasFiltradas).toHaveBeenCalledTimes(1);
        expect(marcado('c', 'AN')).toBe(true);
        expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
    });

    it('si el servidor ya trae lo que el docente marco, deja de contarlo como pendiente', () => {
        crear();
        clic('estado-c-AN');
        datos([fila('a', 'AN'), fila('b', 'SJC'), fila('c', 'AN')]);
        fixture.componentRef.setInput('toma', toma({ totalPresentes: 3 }));
        fixture.detectChanges();
        expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    });

    it('un error al cargar muestra el mensaje del backend', () => {
        tomas.consultarAsistenciasFiltradas.mockReturnValue(throwError(() => apiHttpError(403, 'No es titular.', 'SEC_002')));
        crear();
        expect(texto('toma-error')).toContain('No es titular.');
    });

    it('una toma QR abierta ofrece proyectar QR / PIN, deshabilitado con la ventana cerrada', () => {
        crear({ toma: toma({ modo: 'QR' }) });
        const proyecciones: TomaAsistencia[] = [];
        fixture.componentInstance.proyectarQr.subscribe((t) => proyecciones.push(t));
        clicMenu('proyectar-qr');
        expect(proyecciones.map((t) => t.idToma)).toEqual(['t-1']);
        fixture.destroy();
        crear({ toma: toma({ modo: 'QR' }), ventanaAbierta: false });
        expect(itemMenu('proyectar-qr')!.disabled).toBe(true);
    });

    it('una toma manual no ofrece proyectar y una cerrada tampoco ofrece cerrar', () => {
        crear();
        expect(itemMenu('proyectar-qr')).toBeNull();
        expect(itemMenu('cerrar-toma')).not.toBeNull();
        fixture.destroy();
        crear({ toma: toma({ modo: 'QR', estado: 'CERRADA' }) });
        expect(itemMenu('proyectar-qr')).toBeNull();
        expect(itemMenu('cerrar-toma')).toBeNull();
    });

    it('Cerrar toma emite la toma para que el contenedor pida la confirmacion', () => {
        crear();
        const cierres: string[] = [];
        fixture.componentInstance.cerrarToma.subscribe((t) => cierres.push(t.idToma));
        clicMenu('cerrar-toma');
        expect(cierres).toEqual(['t-1']);
    });

    describe('pendientes de validar en la lista unica', () => {
        const porValidarPedido = () => vi.mocked(tomas.consultarAsistenciasFiltradas).mock.calls.some(([, filtro]) => filtro.estado === 'POR_VALIDAR');

        it('en una toma manual abierta no ofrece el filtro "Por validar" ni el aviso', () => {
            crear();
            expect(el('aviso-por-validar')).toBeNull();
            expect(el('por-validar-c')).toBeNull();
            abrirFiltros();
            expect(el('filtro-POR_VALIDAR')).toBeNull();
        });

        it('no hay una segunda lista: cada pendiente aparece una sola vez, señalado en su fila', () => {
            datos([fila('a', 'AN'), fila('b', 'SJC', { fueMarcadoAlCerrar: true }), fila('c', null)]);
            crear({ toma: toma({ modo: 'QR', estado: 'CERRADA' }) });
            expect(el('seccion-pendientes')).toBeNull();
            const raiz = fixture.nativeElement as HTMLElement;
            expect(raiz.querySelectorAll('[data-testid="fila-b"]')).toHaveLength(1);
            expect(texto('por-validar-b')).toBe('Falta al cerrar · por validar');
            expect(texto('por-validar-c')).toBe('Sin lectura QR/PIN · por validar');
            expect(el('por-validar-a')).toBeNull();
            expect(texto('aviso-por-validar')).toContain('2 estudiante(s) por validar');
        });

        it('H-44: en una toma manual cerrada ni el aviso ni las filas hablan de QR o PIN', () => {
            datos([fila('a', 'AN'), fila('c', null)]);
            crear({ toma: toma({ modo: 'MANUAL', estado: 'CERRADA' }) });
            expect(texto('por-validar-c')).toBe('Sin registro · por validar');
            const aviso = texto('aviso-por-validar');
            expect(aviso).toContain('1 estudiante(s) por validar');
            expect(aviso).not.toMatch(/QR|PIN/);
        });

        it('ATA D4: con la sesión terminada no pide corregir: sin aviso "por validar" y las filas solo dicen el motivo', () => {
            datos([fila('a', 'SJC'), fila('b', 'SJC', { fueMarcadoAlCerrar: true }), fila('c', null)]);
            crear({ toma: toma({ modo: 'QR', estado: 'CERRADA', esEditable: false }) });
            expect(el('aviso-por-validar')).toBeNull();
            expect(texto('por-validar-b')).toBe('Falta al cerrar');
            expect(texto('por-validar-c')).toBe('Sin lectura QR/PIN');
            expect(el('por-validar-a')).toBeNull();
        });

        it('un faltante con registro y sin marca de cierre se etiqueta "Por validar"', () => {
            crear({ toma: toma({ modo: 'QR' }) });
            expect(texto('por-validar-b')).toBe('Por validar');
        });

        it('"Ver solo por validar" pide al servidor solo los pendientes, con el conteo de toda la toma', () => {
            datos([fila('a', 'AN'), fila('b', 'AN'), fila('c', null)]);
            crear({ toma: toma({ modo: 'QR' }) });
            clic('ver-por-validar');
            expect(porValidarPedido()).toBe(true);
            expect(el('fila-a')).toBeNull();
            expect(el('fila-b')).toBeNull();
            expect(el('fila-c')).not.toBeNull();
            expect(el('ver-por-validar')).toBeNull();
            abrirFiltros();
            expect(texto('filtro-POR_VALIDAR')).toBe('Por validar (1)');
            expect(el('filtro-POR_VALIDAR')!.getAttribute('aria-pressed')).toBe('true');
        });

        it('el pendiente se corrige con los botones de su fila y se guarda en el lote de la toma', () => {
            crear({ toma: toma({ modo: 'QR' }) });
            clic('estado-c-AN');
            clic('guardar-toma');
            expect(tomas.registrarAsistencias).toHaveBeenCalledTimes(1);
            expect(tomas.registrarAsistencias).toHaveBeenCalledWith('t-1', [{ estudianteId: 'c', estado: 'AN' }]);
        });

        it('si la toma pasa a manual abierta se quitan los pendientes y el filtro vuelve a "Todos"', () => {
            crear({ toma: toma({ modo: 'QR' }) });
            clic('ver-por-validar');
            fixture.componentRef.setInput('toma', toma({ modo: 'MANUAL' }));
            fixture.detectChanges();
            fixture.detectChanges();
            expect(el('por-validar-c')).toBeNull();
            expect(el('fila-a')).not.toBeNull();
            expect(vi.mocked(tomas.consultarAsistenciasFiltradas).mock.lastCall![1].estado).toBe('TODOS');
        });
    });

    it('el componente no usa setInterval', () => {
        const intervalo = vi.spyOn(window, 'setInterval');
        crear();
        expect(intervalo).not.toHaveBeenCalled();
    });

    describe('UX densidad: barra fija con una accion primaria', () => {
        it('la barra visible conserva Guardar, "Marcar todos presentes", contador e indicador; el resto va al menu', () => {
            crear({ toma: toma({ modo: 'QR' }) });
            const barra = el('barra-acciones') as HTMLElement;
            const visibles = Array.from(barra.querySelectorAll('button')).filter((b) => !b.hasAttribute('role'));
            expect(visibles).toHaveLength(3);
            expect(el('marcar-todos-presentes')).not.toBeNull();
            expect(el('guardar-toma')).not.toBeNull();
            expect(el('contador-marcados')).not.toBeNull();
            expect(el('indicador-sin-guardar')).not.toBeNull();
            expect(el('marcar-faltantes')).toBeNull();
            expect(itemMenu('marcar-faltantes')).not.toBeNull();
            expect(itemMenu('proyectar-qr')).not.toBeNull();
            expect(itemMenu('cerrar-toma')).not.toBeNull();
        });

        it('la cabecera de la toma ya no repite botones de accion', () => {
            crear({ toma: toma({ modo: 'QR' }) });
            const raiz = fixture.nativeElement as HTMLElement;
            const cabecera = raiz.querySelector('[data-testid="toma-cabecera"]') as HTMLElement;
            expect(cabecera.querySelectorAll('button')).toHaveLength(0);
        });

        it('existe un unico boton Guardar (se retira el duplicado al pie de la lista)', () => {
            crear();
            expect(el('guardar-toma-final')).toBeNull();
            expect(el('guardar-toma')).not.toBeNull();
        });

        it('los filtros por estado estan plegados hasta pulsar "Filtros" y la busqueda siempre se ve', () => {
            crear();
            expect(el('buscar-estudiante')).not.toBeNull();
            expect(el('filtro-SIN')).toBeNull();
            abrirFiltros();
            expect(el('filtro-SIN')).not.toBeNull();
        });

        it('con un filtro de estado aplicado el boton Filtros indica 1 activo', () => {
            crear();
            expect(el('filtros-activos')).toBeNull();
            abrirFiltros();
            clic('filtro-SIN');
            expect(el('filtros-activos')?.textContent?.trim()).toBe('1');
        });
    });

    describe('D8: pulsar el estado ya guardado', () => {
        const aviso = (id: string) => texto(`ya-registrada-${id}`);

        it('avisa «Ya registrada, sin cambios por guardar» sin habilitar Guardar', () => {
            crear();
            clic('estado-a-AN');
            expect(aviso('a')).toBe('Ya registrada, sin cambios por guardar');
            expect(el('ya-registrada-a')!.getAttribute('aria-live')).toBe('polite');
            expect(boton('guardar-toma').disabled).toBe(true);
            expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
        });

        it('el aviso solo aparece en la fila pulsada', () => {
            crear();
            clic('estado-a-AN');
            expect(aviso('b')).toBe('');
        });

        it('cambiar a otro estado quita el aviso y deja el cambio sin guardar', () => {
            crear();
            clic('estado-a-AN');
            clic('estado-a-SJC');
            expect(aviso('a')).toBe('');
            expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
        });

        it('un estado distinto del guardado no avisa', () => {
            crear();
            clic('estado-c-AN');
            expect(aviso('c')).toBe('');
        });

        it('volver al estado guardado después de un cambio local revierte sin el aviso de «ya registrada»', () => {
            crear();
            clic('estado-b-AN');
            clic('estado-b-SJC');
            expect(aviso('b')).toBe('');
            expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
        });

        it('con la toma bloqueada no avisa ni cambia nada', () => {
            crear({ toma: toma({ estado: 'CERRADA', esEditable: false }) });
            fixture.detectChanges();
            expect(aviso('a')).toBe('');
        });
    });
});
