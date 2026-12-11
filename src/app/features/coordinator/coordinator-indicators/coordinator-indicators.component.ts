import { EmptyStateComponent } from '../../../shared/components/empty-state/empty-state.component';
import { KpiCardComponent } from '../../../shared/components/kpi-card/kpi-card.component';
import { SemaforoAsistenciaComponent } from '../../../shared/components/semaforo-asistencia/semaforo-asistencia.component';
import { ChangeDetectionStrategy, Component, OnInit, inject, input, output, signal } from '@angular/core';
import { CoordinatorProgramService } from '../../../core/services/coordinator-program.service';
import { CoordinatorProgramSelectorComponent } from '../shared/coordinator-program-selector.component';
import { CoordinatorIndicatorsService } from '../../../core/services/coordinator-indicators.service';
import { AlertaTemprana, SemaforoAlerta } from '../../../core/models/coordinator-indicators.model';
import { getApiErrorMessage } from '../../../core/api/errors/api-error.util';
import { RolSinAmbito, rolSinAmbito } from '../../../core/api/errors/sin-ambito.util';
import { SinEntidadAsignadaComponent } from '../../../shared/components/sin-entidad-asignada/sin-entidad-asignada.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { CoordinatorFichaModalComponent } from './components/coordinator-ficha-modal.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';

