import { ChangeDetectionStrategy, Component, OnInit, inject, signal } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { FormsModule } from '@angular/forms';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { AreaConocimientoItem } from '../../../core/models/role-management.model';
import { BadgeComponent } from '../../../shared/components/badge/badge.component';
import { ErrorCargaComponent } from '../../../shared/components/error-carga/error-carga.component';
import { TablaDatosComponent, TAMANO_PAGINA_TABLA } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ListadoPaginado } from '../../../shared/utils/listado-paginado';

/**
 * HU150: consulta del catálogo de áreas de conocimiento. Regla de John (2026-11-04): es un catálogo de solo consulta;
 * HU151 y HU152 (crear y modificar áreas) quedaron descartadas. E2E ola 1 F4: la lista la pagina y la busca el servidor
 * (`GET /admin/areas/paginadas`), no se pide el catálogo completo.
 */
@Component({
  selector: 'app-admin-areas',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [FormsModule, BadgeComponent, ErrorCargaComponent, TablaDatosComponent],
  template: `
    <div class="space-y-4 animate-fade-in">
      <div>
        <div class="text-xs font-semibold text-warm-500 uppercase tracking-wider mb-1">Administración Institucional</div>
        <h2 class="text-2xl font-bold font-serif text-warm-900">Áreas de Conocimiento</h2>
        <p class="text-sm text-warm-600">Catálogo institucional de áreas de conocimiento asociadas a las asignaturas.</p>
        <p class="text-xs text-warm-500 mt-1">Catálogo de solo consulta: sus valores se cargan con la base de datos.</p>
      </div>

      <div class="relative">
        <input
          aria-label="Buscar área de conocimiento"
          data-testid="areas-buscador"
          type="text"
          [ngModel]="filtroTexto()"
          (ngModelChange)="filtroTexto.set($event); busqueda$.next()"
          placeholder="Filtrar áreas por nombre o código..."
          class="w-full pl-10 pr-4 py-2.5 bg-white border border-warm-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
        />
        <svg aria-hidden="true" class="w-4 h-4 text-warm-400 absolute left-3.5 top-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>

      @if (listado.error(); as error) {
        <app-error-carga [error]="error" (reintentar)="listado.reintentar()" />
      } @else {
        <app-tabla-datos
          etiqueta="Áreas de conocimiento"
          [columnas]="3"
          anchoMinimo="36rem"
          [cargando]="listado.cargando()"
          [vacio]="listado.filas().length === 0"
          [mensajeVacio]="filtroTexto().trim() ? 'No se encontraron áreas de conocimiento.' : 'No hay áreas de conocimiento registradas.'"
          [paginada]="true"
          [totalItems]="listado.total()"
          [pagina]="listado.pagina()"
          [tamanoPagina]="listado.tamano()"
          (paginaChange)="listado.irAPagina($event)"
          (tamanoPaginaChange)="listado.cambiarTamano($event)"
        >
          <thead>
            <tr>
              <th scope="col">Código</th>
              <th scope="col">Nombre</th>
              <th scope="col">Estado</th>
            </tr>
          </thead>
          <tbody>
            @for (a of listado.filas(); track a.id) {
              <tr data-testid="area-fila">
                <td class="font-mono text-xs font-bold text-warm-700 whitespace-nowrap">{{ a.codigo }}</td>
                <td class="font-semibold text-warm-900">{{ a.nombre }}</td>
                <td>
                  <app-badge [variant]="a.activa ? 'success' : 'neutral'" size="sm">{{ a.activa ? 'Activo' : 'Inactivo' }}</app-badge>
                </td>
              </tr>
            }
          </tbody>
        </app-tabla-datos>
      }
    </div>
  `,
})
export class AdminAreasComponent implements OnInit {
  private readonly adminService = inject(AdminManagementService);
  private readonly toast = inject(ToastService);

  readonly filtroTexto = signal('');

  readonly listado = new ListadoPaginado<AreaConocimientoItem>(
    (pagina, tamano) =>
      this.adminService.getAreasPagina({ busqueda: this.filtroTexto().trim() || null, pagina, tamano }),
    (mensaje) => this.toast.error(mensaje)
  );

  /** Espera de 300 ms tras escribir y vuelve a la primera página. */
  readonly busqueda$ = new Subject<void>();
  private readonly busquedaSub = this.busqueda$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.listado.buscar());

  ngOnInit(): void {
    this.listado.tamano.set(TAMANO_PAGINA_TABLA);
    this.listado.cargar();
  }
}
