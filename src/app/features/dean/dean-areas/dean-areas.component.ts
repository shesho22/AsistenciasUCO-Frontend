import { Component, OnInit, inject, signal, computed, ChangeDetectionStrategy, input } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { Subject } from 'rxjs';
import { debounceTime } from 'rxjs/operators';

import { FormsModule } from '@angular/forms';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { AreaConocimientoItem } from '../../../core/models/role-management.model';
import { BadgeComponent } from '../../../shared/components/badge/badge.component';
import { TEXTO_CARGANDO } from '../../../core/utils/cifra-indicador';
import { PageHeaderComponent } from '../../../shared/components/page-header/page-header.component';
import {
  TablaDatosComponent,
  TAMANO_PAGINA_TABLA,
} from '../../../shared/components/tabla-datos/tabla-datos.component';

@Component({
    selector: 'app-dean-areas',
    changeDetection: ChangeDetectionStrategy.OnPush,
    host: { class: 'block w-full' },
    imports: [PageHeaderComponent, FormsModule, BadgeComponent, TablaDatosComponent],
    template: `
    <div class="space-y-4 animate-fade-in">
      <!-- Header Bento -->
      <app-page-header
        [enTarjeta]="true"
        [conTitulo]="!embebido()"
        etiqueta="Decanatura Institucional"
        contexto="Estructura Académica"
        titulo="Áreas de Conocimiento"
        descripcion="Supervisión de las áreas temáticas adscritas a la facultad."
      >
        <div cabecera-acciones class="flex items-center gap-2.5">
          <span class="px-3.5 py-2 rounded-xl bg-warm-100 text-xs font-bold text-warm-800 border border-warm-200">
            {{ cargandoAreas() ? areasTotal() : areasTotal() + ' Áreas' }}
          </span>
        </div>
      </app-page-header>

      @if (errorAreas()) {
        <div class="rounded-2xl border border-danger-200 bg-danger-50 p-4 text-xs text-danger-800" role="alert">
          <p class="font-semibold">No fue posible cargar las áreas.</p>
          <p class="mt-1">El total muestra «—». No equivale a cero registros.</p>
        </div>
      }

      <!-- KPIs Bento -->
      <div class="grid grid-cols-1 gap-4">
        <div class="superficie px-3 py-2 sm:p-4 flex items-center justify-between">
          <div>
            <span class="text-xs text-warm-500 font-medium">Áreas de Conocimiento</span>
            <p class="text-xl font-serif font-bold text-warm-900">{{ areasTotal() }}</p>
          </div>
          <div class="w-11 h-11 rounded-xl bg-primary-50 text-primary-700 flex items-center justify-center shrink-0">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M9 12h6m-6 4h6m2 5H7a2 2 0 01-2-2V5a2 2 0 012-2h5.586a1 1 0 01.707.293l5.414 5.414a1 1 0 01.293.707V19a2 2 0 01-2 2z" />
            </svg>
          </div>
        </div>
      </div>

      <!-- Buscador -->
      <div class="relative">
        <input aria-label="Buscar área de conocimiento"
          type="text"
          [ngModel]="filtroTexto()"
          (ngModelChange)="filtroTexto.set($event); busqueda$.next()"
          placeholder="Filtrar áreas por nombre o código..."
          class="w-full pl-10 pr-4 py-2.5 bg-white border border-warm-200 rounded-xl text-sm focus:outline-none focus:ring-2 focus:ring-primary-500/20"
        />
        <svg class="w-4 h-4 text-warm-400 absolute left-3.5 top-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
          <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M21 21l-6-6m2-5a7 7 0 11-14 0 7 7 0 0114 0z" />
        </svg>
      </div>

      <!-- Áreas de Conocimiento -->
      <div>
        <h2 class="font-serif font-bold text-lg text-warm-900 mb-3">Áreas Temáticas y de Conocimiento</h2>
        @if (cargandoAreas()) {
          <div class="bg-white rounded-2xl border border-warm-200 p-8 text-center shadow-warm-sm" role="status" data-testid="areas-cargando">
            <p class="text-sm text-warm-500">Cargando áreas de conocimiento…</p>
          </div>
        } @else if (errorAreas()) {
          <div class="bg-white rounded-2xl border border-danger-200 p-8 text-center shadow-warm-sm" role="alert">
            <p class="text-sm text-danger-700">No fue posible cargar las áreas de conocimiento.</p>
          </div>
        } @else {
          <app-tabla-datos
            etiqueta="Áreas de conocimiento"
            [columnas]="3"
            anchoMinimo="36rem"
            [vacio]="areas().length === 0"
            mensajeVacio="No se encontraron áreas de conocimiento."
            [paginada]="true"
            [totalItems]="totalFiltradas()"
            [pagina]="pagina()"
            [tamanoPagina]="tamanoPagina()"
            (paginaChange)="irAPagina($event)"
            (tamanoPaginaChange)="cambiarTamano($event)"
          >
            <thead>
              <tr>
                <th scope="col">Código</th>
                <th scope="col">Nombre</th>
                <th scope="col">Estado</th>
              </tr>
            </thead>
            <tbody>
              @for (a of areas(); track a.id) {
                <tr data-testid="area-fila">
                  <td class="font-mono text-xs font-bold text-warm-700 whitespace-nowrap">{{ a.codigo }}</td>
                  <td class="font-semibold text-warm-900">{{ a.nombre }}</td>
                  <td>
                    <app-badge [variant]="a.activa ? 'success' : 'neutral'" size="sm">
                      {{ a.activa ? 'ACTIVO' : 'INACTIVO' }}
                    </app-badge>
                  </td>
                </tr>
              }
            </tbody>
          </app-tabla-datos>
        }
      </div>

    </div>
  `
})
export class DeanAreasComponent implements OnInit {
  /** CULM-001: dentro de una pestaña, el título lo pone el cascarón. */
  readonly embebido = input(false);
  private readonly adminService = inject(AdminManagementService);

