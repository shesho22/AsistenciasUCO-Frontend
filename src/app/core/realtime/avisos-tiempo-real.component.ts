import { ChangeDetectionStrategy, Component, OnDestroy, inject } from '@angular/core';
import { RouterLink } from '@angular/router';
import { CodigoMensajeUi, mensajeUi } from '../messages/mensajes-ui';
import { AvisosTiempoRealService } from './avisos-tiempo-real.service';

/** DEUDA-001 P4b, TD-083: toast global de eventos SSE con enlace a la pantalla del evento. */
@Component({
  selector: 'app-avisos-tiempo-real',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink],
  template: `
    <div
      data-testid="avisos-tiempo-real"
      role="status"
      aria-live="polite"
      class="fixed top-20 right-4 z-50 flex w-80 max-w-[calc(100vw-2rem)] flex-col gap-2"
    >
      @for (aviso of servicio.avisos(); track aviso.id) {
        <div
          data-testid="aviso-tiempo-real"
          class="flex items-start gap-3 rounded-2xl border border-warm-700 bg-warm-900 p-3 text-warm-100 shadow-lg"
        >
          <div class="flex-1 text-xs font-semibold leading-tight">
            <p>{{ texto(aviso.codigoTexto) }}</p>
            <a
              data-testid="aviso-enlace"
              [routerLink]="aviso.ruta"
              (click)="servicio.cerrar(aviso.id)"
              class="mt-1 inline-block font-bold text-primary-300 underline hover:text-white"
            >{{ enlace() }}</a>
          </div>
          <button
            type="button"
            data-testid="aviso-cerrar"
            [attr.aria-label]="cerrarEtiqueta()"
            (click)="servicio.cerrar(aviso.id)"
            class="shrink-0 rounded-lg p-1 text-warm-400 transition-colors hover:text-white focus:outline-none"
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
}
