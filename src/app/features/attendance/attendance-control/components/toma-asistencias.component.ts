import {
  ChangeDetectionStrategy,
  Component,
  DestroyRef,
  computed,
  effect,
  inject,
  input,
  output,
  signal,
  untracked,
} from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Observable, Subject, Subscription, concat, debounceTime, finalize, last } from 'rxjs';
import { ConfirmDialogComponent } from '../../../../shared/components/confirm-dialog/confirm-dialog.component';
import { AvatarComponent } from '../../../../shared/components/avatar/avatar.component';
import { TomaAsistenciaService } from '../../../../core/services/toma-asistencia.service';
import { SessionTimeZoneService } from '../../../../core/services/session-timezone.service';
import { CambiosSinGuardarService } from '../../../../core/services/cambios-sin-guardar.service';
import { ApiDataResponse } from '../../../../core/api/models/api-data-response.model';
import {
  AccionMasivaToma,
  AsistenciaTomaFiltrada,
  ConteosToma,
  EstadoRegistroToma,
  FiltroEstadoToma,
  LoteToma,
  PaginaTomaFiltrada,
  RegistroTomaRequest,
  TomaAsistencia,
} from '../../../../core/models/toma-asistencia.model';
import { getApiErrorCode, getApiErrorMessage } from '../../../../core/api/errors/api-error.util';
import { isAttendanceWindowErrorCode } from '../../../../core/utils/session-attendance-window.util';
import { ActionMenuComponent, ActionMenuItem } from '../../../../shared/components/action-menu/action-menu.component';
import { FiltrosPlegablesComponent } from '../../../../shared/components/filtros-plegables/filtros-plegables.component';
import { PaginationComponent } from '../../../../shared/components/pagination/pagination.component';
import { TAMANO_PAGINA_TABLA, TAMANOS_PAGINA_TABLA } from '../../../../shared/components/tabla-datos/tabla-datos.component';
import { ETIQUETA_ESTADO_TOMA, EstadoFilaToma, claveEstadoToma } from './toma-estado';

/** Máximo de registros por lote de `POST /tomas/{id}/asistencias` (CONTRACT 3.2.5). */
export const MAXIMO_REGISTROS_LOTE_TOMA = 200;

export interface NotificacionToma {
  tipo: 'success' | 'info' | 'warning' | 'error';
  texto: string;
}

type AccionMasiva = AccionMasivaToma;
type FiltroEstado = FiltroEstadoToma;

/** Espera tras la última tecla antes de pedir la búsqueda al servidor. */
export const ESPERA_BUSQUEDA_TOMA_MS = 300;

const CONTEOS_VACIOS: ConteosToma = {
  totalEstudiantes: 0,
  totalPresentes: 0,
  totalAusentes: 0,
  totalExcusas: 0,
  totalSinRegistro: 0,
  totalMarcadosAlCerrar: 0,
};

/** Cambio marcado y no guardado, con el estado que tenía en el servidor al marcarlo. */
interface CambioLocal {
  estado: EstadoRegistroToma;
  anterior: EstadoFilaToma;
}

interface FilaToma {
  estudianteId: string;
  nombre: string;
  estado: EstadoFilaToma;
  /** El estado actual aún no se guardó. */
  pendiente: boolean;
  origen: string | null;
  hora: string | null;
  /** Motivo por el que el backend lo lista como pendiente de validar (sin presencia en una toma QR o cerrada). */
  porValidar: string | null;
}

interface ConfirmacionMasiva {
  accion: AccionMasiva;
  cantidad: number;
}

const FILTROS: readonly { clave: FiltroEstado; etiqueta: string }[] = [
  { clave: 'TODOS', etiqueta: 'Todos' },
  { clave: 'AN', etiqueta: 'Presentes' },
  { clave: 'SJC', etiqueta: 'Faltas' },
  { clave: 'EX', etiqueta: 'Excusas' },
  { clave: 'SIN', etiqueta: 'Sin registro' },
];

const FILTRO_POR_VALIDAR: { clave: FiltroEstado; etiqueta: string } = { clave: 'POR_VALIDAR', etiqueta: 'Por validar' };

const OPCIONES_ESTADO: readonly EstadoRegistroToma[] = ['AN', 'SJC', 'EX'];

