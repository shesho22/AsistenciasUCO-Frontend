import { Component, ChangeDetectionStrategy, computed, input, output } from '@angular/core';

import { BadgeComponent } from '../../../../shared/components/badge/badge.component';
import { ActionMenuComponent, ActionMenuItem } from '../../../../shared/components/action-menu/action-menu.component';
import { ButtonComponent } from '../../../../shared/components/button/button.component';
import { FormSelectComponent, SelectOption } from '../../../../shared/components/form-select/form-select.component';
import { Course } from '../../../../core/models/course.model';
import { ClassSession } from '../../../../core/models/attendance.model';

@Component({
    selector: 'app-attendance-control-header',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [BadgeComponent, ButtonComponent, FormSelectComponent, ActionMenuComponent],
    host: {
        class: 'block w-full'
    },
    template: `
    <div class="space-y-4">
      @if (!sessionsEnabled() || !attendanceEnabled()) {
        <p class="text-xs text-warm-600 bg-warm-100 border border-warm-200 rounded-xl px-4 py-2" role="status">
          Las sesiones y la toma de asistencia están temporalmente deshabilitadas. La matrícula de estudiantes continúa disponible.
        </p>
      }

      <header class="superficie p-4 sm:p-5 space-y-4">
        <!-- Fila Superior: Título + Botones de Gestión -->
        <div class="flex flex-col lg:flex-row lg:items-center justify-between gap-3 border-b border-warm-100 pb-3.5">
          <div>
            <div class="flex flex-wrap items-center gap-1.5 sm:gap-2 mb-1">
              @if (showBackButton()) {
                <button
                  type="button"
                  (click)="backToOverview.emit()"
                  class="inline-flex items-center gap-1.5 text-xs font-bold text-primary-700 hover:text-primary-900 bg-primary-50 hover:bg-primary-100 px-2.5 py-1 rounded-lg border border-primary-200 transition-colors shadow-2xs"
                  title="Volver a la información y cronograma de sesiones de este grupo"
                >
                  <svg class="w-3.5 h-3.5 text-primary-700" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  <span>Volver al Grupo</span>
                </button>
                <span class="text-xs text-warm-300">•</span>
              } @else {
                <!-- Botón Volver a la Lista de Todos los Grupos (Solo en vista Overview) -->
                <button
                  type="button"
                  (click)="backToGroups.emit()"
                  class="inline-flex items-center gap-1.5 text-xs font-bold text-warm-700 hover:text-warm-950 bg-warm-100 hover:bg-warm-200 px-2.5 py-1 rounded-lg border border-warm-200 transition-colors shadow-2xs"
                  title="Volver a la vista general de todos los grupos"
                >
                  <svg class="w-3.5 h-3.5 text-warm-600" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
                  </svg>
                  <span>Ver Todos los Grupos</span>
                </button>
                <span class="text-xs text-warm-300">•</span>
              }
              @if (!sessionsEnabled() || !attendanceEnabled()) {
                <app-badge variant="neutral" size="sm">Sesiones deshabilitadas</app-badge>
              }
              <span class="text-xs font-bold text-warm-500 uppercase tracking-widest">
                {{ currentCourse()?.code ? currentCourse()?.code + ' • ' : '' }}{{ currentCourse()?.section }}
              </span>
            </div>
            <h1 class="font-serif text-xl sm:text-2xl font-bold text-warm-900 tracking-tight">
              Control de Asistencia
            </h1>
          </div>

          <div class="flex flex-wrap items-center gap-2">
            @if (selectedCourseId()) {
              <!-- Reporte de solo lectura (una fila por estudiante y sesion); no es una plantilla para cargar datos (DEC-074). -->
              <app-button
                variant="secondary"
                size="sm"
                title="Descarga un reporte de solo lectura con la asistencia de cada estudiante en cada sesión del grupo."
                [loading]="exportingExcel()"
                [disabled]="exportingExcel()"
                (clicked)="exportExcel.emit()"
              >
                <svg class="w-4 h-4 mr-1 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24" aria-hidden="true">
                  <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M4 16v2a2 2 0 002 2h12a2 2 0 002-2v-2M12 4v12m0 0l-4-4m4 4l4-4" />
                </svg>
                Exportar asistencia (Excel)
              </app-button>
            }
            <!-- Botones contextuales de la sesión activa: Visibles SOLO en modo DETALLE -->
            @if (isDetailMode()) {
              @if (bulkActions()) {
                <app-button variant="primary" size="sm" [disabled]="bulkDisabled()" (clicked)="markAllPresent.emit()">
                  <svg class="w-4 h-4 mr-1 text-warm-950 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
                    <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M5 13l4 4L19 7" />
                  </svg>
                  Todos Presentes
                </app-button>
                <app-action-menu label="Más acciones de la sesión" [items]="accionesSesion()" (selected)="alElegirAccion($event)" />
              } @else {
                <app-button variant="secondary" size="sm" [disabled]="proyeccionDeshabilitada()" (clicked)="openProjection.emit()">
                  Proyectar QR
                </app-button>
              }
            }
          </div>
        </div>

        <!-- Fila Inferior: Selectores de Curso y Sesión contextualmente adaptados -->
        <div class="grid grid-cols-1 md:grid-cols-12 gap-3 items-center text-xs">
          <!-- Selector de Grupo / Asignatura -->
          <div [class]="isDetailMode() ? 'md:col-span-6' : 'md:col-span-12'">
            <app-form-select
              [options]="courseOptions()"
              [value]="selectedCourseId()"
              (valueChange)="courseChange.emit($event)"
            ></app-form-select>
          </div>

          <!-- Selector de Sesión: Visible SOLO en modo DETALLE para saltos rápidos entre clases -->
          @if (isDetailMode()) {
            <div class="md:col-span-6">
              <app-form-select
                [options]="sessionOptions()"
                [value]="selectedSessionId()"
                [disabled]="!sessionsEnabled()"
                (valueChange)="sessionChange.emit($event)"
              ></app-form-select>
            </div>
          }

        </div>
      </header>

      @if (isDetailMode() && sessions().length === 0 && selectedCourseId() && !isLoadingSession()) {
        <div class="bg-white p-8 rounded-2xl border border-dashed border-warm-300 text-center space-y-3 shadow-warm-xs">
          <div class="w-12 h-12 rounded-full bg-primary-50 text-primary-700 flex items-center justify-center mx-auto">
            <svg class="w-6 h-6" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M8 7V3m8 4V3m-9 8h10M5 21h14a2 2 0 002-2V7a2 2 0 00-2-2H5a2 2 0 00-2 2v12a2 2 0 002 2z" />
            </svg>
          </div>
          <h3 class="font-serif font-bold text-base text-warm-900">No hay sesiones programadas para este grupo</h3>
          <p class="text-xs text-warm-600 max-w-md mx-auto">
            Programa la primera sesión de clase ahora mismo para comenzar a registrar la asistencia de tus alumnos.
          </p>
          <app-button variant="primary" size="md" (clicked)="openNewSession.emit()">
            <svg class="w-4 h-4 mr-1.5" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M12 4v16m8-8H4" />
            </svg>
            Programar Primera Sesión
          </app-button>
        </div>
      }
    </div>
  `
})
export class AttendanceControlHeaderComponent {
  sessionsEnabled = input<boolean>(true);
  attendanceEnabled = input<boolean>(true);
  isSaving = input<boolean>(false);
  currentCourse = input<Course | null | undefined>(null);
  currentSession = input<ClassSession | null | undefined>(null);
  courseOptions = input<SelectOption[]>([]);
  sessionOptions = input<SelectOption[]>([]);
  selectedCourseId = input<string>('');
  selectedSessionId = input<string>('');
  sessions = input<ClassSession[]>([]);
  isLoadingSession = input<boolean>(false);
  /** Descarga en curso del reporte de asistencia (Excel, solo lectura): el botón muestra el estado de carga y no admite doble clic. */
  exportingExcel = input<boolean>(false);
  showBackButton = input<boolean>(false);
  isDetailMode = input<boolean>(false);
  /** SES-01: la sesión mostrada está activa ([inicio, fin) sobre instantes v2 confirmados). */
  attendanceWindowOpen = input<boolean>(true);
  /** Los botones de marcado masivo son los de la sesión sin tomas; con tomas, cada toma tiene su propia barra de acciones. */
  bulkActions = input<boolean>(true);

