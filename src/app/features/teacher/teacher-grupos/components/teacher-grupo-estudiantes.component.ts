import { mensajeUi } from '../../../../core/messages/mensajes-ui';
import { Component, ChangeDetectionStrategy, OnDestroy, input, output } from '@angular/core';
import { Subject, Subscription, debounceTime, distinctUntilChanged } from 'rxjs';

import { Course } from '../../../../core/models/course.model';
import { TablaDatosComponent } from '../../../../shared/components/tabla-datos/tabla-datos.component';
import { EstudianteGrupoItem } from '../../../../core/models/estudiante-grupo-item.model';

@Component({
    selector: 'app-teacher-grupo-estudiantes',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [TablaDatosComponent],
    template: `
    <div class="bg-white rounded-b-2xl border-x border-b border-warm-200 shadow-warm-sm p-6 space-y-5">
      <div class="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-warm-100">
        <div>
          <h3 class="font-serif font-bold text-lg text-warm-900">Padrón de Estudiantes Matriculados</h3>
          <p class="text-xs text-warm-500">Listado oficial de estudiantes con asistencia habilitada para este grupo.</p>
        </div>
        <span class="px-3 py-1 rounded-full text-xs font-bold bg-success-100 text-success-800 border border-success-200">
          {{ matriculadosActivos() ?? totalEstudiantes() ?? estudiantes().length }} de {{ curso()?.cupoMaximo ?? '—' }} Cupos
        </span>
      </div>

      <input
        type="search"
        data-testid="padron-busqueda"
        aria-label="Buscar estudiante por nombre o documento"
        placeholder="Buscar por nombre o documento..."
        [value]="busqueda()"
        (input)="onBuscar($event)"
        class="w-full px-3.5 py-2.5 bg-white border border-warm-200 rounded-xl text-sm text-warm-900 placeholder-warm-400 focus:outline-none focus:ring-2 focus:ring-primary-500/20 focus:border-primary-500"
      />

      <app-tabla-datos
        etiqueta="Padrón de estudiantes matriculados"
        [columnas]="4"
        anchoMinimo="40rem"
        [filasEsqueleto]="5"
        [cargando]="cargando()"
        [vacio]="estudiantes().length === 0"
        [mensajeVacio]="
          busqueda().trim()
            ? sinCoincidencias()
            : 'No hay estudiantes matriculados en este grupo actualmente.'
        "
        [paginada]="true"
        [totalItems]="totalEstudiantes() ?? estudiantes().length"
        [pagina]="pagina()"
        [tamanoPagina]="tamano()"
        [tamanosPagina]="tamanosPagina"
        (paginaChange)="paginaChange.emit($event)"
        (tamanoPaginaChange)="tamanoChange.emit($event)"
      >
        <thead>
          <tr>
            <th scope="col">Estudiante</th>
            <th scope="col">Documento</th>
            <th scope="col">Estado</th>
            <th scope="col" class="text-right"><span class="sr-only">Acciones</span></th>
          </tr>
        </thead>
        <tbody>
          @if (!cargando()) {
            @for (est of estudiantes(); track est.idEstudiante || est.studentId || est.id) {
              <tr data-testid="padron-fila">
                <td class="font-semibold text-warm-900">
                  {{ est.nombreCompleto || est.studentName || est.nombres + ' ' + est.apellidos }}
                </td>
                <td class="font-mono text-xs text-warm-600 whitespace-nowrap">
                  {{ est.documento || est.studentCode || est.numeroIdentificacion || 'N/A' }}
                </td>
                <td>
                  @if (esActivo(est)) {
                    <span class="px-2 py-0.5 text-xs font-bold rounded-full bg-success-100 text-success-800">Activo</span>
                  } @else {
                    <span class="px-2 py-0.5 text-xs font-bold rounded-full bg-warm-200 text-warm-700">
                      {{ est.nombreEstado || 'Inactivo' }}
                    </span>
                  }
                </td>
                <td class="text-right">
                  @if (esActivo(est)) {
                    <button
                      type="button"
                      data-accion="retirar"
                      (click)="retirar.emit(est)"
                      class="px-3 py-1.5 text-xs font-semibold rounded-lg text-danger-700 bg-danger-50 hover:bg-danger-100 border border-danger-200"
                    >
                      Retirar
                    </button>
                  }
                </td>
              </tr>
            }
          }
        </tbody>
      </app-tabla-datos>
    </div>
  `
})
export class TeacherGrupoEstudiantesComponent implements OnDestroy {
  /** TD-113: texto del catálogo para la búsqueda sin resultados. */
  protected readonly sinCoincidencias = (): string => mensajeUi('UI_TEACHER_GRUPOS_012');
  /** CIERRE-W1A: filas de la página vigente que entrega el servidor; el componente no recorta ni filtra el padrón. */
  estudiantes = input<EstudianteGrupoItem[]>([]);
  /** Total de matrículas que cumplen la búsqueda según el servidor; sin él se usa la longitud de `estudiantes`. */
  totalEstudiantes = input<number | null>(null);
  /** H-25: matrículas ACTIVAS del grupo según el servidor (lo que ocupa cupo); el padrón también lista a los retirados. */
  matriculadosActivos = input<number | null>(null);
  pagina = input<number>(1);
  tamano = input<number>(15);
  busqueda = input<string>('');
  cargando = input<boolean>(false);
  curso = input<Course | null>(null);

  /**
   * Tamaños de página del padrón. El tamaño inicial (15) lo fija el padre y lo pide al servidor, así que el selector
   * conserva los múltiplos de 12 para que el valor vigente siempre sea una de las opciones.
   */
  readonly tamanosPagina = [15, 30, 50];

  readonly paginaChange = output<number>();
  readonly tamanoChange = output<number>();
  /** Texto de búsqueda ya estabilizado (espera corta tras la última tecla); el padre lo envía al servidor. */
  readonly busquedaChange = output<string>();

  private readonly busqueda$ = new Subject<string>();
  private readonly busquedaSub: Subscription = this.busqueda$
    .pipe(debounceTime(300), distinctUntilChanged())
    .subscribe((texto) => this.busquedaChange.emit(texto));

  onBuscar(event: Event): void {
    this.busqueda$.next((event.target as HTMLInputElement).value.trim());
  }

  ngOnDestroy(): void {
    this.busquedaSub.unsubscribe();
  }

  /** HU051: el docente pide retirar a un estudiante activo (el padre abre el modal con el motivo). */
  readonly retirar = output<EstudianteGrupoItem>();

  /** Sin `codigoEstado` (forma heredada) se trata como activo; con él, solo 'A' es una matrícula activa. */
  esActivo(est: EstudianteGrupoItem): boolean {
    return !est?.codigoEstado || est.codigoEstado === 'A';
  }
}
