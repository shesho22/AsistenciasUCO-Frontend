import {
  AfterViewInit,
  ChangeDetectionStrategy,
  Component,
  ElementRef,
  InjectionToken,
  OnDestroy,
  inject,
  signal,
  viewChild,
} from '@angular/core';
import { mount, MessageAdminErrorDetail, MessageAdminHandle, MessageAdminOptions } from 'minifront-mensajes';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { AuthService } from '../../../core/services/auth.service';
import { ComponentesExternosService } from '../../../core/services/componentes-externos.service';
import { hasAnyRole } from '../../../core/models/user.model';
import { environment } from '../../../../environments/environment';
import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { readDesignToken } from '../../../shared/utils/design-tokens';

export type MessageAdminMount = (element: Element, options?: MessageAdminOptions) => MessageAdminHandle;

/** Punto de montaje del micro frontend de MessageUcoLab; se inyecta para poder sustituirlo en las pruebas. */
export const MESSAGE_ADMIN_MOUNT = new InjectionToken<MessageAdminMount>('MESSAGE_ADMIN_MOUNT', {
  providedIn: 'root',
  factory: () => mount,
});

type ViewState = 'loading' | 'ready' | 'error' | 'unauthorized' | 'forbidden';

const ROUTE = '/app/admin/mensajes';

/** Respuestas del proxy cuando MessageUcoLab no responde; el estado 0 es red caída o tiempo agotado. */
const ESTADOS_COMPONENTE_CAIDO: ReadonlySet<number> = new Set([0, 502, 503, 504]);

@Component({
  selector: 'app-message-administration',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [EmptyStateComponent],
  template: `
    <section class="superficie p-4">
      <div class="mb-5">
        <p class="text-xs font-bold uppercase tracking-wider text-primary-700">MessageUcoLab</p>
        <h2 class="mt-1 text-2xl font-bold text-warm-900">Administración de mensajes</h2>
        <p class="mt-2 text-sm text-warm-600">
          Catálogo de mensajes institucionales de <strong>AsistenciasUCO</strong>: consulta, edición, traducción e
          importación por Excel.
        </p>
      </div>

      @if (state() === 'loading') {
        <p class="rounded-xl bg-warm-50 p-4 text-sm text-warm-700" role="status">Cargando la administración de mensajes…</p>
      }

      @if (state() === 'error') {
        <app-empty-state
          variant="error"
          title="Administración de mensajes no disponible"
          causa="El componente de mensajes no respondió."
          [description]="message()"
          accionTexto="Reintentar"
          (accion)="load()"
        />
      }

      @if (state() === 'unauthorized' || state() === 'forbidden') {
        <div class="rounded-xl border border-danger-200 bg-danger-50 p-4 text-sm text-danger-800" role="alert">
          <p>{{ message() }}</p>
          <div class="mt-3 flex gap-2">
            @if (state() === 'unauthorized') {
              <button type="button" class="rounded-lg bg-primary-700 px-3 py-2 font-semibold text-white" (click)="signIn()">
                Iniciar sesión institucional
              </button>
              <button type="button" class="rounded-lg border border-danger-300 px-3 py-2 font-semibold" (click)="load()">
                Reintentar
              </button>
            }
          </div>
        </div>
      }

      <div #mountPoint class="mt-4" [hidden]="state() !== 'ready'"></div>
    </section>
  `,
})
export class MessageAdministrationComponent implements AfterViewInit, OnDestroy {
  private readonly mountPoint = viewChild.required<ElementRef<HTMLElement>>('mountPoint');
  private readonly authService = inject(AuthService);
  private readonly externos = inject(ComponentesExternosService);
  private readonly mountAdmin = inject(MESSAGE_ADMIN_MOUNT);
  private handle?: MessageAdminHandle;

  readonly state = signal<ViewState>('loading');
  readonly message = signal('');

  ngAfterViewInit(): void {
    this.load();
  }

  ngOnDestroy(): void {
    this.unmountAdmin();
  }

  load(): void {
    this.unmountAdmin();
    this.state.set('loading');
    this.message.set('');

    if (!this.authService.isBaselineMode()) {
      this.fail('forbidden', 'Esta pantalla requiere SECURITY_PROVIDER=baseline: MessageUcoLab usa la sesión del componente de seguridad.');
      return;
    }

    const user = this.authService.currentUser();
    if (!user || !hasAnyRole(user, ['ADMINISTRADOR'])) {
      this.fail('forbidden', 'La ruta está reservada a ADMINISTRADOR. La interfaz no concede permisos por sí sola.');
      return;
    }

    try {
      this.handle = this.mountAdmin(this.mountPoint().nativeElement, {
        apiBaseUrl: environment.messages.apiBaseUrl,
        applicationName: environment.messages.applicationName,
        environmentName: environment.messages.environmentName,
        loginUrl: `${window.location.origin}/login`,
        lockContext: true,
        allowApplicationCreation: false,
        theme: { accent: readDesignToken('--color-primary-700'), radius: '12px' },
        onEvent: (name, detail) => this.onWidgetEvent(name, detail),
        onUnauthorized: () => this.fail('unauthorized', 'La sesión institucional no está activa o venció. Inicia sesión para continuar.'),
      });
      this.state.set('ready');
      this.externos.marcarDisponible('mensajes');
    } catch {
      this.fail('error', mensajeUi('UI_MESSAGE_ADMINISTRATION_001'));
    }
  }

  signIn(): void {
    this.authService.startBaselineLogin(ROUTE);
  }

  /**
   * Si el proxy de MessageUcoLab responde 502/503/504 (o no hay red) el widget pinta el texto crudo del gateway: se
   * reemplaza por el estado de error institucional. Se decide solo por el código HTTP, sin leer el texto del error.
   */
  private onWidgetEvent(name: string, detail?: unknown): void {
    if (name !== 'error') return;
    const status = (detail as Partial<MessageAdminErrorDetail> | undefined)?.status;
    if (status === undefined || !ESTADOS_COMPONENTE_CAIDO.has(status)) return;
    this.unmountAdmin();
    this.fail('error', mensajeUi('UI_MESSAGE_ADMINISTRATION_001'));
  }

  private unmountAdmin(): void {
    this.handle?.unmount();
    this.handle = undefined;
  }

  private fail(state: Exclude<ViewState, 'loading' | 'ready'>, message: string): void {
    // El fallo se informa a la pantalla (empty-state con reintento); la entrada del menu no se retira (DEC-065).
    if (state === 'error') this.externos.marcarNoDisponible('mensajes');
    this.state.set(state);
    this.message.set(message);
  }
}
