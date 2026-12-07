import { ChangeDetectionStrategy, Component, DestroyRef, computed, effect, inject, input, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject, debounceTime } from 'rxjs';
import { TomaAsistenciaService } from '../../../../core/services/toma-asistencia.service';
import { SessionTimeZoneService } from '../../../../core/services/session-timezone.service';
import {
  PaginaApi,
  ResumenTomasEstudiante,
  ResumenTomasEstudiantePaginado,
  TomaAsistencia,
} from '../../../../core/models/toma-asistencia.model';
import { detalleExcusaSesion, etiquetaEstadoSesion } from '../../../../core/utils/estado-sesion-estudiante.util';
import { getApiErrorMessage } from '../../../../core/api/errors/api-error.util';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { TAMANO_PAGINA_TABLA, TAMANOS_PAGINA_TABLA } from '../../../../shared/components/tabla-datos/tabla-datos.component';
import { ClaveEstadoToma, ETIQUETA_ESTADO_TOMA, claveEstadoToma } from './toma-estado';

interface FilaResumen {
  estudianteId: string;
  nombre: string;
  celdas: { tomaId: string; estado: ClaveEstadoToma }[];
  /** Minutos y estado de la sesión, calculados por el backend. */
  resumen: ResumenTomasEstudiante;
}

/** Espera tras la última tecla antes de pedir la búsqueda al servidor. */
export const ESPERA_BUSQUEDA_RESUMEN_MS = 300;

const CLAVES: readonly ClaveEstadoToma[] = ['AN', 'SJC', 'EX', 'SIN'];

/**
 * Resumen de la sesión: matriz estudiante × toma con el estado de cada uno (Presente, Falta, Excusa, Sin registro)
 * y la asistencia de la sesión. Refleja lo guardado en el backend. PAG-SERVIDOR lote 6: la página, la búsqueda y el estado
 * de cada estudiante en cada toma salen de `GET /sesiones/{id}/tomas/resumen/paginado`. El cliente no calcula horas ni minutos.
 */
