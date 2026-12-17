import {
  Component,
  signal,
  computed,
  inject,
  OnInit,
  DestroyRef,
  ChangeDetectionStrategy,
} from '@angular/core';
import { CommonModule } from '@angular/common';
import { timer } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { AuthService } from '../../../core/services/auth.service';
import { CourseService } from '../../../core/services/course.service';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { DeanManagementService } from '../../../core/services/dean-management.service';
import { DeanIndicatorsService } from '../../../core/services/dean-indicators.service';
import { CoordinatorIndicatorsService } from '../../../core/services/coordinator-indicators.service';
import { CoordinadorSesionesService } from '../../../core/services/coordinador-sesiones.service';
import { CoordinatorProgramService } from '../../../core/services/coordinator-program.service';
import { AdminIndicatorsService } from '../../../core/services/admin-indicators.service';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { soloMatriculasActivas } from '../../../core/utils/matricula-activa.util';
import { StudentManagementService } from '../../../core/services/student-management.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { SesionCalendarioService } from '../../../core/services/sesion-calendario.service';
import { SesionCalendario } from '../../../core/models/sesion-calendario.model';
import { sumarDias } from '../../../core/utils/semana.util';
import { TeacherGruposResumenService } from '../../../core/services/teacher-grupos-resumen.service';
import { KpisInstitucion } from '../../../core/models/admin-indicators.model';
import { KpisDecano } from '../../../core/models/dean-indicators.model';
import { KpisCoordinador } from '../../../core/models/coordinator-indicators.model';
import { EstadoIndicadores } from '../../../core/utils/cifra-indicador';
import { Course } from '../../../core/models/course.model';
import { ListadoPaginado } from '../../../shared/utils/listado-paginado';
import { TAMANO_PAGINA_TABLA } from '../../../shared/components/tabla-datos/tabla-datos.component';
import { UserRole, sinEntidadAsignada } from '../../../core/models/user.model';
import { SinEntidadAsignadaComponent } from '../../../shared/components/sin-entidad-asignada/sin-entidad-asignada.component';
import {
  DecanoItem,
  CoordinadorItem,
  DocenteItem,
  PlanEstudioItem,
  MateriaEstudianteItem,
  ResumenMateriasEstudiante,
  HorarioDocenteItem,
  HorarioItem,
} from '../../../core/models/role-management.model';
import {
  ProximaClaseInfo,
  ClaseHorarioItem,
  calcularProximaClaseDesdeItems,
  parseScheduleString,
} from './utils/proxima-clase.util';

// Componentes Desacoplados por Rol
import { OverviewHeroComponent } from './components/overview-hero.component';
import { OverviewAdminComponent } from './components/overview-admin.component';
import { OverviewDeanComponent } from './components/overview-dean.component';
import { OverviewCoordinatorComponent } from './components/overview-coordinator.component';
import { OverviewTeacherComponent } from './components/overview-teacher.component';
import { OverviewStudentComponent } from './components/overview-student.component';
import { SessionTimeZoneService } from '../../../core/services/session-timezone.service';

