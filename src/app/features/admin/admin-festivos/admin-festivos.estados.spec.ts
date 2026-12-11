import type { MockedObject } from 'vitest';
import { HttpErrorResponse } from '@angular/common/http';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { FestivosAnio, RecargaFestivos, SesionFestivoConAsistencia } from '../../../core/models/festivo.model';
import { AdminFestivosService } from '../../../core/services/admin-festivos.service';
import { AdminFestivosComponent } from './admin-festivos.component';
import { TablaDatosComponent } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';

describe('AdminFestivosComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<AdminFestivosComponent>;
  let component: AdminFestivosComponent;
  let servicio: MockedObject<AdminFestivosService>;
  const anioActual = new Date().getFullYear();

  const festivos = (anio: number, total = 40): FestivosAnio => ({
    anio,
    fuenteUltimaCarga: 'CALENDARIOS_NACIONALES',
    fechaUltimaCargaUtc: '2026-11-07T05:00:00Z',
    diferenciasCalculoLocal: 0,
    atribucion: { texto: 'Fuente: Calendarios Nacionales', url: 'https://calendariosnacionales.com' },
    festivos: [{ fecha: `${anio}-01-01`, nombre: 'Año Nuevo', fuente: 'CALENDARIOS_NACIONALES', estaActivo: true }],
    totalFestivos: total,
  });
  const sesion: SesionFestivoConAsistencia = {
    idSesion: 'ses-1',
    idGrupo: 'g-1',
    nombreGrupo: 'Grupo 01',
    nombreAsignatura: 'Cálculo',
    nombreDocente: 'Ana Docente',
    fechaHoraInicioUtc: '2026-03-23T13:00:00Z',
    fecha: '2026-03-23',
    nombreFestivo: 'San José',
    totalTomas: 1,
    totalRegistros: 30,
  };
  const paginaSesiones = (elementos: SesionFestivoConAsistencia[], total = elementos.length) => ({
    exitoso: true,
    elementos,
    numeroPagina: 1,
    tamanoPagina: 15,
    totalElementos: total,
    totalPaginas: Math.max(1, Math.ceil(total / 15)),
  });
  const recarga: RecargaFestivos = {
    anio: anioActual,
    fuente: 'CALENDARIOS_NACIONALES',
    usoRespaldo: true,
    totalFestivos: 19,
    festivosInsertados: 1,
    festivosActualizados: 18,
    festivosDesactivados: 0,
    diferenciasCalculoLocal: 0,
    aplicacion: { gruposProcesados: 12, sesionesCanceladas: 3, sesionesConAsistencia: 1 },
  };

  beforeEach(() => {
    servicio = {
      consultar: vi.fn().mockImplementation((anio: number) => of({ exitoso: true, datos: festivos(anio) })),
      sesionesConAsistencia: vi.fn().mockReturnValue(of(paginaSesiones([sesion], 40))),
      recargar: vi.fn().mockReturnValue(of({ exitoso: true, datos: recarga })),
    } as unknown as MockedObject<AdminFestivosService>;
    TestBed.configureTestingModule({ imports: [AdminFestivosComponent], providers: [{ provide: AdminFestivosService, useValue: servicio }] });
    fixture = TestBed.createComponent(AdminFestivosComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const q = (id: string) => fixture.debugElement.query(By.css(`[data-testid="${id}"]`));

  it('la tabla de festivos cambia de página y de tamaño consultando al servicio', () => {
    const tabla = fixture.debugElement.query(By.directive(TablaDatosComponent));
    tabla.triggerEventHandler('paginaChange', 2);
    expect(servicio.consultar).toHaveBeenLastCalledWith(anioActual, 2, expect.any(Number));
    fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('tamanoPaginaChange', 25);
    expect(servicio.consultar).toHaveBeenLastCalledWith(anioActual, 1, 25);
  });

  it('el chip del año siguiente consulta ese año y el botón Consultar aplica el año escrito', () => {
    q('anio-siguiente').nativeElement.click();
    expect(servicio.consultar).toHaveBeenLastCalledWith(anioActual + 1, 1, expect.any(Number));
    fixture.detectChanges();
    expect(component.anio()).toBe(anioActual + 1);

    q('anio-input').triggerEventHandler('input', { target: { value: '2030' } });
    q('anio-ir').nativeElement.click();
    expect(servicio.consultar).toHaveBeenLastCalledWith(2030, 1, expect.any(Number));
  });

  it('Enter en el año, el chip del año actual y la pestaña de festivos vuelven a consultar', () => {
    q('anio-input').triggerEventHandler('input', { target: { value: '2031' } });
    q('anio-input').triggerEventHandler('keydown.enter', {});
    expect(servicio.consultar).toHaveBeenLastCalledWith(2031, 1, expect.any(Number));
    q('anio-actual').nativeElement.click();
    expect(servicio.consultar).toHaveBeenLastCalledWith(anioActual, 1, expect.any(Number));
    q('tab-sesiones').nativeElement.click();
    fixture.detectChanges();
    q('tab-festivos').nativeElement.click();
    fixture.detectChanges();
    expect(component.pestana()).toBe('FESTIVOS');
    expect(q('festivos-tabla')).not.toBeNull();
  });

  it('un error al cargar los festivos ofrece reintentar', () => {
    servicio.consultar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Falla' } })));
    component.cargarFestivos();
    fixture.detectChanges();
    expect(q('estado-error')).not.toBeNull();
    servicio.consultar.mockImplementation((anio: number) => of({ exitoso: true, datos: festivos(anio) }));
    q('reintentar').nativeElement.click();
    fixture.detectChanges();
    expect(q('estado-error')).toBeNull();
  });

  describe('pestaña de sesiones en festivo', () => {
    beforeEach(() => {
      q('tab-sesiones').nativeElement.click();
      fixture.detectChanges();
    });

    it('lista las sesiones y la tabla cambia de página y de tamaño', () => {
      expect(q('sesion-festivo-fila-ses-1')).not.toBeNull();
      fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('paginaChange', 2);
      expect(servicio.sesionesConAsistencia).toHaveBeenLastCalledWith(anioActual, 2, expect.any(Number));
      fixture.debugElement.query(By.directive(TablaDatosComponent)).triggerEventHandler('tamanoPaginaChange', 50);
      expect(servicio.sesionesConAsistencia).toHaveBeenLastCalledWith(anioActual, 1, 50);
    });

    it('un error muestra el aviso y Reintentar vuelve a consultar', () => {
      servicio.sesionesConAsistencia.mockReturnValue(
        throwError(() => new HttpErrorResponse({ status: 500, error: { message: 'Falla de sesiones' } })),
      );
      component.cargarSesiones();
      fixture.detectChanges();
      expect(q('sesiones-error')).not.toBeNull();

      servicio.sesionesConAsistencia.mockReturnValue(of(paginaSesiones([])));
      q('sesiones-reintentar').nativeElement.click();
      fixture.detectChanges();
      expect(q('sesiones-error')).toBeNull();
      expect(q('sesiones-vacio')).not.toBeNull();
    });
  });

  describe('recarga del año', () => {
    it('el botón abre el diálogo, cancelar y cerrar con la X lo cierran', () => {
      q('recargar-anio').nativeElement.click();
      fixture.detectChanges();
      expect(component.recargaAbierta()).toBe(true);
      q('cancelar-recarga').nativeElement.click();
      expect(component.recargaAbierta()).toBe(false);

      component.abrirRecarga();
      fixture.detectChanges();
      fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
      expect(component.recargaAbierta()).toBe(false);
    });

    it('confirmar recarga muestra el resumen con el aviso del cálculo de respaldo', () => {
      component.abrirRecarga();
      fixture.detectChanges();
      q('confirmar-recarga').nativeElement.click();
      fixture.detectChanges();
      expect(servicio.recargar).toHaveBeenCalledWith(anioActual);
      expect(q('resumen-recarga').nativeElement.textContent).toContain('cálculo local de respaldo');
    });

    it('si la recarga falla deja el diálogo abierto con el error', () => {
      servicio.recargar.mockReturnValue(throwError(() => new HttpErrorResponse({ status: 502, error: { message: 'Proveedor caído' } })));
      component.abrirRecarga();
      fixture.detectChanges();
      q('confirmar-recarga').nativeElement.click();
      fixture.detectChanges();
      expect(component.recargaAbierta()).toBe(true);
      expect(q('error-recarga')).not.toBeNull();
    });
  });
});