/**
 * UX de la toma: una toma = un panel. Dentro va SU lista de estudiantes con estado, origen y hora; la barra de
 * acciones fija (marcar, contador y Guardar) queda siempre a la vista. Los pendientes de validar (sin presencia en
 * una toma QR o cerrada, según `GET /tomas/{id}/faltantes`) no forman una segunda lista: se señalan en la misma fila,
 * con un aviso y un filtro "Por validar", y se corrigen con los mismos botones. Los estados, el origen y la hora vienen del backend; lo marcado y no guardado es local.
 * PAG-SERVIDOR lote 6: la lista llega paginada y filtrada del servidor (`GET /tomas/{id}/asistencias/filtradas`), con los
 * conteos de toda la toma; "Marcar todos presentes" y "Marcar faltantes" se resuelven y guardan en el servidor
 * (`POST /tomas/{id}/asistencias/masivas`), después de guardar lo marcado a mano.
 */
@Component({
    selector: 'app-toma-asistencias',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [ConfirmDialogComponent, AvatarComponent, ActionMenuComponent, FiltrosPlegablesComponent, PaginationComponent],
    // La barra queda fija bajo la barra superior de escritorio (4 rem) y al tope en móvil, sin sumar CSS global.
    styles: ['.barra-fija { top: 0; } @media (min-width: 768px) { .barra-fija { top: 4rem; } }'],
    template: `
    <div class="space-y-4" [attr.data-testid]="'toma-' + toma().idToma">
      <!-- Cabecera de la toma -->
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3" data-testid="toma-cabecera">
        <div class="min-w-0 space-y-0.5">
          <p class="text-sm font-bold text-warm-900">
            Toma {{ toma().numero }}
            <span class="font-medium text-warm-600">· {{ toma().modo === 'QR' ? 'Código QR' : 'Manual' }}</span>
            <span
              class="ml-2 text-xs font-bold px-2 py-0.5 rounded-full"
              [class]="toma().estado === 'ABIERTA' ? 'bg-attendance-present-soft text-attendance-present' : 'bg-warm-100 text-warm-700'"
            >
              {{ toma().estado === 'ABIERTA' ? 'Abierta' : 'Cerrada' }}
            </span>
          </p>
          <p class="text-xs text-warm-600">
            <span data-testid="toma-punto-control">Punto de control: {{ horaPuntoControl() }}</span> ·
            {{ toma().minutosTramoAnterior }} min antes · {{ toma().minutosTramoSiguiente }} min después ·
            Presentes: {{ toma().totalPresentes }} · Faltas: {{ toma().totalAusentes }} ·
            Excusas: {{ toma().totalExcusas }}
          </p>
        </div>
      </div>

      @if (avisoEdicion(); as aviso) {
        <p
          class="text-xs font-medium rounded-xl px-3.5 py-2.5 border"
          [class]="toma().esEditable ? 'text-info-700 bg-info-100 border-info-100' : 'text-warning-900 bg-warning-50 border-warning-200'"
          role="status"
          data-testid="toma-aviso-edicion"
        >
          {{ aviso }}
        </p>
      }

      <!-- Barra de acciones fija: siempre visible, con Guardar a mano -->
      <div
        class="barra-fija sticky z-10 px-3 py-2.5 rounded-2xl bg-white/95 border border-warm-200 shadow-warm-sm flex flex-wrap items-center gap-2"
        data-testid="barra-acciones"
        role="toolbar"
        aria-label="Acciones de la toma"
      >
        <button
          type="button"
          data-testid="marcar-todos-presentes"
          (click)="solicitarMasiva('PRESENTES')"
          [disabled]="bloqueado()"
          class="min-h-[44px] px-3 rounded-xl bg-attendance-present-soft text-attendance-present text-xs font-bold hover:bg-primary-100 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          Marcar todos presentes
        </button>
        <div class="flex-1 min-w-[8rem] text-xs leading-tight">
          <p class="font-semibold text-warm-900" data-testid="contador-marcados">
            {{ marcados() }} de {{ conteos().totalEstudiantes }} marcados
          </p>
          <p
            data-testid="indicador-sin-guardar"
            [class]="pendientes() > 0 ? 'font-bold text-warning-800' : 'text-warm-600'"
            aria-live="polite"
          >
            @if (pendientes() > 0) {
              <span aria-hidden="true">● </span>{{ pendientes() }} sin guardar
            } @else {
              Todo guardado
            }
          </p>
        </div>
        <app-action-menu
          label="Más acciones de la toma"
          [items]="accionesMenu()"
          (selected)="alElegirAccion($event)"
        />
        <button
          type="button"
          data-testid="guardar-toma"
          (click)="guardar()"
          [disabled]="!puedeGuardar()"
          [attr.aria-busy]="guardando()"
          class="min-h-[44px] px-5 rounded-xl bg-primary-700 text-white text-sm font-semibold hover:bg-primary-800 disabled:opacity-50 disabled:cursor-not-allowed"
        >
          {{ guardando() ? 'Guardando…' : pendientes() > 0 ? 'Guardar (' + pendientes() + ')' : 'Guardar' }}
        </button>
      </div>

      <!-- ATA D4: con la sesión terminada ya no se corrige aquí (solo por reclamo); el aviso no pide hacerlo. -->
      @if (totalPorValidar() > 0 && toma().esEditable) {
        <div
          class="rounded-xl border border-warning-200 bg-warning-50 px-3.5 py-2.5 flex flex-col sm:flex-row sm:items-center justify-between gap-2"
          role="status"
          data-testid="aviso-por-validar"
        >
          <p class="text-xs font-medium text-warning-900">
            @if (toma().modo === 'QR') {
              {{ totalPorValidar() }} estudiante(s) por validar: no lograron registrarse con el QR o el PIN.
            } @else {
              {{ totalPorValidar() }} estudiante(s) por validar: quedaron sin registro al cerrar la toma.
            }
            Corrige su estado en la lista con Presente, Falta o Excusa y pulsa Guardar.
          </p>
          @if (filtro() !== 'POR_VALIDAR') {
            <button
              type="button"
              data-testid="ver-por-validar"
              (click)="cambiarFiltro('POR_VALIDAR')"
              class="min-h-[44px] px-3 rounded-xl border border-warning-300 bg-white text-warning-900 text-xs font-semibold hover:bg-warning-100 shrink-0"
            >
              Ver solo por validar
            </button>
          }
        </div>
      }

      <!-- Busqueda siempre visible; los filtros por estado se pliegan -->
      <app-filtros-plegables [activos]="filtro() === 'TODOS' ? 0 : 1">
        <input
          buscar
          type="search"
          data-testid="buscar-estudiante"
          aria-label="Buscar estudiante en la toma"
          placeholder="Buscar por nombre…"
          [value]="busqueda()"
          (input)="cambiarBusqueda(valorDe($event))"
          class="w-full md:w-72 bg-warm-50 text-warm-900 border border-warm-300 rounded-xl px-3 py-2 text-xs min-h-[44px] focus:outline-none focus:ring-2 focus:ring-primary-500"
        />
        <div class="flex items-center bg-warm-100/80 p-1 rounded-xl gap-1 overflow-x-auto max-w-full" role="group" aria-label="Filtrar por estado">
          @for (f of filtrosVisibles(); track f.clave) {
            <button
              type="button"
              [attr.data-testid]="'filtro-' + f.clave"
              [attr.aria-pressed]="filtro() === f.clave"
              (click)="cambiarFiltro(f.clave)"
              class="whitespace-nowrap shrink-0 min-h-[36px] px-3 rounded-lg text-xs transition-all"
              [class]="filtro() === f.clave ? 'font-bold bg-white text-warm-900 shadow-xs' : 'font-medium text-warm-600 hover:text-warm-900'"
            >
              {{ f.etiqueta }}{{ f.clave === 'POR_VALIDAR' ? ' (' + totalPorValidar() + ')' : '' }}
            </button>
          }
        </div>
      </app-filtros-plegables>

      @if (error()) {
        <p class="rounded-xl bg-danger-100 text-danger-900 px-4 py-2 text-sm font-medium" role="alert" data-testid="toma-error">
          {{ error() }}
        </p>
      }

      <!-- Lista de la toma -->
      @if (cargando() && filas().length === 0) {
        <div class="h-24 rounded-xl bg-warm-100 animate-pulse" data-testid="toma-cargando"></div>
      } @else if (filas().length === 0) {
        <p class="text-sm text-warm-500 text-center py-6" data-testid="toma-vacia">
          {{ conteos().totalEstudiantes === 0 ? 'No hay estudiantes matriculados en esta toma.' : 'Ningún estudiante coincide con el filtro.' }}
        </p>
      } @else {
        <ul class="grid gap-2" [attr.aria-busy]="cargando() ? 'true' : null">
          @for (f of filas(); track f.estudianteId) {
            <li
              class="rounded-xl border bg-white p-3 flex flex-col md:flex-row md:items-center justify-between gap-3"
              [class]="f.pendiente ? 'border-warning-300' : 'border-warm-200'"
              [attr.data-testid]="'fila-' + f.estudianteId"
            >
              <div class="flex items-center gap-3 min-w-0">
                <app-avatar [name]="f.nombre"></app-avatar>
                <div class="min-w-0">
                  <p class="text-sm font-semibold text-warm-900 truncate">{{ f.nombre }}</p>
                  <p class="text-xs text-warm-600 flex flex-wrap gap-x-2">
                    <span [class]="f.estado === null ? 'font-semibold text-warning-800' : ''">{{ etiqueta(f.estado) }}</span>
                    @if (f.origen) {
                      <span [attr.data-testid]="'origen-' + f.estudianteId">· {{ f.origen }}</span>
                    }
                    @if (f.hora) {
                      <span [attr.data-testid]="'hora-' + f.estudianteId">· {{ f.hora }}</span>
                    }
                  </p>
                  <p class="text-xs font-medium text-info-700" aria-live="polite" [attr.data-testid]="'ya-registrada-' + f.estudianteId">{{ yaRegistrada().has(f.estudianteId) ? 'Ya registrada, sin cambios por guardar' : '' }}</p>
                  @if (f.porValidar) {
                    <span
                      class="inline-block mt-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-warning-100 text-warning-900"
                      [attr.data-testid]="'por-validar-' + f.estudianteId"
                    >
                      {{ f.porValidar }}
                    </span>
                  }
                </div>
              </div>
              <div class="grid grid-cols-3 gap-1.5 md:w-72 shrink-0" role="group" [attr.aria-label]="'Estado de ' + f.nombre">
                @for (opcion of opciones; track opcion) {
                  <button
                    type="button"
                    [attr.data-testid]="'estado-' + f.estudianteId + '-' + opcion"
                    [attr.aria-pressed]="f.estado === opcion"
                    [disabled]="bloqueado()"
                    (click)="fijar(f.estudianteId, opcion)"
                    class="min-h-[44px] px-2 rounded-xl text-xs transition-all disabled:opacity-50 disabled:cursor-not-allowed"
                    [class]="clasesOpcion(f.estado, opcion)"
                  >
                    {{ etiquetaOpcion(opcion) }}
                  </button>
                }
              </div>
            </li>
          }
        </ul>
      }

      @if (totalFiltrados() > 0) {
        <app-pagination
          [totalItems]="totalFiltrados()"
          [currentPage]="pagina()"
          [pageSize]="tamanoPagina()"
          [pageSizeOptions]="tamanosPagina"
          (pageChange)="irAPagina($event)"
          (pageSizeChange)="cambiarTamano($event)"
        />
      }
    </div>

    <app-confirm-dialog
      [isOpen]="confirmacion() !== null"
      [title]="confirmacion()?.accion === 'PRESENTES' ? 'Marcar todos presentes' : 'Marcar faltantes'"
      [message]="mensajeConfirmacion()"
      [confirmLabel]="confirmacion()?.accion === 'PRESENTES' ? 'Marcar presentes' : 'Marcar faltas'"
      [destructive]="confirmacion()?.accion === 'FALTANTES'"
      (confirmed)="aplicarMasiva()"
      (cancelled)="confirmacion.set(null)"
    />
  `
})
export class TomaAsistenciasComponent {
  private readonly tomas = inject(TomaAsistenciaService);
  private readonly zona = inject(SessionTimeZoneService);
  private readonly destroyRef = inject(DestroyRef);
  private readonly cambiosSinGuardar = inject(CambiosSinGuardarService);
  private readonly claveCambios = `toma-${crypto.randomUUID()}`;

