import { Component, ChangeDetectionStrategy, DestroyRef, computed, input, output, inject, effect, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';

import { ModalComponent } from '../../../../../shared/components/modal/modal.component';
import { ButtonComponent } from '../../../../../shared/components/button/button.component';
import { TablaDatosComponent, TAMANO_PAGINA_TABLA } from '../../../../../shared/components/tabla-datos/tabla-datos.component';
import { ClassSession } from '../../../../../core/models/attendance.model';
import { PaginaApi, RegistroSesion } from '../../../../../core/models/toma-asistencia.model';
import { SessionTimeZoneService } from '../../../../../core/services/session-timezone.service';
import { TomaAsistenciaService } from '../../../../../core/services/toma-asistencia.service';
import { getApiErrorMessage } from '../../../../../core/api/errors/api-error.util';

/** Espera tras la última tecla antes de pedir la búsqueda al servidor. */
export const ESPERA_BUSQUEDA_DETALLE_MS = 300;

type EstadoRegistro = RegistroSesion['estado'];

@Component({
    selector: 'app-teacher-sesion-detalle-modal',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ModalComponent, ButtonComponent, TablaDatosComponent],
    template: `
    <app-modal
      [isOpen]="isOpen()"
      title="Detalles y Registro de Sesión Lectiva"
      (closed)="closed.emit()"
    >
      @if (sesion()) {
        <div class="space-y-4">
          <!-- Header de Sesión -->
          <div class="p-4 rounded-xl bg-warm-50 border border-warm-200 space-y-2">
            <div class="flex items-center justify-between">
              <span class="text-xs font-mono font-bold px-2 py-0.5 rounded bg-warm-200 text-warm-800">
                Sesión #{{ sesion()?.sessionNumber }}
              </span>
            </div>
            <h4 class="font-bold text-base text-warm-900">{{ sesion()?.title }}</h4>
            <div class="grid grid-cols-2 gap-2 pt-2 border-t border-warm-200/60 text-xs text-warm-700">
              @if (sesion()?.estadoTemporal === 'INDETERMINADA') {
                <div class="col-span-2 text-warning-800"><strong>Horario:</strong> no confirmado</div>
              } @else {
                <div><strong>Fecha:</strong> {{ timeZone.displaySessionDate(sesion()!) }}{{ timeZone.displaySessionEndDate(sesion()!) !== timeZone.displaySessionDate(sesion()!) ? ' – ' + timeZone.displaySessionEndDate(sesion()!) : '' }}</div>
                <div><strong>Horario:</strong> {{ timeZone.displaySessionStartTime(sesion()!) }} - {{ timeZone.displaySessionEndTime(sesion()!) }}</div>
              }
            </div>
          </div>

          <!-- Listado de Asistencia en esta Sesión -->
          <div>
            <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-2 mb-2">
              <h5 class="text-xs font-bold uppercase tracking-wider text-warm-700" data-testid="sesion-detalle-total">
                Registro de Asistencias ({{ totalEstudiantes() }} estudiantes)
              </h5>
              <input
                type="search"
                data-testid="sesion-detalle-buscar"
                aria-label="Buscar estudiante por nombre o documento"
                placeholder="Buscar por nombre o documento…"
                [value]="busqueda()"
                (input)="cambiarBusqueda(valorDe($event))"
                class="w-full sm:w-60 bg-warm-50 text-warm-900 border border-warm-300 rounded-xl px-3 py-1.5 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500"
              />
            </div>

            @if (error()) {
              <p class="rounded-xl bg-danger-100 text-danger-900 px-4 py-2 text-xs font-medium mb-2" role="alert" data-testid="sesion-detalle-error">
                {{ error() }}
              </p>
            }

            <app-tabla-datos
              etiqueta="Registro de asistencias de la sesión"
              [columnas]="3"
              anchoMinimo="24rem"
              alturaMaxima="20rem"
              [vacio]="registros().length === 0"
              [mensajeVacio]="busquedaAplicada() ? 'Ningún estudiante coincide con la búsqueda.' : 'Sin registros individuales para esta sesión.'"
              [paginada]="true"
              [totalItems]="totalFiltrados()"
              [pagina]="pagina()"
              [tamanoPagina]="tamanoPagina()"
              (paginaChange)="pagina.set($event)"
              (tamanoPaginaChange)="cambiarTamano($event)"
            >
              <thead>
                <tr>
                  <th scope="col">Estudiante</th>
                  <th scope="col">Código</th>
                  <th scope="col">Estado</th>
                </tr>
              </thead>
              <tbody>
                @for (rec of registros(); track rec.estudianteId) {
                  <tr data-testid="sesion-detalle-registro">
                    <td class="font-bold text-warm-900 text-xs">{{ rec.nombreCompleto }}</td>
                    <td class="text-xs text-warm-500 font-mono whitespace-nowrap">{{ rec.documento }}</td>
                    <td class="whitespace-nowrap">
                      <span class="px-2 py-0.5 font-bold rounded-full text-[10px]" [class]="statusBadgeClasses(rec.estado)">
                        {{ statusLabel(rec.estado) }}
                      </span>
                    </td>
                  </tr>
                }
              </tbody>
            </app-tabla-datos>
          </div>
        </div>
      }

      <div modal-footer class="flex items-center justify-end w-full pt-2">
        <app-button variant="secondary" size="sm" (clicked)="closed.emit()">
          Cerrar Detalle
        </app-button>
      </div>
    </app-modal>
  `
})
export class TeacherSesionDetalleModalComponent {
  readonly timeZone = inject(SessionTimeZoneService);
  private readonly tomas = inject(TomaAsistenciaService);
  private readonly destroyRef = inject(DestroyRef);
  isOpen = input.required<boolean>();
  sesion = input<ClassSession | null>(null);
  closed = output<void>();