@Component({
    selector: 'app-coordinator-indicators',
    imports: [PageHeaderComponent, EmptyStateComponent, KpiCardComponent, PaginationComponent, CoordinatorFichaModalComponent, CoordinatorProgramSelectorComponent, SemaforoAsistenciaComponent, SinEntidadAsignadaComponent],
    changeDetection: ChangeDetectionStrategy.OnPush,
    template: `
    <section class="space-y-4">
      @if (sinAmbito(); as rol) {
        <app-sin-entidad-asignada [rol]="rol" />
      } @else {
      @if (parte() !== 'alertas') {
        <header class="space-y-2">
          <app-coordinator-program-selector (programaCambiado)="cambiarPrograma()" />
          @if (!embebido()) {
            <app-page-header titulo="Indicadores del programa" />
          }
          @if (service.kpis(); as k) {
            <p class="text-sm text-neutral-600">{{ k.nombrePrograma }} · {{ k.nombrePeriodoAcademico ?? 'Sin período' }}</p>
          }
          @if (service.periodos().length > 0) {
            <label class="flex items-center gap-2 text-sm text-neutral-600" for="indicadores-periodo">
              Período
              <select id="indicadores-periodo" class="rounded-lg border border-neutral-200 px-3 py-2 text-sm" data-testid="selector-periodo"
                      aria-label="Período de los indicadores" (change)="cambiarPeriodo($any($event.target).value)">
                <option value="" [selected]="periodoId() === null">Período vigente</option>
                @for (p of service.periodos(); track p.id) {
                  <option [value]="p.id" [selected]="periodoId() === p.id">{{ p.codigo }} · {{ p.nombre }}</option>
                }
              </select>
            </label>
          }
        </header>
      }

      @if (parte() !== 'alertas' && service.kpis(); as k) {
        <!-- [kpi-extra]: tarjeta adicional del contenedor (p. ej. «Revisiones por resolver»), ocupa la primera columna en dos filas. -->
        <div class="grid grid-cols-2 gap-2 sm:gap-3 lg:grid-cols-4" [class.xl:grid-cols-5]="conKpiExtra()">
          <ng-content select="[kpi-extra]" />
          <app-kpi-card etiqueta="Estudiantes" [valor]="k.totalEstudiantes" />
          <app-kpi-card etiqueta="Estudiantes en riesgo" [valor]="k.estudiantesRiesgo" />
          <app-kpi-card etiqueta="Estudiantes en pérdida" [valor]="k.estudiantesPerdida" />
          <app-kpi-card etiqueta="Permanencia" [valor]="k.tasaPermanencia" unidad="%" />
          <app-kpi-card etiqueta="Sesiones ejecutadas" [valor]="k.sesionesEjecutadas" />
          <app-kpi-card etiqueta="Vencidas sin registro" [valor]="k.sesionesVencidasSinRegistro" />
          <app-kpi-card etiqueta="Cumplimiento" [valor]="k.porcentajeCumplimiento" unidad="%" />
          <app-kpi-card etiqueta="Progreso del calendario" [valor]="k.porcentajeProgresoCalendario" unidad="%" />
        </div>
      }

      @if (parte() !== 'kpis') {
      <div class="rounded-xl border border-neutral-100 bg-white p-4">
        <h2 class="mb-3 text-lg font-semibold">Alertas tempranas</h2>
        <div class="mb-3 flex flex-wrap gap-3">
          <input class="rounded-lg border border-neutral-200 px-3 py-2 text-sm" placeholder="Buscar por nombre" aria-label="Buscar por nombre"
                 [value]="filtroNombre()" (input)="filtroNombre.set($any($event.target).value)" (keyup.enter)="aplicarFiltros()" />
          <select class="rounded-lg border border-neutral-200 px-3 py-2 text-sm" aria-label="Semáforo"
                  (change)="filtroSemaforo.set($any($event.target).value || null); aplicarFiltros()">
            <option value="">Todos</option>
            <option value="ROJO">Rojo</option>
            <option value="AMBAR">Ámbar</option>
          </select>
        </div>

        @if (cargandoAlertas()) {
          <p role="status" class="py-6 text-center text-sm text-neutral-600" data-testid="alertas-cargando">Cargando alertas tempranas...</p>
        } @else if (errorAlertas(); as mensaje) {
          <app-empty-state variant="error" title="No se pudieron cargar las alertas tempranas." [causa]="mensaje" data-testid="alertas-error" />
        } @else if (service.alertas().length === 0) {
          <app-empty-state
            variant="info"
            title="No hay estudiantes con alerta en este período."
            causa="Ningún estudiante del programa supera el umbral de advertencia con los filtros actuales."
          />
        } @else {
          <div class="tabla-scroll" role="region" tabindex="0" aria-label="Alertas tempranas de estudiantes">
          <table class="w-full min-w-[34rem] text-left text-sm">
            <thead class="text-xs uppercase text-neutral-500">
              <tr><th scope="col" class="py-2">Estudiante</th><th scope="col">Inasistencia</th><th scope="col">Faltas</th><th scope="col">Estado</th><th scope="col">Semáforo</th><th scope="col"></th></tr>
            </thead>
            <tbody>
              @for (a of service.alertas(); track a.idEstudiante) {
                <tr class="border-t border-neutral-100">
                  <td class="py-2">{{ a.nombreCompleto }}</td>
                  <td>{{ formatoPorcentaje(a.porcentajeInasistencia) }}</td>
                  <td>{{ a.faltasSinJustaCausa }}</td>
                  <td>{{ a.codigoPermanencia }}</td>
                  <td>{{ a.semaforo }} <app-semaforo-asistencia [codigoPermanencia]="a.codigoPermanencia" [porcentaje]="a.porcentajeInasistencia" [compacto]="true" /></td>
                  <td><button type="button" class="text-info-700 hover:underline" (click)="abrirFicha(a)">Ficha</button></td>
                </tr>
              }
            </tbody>
          </table>
          </div>
        }
        <app-pagination
          [totalItems]="service.totalAlertas()"
          [pageSize]="tamano"
          [currentPage]="pagina()"
          [showPageSizeSelector]="false"
          (pageChange)="onPageChange($event)"
        />
      </div>

      @if (estudianteFicha(); as e) {
        @defer (on immediate) {
          <app-coordinator-ficha-modal [idEstudiante]="e.idEstudiante" [nombre]="e.nombreCompleto" (cerrar)="cerrarFicha()" />
        } @placeholder {
          <span role="status" class="sr-only">Abriendo ficha del estudiante...</span>
        }
      }
      }
      }
    </section>
  `
})
export class CoordinatorIndicatorsComponent implements OnInit {
  readonly service = inject(CoordinatorIndicatorsService);
  private readonly toast = inject(ToastService);
  /** HU178: el backend respondió que el usuario aún no tiene su ámbito asignado (código canónico KPI_00x). */
  readonly sinAmbito = signal<RolSinAmbito | null>(null);