  readonly toma = input.required<TomaAsistencia>();
  readonly ventanaAbierta = input<boolean>(true);

  readonly proyectarQr = output<TomaAsistencia>();
  readonly cerrarToma = output<TomaAsistencia>();
  /** Cambió algo en el backend desde esta toma: el contenedor refresca las tomas de la sesión. */
  readonly actualizado = output<void>();
  readonly notificacion = output<NotificacionToma>();
  /** Cantidad de estudiantes marcados y aún sin guardar. */
  readonly sinGuardar = output<number>();

  protected readonly opciones = OPCIONES_ESTADO;
  protected readonly tamanosPagina = [...TAMANOS_PAGINA_TABLA];

  /** PAG-SERVIDOR lote 6: página filtrada que entrega el servidor, con los conteos de toda la toma. */
  private readonly respuesta = signal<PaginaTomaFiltrada | null>(null);
  /** Cambios marcados y no guardados, por estudiante; sobreviven al cambio de página, filtro o búsqueda. */
  private readonly locales = signal<ReadonlyMap<string, CambioLocal>>(new Map());
  /** ATA D8: estudiantes cuyo estado ya guardado se volvió a pulsar sin cambio. */
  protected readonly yaRegistrada = signal<ReadonlySet<string>>(new Set());
  protected readonly cargando = signal(false);
  protected readonly guardando = signal(false);
  protected readonly error = signal<string | null>(null);
  /** Texto escrito en el buscador; el servidor recibe `busquedaAplicada` tras la espera. */
  protected readonly busqueda = signal('');
  private readonly busquedaAplicada = signal('');
  protected readonly filtro = signal<FiltroEstado>('TODOS');
  protected readonly pagina = signal(1);
  protected readonly tamanoPagina = signal(TAMANO_PAGINA_TABLA);
  protected readonly confirmacion = signal<ConfirmacionMasiva | null>(null);

