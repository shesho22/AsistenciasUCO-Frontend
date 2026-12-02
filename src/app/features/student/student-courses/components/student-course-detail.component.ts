import { HorasMinutosPipe } from '../../../../shared/pipes/horas-minutos.pipe';
import { FechaCivilPipe } from '../../../../shared/pipes/fecha-hora.pipes';
import { EmptyStateComponent } from '../../../../shared/components/empty-state/empty-state.component';
import { SemaforoAsistenciaComponent } from '../../../../shared/components/semaforo-asistencia/semaforo-asistencia.component';
import { Component, ChangeDetectionStrategy, input, output, inject, effect, OnDestroy } from '@angular/core';

import { Subscription } from 'rxjs';
import { AttendanceStatusBadgeComponent } from '../../../../shared/components/attendance-status-badge/attendance-status-badge.component';
import { SesionEstadoBadgeComponent } from '../../../../shared/components/sesion-estado-badge/sesion-estado-badge.component';
import { BadgeComponent, BadgeVariant } from '../../../../shared/components/badge/badge.component';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import {
  MateriaEstudianteItem,
  SesionMateriaDetalle,
  EstadoAsistenciaSesionEstudiante,
  EstadoTomaEstudiante,
  TomaSesionEstudiante,
} from '../../../../core/models/role-management.model';
import { LoadErrorState } from '../../../../core/api/errors/load-error.util';
import { CategoriaJustificacionItem } from '../../../../core/models/consultas-transversales.model';
import { TablaDatosComponent, TAMANO_PAGINA_TABLA, TAMANOS_PAGINA_TABLA } from '../../../../shared/components/tabla-datos/tabla-datos.component';
import { detalleExcusaSesion, etiquetaEstadoSesion } from '../../../../core/utils/estado-sesion-estudiante.util';
import { etiquetaResultadoAprobacion } from '../../../../core/utils/reclamo-estado.util';
import { MotivosJustificacionComponent } from './motivos-justificacion.component';
import { RealtimeService } from '../../../../core/realtime/realtime.service';
import { REALTIME_EVENT_TYPE } from '../../../../core/realtime/model/realtime-event.model';
import { ToastService } from '../../../../shared/components/toast/toast.component';

