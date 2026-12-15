import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Subject, of, throwError } from 'rxjs';
import { RevisionesResolucionComponent } from './revisiones-resolucion.component';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';
import { RevisionCancelacion } from '../../../core/models/revision-cancelacion.model';
import { apiHttpError } from '../../../core/testing/api-error.fixture';
import { ToastService } from '../../../shared/components/toast/toast.component';

describe('RevisionesResolucionComponent (CULM-001 C.1 §4.5, §4.8)', () => {
    let fixture: ComponentFixture<RevisionesResolucionComponent>;
    let component: RevisionesResolucionComponent;
    let serviceMock: MockedObject<RevisionCancelacionService>;
    let realtimeMock: MockedObject<RealtimeService>;
    let eventos$: Subject<RealtimeEvent>;

    const mockRevision: RevisionCancelacion = {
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

    const mockEscalada: RevisionCancelacion = {
        ...mockRevision,
        id: 'rev-2',
        perfilResolutorActual: 'DECANO',
        fechaEscalamientoUtc: '2026-11-08T11:00:00Z',
    };

    beforeEach(() => {
        serviceMock = {
            consultarCoordinador: vi.fn().mockName("RevisionCancelacionService.consultarCoordinador"),
            resolverCoordinador: vi.fn().mockName("RevisionCancelacionService.resolverCoordinador"),
            consultarDecano: vi.fn().mockName("RevisionCancelacionService.consultarDecano")
        } as unknown as MockedObject<RevisionCancelacionService>;
        serviceMock.consultarCoordinador.mockReturnValue(of({ exitoso: true, elementos: [mockRevision, mockEscalada], numeroPagina: 1, tamanoPagina: 20, totalElementos: 2, totalPaginas: 1 }));
        serviceMock.consultarDecano.mockReturnValue(of({ exitoso: true, elementos: [mockEscalada], numeroPagina: 1, tamanoPagina: 20, totalElementos: 1, totalPaginas: 1 }));

        eventos$ = new Subject<RealtimeEvent>();
        realtimeMock = {
            allEvents: vi.fn().mockName("RealtimeService.allEvents")
        } as unknown as MockedObject<RealtimeService>;
        realtimeMock.allEvents.mockReturnValue(eventos$.asObservable());

        TestBed.configureTestingModule({
            imports: [RevisionesResolucionComponent],
            providers: [
                { provide: RevisionCancelacionService, useValue: serviceMock },
                { provide: RealtimeService, useValue: realtimeMock },
            ],
        });
    });

    const evento = (type: string): RealtimeEvent => ({
        eventId: 'ev-' + type, type, occurredAt: '2026-12-01T10:00:00Z', correlationId: null, payload: { grupo: 'grp-1', revision: 'rev-1' },
    });

    // H-01 (E2E 2026-11-30): el coordinador no veía la propuesta del docente hasta recargar.
    for (const tipo of ['REVISION_CANCELACION_DECIDIDA', 'REVISION_CANCELACION_RESUELTA', 'REVISION_CANCELACION_REASIGNADA', 'REVISION_CANCELACION_CREADA']) {
        it(`H-01 recarga la lista sin intervención al llegar ${tipo} por el canal del usuario`, () => {
            inicializar('COORDINADOR');
            serviceMock.consultarCoordinador.mockClear();
            eventos$.next(evento(tipo));
            expect(serviceMock.consultarCoordinador).toHaveBeenCalledTimes(1);
        });
    }

    it('H-01 ignora eventos que no son de revisiones y deja de escuchar al destruirse', () => {
        inicializar('COORDINADOR');
        serviceMock.consultarCoordinador.mockClear();
        eventos$.next(evento('SESION_CANCELADA'));
        eventos$.next(null as unknown as RealtimeEvent);
        expect(serviceMock.consultarCoordinador).not.toHaveBeenCalled();
        fixture.destroy();
        eventos$.next(evento('REVISION_CANCELACION_DECIDIDA'));
        expect(serviceMock.consultarCoordinador).not.toHaveBeenCalled();
    });

    it('H-01 el decano también recarga con los eventos de revisión', () => {
        inicializar('DECANO');
        serviceMock.consultarDecano.mockClear();
        eventos$.next(evento('REVISION_CANCELACION_RESUELTA'));
        expect(serviceMock.consultarDecano).toHaveBeenCalledTimes(1);
    });

    function inicializar(rol: 'COORDINADOR' | 'DECANO') {
        fixture = TestBed.createComponent(RevisionesResolucionComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('rol', rol);
        fixture.detectChanges();
    }

    it('C-F-36 renderiza para COORDINADOR invocando consultarCoordinador()', () => {
        inicializar('COORDINADOR');
        expect(serviceMock.consultarCoordinador).toHaveBeenCalled();
        const titulo = fixture.nativeElement.querySelector('h1') as HTMLElement;
        expect(titulo.textContent).toContain('Revisiones de Cancelación');
    });

    it('C-F-37 renderiza para DECANO invocando consultarDecano()', () => {
        inicializar('DECANO');
        expect(serviceMock.consultarDecano).toHaveBeenCalled();
    });

    // DEC-065 (1): se retira el escalamiento al decano; el coordinador decide y no hay etiqueta de escalada.
    it('C-F-38 (DEC-065) ya no muestra etiqueta de escalada a decanatura ni la opción de escalar', () => {
        inicializar('COORDINADOR');
        const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
        expect(fixture.nativeElement.querySelector('[data-testid="badge-escalada"]')).toBeNull();
        expect(texto).not.toContain('Escalada a decanatura');
        component.abrirModalResolucion(mockRevision, 'APROBAR');
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).not.toContain('Escalar a decanatura');
    });

    it('C-F-39 abre modal de resolución y requiere confirmación al aprobar', () => {
        inicializar('COORDINADOR');
        component.abrirModalResolucion(mockRevision);
        fixture.detectChanges();

        expect(component.modalAbierto()).toBe(true);
        expect(component.revisionSeleccionada()?.id).toBe('rev-1');
    });

    it('C-F-40 muestra mensaje de éxito del backend tras resolver', () => {
        serviceMock.resolverCoordinador.mockReturnValue(of({
            exitoso: true,
            datos: mockRevision,
            mensajeUsuario: 'Cancelación aprobada: el estudiante quedó cancelado por inasistencia.',
        }));
        inicializar('COORDINADOR');

        component.ejecutarResolucion('rev-1', 'APROBAR', 'Cancelación justificada');
        fixture.detectChanges();

        expect(serviceMock.resolverCoordinador).toHaveBeenCalledWith('rev-1', {
            decision: 'APROBAR',
            motivo: 'Cancelación justificada',
        });
        // Debe recargar la lista tras resolver
        expect(serviceMock.consultarCoordinador).toHaveBeenCalledTimes(2);
    });

    it('PF-20261215 muestra el aviso que el backend envía dentro de datos (forma real del PATCH)', () => {
        serviceMock.resolverCoordinador.mockReturnValue(of({
            exitoso: true,
            datos: { id: 'rev-1', mensajeUsuario: 'Cancelación rechazada: el estudiante sigue activo en el grupo.' } as never,
        }));
        inicializar('COORDINADOR');
        const exito = vi.spyOn(TestBed.inject(ToastService), 'success');

        component.ejecutarResolucion('rev-1', 'RECHAZAR', 'Acompañamiento acordado');

        expect(exito).toHaveBeenCalledWith('Cancelación rechazada: el estudiante sigue activo en el grupo.');
    });

    it('C-F-41 en C.1 no se suscribe a connectionState$ ni usa setInterval', () => {
        const intervalSpy = vi.spyOn(window, 'setInterval').mockReturnValue(undefined as never);
        inicializar('COORDINADOR');
        expect(intervalSpy).not.toHaveBeenCalled();
        // 1 carga al entrar
        expect(serviceMock.consultarCoordinador).toHaveBeenCalledTimes(1);
    });
    it('cada fila del coordinador muestra semáforo con porcentaje y límite, y el motivo del docente destacado', () => {
        inicializar('COORDINADOR');
        expect(fixture.nativeElement.querySelector('app-semaforo-asistencia')).toBeTruthy();
        expect(fixture.nativeElement.querySelector('[data-testid="rev-porcentaje"]').textContent).toContain('22.5');
        expect(fixture.nativeElement.querySelector('[data-testid="rev-porcentaje"]').textContent).toContain('límite 20');
        expect(fixture.nativeElement.querySelector('[data-testid="rev-motivo-docente"]').textContent).toContain('Ausencias constantes');
    });

    it('P1 movil: la tabla va en un marco tabla-scroll y las acciones del encabezado se pliegan en vez de ensanchar la pagina', () => {
        inicializar('DECANO');
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[data-testid="rev-tabla"]')?.parentElement?.classList).toContain('tabla-scroll');
        expect(el.querySelector('[cabecera-acciones]')?.classList).toContain('flex-wrap');
    });

    it('P2 responsive: la tabla pasa a tarjetas bajo md y las acciones del coordinador quedan fijas a la derecha', () => {
        inicializar('COORDINADOR');
        const tabla = fixture.nativeElement.querySelector('[data-testid="rev-tabla"]') as HTMLElement;
        expect(tabla.classList).toContain('tabla-tarjetas');
        const fila = tabla.querySelector('tbody tr') as HTMLElement;
        expect(Array.from(fila.querySelectorAll('td[data-label]')).map((td) => td.getAttribute('data-label'))).toEqual([
            'Estudiante', 'Asignatura / Grupo', 'Inasistencia', 'Docente y propuesta', 'Estado', 'Acción',
        ]);
        const acciones = fila.querySelector('td.col-acciones') as HTMLElement;
        expect(acciones.querySelector('[data-testid="rev-aprobar"]')).not.toBeNull();
        expect(acciones.querySelector('[data-testid="rev-rechazar"]')).not.toBeNull();
        expect(tabla.querySelector('thead th.col-acciones')).not.toBeNull();
    });

    it('CIERRE-W3I el nivel del semáforo de cada fila es el que clasifica el servidor (codigoPermanenciaActual), sin umbrales en el cliente', () => {
        serviceMock.consultarCoordinador.mockReturnValue(of({
            exitoso: true,
            elementos: [
                { ...mockRevision, id: 'rev-a', codigoPermanenciaActual: 'PERDIDA' },
                { ...mockRevision, id: 'rev-b', codigoPermanenciaActual: 'RIESGO' },
                // 22,5 % supera el limite de 20 de la fila, pero sin nivel del servidor no se inventa uno
                { ...mockRevision, id: 'rev-c', codigoPermanenciaActual: null },
            ],
            numeroPagina: 1, tamanoPagina: 20, totalElementos: 3, totalPaginas: 1,
        }));
        inicializar('COORDINADOR');
        const chips = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="semaforo-nivel"]'));
        expect(chips.map((c) => c.getAttribute('data-nivel'))).toEqual(['rojo', 'ambar']);
    });

    it('Aprobar y Rechazar abren el modal con la decisión fija y la resolución usa esa decisión', () => {
        serviceMock.resolverCoordinador.mockReturnValue(of({ exitoso: true, datos: mockRevision, mensajeUsuario: 'Listo.' }));
        inicializar('COORDINADOR');
        (fixture.nativeElement.querySelector('[data-testid="rev-rechazar"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="modal-titulo"]').textContent).toContain('Rechazar propuesta');
        expect(component.decisionModal()).toBe('RECHAZAR');
        component.motivoModal.set('  Plazo especial  ');
        component.onSubmitResolucion(new Event('submit'));
        expect(serviceMock.resolverCoordinador).toHaveBeenCalledWith('rev-1', { decision: 'RECHAZAR', motivo: 'Plazo especial' });
        expect(component.modalAbierto()).toBe(false);

        (fixture.nativeElement.querySelector('[data-testid="rev-aprobar"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="modal-titulo"]').textContent).toContain('Aprobar cancelación');
    });

    it('no emite la resolución sin motivo ni sin revisión seleccionada', () => {
        inicializar('COORDINADOR');
        component.abrirModalResolucion(mockRevision);
        component.onSubmitResolucion(new Event('submit'));
        expect(serviceMock.resolverCoordinador).not.toHaveBeenCalled();
        component.motivoModal.set('Motivo');
        component.revisionSeleccionada.set(null);
        component.onSubmitResolucion(new Event('submit'));
        expect(serviceMock.resolverCoordinador).not.toHaveBeenCalled();
    });

    it('onMotivoInput actualiza el motivo del modal', () => {
        inicializar('COORDINADOR');
        component.abrirModalResolucion(mockRevision);
        fixture.detectChanges();
        const area = fixture.nativeElement.querySelector('#motivo-resolucion') as HTMLTextAreaElement;
        area.value = 'Escrito';
        area.dispatchEvent(new Event('input'));
        expect(component.motivoModal()).toBe('Escrito');
    });

    it('muestra el mensaje del backend cuando falla la resolución (409) y mantiene el modal', () => {
        serviceMock.resolverCoordinador.mockReturnValue(throwError(() => apiHttpError(409, 'El estudiante ya no supera el límite de inasistencia.')));
        inicializar('COORDINADOR');
        component.abrirModalResolucion(mockRevision);
        component.ejecutarResolucion('rev-1', 'APROBAR', 'Motivo');
        fixture.detectChanges();
        expect(component.modalError()).toBe('El estudiante ya no supera el límite de inasistencia.');
        expect(component.modalAbierto()).toBe(true);
        expect(component.enviandoResolucion()).toBe(false);
    });

    it('una revisión ya resuelta no ofrece acciones', () => {
        serviceMock.consultarCoordinador.mockReturnValue(of({ exitoso: true, elementos: [{ ...mockRevision, requiereAccionResolutor: false }], numeroPagina: 1, tamanoPagina: 20, totalElementos: 1, totalPaginas: 1 }));
        inicializar('COORDINADOR');
        expect(fixture.nativeElement.querySelector('[data-testid="rev-aprobar"]')).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('Resuelta');
    });

    it('sin pendientes explica la causa y "Ver también las resueltas" quita el filtro', () => {
        serviceMock.consultarCoordinador.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 20, totalElementos: 0, totalPaginas: 1 }));
        inicializar('COORDINADOR');
        expect(fixture.nativeElement.textContent).toContain('No tienes revisiones de cancelación por resolver');
        expect(fixture.nativeElement.textContent).toContain('Ver también las resueltas');
        serviceMock.consultarCoordinador.mockClear();
        component['alAccionVacio']();
        expect(component.filtroSoloPendientes()).toBe(false);
        expect(serviceMock.consultarCoordinador).toHaveBeenCalledWith(expect.objectContaining({ soloPendientes: false }));
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No se encontraron registros de revisión');
    });

    it('si la consulta falla (500) muestra el mensaje del backend y lista vacía', () => {
        serviceMock.consultarCoordinador.mockReturnValue(throwError(() => apiHttpError(500, 'No se pudo consultar las revisiones.')));
        inicializar('COORDINADOR');
        expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('No se pudo consultar las revisiones.');
        expect(component.totalElementos()).toBe(0);
    });

    it('cambiar el filtro de pendientes y la página recarga', () => {
        inicializar('COORDINADOR');
        component.onTogglePendientes(false);
        component.onCambiarPagina(2);
        expect(serviceMock.consultarCoordinador).toHaveBeenCalledWith({ pagina: 2, tamano: 20, soloPendientes: false });
    });

    describe('DEC-065 el decano consulta sin resolver', () => {
        it('muestra el título de consulta, el filtro por estado y ningún botón de resolver', () => {
            inicializar('DECANO');
            expect(fixture.nativeElement.querySelector('h1').textContent).toContain('Revisiones de cancelación de la facultad (consulta)');
            expect(fixture.nativeElement.querySelector('[data-testid="filtro-estado"]')).toBeTruthy();
            expect(fixture.nativeElement.querySelector('[data-testid="filtro-pendientes"]')).toBeNull();
            expect(fixture.nativeElement.querySelector('[data-testid="rev-aprobar"]')).toBeNull();
            expect(fixture.nativeElement.querySelector('[data-testid="rev-rechazar"]')).toBeNull();
            expect(fixture.nativeElement.textContent).not.toContain('Resolver');
            expect(serviceMock.consultarCoordinador).not.toHaveBeenCalled();
        });

        it('filtra por estado y lo envía al backend; sin estado no envía el parámetro', () => {
            inicializar('DECANO');
            expect(serviceMock.consultarDecano).toHaveBeenCalledWith({ pagina: 1, tamano: 20 });
            component.onCambiarEstado('APROBADA');
            expect(serviceMock.consultarDecano).toHaveBeenCalledWith({ pagina: 1, tamano: 20, estado: 'APROBADA' });
        });

        it('no abre el modal ni resuelve aunque se invoque', () => {
            inicializar('DECANO');
            component.abrirModalResolucion(mockRevision, 'APROBAR');
            component.ejecutarResolucion('rev-1', 'APROBAR', 'Motivo');
            expect(component.modalAbierto()).toBe(false);
            expect(serviceMock.resolverCoordinador).not.toHaveBeenCalled();
        });

        it('vacío sin filtro y con filtro: descripciones y acción para ver todos los estados', () => {
            serviceMock.consultarDecano.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 20, totalElementos: 0, totalPaginas: 1 }));
            inicializar('DECANO');
            expect(fixture.nativeElement.textContent).toContain('Aún no hay revisiones de cancelación en los grupos de tu facultad');
            component.onCambiarEstado('RECHAZADA');
            fixture.detectChanges();
            expect(fixture.nativeElement.textContent).toContain('Ninguna revisión de tu facultad está en ese estado');
            expect(fixture.nativeElement.textContent).toContain('Ver todos los estados');
            component['alAccionVacio']();
            expect(component.filtroEstado()).toBe('');
        });

        it('un 403 muestra el mensaje del backend', () => {
            serviceMock.consultarDecano.mockReturnValue(throwError(() => apiHttpError(403, 'No tienes permiso para esta consulta.')));
            inicializar('DECANO');
            expect(fixture.nativeElement.querySelector('[role="alert"]').textContent).toContain('No tienes permiso para esta consulta.');
        });
    });
});
