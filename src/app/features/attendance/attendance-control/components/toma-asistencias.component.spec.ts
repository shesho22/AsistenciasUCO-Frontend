import { ComponentFixture, TestBed } from '@angular/core/testing';
import { NEVER, of, throwError } from 'rxjs';
import { TomaAsistenciasComponent } from './toma-asistencias.component';
import { TomaAsistenciaService } from '../../../../core/services/toma-asistencia.service';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { AsistenciaToma, FaltanteToma, TomaAsistencia } from '../../../../core/models/toma-asistencia.model';
import { apiHttpError } from '../../../../core/testing/api-error.fixture';

function toma(parcial: Partial<TomaAsistencia> = {}): TomaAsistencia {
  return {
    idToma: 't-1', idSesion: 's-1', idGrupo: 'g-1', numero: 1, modo: 'MANUAL', estado: 'ABIERTA',
    esImplicita: false, fechaAperturaUtc: '2026-11-10T13:00:00Z', fechaCierreUtc: null, horasToma: 1,
    fechaPuntoControlUtc: '2026-11-10T13:00:00Z', ordenPuntoControl: 1, minutosTramoAnterior: 0, minutosTramoSiguiente: 60, esEditable: true, editableHastaUtc: null,
    totalRegistros: 3, totalPresentes: 1, totalAusentes: 1, totalExcusas: 0, tieneQrActivo: false, ...parcial,
  };
}

function fila(id: string, estado: AsistenciaToma['estado'], parcial: Partial<AsistenciaToma> = {}): AsistenciaToma {
  return {
    estudianteId: id, nombreCompleto: `Estudiante ${id}`, estado,
    registradoPorEstudiante: false, fechaRegistroUtc: estado ? '2026-11-10T13:05:00Z' : null, ...parcial,
  };
}

function pagina(elementos: AsistenciaToma[], numeroPagina = 1, totalPaginas = 1) {
  return { exitoso: true, elementos, numeroPagina, tamanoPagina: 100, totalElementos: elementos.length, totalPaginas };
}