@Component({
    selector: 'app-student-course-detail',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FechaCivilPipe, HorasMinutosPipe, EmptyStateComponent, BadgeComponent, ButtonComponent, MotivosJustificacionComponent, SesionEstadoBadgeComponent, AttendanceStatusBadgeComponent, TablaDatosComponent, SemaforoAsistenciaComponent],
    template: `
    @if (materia()) {
      <div class="space-y-4">
        <!-- Barra Superior de Navegación "Atrás" -->
        <div class="superficie flex items-center justify-between p-4">
          <button
            type="button"
            (click)="back.emit()"
            class="inline-flex items-center gap-2 min-h-[44px] text-xs sm:text-sm font-semibold text-warm-700 hover:text-warm-950 bg-warm-50 hover:bg-warm-100 border border-warm-200 px-3.5 py-2 rounded-xl transition-all shadow-xs"
          >
            <svg class="w-4 h-4 text-warm-500" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Volver a Mis Materias
          </button>

          <span class="text-xs font-mono font-bold px-2.5 py-1 rounded-md bg-warm-100 text-warm-800">
            @if (materia()?.codigo) {
              <span>{{ materia()?.codigo }} • </span>
            }
            <span>{{ materia()?.grupo }}</span>
          </span>
        </div>

        <!-- Ficha Resumen de la Asignatura -->
        <div class="superficie p-4 grid grid-cols-1 md:grid-cols-4 gap-4">
          <div class="md:col-span-3 space-y-2">
            <div class="flex items-center gap-2">
              @if (materia()?.creditos) {
                <span class="text-xs font-semibold px-2 py-0.5 rounded bg-primary-50 text-primary-800 border border-primary-200">
                  {{ materia()?.creditos }} Créditos
                </span>
              }
              @if (materia()?.caracter) {
                <span data-testid="detalle-caracter" class="text-xs font-semibold px-2 py-0.5 rounded bg-warm-100 text-warm-800">{{ materia()?.caracter }}</span>
              }
              @if (materia()?.estadoMatricula === 'CI') {
                <span
                  data-testid="badge-estado-matricula"
                  class="px-2.5 py-0.5 rounded-full text-xs font-semibold bg-danger-50 text-danger-800 border border-danger-200"
                >
                  Cancelado por inasistencia
                </span>
              } @else if (materia()?.estado) {
                <app-badge [variant]="getBadgeVariant(materia()!.estado)">
                  {{ materia()?.estado }}
                </app-badge>
              }
            </div>
            <h2 class="font-serif font-bold text-2xl text-warm-900">
              {{ materia()?.nombre }}
            </h2>
            <div class="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs text-warm-600 pt-2 border-t border-warm-100">
              <div>
                <span class="text-warm-400 block text-xs">Docente</span>
                <strong class="text-warm-800">{{ materia()?.docente ?? 'No informado' }}</strong>
              </div>
              <div>
                <span class="text-warm-400 block text-xs">Horario Asignado</span>
                <strong class="text-warm-800">{{ materia()?.horario ?? 'No informado' }}</strong>
              </div>
            </div>
          </div>

          <!-- Métricas de Asistencia (solo con fuente autoritativa) -->
          <div class="p-4 rounded-xl bg-warm-50 border border-warm-100 flex flex-col justify-between text-center">
            @if (materia()?.indicadores; as ind) {
              <div>
                <span class="text-xs text-warm-500 font-medium">Inasistencia (por horas)</span>
                <p class="text-3xl font-serif font-bold text-primary-800 my-1" data-testid="detalle-porcentaje-inasistencia">{{ ind.porcentajeInasistencia }}%</p>
                <app-semaforo-asistencia [codigoPermanencia]="ind.codigoPermanencia" [porcentaje]="ind.porcentajeInasistencia" />
                <app-attendance-status-badge [codigoPermanencia]="ind.codigoPermanencia" />
              </div>
              <div class="text-xs text-warm-500 space-y-0.5 border-t border-warm-200/80 pt-2">
                <p data-testid="detalle-horas">{{ ind.horasFalta | horasMinutos }} de falta de @if (materia()?.horasProgramadas) {{{ materia()?.horasProgramadas | horasMinutos }} programadas} @else {{{ ind.horasDictadas | horasMinutos }} dictadas}</p>
                <p>{{ ind.horasExcusa | horasMinutos }} con excusa</p>
                <p>Advertencia desde {{ ind.umbralAdvertencia }}% · pérdida desde {{ ind.umbralPerdida }}%</p>
              </div>
            } @else {
              <div data-testid="detalle-asistencia-no-disponible">
                <span class="text-xs text-warm-500 font-medium">Asistencia Acumulada</span>
                <p class="text-base font-serif font-bold text-warm-500 my-2">No disponible</p>
                <p class="text-xs text-warm-400">El sistema aún no expone tu asistencia consolidada.</p>
              </div>
            }
          </div>
        </div>

        <!-- HU016: motivos posibles para justificar una inasistencia o llegada tarde -->
        <app-motivos-justificacion [categorias]="categorias()" />

        <!-- Tabla Completa de Sesiones de Clase -->
        <div class="superficie overflow-hidden">
          <div class="p-5 border-b border-warm-100 flex items-center justify-between">
            <div>
              <h3 class="font-serif font-bold text-lg text-warm-900">Historial Detallado de Sesiones</h3>
              <p class="text-xs text-warm-500">Listado cronológico de clases, estados y novedades de asistencia.</p>
            </div>
            @if (!loading() && !error()) {
              <span class="text-xs font-bold px-2.5 py-1 rounded-full bg-warm-100 text-warm-700" data-testid="conteo-sesiones">
                {{ totalSesiones() }} {{ totalSesiones() === 1 ? 'sesión' : 'sesiones' }}
              </span>
            }
          </div>

          @if (error() && !loading()) {
            <div class="p-10 text-center space-y-3" role="alert" data-testid="sesiones-error">
              <p class="text-sm font-bold text-danger-800">{{ error()!.titulo }}</p>
              <p class="text-xs text-warm-600">{{ error()!.mensaje }}</p>
              @if (error()!.kind !== 'IDENTIFICADOR') {
                <app-button variant="secondary" size="sm" (clicked)="retry.emit()">Reintentar</app-button>
              }
            </div>
          } @else if (!loading() && sesiones().length === 0) {
            <div data-testid="sesiones-vacio">
              <app-empty-state
                title="No hay sesiones registradas para este grupo."
                causa="Tu docente aún no ha programado sesiones; aparecerán aquí cuando lo haga."
              />
            </div>
          } @else {
            <app-tabla-datos
              class="p-3 sm:p-4"
              etiqueta="Historial de sesiones"
              [columnas]="6"
              anchoMinimo="64rem"
              [cargando]="loading()"
              [paginada]="!loading()"
              [totalItems]="totalSesiones()"
              [pagina]="pagina()"
              [tamanoPagina]="tamano()"
              [tamanosPagina]="tamanosPagina"
              (paginaChange)="paginaCambiada.emit($event)"
              (tamanoPaginaChange)="tamanoCambiado.emit($event)"
            >
              <thead>
                <tr>
                  <th scope="col">Sesión</th>
                  <th scope="col">Fecha y horario</th>
                  <th scope="col">Asistencia</th>
                  <th scope="col">Tomas</th>
                  <th scope="col">Plazo y reclamo</th>
                  <th scope="col"><span class="sr-only">Acciones</span></th>
                </tr>
              </thead>
              <tbody>
                @if (!loading()) {
                  @for (sesion of sesiones(); track sesion.id) {
                    <tr class="align-top" [attr.data-testid]="'sesion-' + sesion.id">
                      <td class="min-w-[12rem]">
                        <span class="text-xs font-mono font-bold px-2 py-0.5 rounded-md bg-warm-100 text-warm-800 whitespace-nowrap">
                          Sesión #{{ sesion.numeroSesion }}
                        </span>
                        <p class="mt-1 font-semibold text-sm text-warm-900 leading-snug">{{ sesion.tema }}</p>
                      </td>
                      <td class="whitespace-nowrap text-xs text-warm-600">
                        <span class="block font-medium text-warm-800">{{ sesion.fecha | fechaCivil }}</span>
                        <span
                          class="block"
                          [attr.title]="sesion.temporalidad === 'SIN_ZONA' ? 'El servidor entregó la hora sin zona horaria; se muestra sin convertir.' : null"
                        >{{ sesion.horario }}{{ sesion.temporalidad === 'SIN_ZONA' ? ' (sin zona)' : '' }}</span>
                        @if (sesion.horasSesion !== undefined) {
                          <span class="block text-warm-500" data-testid="sesion-horas">{{ sesion.horasSesion | horasMinutos }}</span>
                        }
                      </td>
                      <td>
                        <div class="flex flex-wrap items-center gap-1.5">
                          @if (sesion.estado === 'CANCELADA') {
                            <app-sesion-estado-badge [estado]="sesion.estado" [cancelacion]="sesion.cancelacion" />
                          } @else if (sesion.estadoAsistencia !== 'NO_DISPONIBLE') {
                            <app-badge
                              [variant]="getAsistenciaBadgeVariant(sesion.estadoAsistencia)"
                              size="md"
                              [attr.title]="sesion.estadoAsistencia === 'PARCIAL' ? 'Asististe a una parte de la clase: en alguna toma quedaste ausente.' : null"
                              [attr.data-testid]="'estado-' + sesion.id"
                            >
                              {{ etiquetaEstado(sesion) }}
                            </app-badge>
                            @if (detalleExcusa(sesion); as excusa) {
                              <span class="text-xs text-warm-600" data-testid="sesion-excusa">· {{ excusa }}</span>
                            }
                          } @else {
                            <span
                              class="text-xs font-medium px-2.5 py-1 rounded-lg border border-warm-200 bg-warm-50 text-warm-500"
                              data-testid="estado-no-disponible"
                              title="Aún no hay un registro de asistencia confirmado para esta sesión; no se puede radicar revisión."
                            >Sin registro</span>
                          }
                        </div>
                      </td>
                      <td class="min-w-[14rem] text-xs">
                        @if (sesion.estado !== 'CANCELADA' && sesion.tomas.length > 0) {
                          <details [attr.data-testid]="'tomas-' + sesion.id" [open]="tomasAbiertas(sesion)">
                            <summary class="cursor-pointer min-h-[32px] inline-flex items-center font-semibold text-primary-800">
                              Tomas ({{ sesion.tomas.length }})
                            </summary>
                            <ul class="mt-1 space-y-1">
                              @for (toma of sesion.tomas; track toma.idToma) {
                                <li
                                  class="flex flex-wrap items-center gap-x-2 gap-y-1 rounded-md border border-warm-200 bg-warm-50 px-2 py-1"
                                  [attr.data-testid]="'toma-' + toma.idToma"
                                >
                                  <span class="font-semibold text-warm-900">Toma {{ toma.numero }} · {{ toma.horaPuntoControl }}</span>
                                  <span [class]="clasesEstadoToma(toma.estado)" class="font-medium" data-testid="toma-estado">{{ etiquetaEstadoToma(toma.estado) }}</span>
                                  @if (toma.estadoSolicitudRevision; as solicitud) {
                                    <span [class]="getReclamoStatusClasses(solicitud)" class="font-bold px-2 py-0.5 rounded-md border" data-testid="toma-reclamo">
                                      {{ etiquetaReclamoToma(toma) }}
                                    </span>
                                  } @else if (toma.reclamable && sesion.plazoJustificacionVigente !== false && materia()?.estadoMatricula !== 'CI') {
                                    <button
                                      type="button"
                                      data-testid="btn-reclamar-toma"
                                      [attr.aria-label]="'Reclamar la toma ' + toma.numero + ' de la sesión ' + sesion.numeroSesion"
                                      (click)="startClaimToma.emit({ sesion, toma })"
                                      class="inline-flex items-center justify-center min-h-[32px] px-2.5 py-1 text-xs font-semibold rounded-lg border border-primary-300 bg-primary-50 text-primary-900 hover:bg-primary-100"
                                    >Reclamar esta toma</button>
                                  }
                                </li>
                              }
                            </ul>
                          </details>
                        } @else {
                          <span class="text-warm-400" aria-hidden="true">—</span>
                        }
                      </td>
                      <td class="min-w-[14rem] text-xs space-y-1.5">
                        @if (sesion.estado !== 'CANCELADA' && textoPlazo(sesion); as plazo) {
                          <p
                            class="font-medium"
                            [class.text-warm-600]="sesion.plazoJustificacionVigente !== false"
                            [class.text-danger-700]="sesion.plazoJustificacionVigente === false"
                            [id]="'plazo-' + sesion.id"
                            data-testid="sesion-plazo"
                          >{{ plazo }}</p>
                        }
                        @if (sesion.estadoReclamo) {
                          <span
                            [class]="getReclamoStatusClasses(sesion.estadoReclamo)"
                            class="inline-block text-xs font-bold px-2 py-0.5 rounded-md border"
                          >
                            {{ sesion.estadoReclamo === 'RETIRADA' ? 'Retirada' : 'Reclamo ' + sesion.estadoReclamo }}
                          </span>
                        } @else if (sesion.tomas.length === 0 && sesion.solicitudRevision) {
                          <span
                            class="inline-block text-xs font-bold px-2 py-0.5 rounded-md border border-warm-200 bg-warm-50 text-warm-700"
                            data-testid="solicitud-existente"
                          >Solicitud de revisión: {{ etiquetaSolicitud(sesion.solicitudRevision) }}</span>
                        }
                        @if (sesion.justificacionEstudiante) {
                          <div class="space-y-1 text-warm-700">
                            @if (sesion.categoriaReclamo || sesion.soporteAdjuntoNombre) {
                              <div class="flex flex-wrap items-center gap-1.5">
                                @if (sesion.categoriaReclamo) {
                                  <span class="px-2 py-0.5 rounded-md bg-warning-100/80 text-warning-900 font-semibold text-xs">
                                    {{ sesion.categoriaReclamo }}
                                  </span>
                                }
                                @if (sesion.soporteAdjuntoNombre) {
                                  <span class="inline-flex items-center gap-1 text-primary-700 font-medium text-xs bg-primary-50 px-2 py-0.5 rounded-md border border-primary-200/60">
                                    <svg class="w-3 h-3" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                      <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M15.172 7l-6.586 6.586a2 2 0 102.828 2.828l6.414-6.586a4 4 0 00-5.656-5.656l-6.415 6.585a6 6 0 108.486 8.486L20.5 13" />
                                    </svg>
                                    {{ sesion.soporteAdjuntoNombre }}
                                  </span>
                                }
                              </div>
                            }
                            <p class="italic text-warm-800">
                              <strong class="font-semibold text-warm-900">Justificación enviada:</strong> "{{ sesion.justificacionEstudiante }}"
                            </p>
                          </div>
                        }
                        @if (sesion.respuestaDocente) {
                          <p class="text-primary-900">
                            <strong class="text-primary-800">Respuesta del docente:</strong> "{{ sesion.respuestaDocente }}"
                          </p>
                        }
                      </td>
                      <td class="text-right whitespace-nowrap">
                        @if (sesion.estadoReclamo === 'PENDIENTE') {
                          <button
                            type="button"
                            (click)="withdrawClaim.emit(sesion)"
                            class="inline-flex items-center gap-1 px-2.5 py-1 text-xs font-medium text-danger-700 bg-danger-50 hover:bg-danger-100 border border-danger-200 rounded-lg transition-colors"
                            title="Retirar solicitud de revisión pendiente"
                          >
                            <svg class="w-3.5 h-3.5" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M19 7l-.867 12.142A2 2 0 0116.138 21H7.862a2 2 0 01-1.995-1.858L5 7m5 4v6m4-6v6m1-10V4a1 1 0 00-1-1h-4a1 1 0 00-1 1v3M4 7h16" />
                            </svg>
                            Retirar
                          </button>
                        } @else if (!sesion.estadoReclamo && !(sesion.tomas.length === 0 && sesion.solicitudRevision)) {
                          @if (sesion.tomas.length === 0 && sesion.reclamable && sesion.estado !== 'CANCELADA' && sesion.plazoJustificacionVigente === false) {
                            <button
                              type="button"
                              aria-disabled="true"
                              title="El plazo para justificar esta inasistencia ya no está vigente."
                              [attr.aria-describedby]="'plazo-' + sesion.id"
                              class="inline-flex items-center justify-center min-h-[36px] px-3 py-1.5 text-xs font-medium rounded-xl border border-warm-200 bg-warm-100 text-warm-500 cursor-not-allowed"
                              data-testid="radicar-bloqueado"
                            >Radicar Reclamo</button>
                          } @else if (sesion.tomas.length === 0 && sesion.reclamable && sesion.estado !== 'CANCELADA' && materia()?.estadoMatricula !== 'CI') {
                            <app-button
                              variant="primary"
                              size="sm"
                              data-testid="btn-iniciar-reclamo"
                              (clicked)="startClaim.emit(sesion)"
                            >
                              <svg class="w-3.5 h-3.5 mr-1" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                                <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 9v2m0 4h.01m-6.938 4h13.856c1.54 0 2.502-1.667 1.732-3L13.732 4c-.77-1.333-2.694-1.333-3.464 0L3.34 16c-.77 1.333.192 3 1.732 3z" />
                              </svg>
                              Radicar Reclamo
                            </app-button>
                          }
                        }
                      </td>
                    </tr>
                  }
                }
              </tbody>
            </app-tabla-datos>
          }
        </div>
      </div>
    }
  `
})
export class StudentCourseDetailComponent implements OnDestroy {
  private readonly realtime = inject(RealtimeService, { optional: true });
  private readonly toast = inject(ToastService, { optional: true });
  private subRealtime?: Subscription;