  // Marcado masivo: features + guardado en curso + existencia de sesión + ventana activa (SES-01).
  bulkDisabled = computed(
    () =>
      !this.sessionsEnabled() ||
      !this.attendanceEnabled() ||
      this.isSaving() ||
      !this.currentSession() ||
      !this.attendanceWindowOpen()
  );

  protected proyeccionDeshabilitada = computed(
    () => !this.selectedCourseId() || !this.selectedSessionId() || !this.attendanceWindowOpen()
  );

  /** Acciones secundarias de la sesion: el marcado masivo "ausentes" es destructivo y la proyeccion es ocasional. */
  protected accionesSesion = computed<ActionMenuItem[]>(() => [
    { id: 'ausentes', label: 'Todos con falta', danger: true, disabled: this.bulkDisabled() },
    { id: 'proyectar', label: 'Proyectar QR', disabled: this.proyeccionDeshabilitada() },
  ]);

  protected alElegirAccion(id: string): void {
    if (id === 'ausentes') this.markAllAbsent.emit();
    else if (id === 'proyectar') this.openProjection.emit();
  }

  markAllPresent = output<void>();
  markAllAbsent = output<void>();
  openEnrollment = output<void>();
  openNewSession = output<void>();
  openProjection = output<void>();
  exportExcel = output<void>();
  courseChange = output<string>();
  sessionChange = output<string>();
  backToOverview = output<void>();
  backToGroups = output<void>();
}
