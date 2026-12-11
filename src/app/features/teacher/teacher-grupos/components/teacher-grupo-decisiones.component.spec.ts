import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { Subject, of, throwError } from 'rxjs';
import { TeacherGrupoDecisionesComponent } from './teacher-grupo-decisiones.component';
import { RevisionCancelacionService } from '../../../../core/services/revision-cancelacion.service';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../../../core/realtime/model/realtime-event.model';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { RevisionCancelacion } from '../../../../core/models/revision-cancelacion.model';
import { apiHttpError } from '../../../../core/testing/api-error.fixture';
import { environment } from '../../../../../environments/environment';

describe('TeacherGrupoDecisionesComponent', () => {
    let fixture: ComponentFixture<TeacherGrupoDecisionesComponent>;
    let servicio: MockedObject<RevisionCancelacionService>;
    let realtime: MockedObject<RealtimeService>;
    let toast: MockedObject<ToastService>;
    let eventos$: Subject<RealtimeEvent>;

    const revision: RevisionCancelacion = {
        id: 'rev-1',
        estado: 'PENDIENTE_DOCENTE',
        estudiante: { id: 'e1', nombreCompleto: 'Ana Pérez' },
        numeroIdentificacionEstudiante: '1020304050',
        porcentajeActual: 22.5,
        umbralPerdida: 20,
        fechaCreacionUtc: '2026-11-08T10:00:00Z',
        accionesPermitidas: ['MANTENER', 'PROPONER'],
    };
    const pagina = (items: RevisionCancelacion[]) => ({
        exitoso: true,
        elementos: items,
        numeroPagina: 1,
        tamanoPagina: 50,
        totalElementos: items.length,
        totalPaginas: 1,
    });
    const evento = (type: string): RealtimeEvent => ({
        eventId: 'ev', type, occurredAt: '2026-11-09T10:00:00Z', correlationId: null, payload: {},
    });

    function crear(grupoId = 'g1', mostrarVacio = false): void {
        fixture = TestBed.createComponent(TeacherGrupoDecisionesComponent);
        fixture.componentRef.setInput('grupoId', grupoId);
        fixture.componentRef.setInput('mostrarVacio', mostrarVacio);
        fixture.detectChanges();
        fixture.detectChanges();
    }
    const el = () => fixture.nativeElement as HTMLElement;

    beforeEach(() => {
        eventos$ = new Subject<RealtimeEvent>();
        servicio = {
            consultarDocente: vi.fn().mockName("RevisionCancelacionService.consultarDocente"),
            decidir: vi.fn().mockName("RevisionCancelacionService.decidir")
        } as unknown as MockedObject<RevisionCancelacionService>;
        servicio.consultarDocente.mockReturnValue(of(pagina([revision])));
        realtime = {
            startForGroup: vi.fn().mockName("RealtimeService.startForGroup"),
            stop: vi.fn().mockName("RealtimeService.stop"),
            events: vi.fn().mockName("RealtimeService.events"),
            allEvents: vi.fn().mockName("RealtimeService.allEvents")
        } as unknown as MockedObject<RealtimeService>;
        realtime.events.mockReturnValue(eventos$.asObservable());
        // H-01 (E2E 2026-11-30): las revisiones llegan a sus destinatarios por el canal del usuario; la vista escucha ambos canales.
        realtime.allEvents.mockReturnValue(eventos$.asObservable());
        toast = {
            info: vi.fn().mockName("ToastService.info"),
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [TeacherGrupoDecisionesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: RevisionCancelacionService, useValue: servicio },
                { provide: RealtimeService, useValue: realtime },
                { provide: ToastService, useValue: toast },
            ],
        });
    });

    it('lista las decisiones pendientes del grupo con estudiante, documento, semáforo y botón Decidir', () => {
        crear();
        expect(servicio.consultarDocente).toHaveBeenCalledWith({ soloPendientes: true, grupoId: 'g1', pagina: 1, tamano: 15 });
        const texto = el().textContent ?? '';
        expect(texto).toContain('Decisiones pendientes');
        expect(texto).toContain('Ana Pérez');
        expect(texto).toContain('1020304050');
        expect(el().querySelector('app-semaforo-asistencia')).toBeTruthy();
        expect(el().querySelector('[data-testid="decision-decidir"]')).toBeTruthy();
        expect(texto).toContain('22.5');
    });

    it('bloque E + PAG-SERVIDOR lote 6: filas de una tabla en el orden del servidor, 15 por página pedidas al servidor', () => {
        const fila = (i: number) => ({
            ...revision,
            id: `rev-${i}`,
            estudiante: { id: `e${i}`, nombreCompleto: `Estudiante ${i}` },
            fechaCreacionUtc: `2026-11-${String(i + 1).padStart(2, '0')}T10:00:00Z`,
        });
        // El SP ya entrega la más reciente primero: la página 1 trae de la 16 a la 2.
        servicio.consultarDocente.mockReturnValue(of({ ...pagina(Array.from({ length: 15 }, (_, i) => fila(16 - i))), totalElementos: 17 }));
        crear();

        const filas = () => el().querySelectorAll('app-tabla-datos tbody tr[data-testid="decision-fila"]');
        expect(filas()).toHaveLength(15);
        expect(filas()[0].textContent).toContain('Estudiante 16');
        expect(filas()[0].querySelector('[data-testid="decision-decidir"]')).toBeTruthy();
        expect(filas()[0].querySelector('[data-testid="decision-documento"]')?.textContent).toContain('1020304050');
        expect(el().textContent).toContain('17');

        servicio.consultarDocente.mockReturnValue(of({ ...pagina([fila(1), fila(0)]), numeroPagina: 2, totalElementos: 17 }));
        (fixture.componentInstance as unknown as {
            irAPagina(n: number): void;
        }).irAPagina(2);
        fixture.detectChanges();
        expect(servicio.consultarDocente).toHaveBeenCalledWith({ soloPendientes: true, grupoId: 'g1', pagina: 2, tamano: 15 });
        expect(filas()).toHaveLength(2);
        expect(filas()[1].textContent).toContain('Estudiante 0');

        servicio.consultarDocente.mockReturnValue(of({ ...pagina(Array.from({ length: 17 }, (_, i) => fila(16 - i))), tamanoPagina: 30 }));
        (fixture.componentInstance as unknown as {
            cambiarTamano(n: number): void;
        }).cambiarTamano(30);
        fixture.detectChanges();
        expect(servicio.consultarDocente).toHaveBeenCalledWith({ soloPendientes: true, grupoId: 'g1', pagina: 1, tamano: 30 });
        expect(filas()).toHaveLength(17);
    });

    it('PAG-SERVIDOR lote 6: si tras decidir la página queda vacía, pide la última página con datos', () => {
        const fila = (i: number) => ({ ...revision, id: `rev-${i}`, estudiante: { id: `e${i}`, nombreCompleto: `Estudiante ${i}` } });
        servicio.consultarDocente.mockReturnValue(of({ ...pagina(Array.from({ length: 15 }, (_, i) => fila(i))), totalElementos: 16 }));
        crear();
        servicio.consultarDocente.mockReturnValue(of({ ...pagina([fila(15)]), numeroPagina: 2, totalElementos: 16 }));
        (fixture.componentInstance as unknown as {
            irAPagina(n: number): void;
        }).irAPagina(2);
        servicio.consultarDocente.mockReturnValueOnce(of({ ...pagina([]), numeroPagina: 2, totalElementos: 15 })).mockReturnValueOnce(of({ ...pagina(Array.from({ length: 15 }, (_, i) => fila(i))), totalElementos: 15 }));
        (fixture.componentInstance as unknown as {
            alRegistrarDecision(): void;
        }).alRegistrarDecision();
        fixture.detectChanges();
        expect(servicio.consultarDocente).toHaveBeenCalledWith({ soloPendientes: true, grupoId: 'g1', pagina: 1, tamano: 15 });
        expect(el().querySelectorAll('app-tabla-datos tbody tr[data-testid="decision-fila"]')).toHaveLength(15);
    });

    it('CIERRE-W3I el semáforo de la decisión es el nivel que clasifica el servidor (codigoPermanenciaActual)', () => {
        servicio.consultarDocente.mockReturnValue(of(pagina([{ ...revision, id: 'r-rojo', codigoPermanenciaActual: 'PERDIDA' }, { ...revision, id: 'r-sin', codigoPermanenciaActual: null }])));
        crear();
        const chips = Array.from(el().querySelectorAll('[data-testid="semaforo-nivel"]'));
        expect(chips.map((c) => c.getAttribute('data-nivel'))).toEqual(['rojo']);
    });

    it('usa el nombre plano del estudiante y no pinta documento ni fecha si no vienen', () => {
        servicio.consultarDocente.mockReturnValue(of(pagina([{ id: 'r2', estado: 'PENDIENTE_DOCENTE', nombreEstudiante: 'Luis Gil' }])));
        crear();
        expect(el().textContent).toContain('Luis Gil');
        expect(el().querySelector('[data-testid="decision-documento"]')).toBeNull();
        expect(el().querySelector('[data-testid="decision-fecha"]')).toBeNull();
    });

    it('sin pendientes no pinta la tarjeta', () => {
        servicio.consultarDocente.mockReturnValue(of(pagina([])));
        crear();
        expect(el().querySelector('[data-testid="decisiones-tarjeta"]')).toBeNull();
        expect(el().querySelector('[data-testid="decisiones-vacio"]')).toBeNull();
    });

    it('en modo Grupo sin pendientes muestra un estado vacío', () => {
        servicio.consultarDocente.mockReturnValue(of(pagina([])));
        crear('g1', true);
        expect(el().querySelector('[data-testid="decisiones-vacio"]')).toBeTruthy();
    });

    it('si la carga falla (500) muestra el mensaje del backend y oculta la tarjeta', () => {
        servicio.consultarDocente.mockReturnValue(throwError(() => apiHttpError(500, 'Error al consultar las decisiones.')));
        crear();
        expect(el().querySelector('[role="alert"]')?.textContent).toContain('Error al consultar las decisiones.');
        expect(el().querySelector('[data-testid="decisiones-tarjeta"]')).toBeNull();
    });

    it('E2E N4/N13: un 503 ofrece Reintentar y, tras un reintento exitoso, el error desaparece', () => {
        servicio.consultarDocente.mockReturnValue(throwError(() => apiHttpError(503, 'Servicio no disponible.')));
        crear();
        expect(el().querySelector('[role="alert"]')?.textContent).toContain('Servicio no disponible.');
        servicio.consultarDocente.mockReturnValue(of(pagina([])));
        (el().querySelector('[data-testid="decisiones-reintentar"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(el().querySelector('[role="alert"]')).toBeNull();
    });

    it('E2E N4: un 403 no ofrece Reintentar', () => {
        servicio.consultarDocente.mockReturnValue(throwError(() => apiHttpError(403, 'Sin permiso.')));
        crear();
        expect(el().querySelector('[data-testid="decisiones-reintentar"]')).toBeNull();
    });

    it('un 403 deja el mensaje del backend', () => {
        servicio.consultarDocente.mockReturnValue(throwError(() => apiHttpError(403, 'Sin permiso.')));
        crear();
        expect(el().querySelector('[role="alert"]')?.textContent).toContain('Sin permiso.');
    });

    it('Decidir abre el modal y, al registrar la decisión, recarga y avisa a la planilla', () => {
        crear();
        const registrada = vi.fn().mockName('registrada');
        fixture.componentInstance.decisionRegistrada.subscribe(registrada);
        (el().querySelector('[data-testid="decision-decidir"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(el().querySelector('app-revision-decision-modal')).toBeTruthy();
        expect(el().querySelector('[role="dialog"]')?.textContent).toContain('Ana Pérez');

        servicio.consultarDocente.mockClear();
        servicio.consultarDocente.mockReturnValue(of(pagina([])));
        fixture.componentInstance['alRegistrarDecision']();
        fixture.detectChanges();
        expect(servicio.consultarDocente).toHaveBeenCalledTimes(1);
        expect(registrada).toHaveBeenCalled();
        expect(el().querySelector('[data-testid="decisiones-tarjeta"]')).toBeNull();
    });

    it('abre el canal del grupo y, al llegar REVISION_CANCELACION_CREADA, recarga y avisa con un toast', () => {
        crear();
        expect(realtime.startForGroup).not.toHaveBeenCalled();
        servicio.consultarDocente.mockClear();
        eventos$.next(evento('REVISION_CANCELACION_CREADA'));
        expect(servicio.consultarDocente).toHaveBeenCalledTimes(1);
        expect(toast.info).toHaveBeenCalledWith('Un estudiante cruzó el umbral de cancelación: revisa Decisiones pendientes');
    });

    for (const tipo of ['REVISION_CANCELACION_DECIDIDA', 'REVISION_CANCELACION_RESUELTA', 'ALERTA_INASISTENCIA']) {
        it(`recarga sin toast al llegar ${tipo}`, () => {
            crear();
            servicio.consultarDocente.mockClear();
            eventos$.next(evento(tipo));
            expect(servicio.consultarDocente).toHaveBeenCalledTimes(1);
            expect(toast.info).not.toHaveBeenCalled();
        });
    }

    it('H-01: escucha el canal del usuario y solo recarga con eventos de su grupo', () => {
        crear('g1');
        expect(realtime.allEvents).toHaveBeenCalled();
        servicio.consultarDocente.mockClear();
        eventos$.next({ ...evento('REVISION_CANCELACION_RESUELTA'), payload: { grupo: 'otro-grupo', revision: 'rev-9' } });
        expect(servicio.consultarDocente).not.toHaveBeenCalled();
        eventos$.next({ ...evento('REVISION_CANCELACION_RESUELTA'), payload: { grupo: 'g1', revision: 'rev-1' } });
        expect(servicio.consultarDocente).toHaveBeenCalledTimes(1);
    });

    it('ignora eventos ajenos y eventos vacíos', () => {
        crear();
        servicio.consultarDocente.mockClear();
        eventos$.next(evento('SESION_CANCELADA'));
        eventos$.next(null as unknown as RealtimeEvent);
        expect(servicio.consultarDocente).not.toHaveBeenCalled();
    });

    it('al cambiar de grupo recarga; no abre ni cierra el canal y, al destruirse, deja de escuchar', () => {
        crear();
        fixture.componentRef.setInput('grupoId', 'g2');
        fixture.detectChanges();
        expect(servicio.consultarDocente).toHaveBeenCalledWith(expect.objectContaining({ grupoId: 'g2' }));
        fixture.destroy();
        expect(realtime.startForGroup).not.toHaveBeenCalled();
        expect(realtime.stop).not.toHaveBeenCalled();
        servicio.consultarDocente.mockClear();
        eventos$.next(evento('REVISION_CANCELACION_CREADA'));
        expect(servicio.consultarDocente).not.toHaveBeenCalled();
    });

    it('sin grupo no consulta aunque llegue un evento', () => {
        crear('');
        expect(servicio.consultarDocente).not.toHaveBeenCalled();
        eventos$.next(evento('REVISION_CANCELACION_CREADA'));
        expect(servicio.consultarDocente).not.toHaveBeenCalled();
    });
});

describe('TeacherGrupoDecisionesComponent sin RealtimeService ni ToastService', () => {
    it('carga por HTTP y no falla sin canal', () => {
        TestBed.configureTestingModule({
            imports: [TeacherGrupoDecisionesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: RealtimeService, useValue: null },
                { provide: ToastService, useValue: null },
            ],
        });
        const fixture = TestBed.createComponent(TeacherGrupoDecisionesComponent);
        fixture.componentRef.setInput('grupoId', 'g1');
        fixture.detectChanges();
        const http = TestBed.inject(HttpTestingController);
        http.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`).flush({
            exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 50, totalElementos: 0, totalPaginas: 1,
        });
        fixture.destroy();
        http.verify();
        expect(fixture.componentInstance).toBeTruthy();
    });
});