  /** HU178: el rol sin ámbito es un estado controlado (aviso informativo); cualquier otro error se notifica. */
  private readonly fallo = (e: unknown): void => {
    const rol = rolSinAmbito(e);
    if (rol) {
      this.sinAmbito.set(rol);
      return;
    }
    this.toast.error(getApiErrorMessage(e));
  };
  private readonly programa = inject(CoordinatorProgramService);

  /** CULM-001: dentro de otra pantalla, el título lo pone el cascarón. */
  readonly embebido = input(false);
  /** Qué mostrar: las tarjetas (`kpis`), las alertas tempranas (`alertas`) o ambas (`todo`). */
  readonly parte = input<'todo' | 'kpis' | 'alertas'>('todo');
  /** El contenedor proyecta una tarjeta en [kpi-extra]: la rejilla pasa a 5 columnas en pantallas anchas. */
  readonly conKpiExtra = input(false);
  /** Emite al elegir otro programa, para que la pantalla que lo aloja recargue lo que no es suyo. */
  readonly programaCambiado = output<void>();

  readonly tamano = 10;
  readonly pagina = signal(1);
  /** V2B-228: período elegido; null deja que el servidor resuelva el vigente del programa. */
  readonly periodoId = signal<string | null>(null);
  readonly filtroNombre = signal('');
  readonly filtroSemaforo = signal<SemaforoAlerta | null>(null);
  readonly estudianteFicha = signal<AlertaTemprana | null>(null);
  readonly cargandoAlertas = signal(false);
  /** Mensaje del backend cuando falla la consulta de alertas; null si no hay error. */
  readonly errorAlertas = signal<string | null>(null);

  ngOnInit(): void {
    // S4: se conocen los programas del coordinador antes de pedir cifras, para enviar siempre programaId.
    this.programa.cargar().subscribe({
      next: () => {
        this.cargar();
        // V2B-228: lista de períodos para el selector; si falla, los indicadores siguen con el período vigente.
        this.service.consultarPeriodos().subscribe({ error: () => this.service.periodos.set([]) });
      },
      error: this.fallo,
    });
  }

  cambiarPeriodo(id: string): void {
    this.periodoId.set(id === '' ? null : id);
    this.pagina.set(1);
    this.cargar();
  }

  cambiarPrograma(): void {
    this.pagina.set(1);
    this.cargar();
    this.programaCambiado.emit();
  }

  cargar(): void {
    if (this.parte() !== 'alertas') {
      this.service.consultarKpis(this.periodoId() ?? undefined).subscribe({ error: this.fallo });
    }
    if (this.parte() !== 'kpis') {
      this.cargarAlertas();
    }
  }

  aplicarFiltros(): void {
    this.pagina.set(1);
    this.cargarAlertas();
  }

  onPageChange(pagina: number): void {
    this.pagina.set(pagina);
    this.cargarAlertas();
  }

  abrirFicha(alerta: AlertaTemprana): void {
    this.estudianteFicha.set(alerta);
  }

  cerrarFicha(): void {
    this.estudianteFicha.set(null);
  }

  formatoPorcentaje(valor: number | null): string {
    return valor === null ? 'Sin datos' : `${valor}%`;
  }

  private cargarAlertas(): void {
    this.cargandoAlertas.set(true);
    this.errorAlertas.set(null);
    this.service
      .consultarAlertas({
        pagina: this.pagina(),
        tamano: this.tamano,
        semaforo: this.filtroSemaforo() ?? undefined,
        nombre: this.filtroNombre() || undefined,
        idPeriodoAcademico: this.periodoId() ?? undefined,
      })
      .subscribe({
        next: () => this.cargandoAlertas.set(false),
        error: (e: unknown) => {
          this.cargandoAlertas.set(false);
          if (!rolSinAmbito(e)) this.errorAlertas.set(getApiErrorMessage(e));
          this.fallo(e);
        },
      });
  }
}
