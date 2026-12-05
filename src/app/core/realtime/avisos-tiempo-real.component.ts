import { ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodigoMensajeUi, mensajeUi } from '../messages/mensajes-ui';
import { AvisosTiempoRealService } from './avisos-tiempo-real.service';

const SELECTOR_TARJETA = '[data-testid="aviso-tiempo-real"]';
const SELECTOR_CERRAR = '[data-testid="aviso-cerrar"]';

/**
 * DEUDA-001 P4b, TD-083: toast global de eventos SSE con enlace a la pantalla del evento.
 *
 * Estructura accesible: la región viva (`role="status"`, no atómica, solo visible para lectores de pantalla) repite únicamente el
 * texto de cada aviso; los controles viven en la pila visual, fuera de la región, para que no se relean. La pila va abajo a la
 * derecha (el toast ocupa arriba a la derecha) y con z-[65], por encima de los modales (z-50 y z-[60]).
 */
@Component({
  selector: 'app-avisos-tiempo-real',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div data-testid="avisos-tiempo-real" role="status" aria-live="polite" aria-atomic="false" class="sr-only">
      @for (aviso of servicio.avisos(); track aviso.id) {
        <p>{{ texto(aviso.codigoTexto) }}</p>
      }
    </div>
    <div
      data-testid="avisos-pila"
      class="pointer-events-none fixed bottom-4 right-4 z-[65] flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      @for (aviso of servicio.avisos(); track aviso.id) {
        <div
          data-testid="aviso-tiempo-real"
          class="pointer-events-auto flex items-start gap-3 rounded-2xl border border-warm-700 bg-warm-900 p-3 text-warm-100 shadow-lg"
          (mouseenter)="servicio.pausar(aviso.id)"
          (mouseleave)="servicio.reanudar(aviso.id)"
          (focusin)="servicio.pausar(aviso.id)"
          (focusout)="servicio.reanudar(aviso.id)"
        >
          <div class="flex-1 text-xs font-semibold leading-tight">
            <p>{{ texto(aviso.codigoTexto) }}</p>
            <a
              data-testid="aviso-enlace"
              [routerLink]="aviso.ruta"
              (click)="cerrar(aviso.id, $event)"
              class="mt-1 inline-block rounded font-bold text-primary-300 underline hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
            >{{ enlace() }}</a>
          </div>
          <button
            type="button"
            data-testid="aviso-cerrar"
            [attr.aria-label]="cerrarEtiqueta()"
            (click)="cerrar(aviso.id, $event)"
            class="shrink-0 rounded-lg p-1 text-warm-400 transition-colors hover:text-white focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary-300"
          >
            <svg class="h-4 w-4" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M6 18L18 6M6 6l12 12" />
            </svg>
          </button>
        </div>
      }
    </div>
  `,
})
export class AvisosTiempoRealComponent implements OnDestroy {
  protected readonly servicio = inject(AvisosTiempoRealService);

  constructor() {
    this.servicio.iniciar();
  }

  ngOnDestroy(): void {
    this.servicio.detener();
  }

  protected texto(codigo: CodigoMensajeUi): string {
    return mensajeUi(codigo);
  }

  protected enlace(): string {
    return mensajeUi('UI_AVISO_TIEMPO_REAL_006');
  }

  protected cerrarEtiqueta(): string {
    return mensajeUi('UI_AVISO_TIEMPO_REAL_007');
  }

  /** Cierra el aviso; si el foco está dentro, lo lleva al botón del aviso vecino o, si no hay, al contenido principal. */
  protected cerrar(id: string, evento: Event): void {
    const tarjeta = (evento.currentTarget as HTMLElement).closest<HTMLElement>(SELECTOR_TARJETA);
    if (tarjeta?.contains(document.activeElement)) {
      const vecino = (tarjeta.nextElementSibling ?? tarjeta.previousElementSibling)?.querySelector<HTMLElement>(SELECTOR_CERRAR);
      (vecino ?? document.getElementById('contenido-principal'))?.focus();
    }
    this.servicio.cerrar(id);
  }
}
