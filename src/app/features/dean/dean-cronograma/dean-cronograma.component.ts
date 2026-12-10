import { Component, OnInit, inject, signal, computed, ChangeDetectionStrategy, input } from '@angular/core';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';

import { FormsModule } from '@angular/forms';
import { DeanFacultadService } from '../../../core/services/dean-facultad.service';
import { SesionEstadoBadgeComponent } from '../../../shared/components/sesion-estado-badge/sesion-estado-badge.component';
import { SesionFacultadItem } from '../../../core/models/facultad-decano.model';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { getApiErrorMessage } from '../../../core/api/errors/api-error.util';
import { SessionTimeZoneService } from '../../../core/services/session-timezone.service';
import { resolveSessionInstant } from '../../../core/time/session-timezone.util';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

/** HU145: cronograma de las sesiones de clase programadas en la facultad, por rango de fechas. Solo lectura. */
@Component({
    selector: 'app-dean-cronograma',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'block w-full' },
    imports: [PageHeaderComponent, EmptyStateComponent, FormsModule, PaginationComponent, SesionEstadoBadgeComponent],
    template: `
    <div class="space-y-4 animate-fade-in">
      <app-page-header
        [enTarjeta]="true"
        [conTitulo]="!embebido()"
        etiqueta="Decanatura"
        contexto="Cronograma"
        titulo="Sesiones de la Facultad"
        descripcion="Sesiones de clase programadas en los grupos de los programas de tu facultad."
      >
        <span cabecera-acciones class="px-3.5 py-2 rounded-xl bg-warm-100 text-xs font-bold text-warm-800 border border-warm-200">{{ total() }} Sesiones</span>
      </app-page-header>

      <section class="superficie p-4 space-y-4">
        <div class="flex flex-wrap items-end gap-2 text-xs">
          <label class="flex flex-col text-warm-500">Desde
            <input type="date" aria-label="Desde" [ngModel]="desde()" (ngModelChange)="desde.set($event)" class="px-2 py-1.5 border border-warm-200 rounded-lg text-warm-900" />
          </label>
          <label class="flex flex-col text-warm-500">Hasta
            <input type="date" aria-label="Hasta" [ngModel]="hasta()" (ngModelChange)="hasta.set($event)" class="px-2 py-1.5 border border-warm-200 rounded-lg text-warm-900" />
          </label>
          <button type="button" class="px-3 py-1.5 rounded-lg bg-primary-600 text-white font-semibold" (click)="filtrar()">Filtrar</button>
        </div>
        @if (rangoInvertido()) {
          <p role="alert" data-testid="rango-fechas-invertido" class="text-xs font-semibold text-danger-700">{{ mensajeRangoInvertido }}</p>
        }

        @if (sesiones().length === 0 && !cargando()) {
          <app-empty-state
            variant="search"
            title="No hay sesiones programadas en el rango seleccionado."
            causa="Amplía el rango de fechas para ver más sesiones de la facultad."
          />
        } @else {
          <p class="text-xs text-warm-500" data-testid="zona-horaria-cronograma">
            @if (sinZona()) {
              Algunas horas están registradas sin zona horaria confirmada y se muestran tal como las informa el servidor.
            } @else {
              Horas en {{ timeZone.zoneLabel() }}.
            }
          </p>
          <div class="tabla-scroll">
            <table class="tabla-tarjetas w-full text-sm" data-testid="cronograma-tabla">
              <thead>
                <tr class="text-left text-xs uppercase tracking-wider text-warm-500 border-b border-warm-100">
                  <th scope="col" class="py-2 pr-3">Fecha y hora</th>
                  <th scope="col" class="py-2 pr-3">Sesión</th>
                  <th scope="col" class="py-2 pr-3">Asignatura · Grupo</th>
                </tr>
              </thead>
              <tbody>
                @for (s of sesiones(); track s.id) {
                  <tr class="border-b border-warm-50" [attr.data-testid]="'sesion-fila-' + s.id">
                    <td class="py-2 pr-3 text-xs text-warm-600" data-label="Fecha y hora">{{ horario(s) }}</td>
                    <td class="py-2 pr-3 font-semibold text-warm-900" data-label="Sesión">
                      {{ s.nombre }} <span class="text-warm-400 font-mono">{{ s.codigo }}</span>
                      <app-sesion-estado-badge class="block font-normal" [estado]="s.estado" [cancelacion]="s.cancelacion" />
                    </td>
                    <td class="py-2 pr-3 text-warm-700" data-label="Asignatura · Grupo">{{ s.nombreAsignatura }} · {{ s.nombreGrupo }}</td>
                  </tr>
                }
              </tbody>
            </table>
          </div>
        }
        <app-pagination
          [totalItems]="total()"
          [totalPages]="totalPaginas()"
          [pageSize]="tamano()"
          [currentPage]="pagina()"
          (pageChange)="onPagina($event)"
          (pageSizeChange)="onTamano($event)"
        ></app-pagination>
      </section>
    </div>
  `
})
export class DeanCronogramaComponent implements OnInit {
  /** CULM-001: dentro de una pestaña, el título lo pone el cascarón. */
  readonly embebido = input(false);
  private readonly service = inject(DeanFacultadService);
  private readonly toast = inject(ToastService);
  readonly timeZone = inject(SessionTimeZoneService);

