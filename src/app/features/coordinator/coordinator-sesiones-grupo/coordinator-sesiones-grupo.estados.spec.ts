import type { Mock } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { BehaviorSubject, Subject, of, throwError } from 'rxjs';
import { CoordinatorSesionesGrupoComponent, GrupoSesionesRef } from './coordinator-sesiones-grupo.component';
import { CoordinatorCancelarSesionModalComponent } from './coordinator-cancelar-sesion-modal.component';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { CoordinadorSesionesService } from '../../../core/services/coordinador-sesiones.service';
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { RealtimeConnectionState } from '../../../core/realtime/model/realtime-connection-state.model';
import { RealtimeEvent } from '../../../core/realtime/model/realtime-event.model';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { AsistenciaSesionItem, SesionGrupoItem } from '../../../core/models/asistencia-programa.model';

const grupo: GrupoSesionesRef = { id: 'grp-1', nombre: 'Grupo 1', nombreAsignatura: 'Cálculo' };

const futuro = new Date(Date.now() + 5 * 86_400_000).toISOString();

const sesionBase = (id: string, extra: Partial<SesionGrupoItem> = {}): SesionGrupoItem => ({
    id, idGrupo: 'grp-1', codigoGrupo: 1, nombreGrupo: 'Grupo 1', nombre: `Sesión ${id}`, numero: 1, codigo: `S-${id}`, numeroSemana: 2,
    fechaHoraInicio: '2026-02-03T07:00:00', fechaHoraFin: '2026-02-03T09:00:00', ...extra,
});

const asistencia = (id: string, asistio: boolean): AsistenciaSesionItem => ({
    idDetalleAsistencia: id, idSesion: 's1', nombreSesion: 'Sesión', idEstudiante: id, numeroIdentificacion: '1017', nombreCompleto: `Est ${id}`,
    asistio, codigoRazonCausa: null, nombreRazonCausa: null, fechaHoraInicio: null, fechaHoraFin: null,
});

describe('CoordinatorSesionesGrupoComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<CoordinatorSesionesGrupoComponent>;
    let component: CoordinatorSesionesGrupoComponent;
    let servicio: { getSesionesGrupo: Mock; getAsistenciasSesion: Mock };
    let sesiones: { getMotivosCancelacion: Mock; cancelarSesion: Mock };
    let toast: { success: Mock; error: Mock; info: Mock; warning: Mock };
    let eventos: Subject<RealtimeEvent>;
    let estado: BehaviorSubject<RealtimeConnectionState>;
    let realtime: { startForGroup: Mock; stop: Mock; events: () => Subject<RealtimeEvent>; connectionState$: BehaviorSubject<RealtimeConnectionState> };
    const el = () => fixture.nativeElement as HTMLElement;

    beforeEach(() => {
        servicio = {
            getSesionesGrupo: vi.fn().mockReturnValue(of({ exitoso: true, datos: [sesionBase('s1', { estadoSolicitud: 'APROBADA', fechaHoraInicioUtc: futuro, estadoTemporal: 'CONFIRMADA' }), sesionBase('s2')], total: 30 })),
            getAsistenciasSesion: vi.fn().mockImplementation((_id: string, f: { asistio: boolean | null; tamano: number }) =>
                of({ exitoso: true, datos: f.tamano === 1 ? [] : [asistencia('a1', true), asistencia('a2', false)], total: f.asistio === true ? 7 : f.asistio === false ? 3 : 10 })),
        };
        sesiones = {
            getMotivosCancelacion: vi.fn().mockReturnValue(of({ exitoso: true, datos: [{ codigo: 'M1', nombre: 'Motivo' }] })),
            cancelarSesion: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Sesión cancelada' })),
        };
        toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() };
        eventos = new Subject<RealtimeEvent>();
        estado = new BehaviorSubject<RealtimeConnectionState>('CONNECTING' as RealtimeConnectionState);
        realtime = { startForGroup: vi.fn(), stop: vi.fn(), events: () => eventos, connectionState$: estado };
        TestBed.configureTestingModule({
            imports: [CoordinatorSesionesGrupoComponent],
            providers: [
                { provide: CoordinatorManagementService, useValue: servicio },
                { provide: CoordinadorSesionesService, useValue: sesiones },
                { provide: RealtimeService, useValue: realtime },
                { provide: ToastService, useValue: toast },
            ],
        });
        fixture = TestBed.createComponent(CoordinatorSesionesGrupoComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('grupo', grupo);
        fixture.detectChanges();
    });

    const emitir = (type: string, payload: unknown) => eventos.next({ type, payload } as unknown as RealtimeEvent);

    it('el filtro de fechas actualiza el rango, avisa si está invertido y filtra con Filtrar', () => {
        const desde = el().querySelector<HTMLInputElement>('input[aria-label="Desde"]')!;
        const hasta = el().querySelector<HTMLInputElement>('input[aria-label="Hasta"]')!;
        desde.value = '2026-03-10';
        desde.dispatchEvent(new Event('input'));
        hasta.value = '2026-03-01';
        hasta.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        expect(component.desde()).toBe('2026-03-10');
        expect(el().querySelector('[data-testid="rango-fechas-invertido"]')).not.toBeNull();

        const filtrar = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Filtrar')!;
        servicio.getSesionesGrupo.mockClear();
        filtrar.click();
        expect(servicio.getSesionesGrupo).not.toHaveBeenCalled();
        expect(toast.error).toHaveBeenCalled();

        hasta.value = '2026-03-20';
        hasta.dispatchEvent(new Event('input'));
        filtrar.click();
        expect(servicio.getSesionesGrupo).toHaveBeenCalledWith('grp-1', expect.objectContaining({ desde: '2026-03-10', hasta: '2026-03-20', pagina: 1 }));
    });

    it('la paginación de sesiones pide página y tamaño; Reintentar de sesiones recarga tras un error', () => {
        const pag = fixture.debugElement.query(By.directive(PaginationComponent));
        pag.triggerEventHandler('pageChange', 2);
        expect(servicio.getSesionesGrupo).toHaveBeenLastCalledWith('grp-1', expect.objectContaining({ pagina: 2 }));
        fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageSizeChange', 20);
        expect(servicio.getSesionesGrupo).toHaveBeenLastCalledWith('grp-1', expect.objectContaining({ pagina: 1, tamano: 20 }));

        servicio.getSesionesGrupo.mockReturnValue(throwError(() => new Error('falla')));
        component.cargarSesiones();
        fixture.detectChanges();
        servicio.getSesionesGrupo.mockReturnValue(of({ exitoso: true, datos: [sesionBase('s1')], total: 1 }));
        const reintentar = Array.from(el().querySelectorAll('button')).find((b) => /Reintentar/.test(b.textContent ?? ''))!;
        reintentar.click();
        fixture.detectChanges();
        expect(component.errorSesiones()).toBeNull();
        expect(component.sesiones()).toHaveLength(1);
    });

    it('Ver asistencia muestra el detalle con totales del servidor, el filtro y su paginación', () => {
        el().querySelectorAll<HTMLButtonElement>('tbody button')[0].click();
        fixture.detectChanges();
        expect(component.presentes()).toBe(7);
        expect(component.ausentes()).toBe(3);
        expect(el().textContent).toContain('Est a1');
        expect(el().textContent).toContain('Asistió');
        expect(el().textContent).toContain('No asistió');

        const select = el().querySelector<HTMLSelectElement>('select[aria-label="Filtro de asistencia"]')!;
        select.value = 'NO_ASISTIO';
        select.dispatchEvent(new Event('change'));
        expect(servicio.getAsistenciasSesion).toHaveBeenLastCalledWith('s1', expect.objectContaining({ asistio: false }));

        const pags = fixture.debugElement.queryAll(By.directive(PaginationComponent));
        pags[1].triggerEventHandler('pageChange', 3);
        expect(servicio.getAsistenciasSesion).toHaveBeenLastCalledWith('s1', expect.objectContaining({ pagina: 3 }));
        fixture.debugElement.queryAll(By.directive(PaginationComponent))[1].triggerEventHandler('pageSizeChange', 50);
        expect(servicio.getAsistenciasSesion).toHaveBeenLastCalledWith('s1', expect.objectContaining({ pagina: 1, tamano: 50 }));
    });

    it('si falla la asistencia muestra el error con Reintentar, y si falla un total se avisa con un toast', () => {
        servicio.getAsistenciasSesion.mockReturnValue(throwError(() => new Error('falla')));
        component.seleccionarSesion(sesionBase('s1'));
        fixture.detectChanges();
        expect(component.errorAsistencias()).not.toBeNull();
        expect(toast.error).toHaveBeenCalled();

        servicio.getAsistenciasSesion.mockReturnValue(of({ exitoso: true, datos: [asistencia('a1', true)], total: 1 }));
        const reintentar = Array.from(el().querySelectorAll('button')).find((b) => /Reintentar/.test(b.textContent ?? ''))!;
        reintentar.click();
        fixture.detectChanges();
        expect(component.errorAsistencias()).toBeNull();
        expect(component.asistencias()).toHaveLength(1);
    });

    it('Cancelar sesión: abre el modal con motivos, confirma, avisa y recarga; el cierre limpia', async () => {
        const boton = el().querySelector<HTMLButtonElement>('[data-testid="cancelar-sesion"]')!;
        expect(el().querySelectorAll('[data-testid="cancelar-sesion"]')).toHaveLength(1);
        boton.click();
        fixture.detectChanges();
        for (const b of await fixture.getDeferBlocks()) {
            await b.render(DeferBlockState.Complete);
        }
        fixture.detectChanges();
        expect(component.motivos()).toHaveLength(1);
        const modal = fixture.debugElement.query(By.directive(CoordinatorCancelarSesionModalComponent));

        servicio.getSesionesGrupo.mockClear();
        modal.triggerEventHandler('confirmado', { codigoMotivo: 'M1', observacion: 'x' });
        expect(sesiones.cancelarSesion).toHaveBeenCalledWith('s1', { codigoMotivo: 'M1', observacion: 'x' });
        expect(toast.success).toHaveBeenCalledWith('Sesión cancelada');
        expect(component.sesionACancelar()).toBeNull();
        expect(servicio.getSesionesGrupo).toHaveBeenCalled();

        sesiones.cancelarSesion.mockReturnValue(throwError(() => new Error('falla')));
        component.abrirCancelar(component.sesiones()[0]);
        component.confirmarCancelacion({ codigoMotivo: 'M1' });
        expect(component.errorCancelar()).toBeTruthy();
        expect(component.enviandoCancelacion()).toBe(false);
        fixture.detectChanges();
        for (const b of await fixture.getDeferBlocks()) {
            await b.render(DeferBlockState.Complete);
        }
        fixture.debugElement.query(By.directive(CoordinatorCancelarSesionModalComponent))?.triggerEventHandler('closed', undefined);
        expect(component.sesionACancelar()).toBeNull();
        expect(component.errorCancelar()).toBeNull();
    });

    it('un error al cargar los motivos queda registrado', () => {
        sesiones.getMotivosCancelacion.mockReturnValue(throwError(() => new Error('falla')));
        component.abrirCancelar(sesionBase('s1'));
        expect(component.motivos()).toEqual([]);
        expect(component.errorMotivos()).toBeTruthy();
    });

    it('tiempo real: eventos del grupo avisan y recargan; los de otro grupo se ignoran; reconectar recarga', () => {
        servicio.getSesionesGrupo.mockClear();
        emitir('SESION_MANUAL_CREADA', { grupo: 'otro', sesion: 'x', fechaHoraInicio: null, docente: 'D' });
        emitir('SESION_SOLICITUD_CREADA', { grupo: 'otro', sesion: 'x', fechaHoraInicio: null, docente: 'D' });
        emitir('SESION_CANCELADA', { grupo: 'otro', sesion: 'x', tipo: 'DOCENTE', fechaHoraInicioUtc: null });
        expect(servicio.getSesionesGrupo).not.toHaveBeenCalled();

        emitir('SESION_MANUAL_CREADA', { grupo: 'grp-1', sesion: 'x', fechaHoraInicio: '2026-03-01T10:00:00Z', docente: 'Ana' });
        expect(toast.info).toHaveBeenCalledTimes(1);
        emitir('SESION_SOLICITUD_CREADA', { grupo: 'grp-1', sesion: 'x', fechaHoraInicio: null, docente: 'Ana' });
        expect(toast.info).toHaveBeenCalledTimes(2);
        emitir('SESION_CANCELADA', { grupo: 'grp-1', sesion: 'x', tipo: 'DOCENTE', fechaHoraInicioUtc: null });
        emitir('ALERTA_INASISTENCIA', {});
        emitir('ASISTENCIAS_SESION_ACTUALIZADAS', {});
        emitir('OTRO_EVENTO', {});
        expect(servicio.getSesionesGrupo).toHaveBeenCalledTimes(5);

        servicio.getSesionesGrupo.mockClear();
        estado.next('RECONNECTING' as RealtimeConnectionState);
        estado.next('CONNECTED' as RealtimeConnectionState);
        expect(servicio.getSesionesGrupo).toHaveBeenCalledTimes(1);
    });

    it('al destruirse el dueño del stream lo detiene y puedeCancelar excluye sesiones sin fecha, pasadas o no aprobadas', () => {
        expect(component.puedeCancelar(sesionBase('x', { estadoSolicitud: 'APROBADA', fechaHoraInicioUtc: null, fechaHoraInicio: null }))).toBe(false);
        expect(component.puedeCancelar(sesionBase('x', { estadoSolicitud: 'APROBADA', fechaHoraInicioUtc: '2020-01-01T00:00:00Z' }))).toBe(false);
        expect(component.puedeCancelar(sesionBase('x', { estadoSolicitud: null, fechaHoraInicioUtc: futuro }))).toBe(false);
        expect(component.puedeCancelar(sesionBase('x', { estadoSolicitud: 'APROBADA', fechaHoraInicioUtc: futuro }))).toBe(true);
        fixture.destroy();
        expect(realtime.stop).toHaveBeenCalled();
    });
});