  private readonly busquedas = new Subject<string>();
  private consulta: Subscription | null = null;

  protected readonly conteos = computed(() => this.respuesta()?.conteos ?? CONTEOS_VACIOS);
  protected readonly totalFiltrados = computed(() => this.respuesta()?.totalElementos ?? 0);

  /** El backend decide si la toma admite cambios (`esEditable`); el cliente no lo recalcula. */
  protected readonly bloqueado = computed(() => !this.toma().esEditable || this.guardando());

  protected readonly horaPuntoControl = computed(() => this.zona.formatTemporal(this.toma().fechaPuntoControlUtc, 'time'));

  /** Explica hasta cuándo se puede corregir la toma, o por qué ya no. Una toma abierta no necesita aviso. */
  protected readonly avisoEdicion = computed<string | null>(() => {
    const toma = this.toma();
    if (!toma.esEditable) return 'La sesión terminó: las tomas quedaron cerradas. Las correcciones se hacen por justificación.';
    if (toma.estado !== 'CERRADA') return null;
    // ATA D4: `editableHastaUtc` es el fin de la ventana de la sesión (todas sus tomas se corrigen hasta entonces).
    const hasta = toma.editableHastaUtc ? this.zona.formatTemporal(toma.editableHastaUtc, 'time') : null;
    return hasta
      ? `Puedes corregir las tomas de esta sesión hasta las ${hasta}.`
      : 'Puedes corregir las tomas de esta sesión mientras la sesión siga abierta.';
  });