  sesiones = signal<SesionFacultadItem[]>([]);
  /**
   * APP-04: solo la sesion con procedencia CONFIRMADA trae un instante UTC (mismo criterio que el cronograma del
   * coordinador); el resto conserva el valor v1 sin zona, que se muestra literal e identificado.
   */
  sinZona = computed(() => this.timeZone.hasUnzonedValue(this.sesiones().map((s) => this.inicio(s))));
  total = signal(0);
  totalPaginas = signal(0);
  pagina = signal(1);
  tamano = signal(20);
  cargando = signal(false);
  desde = signal('');
  hasta = signal('');
  /** E2E V2B-140: «desde» posterior a «hasta» se avisa en pantalla y no se filtra. */
  readonly rangoInvertido = computed(() => !!this.desde() && !!this.hasta() && this.desde() > this.hasta());
  readonly mensajeRangoInvertido = mensajeUi('UI_COORDINATOR_SESIONES_GRUPO_002');

  ngOnInit(): void {
    this.cargar();
  }

  /** Horario de la sesion en la zona efectiva; el valor sin zona se muestra literal (APP-04). */
  horario(sesion: SesionFacultadItem): string {
    return this.timeZone.formatTemporalRange(this.inicio(sesion), this.fin(sesion));
  }

  private inicio(sesion: SesionFacultadItem): string | null {
    return resolveSessionInstant(sesion.fechaHoraInicio, sesion.fechaHoraInicioUtc, sesion.estadoTemporal);
  }

  private fin(sesion: SesionFacultadItem): string | null {
    return resolveSessionInstant(sesion.fechaHoraFin, sesion.fechaHoraFinUtc, sesion.estadoTemporal);
  }

  filtrar(): void {
    if (this.rangoInvertido()) {
      this.toast.error(this.mensajeRangoInvertido);
      return;
    }
    this.pagina.set(1);
    this.cargar();
  }

  onPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  onTamano(tamano: number): void {
    this.tamano.set(tamano);
    this.pagina.set(1);
    this.cargar();
  }

  private cargar(): void {
    this.cargando.set(true);
    this.service
      .getSesiones({ desde: this.desde(), hasta: this.hasta(), pagina: this.pagina(), tamano: this.tamano() })
      .subscribe({
        next: (res) => {
          this.sesiones.set(res.elementos ?? (res as { datos?: typeof res.elementos }).datos ?? []);
          this.total.set(Number(res.totalElementos ?? (res as { total?: number }).total ?? 0));
          this.totalPaginas.set(res.totalPaginas ?? Math.max(1, Math.ceil(this.total() / this.tamano())));
          this.cargando.set(false);
        },
        error: (error: unknown) => {
          this.sesiones.set([]);
          this.total.set(0);
          this.totalPaginas.set(0);
          this.cargando.set(false);
          this.toast.error(getApiErrorMessage(error));
        },
      });
  }
}