describe('TomaAsistenciasComponent (CULM-001 UX toma)', () => {
  let fixture: ComponentFixture<TomaAsistenciasComponent>;
  let tomas: jasmine.SpyObj<TomaAsistenciaService>;

  const el = (id: string) => (fixture.nativeElement as HTMLElement).querySelector(`[data-testid="${id}"]`) as HTMLElement | null;
  const boton = (id: string) => el(id) as HTMLButtonElement;
  const texto = (id: string) => (el(id)?.textContent ?? '').replace(/\s+/g, ' ').trim();
  const marcado = (id: string, estado: string) => el(`estado-${id}-${estado}`)!.getAttribute('aria-pressed') === 'true';

  function crear(opciones: { toma?: TomaAsistencia; ventanaAbierta?: boolean } = {}) {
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
    if (!el('filtros-panel')) clic('filtros-toggle');
  };

  function confirmar(accion: 'confirmar' | 'cancelar') {
    (document.querySelector(`[data-accion="${accion}"]`) as HTMLButtonElement).click();
    fixture.detectChanges();
  }

  beforeEach(() => {
    tomas = jasmine.createSpyObj<TomaAsistenciaService>('TomaAsistenciaService', [
      'consultarAsistencias', 'registrarAsistencias', 'consultarFaltantes',
    ]);
    tomas.consultarAsistencias.and.returnValue(of(pagina([
      fila('a', 'AN', { registradoPorEstudiante: true }), fila('b', 'SJC'), fila('c', null),
    ])));
    tomas.consultarFaltantes.and.returnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 100, totalElementos: 0, totalPaginas: 1 }));
    tomas.registrarAsistencias.and.returnValue(of({ exitoso: true, datos: { idToma: 't-1', idSesion: 's-1', totalRegistros: 1 } }));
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
    expect(tomas.consultarAsistencias).toHaveBeenCalledWith('t-1', 1, 100);
    expect(texto('fila-a')).toContain('Estudiante a');
    expect(marcado('a', 'AN')).toBeTrue();
    expect(marcado('b', 'SJC')).toBeTrue();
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

  it('recorre todas las paginas de la toma', () => {
    tomas.consultarAsistencias.and.callFake(((_t: string, p: number) =>
      of(p === 1 ? pagina([fila('a', 'AN')], 1, 2) : pagina([fila('b', 'AN')], 2, 2))) as never);
    crear();
    expect(el('fila-a')).not.toBeNull();
    expect(el('fila-b')).not.toBeNull();
  });

  it('muestra el contador de marcados sobre el total', () => {
    crear();
    expect(texto('contador-marcados')).toContain('2 de 3');
  });

  it('la barra de acciones es fija (sticky) y contiene Guardar arriba', () => {
    crear();
    expect(el('barra-acciones')!.className).toContain('sticky');
    expect(el('barra-acciones')!.contains(el('guardar-toma'))).toBeTrue();
  });

  it('Guardar queda deshabilitado sin cambios y sin indicador de pendientes', () => {
    crear();
    expect(boton('guardar-toma').disabled).toBeTrue();
    expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
  });

  it('marcar un estudiante habilita Guardar, indica cambios sin guardar y emite el conteo', () => {
    crear();
    const conteos: number[] = [];
    fixture.componentInstance.sinGuardar.subscribe((n) => conteos.push(n));
    clic('estado-c-AN');
    expect(boton('guardar-toma').disabled).toBeFalse();
    expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
    expect(texto('contador-marcados')).toContain('3 de 3');
    expect(conteos.at(-1)).toBe(1);
  });

  it('volver al estado guardado deja de contar como cambio', () => {
    crear();
    clic('estado-b-AN');
    expect(boton('guardar-toma').disabled).toBeFalse();
    clic('estado-b-SJC');
    expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
  });

  it('"Marcar todos presentes" sin sobrescribir marcas aplica sin confirmar y deja Guardar habilitado arriba', () => {
    tomas.consultarAsistencias.and.returnValue(of(pagina([fila('a', null), fila('b', null)])));
    crear();
    clic('marcar-todos-presentes');
    expect(document.querySelector('[data-accion="confirmar"]')).toBeNull();
    expect(marcado('a', 'AN')).toBeTrue();
    expect(marcado('b', 'AN')).toBeTrue();
    expect(texto('indicador-sin-guardar')).toContain('2 sin guardar');
    expect(boton('guardar-toma').disabled).toBeFalse();
  });

  it('"Marcar todos presentes" pide confirmacion si sobrescribe una falta, y respeta las excusas', () => {
    tomas.consultarAsistencias.and.returnValue(of(pagina([fila('a', 'SJC'), fila('b', 'EX'), fila('c', null)])));
    crear();
    clic('marcar-todos-presentes');
    expect(document.querySelector('[data-accion="confirmar"]')).not.toBeNull();
    expect(marcado('a', 'AN')).toBeFalse();
    confirmar('confirmar');
    expect(marcado('a', 'AN')).toBeTrue();
    expect(marcado('c', 'AN')).toBeTrue();
    expect(marcado('b', 'EX')).toBeTrue();
  });

  it('cancelar la confirmacion no cambia nada', () => {
    tomas.consultarAsistencias.and.returnValue(of(pagina([fila('a', 'SJC')])));
    crear();
    clic('marcar-todos-presentes');
    confirmar('cancelar');
    expect(marcado('a', 'SJC')).toBeTrue();
    expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
  });

  it('"Marcar faltantes" confirma y marca falta solo a quienes no tienen registro', () => {
    crear();
    clicMenu('marcar-faltantes');
    expect(document.querySelector('[data-accion="confirmar"]')).not.toBeNull();
    confirmar('confirmar');
    expect(marcado('c', 'SJC')).toBeTrue();
    expect(marcado('a', 'AN')).toBeTrue();
    expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
  });

  it('"Marcar faltantes" sin estudiantes sin registro avisa y no abre confirmacion', () => {
    tomas.consultarAsistencias.and.returnValue(of(pagina([fila('a', 'AN')])));
    crear();
    const avisos: string[] = [];
    fixture.componentInstance.notificacion.subscribe((n) => avisos.push(n.tipo));
    clicMenu('marcar-faltantes');
    expect(document.querySelector('[data-accion="confirmar"]')).toBeNull();
    expect(avisos).toEqual(['info']);
  });

  it('Guardar envia solo los cambios al lote de la toma, limpia pendientes y notifica con el mensaje del backend', () => {
    tomas.registrarAsistencias.and.returnValue(of({
      exitoso: true, mensajeUsuario: 'Asistencia de la toma guardada.', datos: { idToma: 't-1', idSesion: 's-1', totalRegistros: 2 },
    }));
    crear();
    const eventos: string[] = [];
    let actualizado = 0;
    fixture.componentInstance.notificacion.subscribe((n) => eventos.push(`${n.tipo}:${n.texto}`));
    fixture.componentInstance.actualizado.subscribe(() => actualizado++);
    clic('estado-c-AN');
    clic('estado-b-AN');
    clic('guardar-toma');
    expect(tomas.registrarAsistencias).toHaveBeenCalledOnceWith('t-1', [
      { estudianteId: 'b', estado: 'AN' }, { estudianteId: 'c', estado: 'AN' },
    ]);
    expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
    expect(eventos).toEqual(['success:Asistencia de la toma guardada.']);
    expect(actualizado).toBe(1);
    expect(marcado('c', 'AN')).toBeTrue();
  });

  it('el Guardar del final de la lista hace lo mismo que el de arriba', () => {
    crear();
    clic('estado-c-AN');
    clic('guardar-toma');
    expect(tomas.registrarAsistencias).toHaveBeenCalledOnceWith('t-1', [{ estudianteId: 'c', estado: 'AN' }]);
  });

  it('divide el guardado en lotes de 200 registros (maximo del contrato)', () => {
    const muchos = Array.from({ length: 201 }, (_, i) => fila(`e${i}`, null));
    tomas.consultarAsistencias.and.returnValue(of(pagina(muchos)));
    crear();
    clic('marcar-todos-presentes');
    clic('guardar-toma');
    expect(tomas.registrarAsistencias).toHaveBeenCalledTimes(2);
    expect(tomas.registrarAsistencias.calls.argsFor(0)[1]).toHaveSize(200);
    expect(tomas.registrarAsistencias.calls.argsFor(1)[1]).toHaveSize(1);
  });

  it('un error al guardar muestra el mensaje del backend y conserva los cambios', () => {
    tomas.registrarAsistencias.and.returnValue(throwError(() => apiHttpError(400, 'Estado inválido.', 'ATT_001')));
    crear();
    const avisos: string[] = [];
    fixture.componentInstance.notificacion.subscribe((n) => avisos.push(`${n.tipo}:${n.texto}`));
    clic('estado-c-AN');
    clic('guardar-toma');
    expect(avisos).toEqual(['error:Estado inválido.']);
    expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
  });

  it('un 409 de ventana descarta los cambios, avisa con el mensaje del backend y pide recargar las tomas', () => {
    tomas.registrarAsistencias.and.returnValue(throwError(() => apiHttpError(409, 'La sesión ya cerró.', 'ERR_SESION_CERRADA')));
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
    expect(boton('marcar-todos-presentes').disabled).toBeTrue();
    expect(itemMenu('marcar-faltantes')!.disabled).toBeTrue();
    expect(boton('estado-c-AN').disabled).toBeTrue();
    expect(boton('guardar-toma').disabled).toBeTrue();
    expect(texto('toma-aviso-edicion')).toBe(
      'La sesión terminó: las tomas quedaron cerradas. Las correcciones se hacen por justificación.'
    );
  });

  it('una toma cerrada editable con plazo informa hasta cuándo se puede corregir y deja marcar', () => {
    crear({ toma: toma({ estado: 'CERRADA', esEditable: true, editableHastaUtc: '2026-11-10T15:30:00Z' }) });
    expect(boton('estado-c-AN').disabled).toBeFalse();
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
    tomas.registrarAsistencias.and.returnValue(throwError(() => apiHttpError(409, 'Conflicto genérico.', 'TOM_012')));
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

  it('filtra por nombre y por estado', () => {
    crear();
    const buscar = el('buscar-estudiante') as HTMLInputElement;
    buscar.value = 'estudiante b';
    buscar.dispatchEvent(new Event('input'));
    fixture.detectChanges();
    expect(el('fila-a')).toBeNull();
    expect(el('fila-b')).not.toBeNull();
    buscar.value = '';
    buscar.dispatchEvent(new Event('input'));
    abrirFiltros();
    clic('filtro-SIN');
    expect(el('fila-a')).toBeNull();
    expect(el('fila-c')).not.toBeNull();
    clic('filtro-TODOS');
    expect(el('fila-a')).not.toBeNull();
  });

  it('un cambio de toma del backend recarga la lista y conserva lo marcado sin guardar', () => {
    crear();
    clic('estado-c-AN');
    tomas.consultarAsistencias.calls.reset();
    fixture.componentRef.setInput('toma', toma({ totalPresentes: 2 }));
    fixture.detectChanges();
    expect(tomas.consultarAsistencias).toHaveBeenCalledTimes(1);
    expect(marcado('c', 'AN')).toBeTrue();
    expect(texto('indicador-sin-guardar')).toContain('1 sin guardar');
  });

  it('si el servidor ya trae lo que el docente marco, deja de contarlo como pendiente', () => {
    crear();
    clic('estado-c-AN');
    tomas.consultarAsistencias.and.returnValue(of(pagina([fila('a', 'AN'), fila('b', 'SJC'), fila('c', 'AN')])));
    fixture.componentRef.setInput('toma', toma({ totalPresentes: 3 }));
    fixture.detectChanges();
    expect(texto('indicador-sin-guardar')).toContain('Todo guardado');
  });

  it('un error al cargar muestra el mensaje del backend', () => {
    tomas.consultarAsistencias.and.returnValue(throwError(() => apiHttpError(403, 'No es titular.', 'SEC_002')));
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
    expect(itemMenu('proyectar-qr')!.disabled).toBeTrue();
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
    const faltante = (id: string, parcial: Partial<FaltanteToma> = {}): FaltanteToma => ({
      estudianteId: id, nombreCompleto: `Estudiante ${id}`, tieneRegistro: false, estado: null, marcadoAlCerrar: false, ...parcial,
    });
    const paginaFaltantes = (elementos: FaltanteToma[]) =>
      of({ exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 100, totalElementos: elementos.length, totalPaginas: 1 });

    it('en una toma manual abierta no consulta pendientes ni ofrece el filtro "Por validar"', () => {
      crear();
      expect(tomas.consultarFaltantes).not.toHaveBeenCalled();
      expect(el('aviso-por-validar')).toBeNull();
      abrirFiltros();
      expect(el('filtro-POR_VALIDAR')).toBeNull();
    });

    it('no hay una segunda lista: cada pendiente aparece una sola vez, señalado en su fila', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([
        faltante('b', { tieneRegistro: true, estado: 'SJC', marcadoAlCerrar: true }), faltante('c'),
      ]));
      crear({ toma: toma({ modo: 'QR', estado: 'CERRADA' }) });
      expect(tomas.consultarFaltantes).toHaveBeenCalledWith('t-1', 1, 100);
      expect(el('seccion-pendientes')).toBeNull();
      const raiz = fixture.nativeElement as HTMLElement;
      expect(raiz.querySelectorAll('[data-testid="fila-b"]')).toHaveSize(1);
      expect(texto('por-validar-b')).toBe('Falta al cerrar · por validar');
      expect(texto('por-validar-c')).toBe('Sin lectura QR/PIN · por validar');
      expect(el('por-validar-a')).toBeNull();
      expect(texto('aviso-por-validar')).toContain('2 estudiante(s) por validar');
    });

    it('H-44: en una toma manual cerrada ni el aviso ni las filas hablan de QR o PIN', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([faltante('c')]));
      crear({ toma: toma({ modo: 'MANUAL', estado: 'CERRADA' }) });
      expect(texto('por-validar-c')).toBe('Sin registro · por validar');
      const aviso = texto('aviso-por-validar');
      expect(aviso).toContain('1 estudiante(s) por validar');
      expect(aviso).not.toMatch(/QR|PIN/);
    });

    it('ATA D4: con la sesión terminada no pide corregir: sin aviso "por validar" y las filas solo dicen el motivo', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([
        faltante('b', { tieneRegistro: true, estado: 'SJC', marcadoAlCerrar: true }), faltante('c'),
        faltante('a', { tieneRegistro: true, estado: 'SJC' }),
      ]));
      crear({ toma: toma({ modo: 'QR', estado: 'CERRADA', esEditable: false }) });
      expect(el('aviso-por-validar')).toBeNull();
      expect(texto('por-validar-b')).toBe('Falta al cerrar');
      expect(texto('por-validar-c')).toBe('Sin lectura QR/PIN');
      expect(el('por-validar-a')).toBeNull();
    });

    it('un faltante con registro y sin marca de cierre se etiqueta "Por validar"', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([faltante('b', { tieneRegistro: true, estado: 'SJC' })]));
      crear({ toma: toma({ modo: 'QR' }) });
      expect(texto('por-validar-b')).toBe('Por validar');
    });

    it('"Ver solo por validar" y el filtro dejan solo a los pendientes, con su conteo', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([faltante('c')]));
      crear({ toma: toma({ modo: 'QR' }) });
      clic('ver-por-validar');
      expect(el('fila-a')).toBeNull();
      expect(el('fila-b')).toBeNull();
      expect(el('fila-c')).not.toBeNull();
      expect(el('ver-por-validar')).toBeNull();
      abrirFiltros();
      expect(texto('filtro-POR_VALIDAR')).toBe('Por validar (1)');
      expect(el('filtro-POR_VALIDAR')!.getAttribute('aria-pressed')).toBe('true');
    });

    it('el pendiente se corrige con los botones de su fila y se guarda en el lote de la toma', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([faltante('c')]));
      crear({ toma: toma({ modo: 'QR' }) });
      clic('estado-c-AN');
      clic('guardar-toma');
      expect(tomas.registrarAsistencias).toHaveBeenCalledOnceWith('t-1', [{ estudianteId: 'c', estado: 'AN' }]);
    });

    it('si la consulta de pendientes falla muestra el mensaje del backend sin ocultar la lista', () => {
      tomas.consultarFaltantes.and.returnValue(throwError(() => apiHttpError(500, 'No se pudieron consultar los pendientes.')));
      crear({ toma: toma({ modo: 'QR' }) });
      expect(texto('toma-error')).toContain('No se pudieron consultar los pendientes.');
      expect(el('fila-a')).not.toBeNull();
    });

    it('si la toma pasa a manual abierta se limpian los pendientes y el filtro vuelve a "Todos"', () => {
      tomas.consultarFaltantes.and.returnValue(paginaFaltantes([faltante('c')]));
      crear({ toma: toma({ modo: 'QR' }) });
      clic('ver-por-validar');
      fixture.componentRef.setInput('toma', toma({ modo: 'MANUAL' }));
      fixture.detectChanges();
      expect(el('por-validar-c')).toBeNull();
      expect(el('fila-a')).not.toBeNull();
    });
  });

  it('el componente no usa setInterval', () => {
    const intervalo = spyOn(window, 'setInterval').and.callThrough();
    crear();
    expect(intervalo).not.toHaveBeenCalled();
  });

  describe('UX densidad: barra fija con una accion primaria', () => {
    it('la barra visible conserva Guardar, "Marcar todos presentes", contador e indicador; el resto va al menu', () => {
      crear({ toma: toma({ modo: 'QR' }) });
      const barra = el('barra-acciones') as HTMLElement;
      const visibles = Array.from(barra.querySelectorAll('button')).filter((b) => !b.hasAttribute('role'));
      expect(visibles).toHaveSize(3);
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
      expect(cabecera.querySelectorAll('button')).toHaveSize(0);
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
      expect(boton('guardar-toma').disabled).toBeTrue();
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