  /** Acciones secundarias de la toma (la barra fija conserva solo marcar todos presentes y Guardar). */
  protected readonly accionesMenu = computed<ActionMenuItem[]>(() => {
    const items: ActionMenuItem[] = [
      { id: 'faltantes', label: 'Marcar faltantes', testid: 'marcar-faltantes', disabled: this.bloqueado() },
    ];
    const toma = this.toma();
    if (toma.modo === 'QR' && toma.estado === 'ABIERTA') {
      items.push({ id: 'proyectar', label: 'Proyectar QR / PIN', testid: 'proyectar-qr', disabled: !this.ventanaAbierta() });
    }
    if (toma.estado === 'ABIERTA') {
      items.push({ id: 'cerrar', label: 'Cerrar toma', testid: 'cerrar-toma', danger: true });
    }
    return items;
  });

  protected alElegirAccion(id: string): void {
    if (id === 'faltantes') this.solicitarMasiva('FALTANTES');
    else if (id === 'proyectar') this.proyectarQr.emit(this.toma());
    else if (id === 'cerrar') this.cerrarToma.emit(this.toma());
  }
  protected readonly pendientes = computed(() => this.locales().size);
  protected readonly puedeGuardar = computed(() => this.pendientes() > 0 && !this.bloqueado());
  protected readonly mostrarPendientes = computed(() => this.toma().modo === 'QR' || this.toma().estado === 'CERRADA');
  protected readonly filtrosVisibles = computed(() => (this.mostrarPendientes() ? [...FILTROS, FILTRO_POR_VALIDAR] : FILTROS));

