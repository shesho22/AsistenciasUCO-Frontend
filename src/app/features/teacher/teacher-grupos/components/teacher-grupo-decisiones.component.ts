import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { DecimalPipe } from '@angular/common';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subscription } from 'rxjs';
import { RevisionCancelacionService } from '../../../../core/services/revision-cancelacion.service';
import { RevisionCancelacion } from '../../../../core/models/revision-cancelacion.model';
import { grupoDelEvento, nombreEstudianteRevision, porcentajeRevision } from '../../../../core/models/revision-cancelacion.util';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { REALTIME_EVENT_TYPE } from '../../../../core/realtime/model/realtime-event.model';
import { ToastService } from '../../../../shared/components/toast/toast.component';
import { mensajeUi } from '../../../../core/messages/mensajes-ui';
import { getApiErrorMessage } from '../../../../core/api/errors/api-error.util';
import { classifyLoadError } from '../../../../core/api/errors/load-error.util';
import { SemaforoAsistenciaComponent } from '../../../../shared/components/semaforo-asistencia/semaforo-asistencia.component';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { FechaCortaPipe } from '../../../../shared/pipes/fecha-hora.pipes';
import { RevisionDecisionModalComponent } from '../../revision-cancelacion/revision-decision-modal.component';
import {
  TablaDatosComponent,
  TAMANO_PAGINA_TABLA,
} from '../../../../shared/components/tabla-datos/tabla-datos.component';


/**
 * Decisiones pendientes del docente en un grupo (DEC-065): estudiantes que cruzaron el umbral de inasistencia
 * y esperan que el titular mantenga la matrícula o proponga la cancelación al coordinador.
 * Escucha el canal realtime del grupo que ya abre `TeacherGruposComponent` al seleccionar el grupo
 * (misma conexión, `events()` es el flujo compartido): no abre ni cierra una segunda conexión.
 */