@Component({
  selector: 'app-overview',
  changeDetection: ChangeDetectionStrategy.OnPush,
  imports: [
    CommonModule,
    OverviewHeroComponent,
    OverviewAdminComponent,
    OverviewDeanComponent,
    SinEntidadAsignadaComponent,
    OverviewCoordinatorComponent,
    OverviewTeacherComponent,
    OverviewStudentComponent,
  ],
  template: `
    @if (user(); as usuario) {
    <div class="flex flex-col gap-4 animate-fade-in">
      <!-- 1. Hero Banner Adaptativo -->
      <app-overview-hero
        [userRole]="userRole()"
        [userName]="usuario.name"
        [institutionName]="usuario.institutionName"
        [department]="usuario.department"
        [pendingClaimsCount]="pendingClaimsCount()"
        [grupoProximaClase]="proximaClase()?.idGrupo ?? null"
        [sinEntidadAsignada]="heroSinEntidad()"
      />

      <!-- 2. Dashboard Especializado por Rol -->
      @switch (userRole()) {
        @case ('ADMINISTRADOR') {
          @defer (on immediate) {
            <app-overview-admin
              [decanos]="listadoDecanos.filas()"
              [totalDecanos]="listadoDecanos.total()"
              [pagina]="listadoDecanos.pagina()"
              [tamanoPagina]="listadoDecanos.tamano()"
              (paginaChange)="listadoDecanos.irAPagina($event)"
              (tamanoPaginaChange)="listadoDecanos.cambiarTamano($event)"
              [kpis]="adminKpis()"
              [estado]="adminEstado()"
            />
          } @placeholder {
            <div class="min-h-56 rounded-2xl bg-white animate-pulse" aria-hidden="true"></div>
          }
        }
        @case ('DECANO') {
          @if (decanoSinFacultad()) {
            <app-sin-entidad-asignada rol="DECANO" />
          } @else {
            @defer (on immediate) {
              <app-overview-dean
                [coordinadores]="listadoCoordinadores.filas()"
                [totalCoordinadores]="listadoCoordinadores.total()"
                [pagina]="listadoCoordinadores.pagina()"
                [tamanoPagina]="listadoCoordinadores.tamano()"
                (paginaChange)="listadoCoordinadores.irAPagina($event)"
                (tamanoPaginaChange)="listadoCoordinadores.cambiarTamano($event)"
                [coordinadoresSinPrograma]="coordinadoresSinPrograma()"
                [totalSinPrograma]="totalSinPrograma()"
                [kpis]="deanKpis()"
                [estado]="deanEstado()"
              />
            } @placeholder {
              <div class="min-h-56 rounded-2xl bg-white animate-pulse" aria-hidden="true"></div>
            }
          }
        }
        @case ('COORDINADOR') {
          @if (coordinadorSinPrograma()) {
            <app-sin-entidad-asignada rol="COORDINADOR" />
          } @else {
            <app-overview-coordinator
              [docentes]="docentes()"
              [planesEstudio]="planesEstudio()"
              [kpis]="coordKpis()"
              [estado]="coordEstado()"
              [solicitudesSesionPendientes]="solicitudesSesionPendientes()"
            />
          }
        }
        @case ('DOCENTE') {
          @defer (on immediate) {
            <app-overview-teacher
              [courses]="cursosDocente.filas()"
              [totalCourses]="cursosDocente.total()"
              [pagina]="cursosDocente.pagina()"
              [tamanoPagina]="cursosDocente.tamano()"
              (paginaChange)="cursosDocente.irAPagina($event)"
              (tamanoPaginaChange)="cursosDocente.cambiarTamano($event)"
              [totalStudentsCount]="totalStudentsCount()"
              [pendingClaimsCount]="pendingClaimsCount()"
              [proximaClase]="proximaClase()"
              [proximaClaseCargando]="proximaClaseCargando()"
              [isLoading]="cursosDocente.cargando()"
            />
          } @placeholder {
            <div class="min-h-56 rounded-2xl bg-white animate-pulse" aria-hidden="true"></div>
          }
        }
        @case ('ESTUDIANTE') {
          @defer (on immediate) {
            <app-overview-student
              [materias]="materias()"
              [estadoMaterias]="estadoMateriasEstudiante()"
              [resumen]="studentResumen()"
              [proximaClase]="proximaClase()"
              [proximaClaseCargando]="proximaClaseCargando()"
            />
          } @placeholder {
            <div class="min-h-56 rounded-2xl bg-white animate-pulse" aria-hidden="true"></div>
          }
        }
      }
    </div>
    }
  `,
})
export class OverviewComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly timeZone = inject(SessionTimeZoneService);
  private readonly courseService = inject(CourseService);
  private readonly adminService = inject(AdminManagementService);
  private readonly deanService = inject(DeanManagementService);
  private readonly deanIndicators = inject(DeanIndicatorsService);
  private readonly adminIndicators = inject(AdminIndicatorsService);
  private readonly coordinatorService = inject(CoordinatorManagementService);
  private readonly coordinatorIndicators = inject(CoordinatorIndicatorsService);
  private readonly coordinadorSesiones = inject(CoordinadorSesionesService);
  private readonly coordinatorProgram = inject(CoordinatorProgramService);
  private readonly studentService = inject(StudentManagementService);
  private readonly claimService = inject(AttendanceClaimService);
  private readonly calendarioService = inject(SesionCalendarioService);
  private readonly teacherResumen = inject(TeacherGruposResumenService);
  private readonly destroyRef = inject(DestroyRef);

  user = computed(() => this.authService.currentUser());
  userRole = computed<UserRole>(() => this.user()?.role || 'DOCENTE');
  /** HU178: el perfil confirmó que el decano no tiene facultad asignada. */
  decanoSinFacultad = computed(() => {
    const usuario = this.user();
    return usuario ? sinEntidadAsignada(usuario, 'DECANO') : false;
  });
  /** HU178: el perfil confirmó que el coordinador no tiene programa asignado. */
  coordinadorSinPrograma = computed(() => {
    const usuario = this.user();
    return usuario ? sinEntidadAsignada(usuario, 'COORDINADOR') : false;
  });
  /** HU178: al rol activo le falta su entidad; el encabezado no ofrece acciones que solo llevarían al aviso. */
  heroSinEntidad = computed(() => {
    const rol = this.userRole();
    return (rol === 'DECANO' && this.decanoSinFacultad()) || (rol === 'COORDINADOR' && this.coordinadorSinPrograma());
  });

  // Próxima Clase Reactiva
  horariosDocente = signal<HorarioDocenteItem[]>([]);
  horariosEstudiante = signal<HorarioItem[]>([]);
  proximaClase = signal<ProximaClaseInfo | null>(null);
  /** H-76: hasta que el horario responde (éxito o error) "Próxima clase" no afirma "Sin clases próximas". */
  proximaClaseCargando = signal<boolean>(true);
  /** Sesiones extraordinarias aprobadas (con fecha) de los próximos días; se suman al horario semanal en "Próxima clase". */
  sesionesExtraordinarias = signal<SesionCalendario[]>([]);

  // Datos Docente
  /**
   * PAG-SERVIDOR lote 1: "Mis asignaturas habilitadas" es una página del servidor (GET /docente/grupos) con su total real.
   * N-04: solo el periodo vigente (como "Alumnos matriculados"); "Mis grupos" muestra todos los periodos.
   */
  readonly cursosDocente = new ListadoPaginado<Course>(
    (pagina, tamano) => this.courseService.getTeacherCoursesPage({ soloPeriodoVigente: true, pagina, tamano }),
    () => undefined
  );
  /** Total de reclamos pendientes del servidor; `null` mientras no responde o si falló (H-76: la vista no muestra una cifra provisional). */
  pendingClaimsCount = signal<number | null>(null);
  /** CIERRE-W3I: estudiantes activos de sus grupos habilitados, calculados en la base; `null` mientras no llega o si falla. */
  totalStudentsCount = signal<number | null>(null);

  // Datos Administrador (CIERRE-W3I: las cifras las calcula la base; solo el directorio de decanos se lista)
  /** PAG-SERVIDOR lote 3: el directorio de decanos del inicio es una página del servidor (GET /admin/decanos/paginados). */
  readonly listadoDecanos = new ListadoPaginado<DecanoItem>(
    (pagina, tamano) => this.adminService.getDecanosPagina({ pagina, tamano }),
    () => undefined
  );
  adminKpis = signal<KpisInstitucion | null>(null);
  adminEstado = signal<EstadoIndicadores>('cargando');

  // Datos Decano (CIERRE-W3I: coordinadores, docentes, grupos y periodo salen de GET /decano/indicadores)
  /**
   * PAG-SERVIDOR lote 5: la tabla de programas es una página del servidor (`GET /decano/coordinadores?sinPrograma=false`); los
   * coordinadores sin programa se piden aparte (`sinPrograma=true`, hasta 100) para el aviso de abajo.
   */
  readonly listadoCoordinadores = new ListadoPaginado<CoordinadorItem>(
    (pagina, tamano) => this.deanService.getCoordinadores({ pagina, tamano, sinPrograma: false }),
    () => undefined
  );
  coordinadoresSinPrograma = signal<CoordinadorItem[]>([]);
  totalSinPrograma = signal(0);
  deanKpis = signal<KpisDecano | null>(null);
  deanEstado = signal<EstadoIndicadores>('cargando');

  // Datos Coordinador (CIERRE-W3I: docentes, grupos, estudiantes y riesgo salen de GET /coordinador/indicadores)
  docentes = signal<DocenteItem[]>([]);
  planesEstudio = signal<PlanEstudioItem[]>([]);
  coordKpis = signal<KpisCoordinador | null>(null);
  coordEstado = signal<EstadoIndicadores>('cargando');
  /** DEC-065 (2): solicitudes de sesión extraordinaria pendientes de aval; `null` = sin dato. */
  solicitudesSesionPendientes = signal<number | null>(null);

  // Datos Estudiante
  materias = signal<MateriaEstudianteItem[]>([]);
  /** Mientras la consulta no responde, o si falla, la vista no muestra "0 materias" ni "No tienes materias inscritas". */
  estadoMateriasEstudiante = signal<'CARGANDO' | 'LISTO' | 'ERROR'>('CARGANDO');
  /** Indicadores del tablero calculados por el backend (CIERRE-W2B); `null` = aun no llegan o no se pudieron consultar. */
  studentResumen = signal<ResumenMateriasEstudiante | null>(null);

  isLoading = signal<boolean>(true);

  ngOnInit(): void {
    // Sin sesión no hay rol que consultar: la vista queda vacía en lugar de simular un usuario.
    if (!this.user()) {
      this.isLoading.set(false);
      return;
    }
    this.loadDataForRole(this.userRole());
  }

  loadDataForRole(role: UserRole): void {
    this.isLoading.set(true);

    switch (role) {
      case 'ADMINISTRADOR':
        this.adminIndicators.consultarKpis().subscribe({
          next: (res) => {
            this.adminKpis.set(res.datos ?? null);
            this.adminEstado.set(res.datos ? 'listo' : 'error');
          },
          error: () => {
            this.adminKpis.set(null);
            this.adminEstado.set('error');
          },
        });
        this.listadoDecanos.tamano.set(TAMANO_PAGINA_TABLA);
        this.listadoDecanos.cargar();
        this.isLoading.set(false);
        break;

      case 'DECANO':
        // HU178: sin facultad asignada el panel muestra el aviso y no consulta indicadores que responderían 403.
        if (this.decanoSinFacultad()) {
          this.isLoading.set(false);
          break;
        }
        this.deanIndicators.consultarKpis().subscribe({
          next: (res) => {
            this.deanKpis.set(res.datos ?? null);
            this.deanEstado.set(res.datos ? 'listo' : 'error');
          },
          error: () => {
            this.deanKpis.set(null);
            this.deanEstado.set('error');
          },
        });
        this.listadoCoordinadores.tamano.set(TAMANO_PAGINA_TABLA);
        this.listadoCoordinadores.cargar();
        this.deanService.getCoordinadores({ pagina: 1, tamano: 100, sinPrograma: true }).subscribe({
          next: (res) => {
            this.coordinadoresSinPrograma.set(res.datos ?? []);
            this.totalSinPrograma.set(res.totalElementos ?? res.datos?.length ?? 0);
          },
          error: () => {
            this.coordinadoresSinPrograma.set([]);
            this.totalSinPrograma.set(0);
          },
        });
        this.isLoading.set(false);
        break;

      case 'COORDINADOR':
        // HU178: sin programa asignado el panel muestra el aviso y no consulta datos que responderían 403.
        if (this.coordinadorSinPrograma()) {
          this.isLoading.set(false);
          break;
        }
        this.coordinatorService.getPlanesEstudio().subscribe({
          next: (res) => {
            if (res.exitoso && res.datos) {
              this.planesEstudio.set(res.datos);
            }
          },
        });
        // F-COORD-01: los indicadores y las solicitudes pendientes se piden con el programa ya resuelto (con varios programas
        // el backend exige `programaId`); antes se pedian a ciegas y un fallo dejaba el 0 inicial.
        this.coordinatorProgram.cargar().subscribe({
          next: () => {
            this.coordinatorIndicators.consultarKpis().subscribe({
              next: (res) => {
                this.coordKpis.set(res.datos ?? null);
                this.coordEstado.set(res.datos ? 'listo' : 'error');
              },
              error: () => {
                this.coordKpis.set(null);
                this.coordEstado.set('error');
              },
            });
            this.coordinadorSesiones.contarPendientes(this.coordinatorProgram.programaId()).subscribe({
              next: (n) => this.solicitudesSesionPendientes.set(n),
              error: () => this.solicitudesSesionPendientes.set(null),
            });
          },
          error: () => {
            this.coordKpis.set(null);
            this.coordEstado.set('error');
            this.solicitudesSesionPendientes.set(null);
          },
        });
        this.coordinatorService.getDocentes().subscribe({
          next: (res) => {
            if (res.exitoso && res.datos) {
              this.docentes.set(res.datos);
            }
            this.isLoading.set(false);
          },
          error: () => this.isLoading.set(false),
        });
        break;

      case 'DOCENTE':
        this.cargarSesionesExtraordinarias('DOCENTE');
        this.claimService.getHorarioDocente().subscribe({
          next: (res) => {
            if (res.exitoso && res.datos) {
              this.horariosDocente.set(res.datos);
              this.recalcularProximaClase();
            }
            this.proximaClaseCargando.set(false);
          },
          error: () => this.proximaClaseCargando.set(false),
        });
        this.cursosDocente.tamano.set(TAMANO_PAGINA_TABLA);
        this.cursosDocente.cargar();
        this.isLoading.set(false);
        // CIERRE-W3I: el total de estudiantes de sus grupos lo calcula la base; el cliente no suma `enrolledStudentsCount`.
        this.teacherResumen.consultar().subscribe({
          next: (res) => this.totalStudentsCount.set(res.datos?.estudiantesActivos ?? null),
          error: () => this.totalStudentsCount.set(null),
        });
        // Total real del servidor (misma consulta de una fila que AC-04 de HU035), no la longitud de la primera página.
        this.claimService.getReclamosDocente({ estado: 'P', pagina: 1, tamano: 1 }).subscribe({
          next: (res) => this.pendingClaimsCount.set(res.total ?? res.datos.length),
          error: () => this.pendingClaimsCount.set(null),
        });
        this.iniciarRelojProximaClase();
        break;

      case 'ESTUDIANTE':
        this.cargarSesionesExtraordinarias('ESTUDIANTE');
        this.studentService.getHorarios().subscribe({
          next: (res) => {
            if (res.exitoso && res.datos) {
              this.horariosEstudiante.set(res.datos);
              this.recalcularProximaClase();
            }
            this.proximaClaseCargando.set(false);
          },
          error: () => this.proximaClaseCargando.set(false),
        });
        // CIERRE-W2B: los indicadores (materias, en riesgo, horas de falta) los calcula el backend con las mismas materias del
        // listado; el cliente no cuenta ni suma nada.
        this.studentService.getResumenMaterias().subscribe({
          next: (res) => this.studentResumen.set(res.exitoso ? res.datos : null),
          error: () => this.studentResumen.set(null),
        });
        this.estadoMateriasEstudiante.set('CARGANDO');
        this.studentService.getMaterias().subscribe({
          next: (res) => {
            if (res.exitoso && res.datos) {
              // H-18: el tablero opera solo con matrículas activas; las canceladas o retiradas se ven en Mis Materias.
              this.materias.set(soloMatriculasActivas(res.datos));
              this.estadoMateriasEstudiante.set('LISTO');
              this.recalcularProximaClase();
            } else {
              this.estadoMateriasEstudiante.set('ERROR');
            }
            this.isLoading.set(false);
          },
          error: () => {
            this.estadoMateriasEstudiante.set('ERROR');
            this.isLoading.set(false);
          },
        });
        this.iniciarRelojProximaClase();
        break;

      default:
        this.isLoading.set(false);
        break;
    }
  }

  private iniciarRelojProximaClase(): void {
    timer(60000, 60000)
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe(() => {
        this.recalcularProximaClase();
      });
  }

  /** Calendario de los próximos 7 días: de él solo se toman las extraordinarias no canceladas (ya aprobadas). */
  private cargarSesionesExtraordinarias(rol: 'DOCENTE' | 'ESTUDIANTE'): void {
    const hoy = new Date();
    const civil = `${hoy.getFullYear()}-${String(hoy.getMonth() + 1).padStart(2, '0')}-${String(hoy.getDate()).padStart(2, '0')}`;
    this.calendarioService
      .consultar(rol, civil, sumarDias(civil, 6))
      .pipe(takeUntilDestroyed(this.destroyRef))
      .subscribe({
        next: (res) => {
          this.sesionesExtraordinarias.set((res.datos ?? []).filter((x) => x.esExtraordinaria && !x.estaCancelada));
          this.recalcularProximaClase();
        },
        error: () => this.sesionesExtraordinarias.set([]),
      });
  }

  private itemsExtraordinarias(subtituloDe: (x: SesionCalendario) => string): ClaseHorarioItem[] {
    const dias = ['Domingo', 'Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado'];
    // UTC-ZONA-001: día y hora del instante en la zona efectiva del usuario (no la del navegador si eligió otra).
    const diaLocal = (iso: string): string => {
      const fecha = this.timeZone.presentTemporal(iso)?.date;
      return fecha ? dias[new Date(`${fecha}T00:00:00Z`).getUTCDay()] : '';
    };
    return this.sesionesExtraordinarias().map((x) => {
      const inicio = new Date(x.fechaHoraInicioUtc);
      const fin = new Date(x.fechaHoraFinUtc);
      return {
        idGrupo: x.idGrupo,
        codigoMateria: x.codigoAsignatura,
        nombreMateria: x.nombreAsignatura,
        dia: diaLocal(x.fechaHoraInicioUtc),
        horaInicio: this.timeZone.formatClock(inicio),
        horaFin: this.timeZone.formatClock(fin),
        subtitulo: subtituloDe(x),
        inicio,
        fin,
      };
    });
  }

  recalcularProximaClase(): void {
    const role = this.userRole();
    const items: ClaseHorarioItem[] = [];

    if (role === 'DOCENTE') {
      const hd = this.horariosDocente();
      if (hd && hd.length > 0) {
        for (const h of hd) {
          items.push({
            idGrupo: h.idGrupo,
            codigoMateria: h.codigoMateria,
            nombreMateria: h.nombreMateria,
            dia: h.dia,
            horaInicio: h.horaInicio,
            horaFin: h.horaFin,
            subtitulo: h.seccion || 'Grupo Docente',
          });
        }
      }
    } else if (role === 'ESTUDIANTE') {
      const he = this.horariosEstudiante();
      if (he && he.length > 0) {
        for (const h of he) {
          items.push({
            idGrupo: h.idGrupo,
            codigoMateria: h.codigoMateria,
            nombreMateria: h.nombreMateria,
            dia: h.dia,
            horaInicio: h.horaInicio,
            horaFin: h.horaFin,
            aula: h.aula || 'Aula no informada',
            subtitulo: `${h.grupo}${h.docente ? ' • ' + h.docente : ''}`,
          });
        }
      } else if (this.materias() && this.materias().length > 0) {
        for (const m of this.materias()) {
          // Sin horario informado por el backend no hay clases que proyectar (no se inventan).
          if (!m.horario) continue;
          const parsed = parseScheduleString(m.horario);
          for (const p of parsed) {
            items.push({
              idGrupo: m.idGrupo,
              codigoMateria: m.codigo ?? m.nombre,
              nombreMateria: m.nombre,
              dia: p.dia,
              horaInicio: p.horaInicio,
              horaFin: p.horaFin,
              aula: m.aula || 'Aula no informada',
              subtitulo: `${m.grupo}${m.docente ? ' • ' + m.docente : ''}`,
            });
          }
        }
      }
    }

    if (role === 'DOCENTE' || role === 'ESTUDIANTE') {
      items.push(
        ...this.itemsExtraordinarias((x) =>
          role === 'DOCENTE'
            ? `${x.nombreGrupo} • Sesión extraordinaria`
            : `${x.nombreGrupo}${x.nombreDocente ? ' • ' + x.nombreDocente : ''} • Sesión extraordinaria`
        )
      );
    }
    this.proximaClase.set(calcularProximaClaseDesdeItems(items));
  }
}