  protected readonly filas = computed<FilaToma[]>(() => {
    const locales = this.locales();
    const mostrarPendientes = this.mostrarPendientes();
    return (this.respuesta()?.elementos ?? []).map((r) => {
      const local = locales.get(r.estudianteId);
      const pendiente = local !== undefined;
      return {
        estudianteId: r.estudianteId,
        nombre: r.nombreCompleto,
        estado: pendiente ? local.estado : r.estado,
        pendiente,
        origen: pendiente ? 'Manual (sin guardar)' : this.origenDe(r),
        hora: !pendiente && r.estado !== null && r.fechaRegistroUtc ? this.zona.formatTemporal(r.fechaRegistroUtc, 'time') : null,
        porValidar:
          mostrarPendientes && r.esFaltante
            ? this.motivoPorValidar(r.estado !== null, r.fueMarcadoAlCerrar)
            : null,
      };
    });
  });

  /** Pendientes de validar de TODA la toma, según los conteos del servidor (misma regla que las etiquetas). */
  protected readonly totalPorValidar = computed(() => {
    if (!this.mostrarPendientes()) return 0;
    const c = this.conteos();
    return this.toma().esEditable ? c.totalSinRegistro + c.totalAusentes : c.totalSinRegistro + c.totalMarcadosAlCerrar;
  });

  /** Marcados en toda la toma: los que ya tienen registro en el servidor más los nuevos aún sin guardar. */
  protected readonly marcados = computed(() => {
    const c = this.conteos();
    let nuevos = 0;
    for (const cambio of this.locales().values()) {
      if (cambio.anterior === null) nuevos++;
    }
    return c.totalEstudiantes - c.totalSinRegistro + nuevos;
  });

  protected readonly mensajeConfirmacion = computed(() => {
    const c = this.confirmacion();
    if (!c) return '';
    return c.accion === 'PRESENTES'
      ? `Se marcarán como presentes ${c.cantidad} estudiante(s); esto reemplaza las faltas ya marcadas. Las excusas se respetan. El cambio se guarda de inmediato.`
      : `Se marcarán como falta ${c.cantidad} estudiante(s) que aún no tienen registro. El cambio se guarda de inmediato.`;
  });

  constructor() {
    // Cada vez que el contenedor entrega esta toma recargada (evento SSE, reconexión o guardado), o cambia
    // el filtro, la búsqueda aplicada o la página, se vuelve a pedir la página al servidor.
    effect(() => {
      this.toma();
      this.filtro();
      this.busquedaAplicada();
      this.pagina();
      this.tamanoPagina();
      untracked(() => this.cargar());
    });

    effect(() => {
      const cantidad = this.pendientes();
      untracked(() => {
        this.sinGuardar.emit(cantidad);
        // E2E F-03: mientras haya marcas sin guardar la sesión no se renueva con una redirección que las perdería.
        this.cambiosSinGuardar.registrar(this.claveCambios, cantidad);
      });
    });
    this.destroyRef.onDestroy(() => this.cambiosSinGuardar.registrar(this.claveCambios, 0));

    // Si la toma deja de ser editable, lo marcado y no guardado no se puede enviar: se descarta.
    effect(() => {
      if (!this.toma().esEditable && untracked(() => this.locales().size) > 0) {
        untracked(() => {
          this.locales.set(new Map());
          this.notificacion.emit({
            tipo: 'warning',
            texto: 'La toma ya no admite cambios. Los cambios no guardados se descartaron.',
          });
        });
      }
    });

    this.busquedas
      .pipe(debounceTime(ESPERA_BUSQUEDA_TOMA_MS), takeUntilDestroyed(this.destroyRef))
      .subscribe((texto) => {
        this.busquedaAplicada.set(texto.trim());
        this.pagina.set(1);
      });
    this.destroyRef.onDestroy(() => this.consulta?.unsubscribe());
  }

