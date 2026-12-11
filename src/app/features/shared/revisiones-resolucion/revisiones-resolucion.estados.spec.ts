import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { RevisionesResolucionComponent } from './revisiones-resolucion.component';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RevisionCancelacion } from '../../../core/models/revision-cancelacion.model';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { apiHttpError } from '../../../core/testing/api-error.fixture';

describe('RevisionesResolucionComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<RevisionesResolucionComponent>;
  let component: RevisionesResolucionComponent;
  let servicio: MockedObject<RevisionCancelacionService>;

  const revision: RevisionCancelacion = {
    id: 'rev-1',
    estado: 'PROPUESTA',
    nombreEstado: 'Propuesta de cancelación',
    requiereAccionDocente: false,
    requiereAccionResolutor: true,
    esResolutorActual: true,
    accionesPermitidas: ['APROBAR', 'RECHAZAR'],
    perfilResolutorActual: 'COORDINADOR',
    fechaEscalamientoUtc: null,
    estudiante: { id: 'est-1', nombreCompleto: 'Estudiante Ejemplo' },
    estadoMatricula: 'A',
    grupo: { id: 'grp-1', codigo: 1, nombre: 'G01' },
    asignatura: { id: 'asig-1', nombre: 'Bases de datos' },
    docente: { id: 'doc-1', nombreCompleto: 'Docente Titular' },
    programa: { id: 'prg-1', nombre: 'Ingeniería de Sistemas' },
    porcentajeCreacion: 21.43,
    porcentajeActual: 22.5,
    umbralPerdida: 20,
    horasFalta: 9,
    horasDictadas: 40,
    fechaCreacionUtc: '2026-11-08T10:00:00Z',
    decisionDocente: 'PROPONER',
    motivoDocente: 'Ausencias constantes',
    fechaDecisionDocenteUtc: '2026-11-08T10:05:00Z',
    decisionResolucion: null,
    motivoResolucion: null,
    resolutor: null,
    fechaResolucionUtc: null,
  };
  const pagina = (elementos: RevisionCancelacion[], total = elementos.length) => ({
    exitoso: true,
    elementos,
    numeroPagina: 1,
    tamanoPagina: 20,
    totalElementos: total,
    totalPaginas: Math.max(1, Math.ceil(total / 20)),
  });

  function montar(rol: 'COORDINADOR' | 'DECANO') {
    servicio = {
      consultarCoordinador: vi.fn().mockReturnValue(of(pagina([revision], 45))),
      consultarDecano: vi.fn().mockReturnValue(of(pagina([revision], 45))),
      resolverCoordinador: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Resuelto' })),
    } as unknown as MockedObject<RevisionCancelacionService>;
    TestBed.configureTestingModule({
      imports: [RevisionesResolucionComponent],
      providers: [
        { provide: RevisionCancelacionService, useValue: servicio },
        { provide: RealtimeService, useValue: { allEvents: () => of() } },
      ],
    });
    fixture = TestBed.createComponent(RevisionesResolucionComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('rol', rol);
    fixture.detectChanges();
  }

  const css = (s: string) => fixture.debugElement.query(By.css(s));

  describe('coordinador', () => {
    beforeEach(() => montar('COORDINADOR'));

    it('el filtro "Solo pendientes" consulta de nuevo con su valor', () => {
      css('[data-testid="filtro-pendientes"]').triggerEventHandler('ngModelChange', false);
      expect(servicio.consultarCoordinador).toHaveBeenLastCalledWith(expect.objectContaining({ soloPendientes: false, pagina: 1 }));
    });

    it('la paginación pide la página elegida', () => {
      fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageChange', 2);
      expect(servicio.consultarCoordinador).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
    });

    it('Aprobar abre el modal, el motivo habilita Emitir y enviar resuelve y avisa', () => {
      css('[data-testid="rev-aprobar"]').nativeElement.click();
      fixture.detectChanges();
      expect(component.modalAbierto()).toBe(true);
      expect(css('[data-testid="modal-titulo"]').nativeElement.textContent).toContain('Aprobar cancelación');

      const enviarSinMotivo = { preventDefault: vi.fn() };
      css('form').triggerEventHandler('submit', enviarSinMotivo);
      expect(servicio.resolverCoordinador).not.toHaveBeenCalled();

      css('textarea').triggerEventHandler('input', { target: { value: ' Reglamento art. 5 ' } });
      fixture.detectChanges();
      css('form').triggerEventHandler('submit', { preventDefault: vi.fn() });
      expect(servicio.resolverCoordinador).toHaveBeenCalledWith('rev-1', { decision: 'APROBAR', motivo: 'Reglamento art. 5' });
      expect(component.modalAbierto()).toBe(false);
    });

    it('si resolver falla deja el modal abierto con el error del servidor', () => {
      servicio.resolverCoordinador.mockReturnValue(throwError(() => apiHttpError(409, 'REV_001', 'Ya fue resuelta')));
      css('[data-testid="rev-rechazar"]').nativeElement.click();
      fixture.detectChanges();
      css('textarea').triggerEventHandler('input', { target: { value: 'No procede' } });
      css('form').triggerEventHandler('submit', { preventDefault: vi.fn() });
      fixture.detectChanges();
      expect(component.modalAbierto()).toBe(true);
      expect(component.modalError()).not.toBeNull();
      expect(css('[role="alert"]')).not.toBeNull();
    });

    it('Cancelar y la X cierran el modal', () => {
      component.abrirModalResolucion(revision, 'RECHAZAR');
      fixture.detectChanges();
      const cancelar = fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.trim() === 'Cancelar');
      cancelar?.nativeElement.click();
      expect(component.modalAbierto()).toBe(false);

      component.abrirModalResolucion(revision, 'APROBAR');
      fixture.detectChanges();
      fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
      expect(component.modalAbierto()).toBe(false);
    });

    it('sin registros el estado vacío ofrece ver también las resueltas', () => {
      servicio.consultarCoordinador.mockReturnValue(of(pagina([])));
      component.cargarRevisiones();
      fixture.detectChanges();
      const vacio = fixture.debugElement.query(By.directive(EmptyStateComponent));
      expect(vacio.nativeElement.textContent).toContain('No hay revisiones para mostrar');
      vacio.triggerEventHandler('accion', undefined);
      expect(component.filtroSoloPendientes()).toBe(false);
    });

    it('un error de carga muestra el mensaje del servidor', () => {
      servicio.consultarCoordinador.mockReturnValue(throwError(() => apiHttpError(500, 'X', 'Servicio caído')));
      component.cargarRevisiones();
      fixture.detectChanges();
      expect(component.errorCarga()).not.toBeNull();
      expect(css('[role="alert"]')).not.toBeNull();
    });
  });

  describe('decano', () => {
    beforeEach(() => montar('DECANO'));

    it('el filtro de estado consulta por estado y no ofrece acciones de resolución', () => {
      expect(css('[data-testid="rev-aprobar"]')).toBeNull();
      css('[data-testid="filtro-estado"]').triggerEventHandler('ngModelChange', 'APROBADA');
      expect(servicio.consultarDecano).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'APROBADA' }));
    });

    it('sin registros con estado elegido ofrece volver a todos los estados', () => {
      servicio.consultarDecano.mockReturnValue(of(pagina([])));
      component.onCambiarEstado('APROBADA');
      fixture.detectChanges();
      fixture.debugElement.query(By.directive(EmptyStateComponent)).triggerEventHandler('accion', undefined);
      expect(component.filtroEstado()).toBe('');
    });
  });
});