  /**
   * PAG-SERVIDOR lote 3: `areas` es la página visible que entrega el servidor (`GET /admin/areas/paginadas`) con la búsqueda por
   * código o nombre (espera de 300 ms). El indicador muestra el total del catálogo (consulta sin búsqueda).
   */
  readonly areas = signal<AreaConocimientoItem[]>([]);
  /** Total de áreas que cumplen la búsqueda actual (paginación). */
  readonly totalFiltradas = signal(0);
  /** Total del catálogo: se actualiza con cada respuesta sin búsqueda. */
  private readonly totalAreas = signal(0);

  /** Un error HTTP (403/500) no es «0 registros»: se conserva aparte para mostrar «—» y un aviso. */
  errorAreas = signal(false);
  /** H-76: mientras la consulta no responde no se muestra un «0» inventado. */
  cargandoAreas = signal(true);
  areasTotal = computed(() => {
    if (this.cargandoAreas()) return TEXTO_CARGANDO;
    return this.errorAreas() ? '—' : String(this.totalAreas());
  });

  filtroTexto = signal('');

  pagina = signal(1);
  tamanoPagina = signal(TAMANO_PAGINA_TABLA);

  readonly busqueda$ = new Subject<void>();
  private readonly busquedaSub = this.busqueda$.pipe(debounceTime(300), takeUntilDestroyed()).subscribe(() => this.irAPagina(1));

  cambiarTamano(tamano: number): void {
    this.tamanoPagina.set(tamano);
    this.irAPagina(1);
  }

  irAPagina(pagina: number): void {
    this.pagina.set(pagina);
    this.cargar();
  }

  ngOnInit(): void {
    this.cargar();
  }

  private cargar(): void {
    const busqueda = this.filtroTexto().trim() || null;
    this.adminService.getAreasPagina({ busqueda, pagina: this.pagina(), tamano: this.tamanoPagina() }).subscribe({
      next: (res) => {
        const total = Number(res.totalElementos ?? 0);
        this.areas.set(res.elementos ?? []);
        this.totalFiltradas.set(total);
        if (!busqueda) this.totalAreas.set(total);
        this.errorAreas.set(false);
        this.cargandoAreas.set(false);
      },
      error: () => {
        this.areas.set([]);
        this.totalFiltradas.set(0);
        this.errorAreas.set(true);
        this.cargandoAreas.set(false);
      },
    });
  }

}