  protected valorDe(evento: Event): string {
    return (evento.target as HTMLInputElement).value;
  }

  protected etiqueta(estado: EstadoFilaToma): string {
    return ETIQUETA_ESTADO_TOMA[claveEstadoToma(estado)];
  }

  protected etiquetaOpcion(opcion: EstadoRegistroToma): string {
    return ETIQUETA_ESTADO_TOMA[opcion];
  }

  protected clasesOpcion(actual: EstadoFilaToma, opcion: EstadoRegistroToma): string {
    if (actual !== opcion) return 'font-medium bg-warm-100 text-warm-700 hover:bg-warm-200';
    if (opcion === 'AN') return 'font-bold bg-success-600 text-white shadow-xs';
    if (opcion === 'SJC') return 'font-bold bg-danger-500 text-black shadow-xs';
    return 'font-bold bg-warning-500 text-black shadow-xs';
  }

  protected cambiarBusqueda(texto: string): void {
    this.busqueda.set(texto);
    this.busquedas.next(texto);
  }

  protected cambiarFiltro(filtro: FiltroEstado): void {
    this.filtro.set(filtro);
    this.pagina.set(1);
  }

  protected irAPagina(pagina: number): void {
    this.pagina.set(pagina);
  }

  protected cambiarTamano(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.pagina.set(1);
  }

  /** La etiqueta sale de las banderas del backend; al guardar, la recarga quita a quien ya quedó presente. */
  private motivoPorValidar(tieneRegistro: boolean, marcadoAlCerrar: boolean): string | null {
    // ATA D4: si la toma ya no admite cambios, la fila solo explica el motivo (no invita a validar).
    const sufijo = this.toma().esEditable ? ' · por validar' : '';
    if (marcadoAlCerrar) return `Falta al cerrar${sufijo}`;
    if (tieneRegistro) return this.toma().esEditable ? 'Por validar' : null;
    // H-44: el texto de QR/PIN solo se usa en tomas QR; en una manual el vocabulario es el de los estados.
    return `${this.toma().modo === 'QR' ? 'Sin lectura QR/PIN' : ETIQUETA_ESTADO_TOMA.SIN}${sufijo}`;
  }

  private origenDe(registro: AsistenciaTomaFiltrada): string | null {
    if (registro.estado === null) return null;
    return registro.registradoPorEstudiante ? 'QR / PIN' : 'Manual';
  }

  protected fijar(estudianteId: string, estado: EstadoRegistroToma): void {
    if (this.bloqueado()) return;
    const fila = this.respuesta()?.elementos.find((r) => r.estudianteId === estudianteId);
    if (!fila) return;
    const locales = this.locales();
    // ATA D8: pulsar el estado ya guardado, sin cambio local, no genera pendiente: se avisa en la propia fila.
    if (fila.estado === estado && !locales.has(estudianteId)) {
      this.yaRegistrada.set(new Set([estudianteId]));
      return;
    }
    this.yaRegistrada.set(new Set());
    const siguiente = new Map(locales);
    if (fila.estado === estado) siguiente.delete(estudianteId);
    else siguiente.set(estudianteId, { estado, anterior: fila.estado });
    this.locales.set(siguiente);
  }

  /** Cuántos estudiantes de TODA la toma cambia la acción, según los conteos del servidor. */
  protected solicitarMasiva(accion: AccionMasiva): void {
    if (this.bloqueado()) return;
    const c = this.conteos();
    if (accion === 'PRESENTES') {
      const cantidad = c.totalEstudiantes - c.totalPresentes - c.totalExcusas;
      if (cantidad <= 0) {
        this.notificacion.emit({ tipo: 'info', texto: 'No hay estudiantes por marcar como presentes.' });
        return;
      }
      if (c.totalAusentes > 0) {
        this.confirmacion.set({ accion, cantidad });
        return;
      }
      this.ejecutarMasiva(accion);
      return;
    }
    if (c.totalSinRegistro <= 0) {
      this.notificacion.emit({ tipo: 'info', texto: 'No hay estudiantes sin registro por marcar como falta.' });
      return;
    }
    this.confirmacion.set({ accion, cantidad: c.totalSinRegistro });
  }