  materia = input<MateriaEstudianteItem | null>(null);
  /** Pagina actual de sesiones tal como la entrega el backend (ya ordenada y filtrada por grupo). */
  sesiones = input<SesionMateriaDetalle[]>([]);
  /** Total de sesiones del grupo (del backend, no el de la pagina). */
  totalSesiones = input<number>(0);
  pagina = input<number>(1);
  tamano = input<number>(TAMANO_PAGINA_TABLA);
  /** El backend acepta cualquier tamano hasta PAGINACION/TAMANO_MAXIMO (100): se ofrecen 15/30/50 (bloque E). */
  readonly tamanosPagina = [...TAMANOS_PAGINA_TABLA];
  /** HU016: catálogo de motivos de justificación (solo consulta). */
  categorias = input<CategoriaJustificacionItem[]>([]);
  loading = input<boolean>(false);
  error = input<LoadErrorState | null>(null);

  constructor() {
    effect(() => {
      const mat = this.materia();
      const grupoId = mat?.idGrupo;
      const estadoMatricula = mat?.estadoMatricula;

      if (!this.realtime || !grupoId) {
        return;
      }

      if (estadoMatricula === 'CI') {
        return;
      }

      this.iniciarRealtime(grupoId);
    });
  }

  private iniciarRealtime(grupoId: string): void {
    if (!this.realtime) return;
    this.subRealtime?.unsubscribe();
    this.realtime.startForGroup(grupoId);

    const sub = new Subscription();

    // PERF-EST-MM: la recarga al reconectar el canal la hace solo el contenedor (StudentCoursesComponent); repetirla aquí
    // pedía las sesiones dos veces en cada reconexión.
    const events$ = this.realtime.events ? this.realtime.events() : this.realtime.listenType?.(REALTIME_EVENT_TYPE.ASISTENCIAS_SESION_ACTUALIZADAS);
    if (events$) {
      sub.add(
        events$.subscribe((evt) => {
          if (!evt) return;
          if (
            evt.type === REALTIME_EVENT_TYPE.ASISTENCIAS_SESION_ACTUALIZADAS ||
            evt.type === REALTIME_EVENT_TYPE.REVISION_CANCELACION_RESOLUCION ||
            evt.type === REALTIME_EVENT_TYPE.REVISION_CANCELACION_RESUELTA
          ) {
            this.retry.emit();
          } else if (evt.type === REALTIME_EVENT_TYPE.ALERTA_INASISTENCIA) {
            if (this.toast) {
              const msg =
                (evt.payload as { mensaje?: string } | null | undefined)?.mensaje ||
                'Se ha generado una alerta sobre tu porcentaje de inasistencia.';
              this.toast.warning(msg);
            }
            this.retry.emit();
          }
        })
      );
    }

    this.subRealtime = sub;
  }

