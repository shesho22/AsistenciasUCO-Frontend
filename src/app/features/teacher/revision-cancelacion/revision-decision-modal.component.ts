import {
  Component,
  ChangeDetectionStrategy,
  input,
  output,
  model,
  signal,
  computed,
  inject,
} from '@angular/core';

import { FormsModule } from '@angular/forms';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';
import { MarcaRevisionDocente } from '../../../core/models/revision-cancelacion.model';
import { getApiErrorMessage, getApiSuccessMessage } from '../../../core/api/errors/api-error.util';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { mensajeUi } from '../../../core/messages/mensajes-ui';

/** Lo que el modal lee de la revision: su id, las acciones permitidas o la revision anidada de una marca. */
export interface RevisionDecisionEntrada {
  id?: string;
  accionesPermitidas?: readonly string[] | null;
  revision?: { id?: string } | null;
}

@Component({
    selector: 'app-revision-decision-modal',
    imports: [ModalComponent, FormsModule],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
    <app-modal
      [isOpen]="isOpen()"
      title="Decisión de Inasistencia"
      [cerrarAlPulsarFondo]="false"
      (closed)="cerrar()"
    >
      <p modal-encabezado class="text-xs text-warm-500 mt-0.5">
        Estudiante: <strong class="text-warm-800">{{ estudianteNombre() }}</strong>
      </p>

      @if (errorMensaje(); as err) {
        <div class="mb-4 p-3.5 rounded-xl bg-danger-50 border border-danger-200 text-xs text-danger-800" role="alert">
          {{ err }}
        </div>
      }

      @if (requiereConfirmacion()) {
        <div class="space-y-4">
          <div class="p-4 rounded-xl bg-warning-50 border border-warning-200 text-xs text-warning-900 space-y-2">
            <p class="font-bold">¿Confirmas la propuesta de cancelación?</p>
            <p>
              Esta acción enviará la solicitud al coordinador para que evalúe y decida sobre la cancelación de la matrícula de este estudiante en la asignatura.
            </p>
          </div>

          <div class="flex items-center justify-end gap-3 pt-2">
            <button
              type="button"
              (click)="requiereConfirmacion.set(false)"
              class="min-h-[44px] px-4 py-2 rounded-xl border border-warm-300 text-warm-700 text-xs font-semibold hover:bg-warm-50"
            >
              Volver a editar
            </button>
            <button
              type="button"
              (click)="confirmarEnvio()"
              [disabled]="enviando()"
              class="min-h-[44px] px-5 py-2 bg-danger-700 hover:bg-danger-800 text-white rounded-xl text-xs font-bold shadow-xs disabled:opacity-50"
            >
              {{ enviando() ? 'Enviando…' : 'Sí, proponer cancelación' }}
            </button>
          </div>
        </div>
      } @else if (sinAcciones()) {
        <div class="space-y-4" data-testid="decision-sin-acciones">
          <p class="p-4 rounded-xl bg-warm-50 border border-warm-200 text-xs text-warm-800" role="status">
            {{ mensajeSinAcciones() }}
          </p>
          <div class="flex items-center justify-end pt-2 border-t border-warm-100">
            <button
              type="button"
              (click)="cerrar()"
              class="min-h-[44px] px-4 py-2 rounded-xl border border-warm-300 text-warm-700 text-xs font-semibold hover:bg-warm-50"
            >
              Cerrar
            </button>
          </div>
        </div>
      } @else {
        <form (submit)="onSubmit($event)" class="space-y-4">
          <div class="space-y-2">
            <p id="revision-decision-accion" class="block text-xs font-bold text-warm-700 uppercase tracking-wider">
              Acción a tomar
            </p>
            <div class="space-y-2" role="radiogroup" aria-labelledby="revision-decision-accion">
              @for (opcion of opciones(); track opcion.valor) {
                <label
                  class="flex items-center gap-3 p-3 rounded-xl border border-warm-200 hover:bg-warm-50 cursor-pointer transition-colors"
                  [class.border-primary-500]="decisionActiva() === opcion.valor"
                  [class.bg-primary-50]="decisionActiva() === opcion.valor"
                >
                  <input
                    type="radio"
                    name="decision"
                    [value]="opcion.valor"
                    [checked]="decisionActiva() === opcion.valor"
                    (change)="decision.set(opcion.valor)"
                    class="text-primary-700 focus:ring-primary-500"
                  />
                  <div>
                    <span class="block text-sm font-semibold text-warm-900">{{ opcion.etiqueta }}</span>
                    <span class="block text-xs text-warm-500">{{ opcion.descripcion }}</span>
                  </div>
                </label>
              }
            </div>
          </div>

          <div class="space-y-1.5">
            <label for="motivo-decision" class="block text-xs font-bold text-warm-700 uppercase tracking-wider">
              Motivo de la decisión (obligatorio)
            </label>
            <textarea
              id="motivo-decision"
              rows="3"
              [value]="motivo()"
              (input)="onMotivoInput($event)"
              placeholder="Explica detalladamente la razón o justificación académica..."
              class="w-full px-3.5 py-2.5 bg-white border border-warm-300 rounded-xl text-xs text-warm-900 focus:outline-none focus:ring-2 focus:ring-primary-500"
            ></textarea>
          </div>

          <div class="flex items-center justify-end gap-3 pt-2 border-t border-warm-100">
            <button
              type="button"
              (click)="cerrar()"
              class="min-h-[44px] px-4 py-2 rounded-xl border border-warm-300 text-warm-700 text-xs font-semibold hover:bg-warm-50"
            >
              Cancelar
            </button>
            <button
              type="submit"
              [disabled]="isSubmitDisabled()"
              class="min-h-[44px] px-5 py-2 bg-primary-700 hover:bg-primary-800 disabled:bg-warm-300 text-white rounded-xl text-xs font-bold shadow-xs transition-colors"
            >
              {{ enviando() ? 'Guardando…' : 'Continuar' }}
            </button>
          </div>
        </form>
      }
    </app-modal>
  `
})
export class RevisionDecisionModalComponent {
  private readonly service = inject(RevisionCancelacionService, { optional: true });
  private readonly toast = inject(ToastService, { optional: true });

  isOpen = model<boolean>(false);
  /** La revision a decidir, o la marca que la contiene (`marca.revision`). */
  revision = input<RevisionDecisionEntrada | MarcaRevisionDocente | null>(null);
  estudianteNombre = input<string>('');

  decisionRegistrada = output<void>();
  closed = output<void>();

  /** Opcion elegida por el docente; `null` = ninguna todavia; el envio queda bloqueado hasta elegir (ver `decisionActiva`). */
  decision = signal<string | null>(null);
  motivo = signal<string>('');
  requiereConfirmacion = signal<boolean>(false);
  errorMensaje = signal<string | null>(null);
  enviando = signal<boolean>(false);

  /**
   * Solo las acciones que entrega el backend en `accionesPermitidas` (la base las toma del catalogo de transiciones). No hay
   * lista de respaldo: con la lista ausente o vacia el docente no puede actuar y no se ofrece ninguna accion.
   */
  opciones = computed(() => {
    const rev = this.revision();
    const permitidas: readonly string[] = rev?.accionesPermitidas ?? [];
    const resultado: Array<{ valor: string; etiqueta: string; descripcion: string }> = [];

    if (permitidas.includes('MANTENER')) {
      resultado.push({
        valor: 'MANTENER',
        etiqueta: 'Mantener matrícula activa',
        descripcion: 'El estudiante continúa con su matrícula regular en la asignatura.',
      });
    }
    if (permitidas.includes('PROPONER') || permitidas.includes('PROPONER_CANCELACION')) {
      resultado.push({
        valor: 'PROPONER',
        etiqueta: 'Proponer cancelación por inasistencia',
        descripcion: 'Remite el caso al coordinador del programa, quien decide la cancelación.',
      });
    }
    return resultado;
  });

  /** Sin acciones permitidas el modal solo informa y no deja enviar nada. */
  sinAcciones = computed(() => this.opciones().length === 0);
  mensajeSinAcciones = computed(() => mensajeUi('UI_TEACHER_REVISION_DECISION_MODAL_001'));

  /** La opcion elegida por el docente si el backend aun la permite; `null` si no eligio ninguna (H-20: nunca se preselecciona). */
  decisionActiva = computed<string | null>(() => {
    const elegida = this.decision();
    return this.opciones().some((opcion) => opcion.valor === elegida) ? elegida : null;
  });

  isSubmitDisabled = computed(() => {
    return this.enviando() || this.sinAcciones() || this.decisionActiva() === null || this.motivo().trim().length === 0;
  });

  onMotivoInput(event: Event): void {
    const val = (event.target as HTMLTextAreaElement).value;
    this.motivo.set(val);
  }

  onSubmit(event?: Event): void {
    if (event) {
      event.preventDefault();
    }
    if (this.isSubmitDisabled()) {
      return;
    }
    const decision = this.decisionActiva();
    if (decision === 'PROPONER' || decision === 'PROPONER_CANCELACION') {
      this.requiereConfirmacion.set(true);
      return;
    }
    this.enviar();
  }

  confirmarEnvio(): void {
    this.enviar();
  }

  private enviar(): void {
    const revId = this.revision()?.id || this.revision()?.revision?.id || '';
    const decision = this.decisionActiva();
    if (!revId || !decision) {
      return;
    }

    this.enviando.set(true);
    this.errorMensaje.set(null);

    if (!this.service) {
      this.enviando.set(false);
      this.decisionRegistrada.emit();
      this.cerrar();
      return;
    }

    this.service
      .decidir(revId, {
        decision,
        motivo: this.motivo().trim(),
      })
      .subscribe({
        next: (res) => {
          this.enviando.set(false);
          // El PATCH responde ApiDataResponse con el aviso dentro de `datos` (p. ej. RCN_015: se envió a la decanatura).
          const aviso = getApiSuccessMessage(res?.datos, getApiSuccessMessage(res, ''));
          if (aviso && this.toast) {
            this.toast.success(aviso);
          }
          this.decisionRegistrada.emit();
          this.cerrar();
        },
        error: (err: unknown) => {
          this.enviando.set(false);
          const cuerpo = (err as { error?: { message?: string; mensajeUsuario?: string } } | null)?.error;
          const errorMsg = cuerpo?.message || cuerpo?.mensajeUsuario || getApiErrorMessage(err);
          this.errorMensaje.set(errorMsg);
        },
      });
  }

  cerrar(): void {
    this.isOpen.set(false);
    this.requiereConfirmacion.set(false);
    this.errorMensaje.set(null);
    this.motivo.set('');
    this.decision.set(null);
    this.closed.emit();
  }
}
