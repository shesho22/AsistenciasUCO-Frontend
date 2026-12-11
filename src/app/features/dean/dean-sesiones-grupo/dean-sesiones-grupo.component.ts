import { ChangeDetectionStrategy, Component, OnInit, computed, inject, input } from '@angular/core';
import { DeanFacultadService } from '../../../core/services/dean-facultad.service';
import { SesionFacultadItem } from '../../../core/models/facultad-decano.model';
import { BadgeComponent } from '../../../shared/components/badge/badge.component';
import { rotuloSesionNoCancelada } from '../../../core/models/sesion-estado.model';
import { SesionEstadoBadgeComponent } from '../../../shared/components/sesion-estado-badge/sesion-estado-badge.component';
import { ErrorCargaComponent } from '../../../shared/components/error-carga/error-carga.component';
import { SessionTimeZoneService } from '../../../core/services/session-timezone.service';
import { resolveSessionInstant } from '../../../core/time/session-timezone.util';
import { map } from 'rxjs';
import { ListadoPaginado } from '../../../shared/utils/listado-paginado';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ToastService } from '../../../shared/components/toast/toast.component';

/**
 * CULM-001: sesiones de un grupo para la fila expandida del consolidado de asistencia del decano. Solo lectura: usa
 * `GET /decano/sesiones?idGrupo=` (ámbito forzado en el backend); `GET /sesiones/grupo/{id}` es del docente titular.
 * PAG-SERVIDOR lote 5: pide solo la página visible (10 por página) en lugar de las primeras 50 sesiones.
 */
@Component({
    selector: 'app-dean-sesiones-grupo',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [SesionEstadoBadgeComponent, ErrorCargaComponent, BadgeComponent, PaginationComponent],
    template: `
    <section class="bg-white p-4 rounded-xl border border-warm-200 space-y-3" aria-label="Sesiones del grupo">
      @if (error(); as e) {
        <app-error-carga [error]="e" (reintentar)="listado.reintentar()" />
      } @else if (cargando()) {
        <p class="text-sm text-warm-500 text-center py-4" role="status">Cargando sesiones…</p>
      } @else if (sesiones().length === 0) {
        <p class="text-sm text-warm-500 text-center py-4">El grupo no tiene sesiones programadas.</p>
      } @else {
        <p class="text-xs text-warm-500" data-testid="zona-horaria-sesiones">
          @if (sinZona()) {
            Algunas horas están registradas sin zona horaria confirmada y se muestran tal como las informa el servidor.
          } @else {
            Horas en {{ timeZone.zoneLabel() }}.
          }
        </p>
        <div class="tabla-scroll">
          <table class="w-full text-sm">
            <thead>
              <tr class="text-left text-xs uppercase tracking-wider text-warm-500 border-b border-warm-100">
                <th scope="col" class="py-2 pr-3">Sesión</th>
                <th scope="col" class="py-2 pr-3">Estado</th>
                <th scope="col" class="py-2 pr-3">Semana</th>
                <th scope="col" class="py-2">Fecha y hora</th>
              </tr>
            </thead>
            <tbody>
              @for (s of sesiones(); track s.id) {
                <tr class="border-b border-warm-50" [attr.data-testid]="'sesion-fila-' + s.id">
                  <td class="py-2 pr-3 font-semibold text-warm-900">
                    {{ s.nombre }} <span class="text-warm-400 font-mono">{{ s.codigo }}</span>
                  </td>
                  <td class="py-2 pr-3" data-testid="sesion-estado">
                    @if (s.estado === 'CANCELADA') {
                      <app-sesion-estado-badge [estado]="s.estado" [cancelacion]="s.cancelacion" />
                    } @else {
                      <app-badge size="sm" [variant]="rotuloEstado(s) === 'Dictada' ? 'success' : 'neutral'">{{ rotuloEstado(s) }}</app-badge>
                    }
                  </td>
                  <td class="py-2 pr-3 text-warm-700">{{ s.numeroSemana ?? '—' }}</td>
                  <td class="py-2 text-xs text-warm-600">{{ horario(s) }}</td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (listado.total() > listado.tamano()) {
          <app-pagination
            [totalItems]="listado.total()"
            [pageSize]="listado.tamano()"
            [currentPage]="listado.pagina()"
            (pageChange)="listado.irAPagina($event)"
            (pageSizeChange)="listado.cambiarTamano($event)"
          />
        }
      }
    </section>
  `
})
export class DeanSesionesGrupoComponent implements OnInit {
  private readonly service = inject(DeanFacultadService);
  private readonly toast = inject(ToastService);
  readonly timeZone = inject(SessionTimeZoneService);

  readonly idGrupo = input.required<string>();

  readonly listado = new ListadoPaginado<SesionFacultadItem>(
    (pagina, tamano) =>
      this.service
        .getSesiones({ idGrupo: this.idGrupo(), pagina, tamano })
        .pipe(map((respuesta) => ({ ...respuesta, exitoso: respuesta.exitoso ?? true }))),
    (mensaje) => this.toast.error(mensaje)
  );
  readonly sesiones = this.listado.filas;
  readonly cargando = this.listado.cargando;
  readonly error = this.listado.error;
  /** APP-04: hay sesiones cuyo horario no es un instante confirmado. */
  readonly sinZona = computed(() => this.timeZone.hasUnzonedValue(this.sesiones().map((s) => this.inicio(s))));

  ngOnInit(): void {
    this.cargar();
  }

  /** Vuelve a la primera página y la pide al servidor. */
  cargar(): void {
    this.listado.buscar();
  }

  /** Estado visible de una sesión no cancelada (la cancelada la rotula `app-sesion-estado-badge`). */
  rotuloEstado(sesion: SesionFacultadItem): 'Programada' | 'Dictada' {
    return rotuloSesionNoCancelada(this.fin(sesion));
  }

  horario(sesion: SesionFacultadItem): string {
    return this.timeZone.formatTemporalRange(this.inicio(sesion), this.fin(sesion));
  }

  private inicio(sesion: SesionFacultadItem): string | null {
    return resolveSessionInstant(sesion.fechaHoraInicio, sesion.fechaHoraInicioUtc, sesion.estadoTemporal);
  }

  private fin(sesion: SesionFacultadItem): string | null {
    return resolveSessionInstant(sesion.fechaHoraFin, sesion.fechaHoraFinUtc, sesion.estadoTemporal);
  }
}