  ngOnDestroy(): void {
    this.subRealtime?.unsubscribe();
    if (this.realtime) {
      this.realtime.stop();
    }
  }

  /** El padre pide la pagina al backend; esta vista no ordena ni pagina sesiones (CIERRE-W2B). */
  paginaCambiada = output<number>();
  tamanoCambiado = output<number>();

  retry = output<void>();
  back = output<void>();
  startClaim = output<SesionMateriaDetalle>();
  /** Reclamo de una toma concreta (`tomaId` viaja en la radicación). */
  startClaimToma = output<{ sesion: SesionMateriaDetalle; toma: TomaSesionEstudiante }>();
  withdrawClaim = output<SesionMateriaDetalle>();

  getBadgeVariant(estado: MateriaEstudianteItem['estado'] | undefined): BadgeVariant {
    switch (estado) {
      case 'Al día':
        return 'success';
      case 'Riesgo':
        return 'warning';
      case 'Crítico':
        return 'danger';
      default:
        return 'neutral';
    }
  }

  /** CULM-001 D.1: texto del plazo de justificacion; `null` si el backend no lo informo (despliegue anterior). */
  textoPlazo(sesion: SesionMateriaDetalle): string | null {
    const fecha = sesion.fechaLimiteJustificacionLocal;
    if (sesion.plazoJustificacionVigente === false) {
      return fecha ? `Plazo vencido · venció el ${fecha}` : 'Sin plazo';
    }
    return fecha ? `Justificable hasta ${fecha}` : null;
  }