  /** PAG-SERVIDOR lote 6: la página, la búsqueda y el total salen de `GET /sesiones/{id}/registros/paginados`. */
  readonly registros = signal<RegistroSesion[]>([]);
  readonly totalFiltrados = signal(0);
  /** Estudiantes de la sesión sin búsqueda: el título no cambia al buscar. */
  readonly totalEstudiantes = signal(0);
  readonly pagina = signal(1);
  readonly tamanoPagina = signal(TAMANO_PAGINA_TABLA);
  readonly busqueda = signal('');
  readonly busquedaAplicada = signal('');
  readonly error = signal<string | null>(null);
  private readonly busquedas = new Subject<string>();

  constructor() {
    // Otra sesión: se limpia la búsqueda y se vuelve a la primera página.
    const sesionId = computed(() => this.sesion()?.id ?? null);
    effect(() => {
      sesionId();
      untracked(() => {
        this.busqueda.set('');
        this.busquedaAplicada.set('');
        this.pagina.set(1);
        this.registros.set([]);
        this.totalFiltrados.set(0);
        this.totalEstudiantes.set(0);
      });
    });

    effect((onCleanup) => {
      const sesion = this.sesion();
      const abierto = this.isOpen();
      const busqueda = this.busquedaAplicada();
      const pagina = this.pagina();
      const tamano = this.tamanoPagina();
      if (!abierto || !sesion) return;
      const sub = this.tomas.consultarRegistrosSesion(sesion.id, busqueda, pagina, tamano).subscribe({
        next: (respuesta) => this.aplicar(respuesta, busqueda, pagina),
        error: (err: unknown) => this.error.set(getApiErrorMessage(err) || 'No fue posible consultar los registros de la sesión.'),
      });
      onCleanup(() => sub.unsubscribe());
    });

    this.busquedas
      .pipe(debounceTime(ESPERA_BUSQUEDA_DETALLE_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe((texto) => {
        this.busquedaAplicada.set(texto.trim());
        this.pagina.set(1);
      });
  }

  private aplicar(respuesta: PaginaApi<RegistroSesion>, busqueda: string, pagina: number): void {
    this.error.set(null);
    // Si la página quedó vacía (otra búsqueda o el padrón la acortó), se va a la última que exista.
    if (respuesta.elementos.length === 0 && pagina > 1 && respuesta.totalPaginas > 0) {
      this.pagina.set(respuesta.totalPaginas);
      return;
    }
    this.registros.set(respuesta.elementos);
    this.totalFiltrados.set(respuesta.totalElementos);
    if (busqueda === '') this.totalEstudiantes.set(respuesta.totalElementos);
  }

  valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  cambiarBusqueda(texto: string): void {
    this.busqueda.set(texto);
    this.busquedas.next(texto);
  }

  cambiarTamano(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  statusLabel(status: EstadoRegistro): string {
    switch (status) {
      case 'AN':
        return 'Presente';
      case 'SJC':
        return 'Falta SJC';
      case 'EX':
        return 'Excusa';
      default:
        return 'Sin registrar';
    }
  }

  statusBadgeClasses(status: EstadoRegistro): string {
    switch (status) {
      case 'AN':
        return 'bg-success-100 text-success-800';
      case 'SJC':
        return 'bg-danger-100 text-danger-800';
      case 'EX':
        return 'bg-warning-100 text-warning-800';
      default:
        return 'bg-warm-100 text-warm-700';
    }
  }
}