@Component({
  selector: 'app-teacher-grupo-decisiones',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [DecimalPipe, FechaCortaPipe, SemaforoAsistenciaComponent, EmptyStateComponent, RevisionDecisionModalComponent, TablaDatosComponent],
  template: `
    @if (error(); as msg) {
      <div class="p-3.5 rounded-xl bg-danger-50 border border-danger-200 text-xs text-danger-800 flex items-center justify-between gap-3" role="alert">
        <span>{{ msg }}</span>
        @if (reintentable()) {
          <button type="button" data-testid="decisiones-reintentar" class="font-bold underline whitespace-nowrap" (click)="cargar()">Reintentar</button>
        }
      </div>
    }

    @if (totalPendientes() > 0) {
      <section
        data-testid="decisiones-tarjeta"
        aria-labelledby="decisiones-titulo"
        class="bg-white rounded-2xl border border-warning-300 shadow-warm-sm overflow-hidden"
      >
        <div class="px-5 py-4 bg-warning-50 border-b border-warning-200">
          <h3 id="decisiones-titulo" class="font-serif font-bold text-lg text-warm-900">
            Decisiones pendientes
            <span class="ml-1 px-2 py-0.5 rounded-full text-xs bg-warning-100 text-warning-800">{{ totalPendientes() }}</span>
          </h3>
          <p class="text-xs text-warm-700 mt-0.5">
            Estos estudiantes superaron el límite de inasistencia. Decide si mantienes su matrícula o propones la cancelación al coordinador.
          </p>
        </div>
        <div class="p-3">
          <app-tabla-datos
            etiqueta="Decisiones pendientes por inasistencia"
            [columnas]="5"
            anchoMinimo="48rem"
            [paginada]="true"
            [totalItems]="totalPendientes()"
            [pagina]="pagina()"
            [tamanoPagina]="tamanoPagina()"
            (paginaChange)="irAPagina($event)"
            (tamanoPaginaChange)="cambiarTamano($event)"
          >
            <thead>
              <tr>
                <th scope="col">Estudiante</th>
                <th scope="col">Documento</th>
                <th scope="col">Inasistencia</th>
                <th scope="col">Cruzó el umbral</th>
                <th scope="col" class="text-right"><span class="sr-only">Acciones</span></th>
              </tr>
            </thead>
            <tbody>
              @for (rev of pendientes(); track rev.id) {
                <tr data-testid="decision-fila">
                  <td class="font-bold text-warm-900">{{ nombre(rev) }}</td>
                  <td class="whitespace-nowrap">
                    @if (rev.numeroIdentificacionEstudiante) {
                      <span class="text-xs font-mono text-warm-500" data-testid="decision-documento">{{ rev.numeroIdentificacionEstudiante }}</span>
                    } @else {
                      <span class="text-warm-400">—</span>
                    }
                  </td>
                  <td>
                    <div class="flex flex-wrap items-center gap-2 text-xs text-warm-600">
                      <app-semaforo-asistencia [codigoPermanencia]="rev.codigoPermanenciaActual" [porcentaje]="porcentaje(rev)" />
                      <span>
                        {{ porcentaje(rev) | number: '1.1-2' }} % de inasistencia
                        @if (rev.umbralPerdida !== null && rev.umbralPerdida !== undefined) { (límite {{ rev.umbralPerdida }} %) }
                      </span>
                    </div>
                  </td>
                  <td class="text-xs text-warm-600 whitespace-nowrap">
                    @if (rev.fechaCreacionUtc) {
                      <span data-testid="decision-fecha">{{ rev.fechaCreacionUtc | fechaCorta }}</span>
                    } @else {
                      <span class="text-warm-400">—</span>
                    }
                  </td>
                  <td class="text-right">
                    <button
                      type="button"
                      data-testid="decision-decidir"
                      [attr.aria-label]="'Decidir sobre ' + nombre(rev)"
                      (click)="abrir(rev)"
                      class="px-4 py-1.5 bg-primary-700 hover:bg-primary-800 text-white rounded-xl text-sm font-bold shadow-xs transition-colors"
                    >Decidir</button>
                  </td>
                </tr>
              }
            </tbody>
          </app-tabla-datos>
        </div>
      </section>
    } @else if (mostrarVacio() && !error()) {
      <app-empty-state
        data-testid="decisiones-vacio"
        title="No hay decisiones pendientes"
        description="Ningún estudiante de este grupo está esperando tu decisión por inasistencia."
        causa="Aparecerán aquí cuando un estudiante supere el límite de inasistencia."
      />
    }

    <app-revision-decision-modal
      [(isOpen)]="modalAbierto"
      [revision]="seleccionada()"
      [estudianteNombre]="seleccionada() ? nombre(seleccionada()!) : ''"
      (decisionRegistrada)="alRegistrarDecision()"
    />
  `,
})
export class TeacherGrupoDecisionesComponent {
  private readonly servicio = inject(RevisionCancelacionService);
  private readonly realtime = inject(RealtimeService, { optional: true });
  private readonly toast = inject(ToastService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private suscripcionCarga?: Subscription;

  readonly grupoId = input<string>('');
  /** En modo Grupo se muestra un estado vacío discreto; en Hoy la tarjeta solo aparece si hay pendientes. */
  readonly mostrarVacio = input<boolean>(false);
  /** El hub recarga la planilla cuando el docente registra una decisión. */
  readonly decisionRegistrada = output<void>();

  protected readonly pendientes = signal<RevisionCancelacion[]>([]);
  protected readonly error = signal<string | null>(null);
  /** N4: un 401/403/501 no mejora al reintentar; el resto (503, red, 500) sí. */
  protected readonly reintentable = signal(false);
  protected readonly modalAbierto = signal(false);
  protected readonly seleccionada = signal<RevisionCancelacion | null>(null);

  protected readonly nombre = nombreEstudianteRevision;
  protected readonly porcentaje = porcentajeRevision;

  /**
   * Tabla (bloque E) 15/30/50. PAG-SERVIDOR lote 6: `pendientes` es solo la página que entrega el servidor, ya ordenada por el SP
   * (la más reciente primero, fecha en que cruzó el umbral), y `totalPendientes` el total de pendientes del grupo.
   */
  protected readonly pagina = signal(1);
  protected readonly tamanoPagina = signal(TAMANO_PAGINA_TABLA);
  protected readonly totalPendientes = signal(0);

  protected irAPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  protected cambiarTamano(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
    this.cargar();
  }

  constructor() {
    effect(() => {
      const grupo = this.grupoId();
      untracked(() => {
        this.pagina.set(1);
        // N13: un error del grupo anterior no se arrastra al nuevo (ni al quedar sin grupo).
        this.error.set(null);
        if (!grupo) {
          this.pendientes.set([]);
          this.totalPendientes.set(0);
          return;
        }
        this.cargar();
      });
    });
    this.escucharRealtime();
    this.destroyRef.onDestroy(() => this.suscripcionCarga?.unsubscribe());
  }

  protected abrir(rev: RevisionCancelacion): void {
    this.seleccionada.set(rev);
    this.modalAbierto.set(true);
  }

  protected alRegistrarDecision(): void {
    this.cargar();
    this.decisionRegistrada.emit();
  }

  protected cargar(): void {
    this.suscripcionCarga?.unsubscribe();
    this.suscripcionCarga = this.servicio
      .consultarDocente({ soloPendientes: true, grupoId: this.grupoId(), pagina: this.pagina(), tamano: this.tamanoPagina() })
      .subscribe({
        next: (res) => {
          const elementos = res.elementos ?? [];
          const total = Number(res.totalElementos ?? elementos.length);
          // Si al recargar quedan menos filas (se decidió la última de la página), no se queda en una página que ya no existe.
          const ultima = Math.max(1, Math.ceil(total / this.tamanoPagina()));
          if (elementos.length === 0 && this.pagina() > ultima) {
            this.pagina.set(ultima);
            this.cargar();
            return;
          }
          this.error.set(null);
          this.pendientes.set(elementos);
          this.totalPendientes.set(total);
        },
        error: (err: unknown) => {
          this.pendientes.set([]);
          this.totalPendientes.set(0);
          this.error.set(getApiErrorMessage(err));
          const estado = (err as { status?: number } | null)?.status;
          this.reintentable.set(estado !== 401 && estado !== 403 && estado !== 501 && classifyLoadError(err).kind !== 'AUTORIZACION');
        },
      });
  }

  private escucharRealtime(): void {
    if (!this.realtime) return;
    // H-01 (E2E 2026-11-30): el backend publica las revisiones a sus destinatarios por el canal del usuario; se escuchan
    // ambos canales (allEvents, sin duplicados) y se descartan los avisos que traen otro grupo en el payload.
    this.realtime.allEvents().pipe(takeUntilDestroyed(this.destroyRef)).subscribe((evt) => {
      if (!evt || !this.grupoId()) return;
      const grupoEvento = grupoDelEvento(evt);
      if (grupoEvento !== null && grupoEvento !== this.grupoId()) return;
      if (evt.type === REALTIME_EVENT_TYPE.REVISION_CANCELACION_CREADA) {
        this.cargar();
        this.toast?.info(mensajeUi('UI_TEACHER_GRUPO_DECISIONES_001'));
      } else if (
        evt.type === REALTIME_EVENT_TYPE.REVISION_CANCELACION_DECIDIDA ||
        evt.type === REALTIME_EVENT_TYPE.REVISION_CANCELACION_RESUELTA ||
        evt.type === REALTIME_EVENT_TYPE.ALERTA_INASISTENCIA
      ) {
        this.cargar();
      }
    });
  }
}