  /** "Presente", "Ausente", "Justificada" o "Parcial: X de Y minutos" (lo calcula el backend). */
  etiquetaEstado(sesion: SesionMateriaDetalle): string {
    return etiquetaEstadoSesion(sesion.estadoAsistencia, sesion);
  }

  detalleExcusa(sesion: SesionMateriaDetalle): string {
    return detalleExcusaSesion(sesion);
  }

  /** Las tomas se despliegan solas cuando hay algo que reclamar o la asistencia es parcial. */
  tomasAbiertas(sesion: SesionMateriaDetalle): boolean {
    return sesion.estadoAsistencia === 'PARCIAL' || sesion.tomas.some((t) => t.reclamable);
  }

  etiquetaEstadoToma(estado: EstadoTomaEstudiante): string {
    switch (estado) {
      case 'PRESENTE':
        return 'Presente';
      case 'AUSENTE':
        return 'Ausente';
      case 'JUSTIFICADA':
        return 'Justificada';
      default:
        return 'Sin registro';
    }
  }

  clasesEstadoToma(estado: EstadoTomaEstudiante): string {
    switch (estado) {
      case 'PRESENTE':
        return 'text-success-800';
      case 'AUSENTE':
        return 'text-danger-700';
      case 'JUSTIFICADA':
        return 'text-info-700';
      default:
        return 'text-warm-600';
    }
  }

