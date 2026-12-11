import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { of, throwError } from 'rxjs';
import { TeacherClaimsComponent } from './teacher-claims.component';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { TablaDatosComponent } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { DetalleReclamoDocenteItem, SolicitudRevisionItem } from '../../../core/models/role-management.model';

describe('TeacherClaimsComponent interacciones de la vista', () => {
    let fixture: ComponentFixture<TeacherClaimsComponent>;
    let component: TeacherClaimsComponent;
    let claims: MockedObject<AttendanceClaimService>;
    let toast: MockedObject<ToastService>;

    const GRUPO = '3f2504e0-4f89-41d3-9a0c-0305e82c3301';
    const reclamo: SolicitudRevisionItem = {
        id: 'rec-1', estudianteId: 'est-1', estudianteNombre: 'Carlos Gómez', estudianteCorreo: 'carlos@uco.edu.co',
        materiaId: 'mat-1', materiaCodigo: 'IS-101', materiaNombre: 'Arquitectura', grupo: 'G1', sesionId: 'ses-1',
        sesionNumero: 1, fechaSesion: '2026-09-10', estadoOriginal: 'AUSENTE', fechaSolicitud: '2026-09-11',
        estadoSolicitud: 'PENDIENTE', justificacionSolicitud: 'Cita médica urgente',
    };
    const detalle: DetalleReclamoDocenteItem = {
        ...reclamo, idToma: 'toma-1', nombreEstado: 'pendiente',
        causalInasistencia: { codigo: 'SJC', nombre: 'sin justa causa', asistio: false },
    };

    async function montar(query: Record<string, string> = {}): Promise<void> {
        claims = {
            getReclamosDocente: vi.fn().mockReturnValue(of({ exitoso: true, datos: [reclamo], total: 1 })),
            getDetalleReclamoDocente: vi.fn().mockReturnValue(of({ exitoso: true, datos: detalle })),
            resolverReclamo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Resuelta' })),
            descargarSoporte: vi.fn(),
        } as unknown as MockedObject<AttendanceClaimService>;
        toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } as unknown as MockedObject<ToastService>;
        await TestBed.configureTestingModule({
            imports: [TeacherClaimsComponent],
            providers: [
                { provide: AttendanceClaimService, useValue: claims },
                { provide: ToastService, useValue: toast },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
            ],
        }).compileComponents();
        fixture = TestBed.createComponent(TeacherClaimsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    const html = () => fixture.nativeElement as HTMLElement;
    const q = (testid: string) => html().querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;
    const botonDe = (testid: string) => q(testid)?.querySelector('button') as HTMLButtonElement;

    it('con un grupo en la URL la bandeja lo acota y "Ver todas" quita el filtro y consulta sin grupo', async () => {
        await montar({ grupo: GRUPO });
        expect(q('filtro-grupo-activo')).not.toBeNull();
        expect(claims.getReclamosDocente).toHaveBeenCalledWith(expect.objectContaining({ grupoId: GRUPO }));
        claims.getReclamosDocente.mockClear();
        (q('filtro-grupo-activo')?.querySelector('button') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(q('filtro-grupo-activo')).toBeNull();
        expect(component.grupoFiltro()).toBeNull();
        expect(claims.getReclamosDocente).toHaveBeenCalledWith(expect.objectContaining({ grupoId: undefined, pagina: 1 }));
    });

    it('la tabla cambia de pagina y de tamano consultando de nuevo al servidor', async () => {
        await montar();
        const tabla = fixture.debugElement.query((d) => d.componentInstance instanceof TablaDatosComponent && d.name === 'app-tabla-datos').componentInstance as TablaDatosComponent;
        const antes = claims.getReclamosDocente.mock.calls.length;
        tabla.paginaChange.emit(2);
        expect(component.pagina()).toBe(2);
        expect(claims.getReclamosDocente.mock.calls.length).toBeGreaterThan(antes);
        tabla.tamanoPaginaChange.emit(30);
        expect(component.tamano()).toBe(30);
        expect(component.pagina()).toBe(1);
    });

    it('si falla el conteo de pendientes con otro filtro, el contador queda sin dato', async () => {
        await montar();
        claims.getReclamosDocente.mockImplementation(((filtro: { estado?: string; tamano?: number }) =>
            filtro.estado === 'P' && filtro.tamano === 1
                ? throwError(() => ({ status: 500 }))
                : of({ exitoso: true, datos: [], total: 0 })) as never);
        const select = html().querySelector('select[aria-label="Filtrar justificaciones por estado"]') as HTMLSelectElement;
        select.value = 'A';
        select.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(component.totalPendientes()).toBeNull();
        expect(html().textContent).toContain('— Pendientes por Resolver');
    });

    describe('vista de resolucion', () => {
        async function abrir(): Promise<void> {
            await montar();
            component.abrirVistaResolucion(reclamo);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
        }

        function escribirComentario(texto: string): void {
            const area = html().querySelector('textarea') as HTMLTextAreaElement;
            area.value = texto;
            area.dispatchEvent(new Event('input'));
            fixture.detectChanges();
        }

        it('el boton de volver regresa a la bandeja', async () => {
            await abrir();
            expect(component.vistaActual()).toBe('RESOLUCION');
            const volver = Array.from(html().querySelectorAll('button')).find((b) => b.textContent?.includes('Volver a la Bandeja')) as HTMLButtonElement;
            volver.click();
            fixture.detectChanges();
            expect(component.vistaActual()).toBe('BANDEJA');
        });

        it('escribir la respuesta habilita Rechazar y enviarlo resuelve el reclamo como rechazado', async () => {
            await abrir();
            expect(botonDe('rechazar-justificacion').disabled).toBe(true);
            escribirComentario('No presentó soporte válido para la fecha.');
            expect(component.comentarioDocente).toBe('No presentó soporte válido para la fecha.');
            expect(botonDe('rechazar-justificacion').disabled).toBe(false);
            botonDe('rechazar-justificacion').click();
            expect(claims.resolverReclamo).toHaveBeenCalledWith('rec-1', 'RECHAZADA', 'No presentó soporte válido para la fecha.', undefined);
            expect(toast.success).toHaveBeenCalledWith('Resuelta');
        });

        it('"Estuvo presente" y "Ausencia justificada" aprueban con su resultado', async () => {
            await abrir();
            botonDe('aprobar-presente').click();
            expect(claims.resolverReclamo).toHaveBeenLastCalledWith('rec-1', 'APROBADA', 'Se confirmó que el estudiante estuvo presente en la toma.', 'PRESENTE');
            component.abrirVistaResolucion(reclamo);
            fixture.detectChanges();
            await fixture.whenStable();
            fixture.detectChanges();
            botonDe('aprobar-justificada').click();
            expect(claims.resolverReclamo).toHaveBeenLastCalledWith('rec-1', 'APROBADA', 'Justificación válida y aceptada.', 'JUSTIFICADA');
        });
    });
});
