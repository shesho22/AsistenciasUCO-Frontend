import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { HttpErrorResponse } from '@angular/common/http';
import { of, throwError } from 'rxjs';

import { SesionAccionesComponent, SesionCanceladaEvento } from './sesion-acciones.component';
import { NotificacionToma } from './toma-asistencias.component';
import { SessionService } from '../../../../core/services/session.service';
import { TomaAsistenciaService } from '../../../../core/services/toma-asistencia.service';
import { ClassSession } from '../../../../core/models/attendance.model';
import { Course } from '../../../../core/models/course.model';
import { apiHttpError } from '../../../../core/testing/api-error.fixture';
import { mensajeUi } from '../../../../core/messages/mensajes-ui';

// Acciones por sesión que antes vivían en el cronograma del grupo del docente y ahora están en el menú "Acciones"
// del historial de /app/asistencia: detalles, ajuste de horario y cancelación con motivo (HU047).
describe('SesionAccionesComponent', () => {
    let fixture: ComponentFixture<SesionAccionesComponent>;
    let component: SesionAccionesComponent;
    let sessionService: MockedObject<SessionService>;
    let tomas: MockedObject<TomaAsistenciaService>;
    let avisos: NotificacionToma[];
    let actualizadas: number;
    let canceladas: SesionCanceladaEvento[];

    const course = { id: 'crs-1', code: 'MAT-301', name: 'Matemática', section: 'A' } as Course;
    const sesion = (extra: Partial<ClassSession> = {}): ClassSession => ({
        id: 'ses-1', courseId: 'crs-1', sessionNumber: 1, title: 'Sesión 1',
        date: '2026-09-10', startTime: '08:00', endTime: '10:00', records: [],
        estado: 'PROGRAMADA', cancelacion: null, ...extra,
    });

    beforeEach(() => {
        sessionService = {
            updateSession: vi.fn().mockName("SessionService.updateSession"),
            cancelarSesion: vi.fn().mockName("SessionService.cancelarSesion")
        } as unknown as MockedObject<SessionService>;
        tomas = {
            consultarRegistrosSesion: vi.fn().mockName("TomaAsistenciaService.consultarRegistrosSesion")
        } as unknown as MockedObject<TomaAsistenciaService>;
        tomas.consultarRegistrosSesion.mockReturnValue(of({
            exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 15, totalElementos: 0, totalPaginas: 0,
        }));

        TestBed.configureTestingModule({
            imports: [SesionAccionesComponent],
            providers: [
                { provide: SessionService, useValue: sessionService },
                { provide: TomaAsistenciaService, useValue: tomas },
            ],
        });
        fixture = TestBed.createComponent(SesionAccionesComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('course', course);
        fixture.componentRef.setInput('sessions', [sesion()]);
        avisos = [];
        actualizadas = 0;
        canceladas = [];
        component.notificacion.subscribe((n) => avisos.push(n));
        component.sesionActualizada.subscribe(() => actualizadas++);
        component.sesionCancelada.subscribe((c) => canceladas.push(c));
        fixture.detectChanges();
    });

    describe('Ver detalles', () => {
        it('PAG-SERVIDOR lote 6: abre el modal de esa sesión y el modal pide su primera página al servidor', () => {
            tomas.consultarRegistrosSesion.mockReturnValue(of({
                exitoso: true,
                elementos: [{ estudianteId: 'est-2', documento: '002', nombreCompleto: 'Estudiante Dos', estado: 'AN' as const }],
                numeroPagina: 1, tamanoPagina: 15, totalElementos: 1, totalPaginas: 1,
            }));

            component.abrirDetalle(sesion());
            fixture.detectChanges();

            expect(component.sesionDetalle()?.id).toBe('ses-1');
            expect(tomas.consultarRegistrosSesion).toHaveBeenCalledTimes(1);
            expect(tomas.consultarRegistrosSesion).toHaveBeenCalledWith('ses-1', '', 1, 15);
            expect(document.body.textContent).toContain('Estudiante Dos');
        });

        it('cerrar el detalle quita la sesión abierta', () => {
            component.abrirDetalle(sesion());
            component.cerrarDetalle();
            expect(component.sesionDetalle()).toBeNull();
        });
    });

    describe('Ajustar horario', () => {
        const cambios = { title: 'Editada', date: '2026-09-11', startTime: '09:00', endTime: '11:00' };

        it('PATCH con ApiDataResponse<Void>: éxito con solo `exitoso` avisa, cierra el modal y pide recargar la lista', () => {
            sessionService.updateSession.mockReturnValue(of({ exitoso: true, datos: null }));
            component.abrirAjuste(sesion());

            component.guardarAjuste(cambios);

            expect(sessionService.updateSession).toHaveBeenCalledTimes(1);

            expect(sessionService.updateSession).toHaveBeenCalledWith('crs-1', 'ses-1', { ...cambios, originalSession: sesion() });
            expect(avisos).toEqual([{ tipo: 'success', texto: mensajeUi('UI_TEACHER_GRUPOS_008') }]);
            expect(actualizadas).toBe(1);
            expect(component.sesionAjuste()).toBeNull();
        });

        it('A2-F-09 un 400 SES_017 muestra el message del backend y deja el modal abierto', () => {
            const mensaje = 'La sesión se cruza con otra sesión del grupo o del docente en ese horario.';
            sessionService.updateSession.mockReturnValue(throwError(() => apiHttpError(400, mensaje, 'VALIDATION_ERROR')));
            component.abrirAjuste(sesion());

            component.guardarAjuste(cambios);

            expect(avisos).toEqual([{ tipo: 'error', texto: mensaje }]);
            expect(component.errorAjuste()).toBe(mensaje);
            expect(actualizadas).toBe(0);
            expect(component.sesionAjuste()).not.toBeNull();
            expect(component.guardandoAjuste()).toBe(false);
        });

        it('sin sesión abierta no envía nada', () => {
            component.guardarAjuste(cambios);
            expect(sessionService.updateSession).not.toHaveBeenCalled();
        });
    });

    describe('Cancelar sesión (HU047, CULM-001 B.1)', () => {
        const respuesta = {
            exitoso: true,
            datos: {
                idSesion: 'ses-1', idGrupo: 'crs-1', estado: 'CANCELADA',
                cancelacion: { tipo: 'DOCENTE', motivo: 'Incapacidad médica del docente', nombreFestivo: null, fechaCancelacionUtc: '2026-11-10T14:00:00Z' },
                estudiantesNotificados: 12,
            },
        };

        it('la bandera de cancelación está activa', () => {
            expect(component.cancelacionHabilitada).toBe(true);
        });

        it('B1-F-20 con éxito entrega la cancelación del backend, avisa a cuántos notificó y cierra el modal', () => {
            sessionService.cancelarSesion.mockReturnValue(of<never>(respuesta as never));
            component.abrirCancelar(sesion());

            component.confirmarCancelacion('  Incapacidad médica del docente  ');

            expect(sessionService.cancelarSesion).toHaveBeenCalledWith('ses-1', 'Incapacidad médica del docente');
            expect(canceladas).toEqual([{ sesionId: 'ses-1', cancelacion: respuesta.datos.cancelacion as never }]);
            expect(avisos).toEqual([{ tipo: 'success', texto: mensajeUi('UI_TEACHER_GRUPOS_011', { notificados: 12 }) }]);
            expect(component.sesionACancelar()).toBeNull();
            expect(component.errorCancelar()).toBeNull();
        });

        it('sin estudiantes notificados usa el aviso genérico de sesión cancelada', () => {
            sessionService.cancelarSesion.mockReturnValue(of<never>({ exitoso: true, datos: { ...respuesta.datos, estudiantesNotificados: 0 } } as never));
            component.abrirCancelar(sesion());

            component.confirmarCancelacion('Incapacidad médica del docente');

            expect(avisos).toEqual([{ tipo: 'success', texto: mensajeUi('UI_COORDINATOR_SESIONES_GRUPO_001') }]);
        });

        for (const codigo of ['SES_011', 'SES_012', 'SES_013', 'SES_016']) {
            it(`B1-F-21 ${codigo}: muestra el mensaje del backend en el modal y lo mantiene abierto`, () => {
                const mensaje = `Mensaje del backend para ${codigo}`;
                sessionService.cancelarSesion.mockReturnValue(throwError(() => new HttpErrorResponse({
                    status: 409,
                    error: { timestamp: 't', status: 409, error: 'Conflict', code: codigo, message: mensaje, path: '/p', correlationId: null },
                })));
                component.abrirCancelar(sesion());

                component.confirmarCancelacion('Motivo suficientemente largo');

                expect(component.errorCancelar()).toBe(mensaje);
                expect(component.sesionACancelar()).not.toBeNull();
                expect(component.enviandoCancelacion()).toBe(false);
                expect(canceladas).toEqual([]);
            });
        }

        it('B1-F-21 abrir de nuevo el modal limpia el error anterior', () => {
            component.errorCancelar.set('viejo');
            component.abrirCancelar(sesion());
            expect(component.errorCancelar()).toBeNull();
        });

        it('un motivo vacío no llama al backend', () => {
            component.abrirCancelar(sesion());
            component.confirmarCancelacion('   ');
            expect(sessionService.cancelarSesion).not.toHaveBeenCalled();
        });
    });
});
