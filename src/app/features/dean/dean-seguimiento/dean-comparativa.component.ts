import { ChangeDetectionStrategy, Component, OnInit, inject, input } from '@angular/core';
import { DeanIndicatorsService } from '../../../core/services/dean-indicators.service';
import { ErrorCargaComponent } from '../../../shared/components/error-carga/error-carga.component';
import { BadgeComponent } from '../../../shared/components/badge/badge.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import { ComparativaPrograma } from '../../../core/models/dean-indicators.model';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { HorasMinutosPipe } from '../../../shared/pipes/horas-minutos.pipe';
import { TablaDatosComponent, TAMANO_PAGINA_TABLA } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { ListadoPaginado } from '../../../shared/utils/listado-paginado';

/**
 * Pestaña «Comparativa» de Seguimiento del decano: los programas de la facultad lado a lado (GET /decano/comparativa-programas).
 * Las cifras se muestran tal como las entrega el backend; en pantallas angostas cada programa es una tarjeta.
 * PAG-SERVIDOR lote 5: la tabla y las tarjetas muestran solo la página que entrega `GET /decano/comparativa-programas/paginada`.
 */
@Component({
  selector: 'app-dean-comparativa',
  imports: [PageHeaderComponent, TablaDatosComponent, PaginationComponent, ErrorCargaComponent, BadgeComponent],
  changeDetection: ChangeDetectionStrategy.OnPush,
  template: `
    <section class="space-y-4">
      @if (!embebido()) {
        <app-page-header titulo="Comparativa de programas" />
      }
      <p class="text-xs text-neutral-500" data-testid="nota-horas">Ausentismo calculado por horas dictadas.</p>

      @if (error(); as e) {
        <app-error-carga [error]="e" (reintentar)="listado.reintentar()" />
      } @else if (cargando()) {
        <p role="status" class="py-6 text-center text-sm text-neutral-600" data-testid="comparativa-cargando">Cargando programas...</p>
      } @else if (listado.total() === 0) {
        <p class="py-6 text-center text-sm text-neutral-500" data-testid="comparativa-vacia">No hay programas en esta facultad.</p>
      } @else {
        <div class="hidden md:block">
          <app-tabla-datos
            etiqueta="Comparativa de programas"
            [columnas]="8"
            anchoMinimo="52rem"
            [paginada]="true"
            [totalItems]="listado.total()"
            [pagina]="listado.pagina()"
            [tamanoPagina]="listado.tamano()"
            (paginaChange)="listado.irAPagina($event)"
            (tamanoPaginaChange)="listado.cambiarTamano($event)"
          >
            <thead>
              <tr>
                <th scope="col">Programa</th>
                <th scope="col" class="text-right">Ausentismo</th>
                <th scope="col">Horas de falta</th>
                <th scope="col" class="text-right">Estudiantes</th>
                <th scope="col" class="text-right">En riesgo</th>
                <th scope="col" class="text-right" title="Personas con matrícula activa en el período vigente; cada estudiante cuenta una vez.">Estudiantes en pérdida</th>
                <th scope="col" class="text-right">Cancelados por inasistencia</th>
                <th scope="col" class="text-right">Retención</th>
              </tr>
            </thead>
            <tbody>
              @for (p of listado.filas(); track p.idPrograma) {
                <tr data-testid="comparativa-fila">
                  <td class="font-medium text-warm-900">
                    {{ p.nombrePrograma }}
                    @if (!p.estaActivoPrograma) {
                      <app-badge class="ml-2" variant="neutral" size="sm" [dot]="false">Inactivo</app-badge>
                    }
                  </td>
                  <td class="text-right font-semibold tabular-nums">{{ porcentaje(p.porcentajeAusentismo) }}</td>
                  <td class="text-xs text-warm-600 whitespace-nowrap">{{ textoHoras(p) }}</td>
                  <td class="text-right tabular-nums">{{ p.totalEstudiantes }}</td>
                  <td class="text-right tabular-nums">{{ p.estudiantesRiesgo }}</td>
                  <td class="text-right tabular-nums">{{ p.estudiantesPerdida }}</td>
                  <td class="text-right tabular-nums" data-testid="comparativa-cancelados">{{ p.estudiantesCanceladosInasistencia ?? '—' }}</td>
                  <td class="text-right tabular-nums">{{ porcentaje(p.tasaRetencion) }}</td>
                </tr>
              }
            </tbody>
          </app-tabla-datos>
        </div>

        <div class="space-y-3 md:hidden" data-testid="comparativa-tarjetas">
          @for (p of listado.filas(); track p.idPrograma) {
            <article class="superficie p-4 space-y-2" data-testid="comparativa-tarjeta">
              <h3 class="text-sm font-semibold text-warm-900">
                {{ p.nombrePrograma }}
                @if (!p.estaActivoPrograma) {
                  <app-badge class="ml-2" variant="neutral" size="sm" [dot]="false">Inactivo</app-badge>
                }
              </h3>
              <dl class="grid grid-cols-2 gap-x-3 gap-y-1 text-sm">
                <dt class="text-warm-600">Ausentismo</dt><dd class="text-right font-semibold tabular-nums">{{ porcentaje(p.porcentajeAusentismo) }}</dd>
                <dt class="text-warm-600">Estudiantes</dt><dd class="text-right tabular-nums">{{ p.totalEstudiantes }}</dd>
                <dt class="text-warm-600">En riesgo</dt><dd class="text-right tabular-nums">{{ p.estudiantesRiesgo }}</dd>
                <dt class="text-warm-600">Estudiantes en pérdida</dt><dd class="text-right tabular-nums">{{ p.estudiantesPerdida }}</dd>
                <dt class="text-warm-600">Cancelados por inasistencia</dt><dd class="text-right tabular-nums" data-testid="comparativa-cancelados-tarjeta">{{ p.estudiantesCanceladosInasistencia ?? '—' }}</dd>
                <dt class="text-warm-600">Retención</dt><dd class="text-right tabular-nums">{{ porcentaje(p.tasaRetencion) }}</dd>
              </dl>
              <p class="text-xs text-warm-600">{{ textoHoras(p) }}</p>
            </article>
          }
          <app-pagination
            [totalItems]="listado.total()"
            [pageSize]="listado.tamano()"
            [currentPage]="listado.pagina()"
            [showPageSizeSelector]="false"
            (pageChange)="listado.irAPagina($event)"
          />
        </div>
      }
    </section>
  `,
})
export class DeanComparativaComponent implements OnInit {
  readonly embebido = input(false);
  readonly service = inject(DeanIndicatorsService);
  private readonly formato = new HorasMinutosPipe();

  readonly listado = new ListadoPaginado<ComparativaPrograma>(
    (pagina, tamano) => this.service.getComparativaPagina(pagina, tamano),
    () => undefined
  );
  readonly cargando = this.listado.cargando;
  readonly error = this.listado.error;

  /** ATA D2: el % se calcula sobre las horas del período; sin ese dato se conserva la base anterior (horas dictadas). */
  textoHoras(p: ComparativaPrograma): string {
    const base = p.horasPeriodo ?? p.horasDictadas;
    return mensajeUi(p.horasPeriodo == null ? 'UI_DEAN_COMPARATIVA_002' : 'UI_DEAN_COMPARATIVA_001', {
      falta: this.formato.transform(p.horasFalta),
      base: this.formato.transform(base),
    });
  }

  ngOnInit(): void {
    this.cargar();
  }

  /** Vuelve a la primera página (la de mayor ausentismo) y la pide al servidor. */
  cargar(): void {
    this.listado.tamano.set(TAMANO_PAGINA_TABLA);
    this.listado.buscar();
  }

  porcentaje(valor: number | null): string {
    return valor === null ? 'Sin datos' : `${valor}%`;
  }
}