@Component({
  selector: 'app-resumen-sesion-tomas',
  standalone: true,
  imports: [PaginationComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-4" aria-label="Resumen de la sesión por toma" data-testid="resumen-sesion">
      <div class="flex flex-col md:flex-row md:items-center justify-between gap-3">
        <div>
          <h3 class="font-serif font-bold text-lg text-warm-900">Resumen de la sesión</h3>
          <p class="text-xs text-warm-600">En qué tomas estuvo cada estudiante. Refleja lo ya guardado.</p>
        </div>
        <input
          type="search"
          data-testid="buscar-resumen"
          aria-label="Buscar estudiante en el resumen"
          placeholder="Buscar por nombre…"
          [value]="busqueda()"
          (input)="cambiarBusqueda(valorDe($event))"
          class="w-full md:w-72 bg-warm-50 text-warm-900 border border-warm-300 rounded-xl px-3 py-2 text-xs focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
      </div>

      <ul class="flex flex-wrap gap-x-4 gap-y-1 text-xs text-warm-700" data-testid="leyenda" aria-label="Leyenda">
        @for (clave of claves; track clave) {
          <li class="inline-flex items-center gap-1.5">
            <span [class]="clasesIcono(clave)" aria-hidden="true">{{ simbolo(clave) }}</span>
            {{ etiqueta(clave) }}
          </li>
        }
      </ul>

      @if (error()) {
        <p class="rounded-xl bg-danger-100 text-danger-900 px-4 py-2 text-sm font-medium" role="alert" data-testid="resumen-error">
          {{ error() }}
        </p>
      }

      @if (cargando() && filas().length === 0) {
        <div class="h-24 rounded-xl bg-warm-100 animate-pulse"></div>
      } @else {
        <div class="tabla-scroll rounded-2xl border border-warm-200 bg-white" data-testid="matriz-scroll">
          <table class="w-full text-left text-xs text-warm-700">
            <thead class="bg-warm-100/70 border-b border-warm-200 text-[11px] font-bold text-warm-600">
              <tr>
                <th scope="col" class="py-3 px-3 sticky left-0 bg-warm-100 z-10 min-w-[8rem]">Estudiante</th>
                @for (t of tomas(); track t.idToma) {
                  <th scope="col" class="py-3 px-3 text-center whitespace-nowrap" [attr.data-testid]="'columna-' + t.idToma">
                    Toma {{ t.numero }} · {{ horaDe(t) }}
                    <span class="block font-normal text-warm-600">{{ t.modo === 'QR' ? 'QR' : 'Manual' }}</span>
                  </th>
                }
                <th scope="col" class="py-3 px-3 text-center whitespace-nowrap">Asistencia</th>
              </tr>
            </thead>
            <tbody class="divide-y divide-warm-100">
              @for (f of filas(); track f.estudianteId) {
                <tr [attr.data-testid]="'fila-resumen-' + f.estudianteId">
                  <th scope="row" class="py-2.5 px-3 font-semibold text-warm-900 sticky left-0 bg-white z-10">{{ f.nombre }}</th>
                  @for (c of f.celdas; track c.tomaId) {
                    <td
                      class="py-2.5 px-3 text-center"
                      [attr.data-testid]="'celda-' + f.estudianteId + '-' + c.tomaId"
                      [attr.data-estado]="c.estado"
                    >
                      <span [class]="clasesIcono(c.estado)" aria-hidden="true">{{ simbolo(c.estado) }}</span>
                      <span class="sr-only">{{ etiqueta(c.estado) }}</span>
                    </td>
                  }
                  <td class="py-2.5 px-3 text-center font-semibold whitespace-nowrap" [attr.data-testid]="'asistencia-' + f.estudianteId">
                    {{ textoAsistencia(f.resumen) }}
                    @if (detalleExcusa(f.resumen)) {
                      <span class="block font-normal text-warm-600">{{ detalleExcusa(f.resumen) }}</span>
                    }
                  </td>
                </tr>
              }
            </tbody>
          </table>
        </div>
        @if (totalElementos() > 0) {
          <app-pagination
            [totalItems]="totalElementos()"
            [currentPage]="pagina()"
            [pageSize]="tamanoPagina()"
            [pageSizeOptions]="tamanosPagina"
            (pageChange)="pagina.set($event)"
            (pageSizeChange)="cambiarTamano($event)"
          />
        } @else if (!cargando() && !error()) {
          <p class="text-sm text-warm-500 text-center py-4" data-testid="resumen-vacio">
            {{ busquedaAplicada() ? 'Ningún estudiante coincide con la búsqueda.' : 'No hay estudiantes en la sesión.' }}
          </p>
        }
      }
    </section>
  `,
})
export class ResumenSesionTomasComponent {
  private readonly service = inject(TomaAsistenciaService);
  private readonly zona = inject(SessionTimeZoneService);
  private readonly destroyRef = inject(DestroyRef);

  readonly tomas = input.required<TomaAsistencia[]>();
  readonly sesionId = input.required<string>();

  protected readonly claves = CLAVES;
  protected readonly tamanosPagina = [...TAMANOS_PAGINA_TABLA];
  protected readonly busqueda = signal('');
  protected readonly busquedaAplicada = signal('');
  protected readonly pagina = signal(1);
  protected readonly tamanoPagina = signal(TAMANO_PAGINA_TABLA);
  protected readonly cargando = signal(false);
  protected readonly error = signal<string | null>(null);
  private readonly respuesta = signal<PaginaApi<ResumenTomasEstudiantePaginado> | null>(null);
  private readonly busquedas = new Subject<string>();

  protected readonly totalElementos = computed(() => this.respuesta()?.totalElementos ?? 0);

  protected readonly filas = computed<FilaResumen[]>(() => {
    const tomas = this.tomas();
    return (this.respuesta()?.elementos ?? []).map((r) => {
      const estados = new Map(r.tomas.map((t) => [t.tomaId, t.estado] as const));
      return {
        estudianteId: r.estudianteId,
        nombre: r.nombreCompleto,
        celdas: tomas.map((t) => ({ tomaId: t.idToma, estado: claveEstadoToma(estados.get(t.idToma) ?? null) })),
        resumen: r,
      };
    });
  });

  constructor() {
    // Cada vez que llegan las tomas recargadas (guardado, SSE) o cambia la página o la búsqueda, se pide la página.
    effect((onCleanup) => {
      const tomas = this.tomas();
      const sesionId = this.sesionId();
      const busqueda = this.busquedaAplicada();
      const pagina = this.pagina();
      const tamano = this.tamanoPagina();
      if (tomas.length === 0) {
        untracked(() => this.respuesta.set(null));
        return;
      }
      untracked(() => this.cargando.set(true));
      const sub = this.service.consultarResumenSesionPaginado(sesionId, busqueda, pagina, tamano).subscribe({
        next: (respuesta) => {
          this.error.set(null);
          this.cargando.set(false);
          // Si la página quedó vacía (la búsqueda o el padrón la acortó), se va a la última que exista.
          if (respuesta.elementos.length === 0 && pagina > 1 && respuesta.totalPaginas > 0) {
            this.pagina.set(respuesta.totalPaginas);
            return;
          }
          this.respuesta.set(respuesta);
        },
        error: (err: unknown) => {
          this.error.set(getApiErrorMessage(err));
          this.cargando.set(false);
        },
      });
      onCleanup(() => sub.unsubscribe());
    });

    this.busquedas
      .pipe(debounceTime(ESPERA_BUSQUEDA_RESUMEN_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe((texto) => {
        this.busquedaAplicada.set(texto.trim());
        this.pagina.set(1);
      });
  }

  protected cambiarBusqueda(texto: string): void {
    this.busqueda.set(texto);
    this.busquedas.next(texto);
  }

  protected cambiarTamano(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected horaDe(toma: TomaAsistencia): string {
    return this.zona.formatTemporal(toma.fechaPuntoControlUtc, 'time');
  }

  /** "Presente", "Ausente", "Justificada" o "Parcial: X de Y minutos", según lo que calculó el backend. */
  protected textoAsistencia(r: ResumenTomasEstudiante): string {
    const base = etiquetaEstadoSesion(r.estado, r);
    return r.estado === 'PRESENTE' ? `${base} · ${r.minutosAsistidos} de ${r.minutosSesion} min` : base;
  }

  protected detalleExcusa(r: ResumenTomasEstudiante): string {
    return detalleExcusaSesion(r);
  }

  protected etiqueta(clave: ClaveEstadoToma): string {
    return ETIQUETA_ESTADO_TOMA[clave];
  }

  protected simbolo(clave: ClaveEstadoToma): string {
    return { AN: '✓', SJC: '✕', EX: 'E', SIN: '–' }[clave];
  }

  protected clasesIcono(clave: ClaveEstadoToma): string {
    const base = 'inline-flex items-center justify-center w-6 h-6 rounded-full text-xs font-bold ';
    return (
      base +
      {
        AN: 'bg-attendance-present-soft text-attendance-present',
        SJC: 'bg-attendance-absent-soft text-attendance-absent',
        EX: 'bg-info-100 text-info-700',
        SIN: 'bg-warm-100 text-warm-600',
      }[clave]
    );
  }
}