  /** "Reclamo pendiente", "Reclamo rechazado" o "Reclamo aprobado: estuvo presente / ausencia justificada". */
  etiquetaReclamoToma(toma: TomaSesionEstudiante): string {
    if (toma.estadoSolicitudRevision === 'APROBADA') {
      const resultado = etiquetaResultadoAprobacion(toma.resultadoAprobacion);
      return resultado ? resultado.replace('Aprobado', 'Reclamo aprobado') : 'Reclamo aprobado';
    }
    switch (toma.estadoSolicitudRevision) {
      case 'PENDIENTE':
        return 'Reclamo pendiente';
      case 'RECHAZADA':
        return 'Reclamo rechazado';
      case 'RETIRADA':
        return 'Reclamo retirado';
      default:
        return 'Reclamo en trámite';
    }
  }

  etiquetaSolicitud(estado: NonNullable<SesionMateriaDetalle['solicitudRevision']>): string {
    switch (estado) {
      case 'PENDIENTE':
        return 'pendiente';
      case 'APROBADA':
        return 'aprobada';
      case 'RECHAZADA':
        return 'rechazada';
      case 'RETIRADA':
        return 'retirada';
      default:
        return 'en trámite';
    }
  }

  getAsistenciaBadgeVariant(estado: EstadoAsistenciaSesionEstudiante): BadgeVariant {
    switch (estado) {
      case 'PRESENTE':
        return 'success';
      case 'RETARDO':
        return 'warning';
      case 'AUSENTE':
        return 'danger';
      case 'JUSTIFICADA':
        return 'info';
      case 'PARCIAL':
        return 'warning';
      default:
        return 'neutral';
    }
  }

  getReclamoStatusClasses(estado: string): string {
    switch (estado) {
      case 'APROBADA':
        return 'bg-success-50 text-success-800 border-success-200';
      case 'RECHAZADA':
        return 'bg-danger-50 text-danger-800 border-danger-200';
      case 'RETIRADA':
        return 'bg-warm-100 text-warm-700 border-warm-200';
      default:
        return 'bg-warning-50 text-warning-800 border-warning-200';
    }
  }
}
