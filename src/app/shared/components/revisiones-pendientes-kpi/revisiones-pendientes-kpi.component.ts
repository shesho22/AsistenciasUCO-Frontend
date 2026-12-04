import { ChangeDetectionStrategy, Component, DestroyRef, computed, inject, input, signal, OnInit } from '@angular/core';
import { RouterLink } from '@angular/router';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';
import { environment } from '../../../../environments/environment';
import { KpiCardComponent } from '../kpi-card/kpi-card.component';

interface Presentacion {
  etiqueta: string;
  descripcion: string;
  enlaceTexto: string;
  ruta: string;
}

const PRESENTACION: Record<'DOCENTE' | 'COORDINADOR', Presentacion> = {
  DOCENTE: {
    etiqueta: 'Revisiones pendientes de decisión',
    descripcion: 'Estudiantes que superaron el límite de inasistencia y esperan tu decisión.',
    enlaceTexto: 'Ir a mis grupos',
    ruta: '/app/docente/grupos',
  },
  COORDINADOR: {
    etiqueta: 'Revisiones por resolver',
    descripcion: 'Propuestas de cancelación de matrícula que esperan tu resolución.',
    enlaceTexto: 'Resolver revisiones',
    ruta: '/app/coordinador/revisiones-cancelacion',
  },
};

/**
 * Conteo global de revisiones de cancelación que el rol debe atender, con enlace directo (una sola carga HTTP).
 * TD-117: si el docente tiene exactamente una decisión pendiente, el enlace abre ese grupo (donde se decide); con varias,
 * lleva a "Mis grupos", que lista los grupos con decisiones pendientes y su acceso directo.
 */
@Component({
  selector: 'app-revisiones-pendientes-kpi',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [RouterLink, KpiCardComponent],
  template: `
    @if (habilitado) {
      <div data-testid="revisiones-pendientes-kpi" class="h-full">
        <app-kpi-card [etiqueta]="vista().etiqueta" [valor]="total()" [cargando]="cargando()" [descripcion]="vista().descripcion">
          <a
            [routerLink]="vista().ruta"
            [queryParams]="parametrosEnlace()"
            data-testid="revisiones-pendientes-enlace"
            class="mt-1 inline-flex min-h-[44px] items-center text-xs font-bold text-primary-800 underline hover:text-primary-950"
          >{{ textoEnlace() }}</a>
        </app-kpi-card>
      </div>
    }
  `,
})
export class RevisionesPendientesKpiComponent implements OnInit {
  private readonly servicio = inject(RevisionCancelacionService);
  private readonly destroyRef = inject(DestroyRef);

  readonly rol = input.required<'DOCENTE' | 'COORDINADOR'>();
  protected readonly habilitado = Boolean(environment.features?.cancelacionInasistenciaEnabled);
  protected readonly total = signal<number | null>(null);
  /** TD-117: grupo de la única revisión pendiente del docente (null si hay cero o varias, o si el rol es coordinador). */
  protected readonly grupoUnicoId = signal<string | null>(null);
  protected readonly parametrosEnlace = computed(() => {
    const grupo = this.grupoUnicoId();
    return this.rol() === 'DOCENTE' && grupo ? { grupo } : null;
  });
  protected readonly textoEnlace = computed(() => (this.parametrosEnlace() ? 'Decidir en el grupo' : this.vista().enlaceTexto));
  /** H-76: hasta que el conteo responde (éxito o error) la tarjeta dice "Cargando…", no "Sin datos". */
  protected readonly cargando = signal(true);
  protected readonly vista = computed(() => PRESENTACION[this.rol()]);

  ngOnInit(): void {
    if (!this.habilitado) return;
    const suscripcion = this.servicio.resumenPendientes(this.rol()).subscribe({
      next: (r) => {
        this.total.set(r.total);
        this.grupoUnicoId.set(r.grupoUnicoId);
        this.cargando.set(false);
      },
      error: () => {
        this.total.set(null);
        this.grupoUnicoId.set(null);
        this.cargando.set(false);
      },
    });
    this.destroyRef.onDestroy(() => suscripcion.unsubscribe());
  }
}