  protected aplicarMasiva(): void {
    const c = this.confirmacion();
    this.confirmacion.set(null);
    if (!c || this.bloqueado()) return;
    this.ejecutarMasiva(c.accion);
  }

  /**
   * PAG-SERVIDOR lote 6: lo marcado a mano se guarda primero y luego el servidor aplica la acción sobre toda la toma
   * (presentes respeta las excusas; faltantes solo toca a quien no tiene registro).
   */
  private ejecutarMasiva(accion: AccionMasiva): void {
    const tomaId = this.toma().idToma;
    const pasos: Observable<ApiDataResponse<LoteToma>>[] = [
      ...this.lotesLocales().map((lote) => this.tomas.registrarAsistencias(tomaId, lote)),
      this.tomas.marcarMasivo(tomaId, accion),
    ];
    this.enviar(pasos, accion === 'PRESENTES' ? 'Estudiantes marcados como presentes.' : 'Faltantes marcados como falta.');
  }

  protected guardar(): void {
    if (!this.puedeGuardar()) return;
    const tomaId = this.toma().idToma;
    this.enviar(
      this.lotesLocales().map((lote) => this.tomas.registrarAsistencias(tomaId, lote)),
      'Asistencia de la toma guardada.'
    );
  }

  private lotesLocales(): RegistroTomaRequest[][] {
    const registros: RegistroTomaRequest[] = [...this.locales()].map(([estudianteId, cambio]) => ({
      estudianteId,
      estado: cambio.estado,
    }));
    const lotes: RegistroTomaRequest[][] = [];
    for (let i = 0; i < registros.length; i += MAXIMO_REGISTROS_LOTE_TOMA) {
      lotes.push(registros.slice(i, i + MAXIMO_REGISTROS_LOTE_TOMA));
    }
    return lotes;
  }

  private enviar(pasos: Observable<ApiDataResponse<LoteToma>>[], textoExito: string): void {
    this.guardando.set(true);
    concat(...pasos)
      .pipe(
        last(),
        finalize(() => this.guardando.set(false)),
        takeUntilDestroyed(this.destroyRef)
      )
      .subscribe({
        next: (respuesta) => {
          this.locales.set(new Map());
          this.notificacion.emit({ tipo: 'success', texto: respuesta.mensajeUsuario || textoExito });
          this.actualizado.emit();
          this.cargar();
        },
        error: (err: unknown) => {
          this.notificacion.emit({ tipo: 'error', texto: getApiErrorMessage(err) || 'No fue posible guardar la asistencia.' });
          if (isAttendanceWindowErrorCode(getApiErrorCode(err))) {
            // El backend es la autoridad temporal: lo marcado vuelve al estado persistido.
            this.locales.set(new Map());
            this.actualizado.emit();
          }
        },
      });
  }

  private cargar(): void {
    // Los pendientes de validar solo existen en una toma QR o cerrada; en una manual abierta el filtro no aplica.
    if (!this.mostrarPendientes() && this.filtro() === 'POR_VALIDAR') {
      this.filtro.set('TODOS');
      return;
    }
    const tomaId = this.toma().idToma;
    const pagina = this.pagina();
    this.consulta?.unsubscribe();
    this.cargando.set(true);
    this.consulta = this.tomas
      .consultarAsistenciasFiltradas(tomaId, { estado: this.filtro(), busqueda: this.busquedaAplicada() }, pagina, this.tamanoPagina())
      .pipe(finalize(() => this.cargando.set(false)))
      .subscribe({
        next: (respuesta) => {
          this.error.set(null);
          // Si la página quedó vacía (otro registro la acortó), se va a la última que exista.
          if (respuesta.elementos.length === 0 && pagina > 1 && respuesta.totalPaginas > 0) {
            this.pagina.set(respuesta.totalPaginas);
            return;
          }
          this.respuesta.set(respuesta);
          // Lo que el servidor ya trae igual a lo marcado deja de ser un cambio pendiente.
          const servidor = new Map(respuesta.elementos.map((r) => [r.estudianteId, r.estado] as const));
          this.locales.update((actual) => {
            const siguiente = new Map([...actual].filter(([id, cambio]) => !servidor.has(id) || servidor.get(id) !== cambio.estado));
            return siguiente.size === actual.size ? actual : siguiente;
          });
        },
        error: (err: unknown) => this.error.set(getApiErrorMessage(err)),
      });
  }
}
