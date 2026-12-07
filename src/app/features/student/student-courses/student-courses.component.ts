import { Component, DestroyRef, OnDestroy, OnInit, inject, signal, ChangeDetectionStrategy } from '@angular/core';
import { Subject, Subscription, debounceTime, finalize, take } from 'rxjs';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { ListadoPaginado } from '../../../shared/utils/listado-paginado';

import { ActivatedRoute, Router } from '@angular/router';
import { esMatriculaOperable, soloMatriculasActivas } from '../../../core/utils/matricula-activa.util';
import { StudentManagementService } from '../../../core/services/student-management.service';
import { MatriculaQrService } from '../../../core/services/matricula-qr.service';
import { AttendanceClaimService, IdentificadorInvalidoError } from '../../../core/services/attendance-claim.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConsultasTransversalesService } from '../../../core/services/consultas-transversales.service';
import { CategoriaJustificacionItem } from '../../../core/models/consultas-transversales.model';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { getApiErrorCode, getApiErrorMessage, getApiSuccessMessage } from '../../../core/api/errors/api-error.util';
import { LoadErrorState, classifyLoadError, loadErrorState } from '../../../core/api/errors/load-error.util';
import { isUuid } from '../../../core/utils/uuid.util';
import { RadicacionIntento, huellaRadicacion } from '../../../core/utils/radicacion-intento.util';
import { SessionTimeZoneService } from '../../../core/services/session-timezone.service';
import { validateSoporteFile } from '../../../core/files/soporte-file.validator';
import {
  ConfiguracionReclamosDTO,
  EstadoAsistenciaSesion,
  MateriaEstudianteItem,
  ResumenMateriasEstudiante,
  SesionMateriaDetalle,
  CategoriaJustificacion,
  SoporteAdjuntoItem,
  TomaSesionEstudiante,
} from '../../../core/models/role-management.model';

// Subcomponentes Desacoplados
import { RealtimeService } from '../../../core/realtime/realtime.service';
import { onRealtimeReconnect } from '../../../core/realtime/realtime-reconnect-trigger';
import { EVENTOS_RECLAMOS, EVENTOS_RETIRO_MATRICULA, recargarPorEventos } from '../../../core/realtime/recargar-por-eventos';
import {
  REALTIME_EVENT_TYPE,
  RealtimeEvent,
  SesionCanceladaRealtimePayload,
  SesionManualCreadaRealtimePayload,
} from '../../../core/realtime/model/realtime-event.model';
import { mensajeSesionManualCreada } from '../../../core/models/sesion-manual.util';
import { StudentCoursesListComponent } from './components/student-courses-list.component';
import { StudentCourseDetailComponent } from './components/student-course-detail.component';
import { StudentClaimFormComponent } from './components/student-claim-form.component';
import { EnvioMatriculaCodigo, StudentMatriculaCodigoModalComponent } from './components/modals/student-matricula-codigo-modal.component';
import { ProgramaElegibleMatriculaQr } from '../../../core/models/matricula-qr.model';

import { StudentAsistenciaPinModalComponent } from './components/modals/student-asistencia-pin-modal.component';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { TAMANO_PAGINA_TABLA } from '../../../shared/components/tabla-datos/tabla-datos.component';

/** DEC-078: codigo canonico del backend cuando el estudiante debe elegir su programa en un grupo compartido. */
const CODIGO_ELEGIR_PROGRAMA = 'MQR_008';
/** Tamaño inicial de la página de "Mis materias" (opciones 6, 12 y 24 de la lista). */
const TAMANO_PAGINA_MATERIAS = 12;

type VistaEstudiante = 'LISTA' | 'DETALLE' | 'RECLAMO';

@Component({
    selector: 'app-student-courses',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [
    StudentCoursesListComponent,
    StudentCourseDetailComponent,
    StudentClaimFormComponent,
    StudentMatriculaCodigoModalComponent,
    StudentAsistenciaPinModalComponent,
],
    template: `
    <div class="space-y-4 animate-fade-in">
      <!-- 1. Vista: Lista Principal de Materias -->
      @if (vistaActual() === 'LISTA') {
        <app-student-courses-list
          [materias]="materias()"
          [totalMaterias]="listadoMaterias.total()"
          [pagina]="listadoMaterias.pagina()"
          [tamano]="listadoMaterias.tamano()"
          [busqueda]="busquedaMaterias()"
          (busquedaChange)="buscarMaterias($event)"
          (paginaChange)="listadoMaterias.irAPagina($event)"
          (tamanoChange)="listadoMaterias.cambiarTamano($event)"
          [isLoading]="isLoading()"
          [error]="materiasError()"
          [resumen]="resumen()"
          (retry)="cargarMaterias()"
          (openCodeEnrollment)="abrirModalMatriculaGrupo()"
          (registrarConPin)="irARegistroConPin()"
          (viewDetail)="verDetalleCompleto($event)"
        />
      }

      <!-- 2. Vista: Detalle de Asignatura y Sesiones -->
      @if (vistaActual() === 'DETALLE' && selectedMateria()) {
        @defer (when vistaActual() === 'DETALLE' && selectedMateria() !== null) {
          <app-student-course-detail
            [materia]="selectedMateria()"
            [sesiones]="sesiones()"
            [totalSesiones]="totalSesiones()"
            [pagina]="paginaSesiones()"
            [tamano]="tamanoSesiones()"
            [categorias]="categoriasJustificacion()"
            [loading]="loadingSesiones()"
            [error]="sesionesError()"
            (paginaCambiada)="cambiarPaginaSesiones($event)"
            (tamanoCambiado)="cambiarTamanoSesiones($event)"
            (retry)="reintentarSesiones()"
            (back)="volverALista()"
            (startClaim)="iniciarReclamo($event)"
            (startClaimToma)="iniciarReclamoToma($event)"
            (withdrawClaim)="retirarReclamo($event)"
          />
        } @loading {
          <div class="superficie p-4 text-sm text-warm-600" role="status" aria-live="polite">
            Abriendo el detalle de la materia…
          </div>
        }
      }

      <!-- 3. Vista: Radicación de Reclamo / Justificación -->
      @if (vistaActual() === 'RECLAMO' && sesionReclamar() && selectedMateria()) {
        @defer (when vistaActual() === 'RECLAMO' && sesionReclamar() !== null && selectedMateria() !== null) {
          <app-student-claim-form
            [materia]="selectedMateria()"
            [sesion]="sesionReclamar()"
            [toma]="tomaReclamar()"
            [categorias]="categoriasJustificacion()"
            [configuracion]="configuracionReclamos()"
            [archivo]="archivoAdjunto()"
            [archivos]="archivosAdjuntos()"
            [subiendo]="subiendoSoporte()"
            [submitting]="enviandoReclamo()"
            [errorSoporte]="errorSoporte()"
            [errorEnvio]="errorEnvio()"
            (back)="volverADetalle()"
            (fileSelected)="onFileSelected($event)"
            (adjuntar)="adjuntarArchivo($event)"
            (removeFile)="removerAdjunto()"
            (quitar)="removerAdjunto($event)"
            (submitted)="enviarReclamo($event)"
          />
        } @loading {
          <div class="superficie p-4 text-sm text-warm-600" role="status" aria-live="polite">
            Abriendo el formulario de reclamo…
          </div>
        }
      }

      <!-- 7. Modal: Matrícula a Grupo por Código o PIN -->
      @defer (when modalMatriculaGrupoVisible()) {
        <app-student-matricula-codigo-modal
          [isOpen]="modalMatriculaGrupoVisible()"
          [processing]="procesandoMatriculaGrupo()"
          [error]="errorMatriculaGrupo()"
          [tokenInicial]="tokenPrecargado()"
          [codigoInicial]="pinPrecargado()"
          [programas]="programasMatriculaGrupo()"
          [programaInicial]="programaPrecargado()"
          (submitted)="enviarMatriculaPorCodigo($event)"
          (closed)="cerrarModalMatriculaGrupo()"
        />
      }

      <!-- 8. Modal: Registro de asistencia con PIN (HU176), igual a la matrícula por código -->
      @defer (when modalAsistenciaPinVisible()) {
        <app-student-asistencia-pin-modal
          [isOpen]="modalAsistenciaPinVisible()"
          (registrado)="alRegistrarAsistenciaConPin()"
          (closed)="modalAsistenciaPinVisible.set(false)"
        />
      }
    </div>
  `
})
export class StudentCoursesComponent implements OnInit, OnDestroy {
  private readonly route = inject(ActivatedRoute);
  private readonly studentService = inject(StudentManagementService);
  private readonly matriculaQrService = inject(MatriculaQrService);
  private readonly claimService = inject(AttendanceClaimService);
  private readonly authService = inject(AuthService);
  private readonly router = inject(Router);
  private readonly consultasService = inject(ConsultasTransversalesService);
  private readonly toast = inject(ToastService);
  private readonly sessionTimeZone = inject(SessionTimeZoneService);
  private readonly realtime = inject(RealtimeService, { optional: true });
  private readonly destroyRef = inject(DestroyRef);
  private realtimeSub: Subscription | null = null;

  vistaActual = signal<VistaEstudiante>('LISTA');
  /**
   * PAG-SERVIDOR lote 1: "Mis materias" es una página del servidor (GET /estudiante/materias/paginadas); la búsqueda sin tildes se
   * aplica en la base y `total` es el total real. El error se muestra en la propia lista (con reintento), no como aviso.
   */
  readonly listadoMaterias = new ListadoPaginado<MateriaEstudianteItem>(
    (pagina, tamano) => this.studentService.getMateriasPagina({ busqueda: this.busquedaMaterias().trim() || null, pagina, tamano }),
    () => undefined
  );
  readonly busquedaMaterias = signal('');
  private readonly busquedaMaterias$ = new Subject<void>();
  /** Página vigente de materias, su fallo y su carga (atajos de `listadoMaterias`). */
  readonly materias = this.listadoMaterias.filas.asReadonly();
  readonly materiasError = this.listadoMaterias.error.asReadonly();
  readonly isLoading = this.listadoMaterias.cargando.asReadonly();
  /** Indicadores del tablero que calcula el backend; `null` = aun no llegan o no se pudieron consultar (no se muestra un cero). */
  resumen = signal<ResumenMateriasEstudiante | null>(null);

  // Auto-Registro de Asistencia (HU176)

  // Matrícula por Código o PIN de Grupo
  modalMatriculaGrupoVisible = signal<boolean>(false);
  procesandoMatriculaGrupo = signal<boolean>(false);
  /** Mensaje del backend ante un rechazo de la matrícula por código; se muestra dentro del modal. */
  errorMatriculaGrupo = signal<string | null>(null);
  /** DEC-078: programas del grupo compartido para que el estudiante elija el suyo (vacío si no aplica). */
  programasMatriculaGrupo = signal<ProgramaElegibleMatriculaQr[]>([]);
  /** PIN que trae el login (`?matricula=<PIN>`); el modal lo muestra precargado. */
  pinPrecargado = signal<string>('');
  /** Token QR que trae el login (`?t=<TOKEN>`); F-EST-012. */
  tokenPrecargado = signal<string>('');
  /** DEC-078: programa elegido en la página pública antes del login (`?programa=<id>`). */
  programaPrecargado = signal<string>('');

  /** Materia (y grupo) que pide abrir el enlace de "Mis Alertas"; se consume al cargar las materias. */
  private enlaceMateria: { materia: string; grupo: string | null } | null = null;
  /**
   * ATA D10: "Faltas por reclamar" enlaza con `&sesion=<idSesion>&toma=<idToma>` para abrir directo la radicación de esa toma.
   * Se consume con las primeras sesiones cargadas de la materia del enlace.
   */
  private enlaceReclamo: { sesion: string; toma: string } | null = null;

  // Drill-down sesiones
  selectedMateria = signal<MateriaEstudianteItem | null>(null);
  /** Pagina actual de sesiones, en el orden que entrega la base (el cliente no ordena ni pagina). */
  sesiones = signal<SesionMateriaDetalle[]>([]);
  /** Total de sesiones del grupo seleccionado (del backend, no el de la pagina). */
  totalSesiones = signal<number>(0);
  paginaSesiones = signal<number>(1);
  /** Bloque E: la tabla de sesiones arranca en 15 por pagina (15/30/50; el backend admite hasta 100). */
  tamanoSesiones = signal<number>(TAMANO_PAGINA_TABLA);
  loadingSesiones = signal<boolean>(false);
  sesionesError = signal<LoadErrorState | null>(null);

  // Radicación reclamo
  sesionReclamar = signal<SesionMateriaDetalle | null>(null);
  /** Toma que se reclama; `null` si el reclamo es de la sesión completa (sesión sin tomas). */
  tomaReclamar = signal<TomaSesionEstudiante | null>(null);
  /** HU005/HU016: motivos de justificación del catálogo de solo consulta. */
  categoriasJustificacion = signal<CategoriaJustificacionItem[]>([]);
  /** CULM-001 D.2: Configuración del backend para límites y tipos permitidos de reclamos. */
  configuracionReclamos = signal<ConfiguracionReclamosDTO | null>(null);
  /** CULM-001 D.2: Múltiples soportes con seguimiento individual de estado. */
  archivosAdjuntos = signal<SoporteAdjuntoItem[]>([]);
  archivoAdjunto = signal<SoporteAdjuntoItem | null>(null);
  subiendoSoporte = signal<boolean>(false);
  enviandoReclamo = signal<boolean>(false);
  errorSoporte = signal<string | null>(null);
  /** CULM-001 D.1: rechazo de la radicacion por plazo vencido, mostrado junto al boton. */
  errorEnvio = signal<string | null>(null);
  private subidaEnCurso: Subscription | null = null;
  /** Un reintento tecnico del mismo contenido reutiliza la correlacion; solo un exito la renueva. */
  private readonly intentoRadicacion = new RadicacionIntento();

  /** HU176: registro de asistencia con PIN en ventana emergente (la ruta `/app/asistencia/pin` se conserva para enlaces). */
  modalAsistenciaPinVisible = signal<boolean>(false);

  irARegistroConPin(): void {
    this.modalAsistenciaPinVisible.set(true);
  }

  /** Con el detalle de una materia abierto, se recargan sus sesiones para ver la toma ya registrada. */
  alRegistrarAsistenciaConPin(): void {
    const materia = this.selectedMateria();
    if (materia && this.vistaActual() === 'DETALLE') this.recargarSesionesFrescas(materia);
  }

  ngOnInit(): void {
    this.busquedaMaterias$
      .pipe(debounceTime(300), takeUntilDestroyed(this.destroyRef))
      .subscribe(() => this.listadoMaterias.buscar());
    this.listadoMaterias.tamano.set(TAMANO_PAGINA_MATERIAS);
    this.cargarMaterias();
    this.cargarCategoriasJustificacion();
    this.cargarConfiguracionReclamos();
    // H-39: por el canal del usuario, el retiro de una matrícula recarga «Mis materias» y el cambio de un reclamo recarga las
    // sesiones del detalle abierto, que muestran su estado (SSE, sin polling).
    recargarPorEventos(this.realtime, this.destroyRef, EVENTOS_RETIRO_MATRICULA, () => this.cargarMaterias());
    recargarPorEventos(this.realtime, this.destroyRef, EVENTOS_RECLAMOS, () => {
      const materia = this.selectedMateria();
      if (materia && this.vistaActual() === 'DETALLE') this.recargarSesionesFrescas(materia);
    });

    // HU176B & F-EST-012: el login devuelve aqui con `?matricula=<PIN>` o `?t=<TOKEN>`
    const paramToken = this.route.snapshot.queryParamMap.get('t');
    if (paramToken) {
      this.tokenPrecargado.set(paramToken);
      this.abrirModalMatriculaGrupo();
    }
    const paramMatricula = this.route.snapshot.queryParamMap.get('matricula');
    if (paramMatricula) {
      if (/^\d{6}$/.test(paramMatricula)) {
        this.pinPrecargado.set(paramMatricula);
      }
      this.abrirModalMatriculaGrupo();
    }
    const paramPrograma = this.route.snapshot.queryParamMap.get('programa');
    if (paramPrograma && isUuid(paramPrograma) && (paramToken || paramMatricula)) {
      this.programaPrecargado.set(paramPrograma);
      // El selector necesita los programas del grupo: se piden con la misma credencial que trajo el login.
      this.cargarProgramasMatricula(paramToken ? { token: paramToken } : { pin: paramMatricula as string });
    }
    // CERT-CULM001: "Mis Alertas" enlaza aquí con `?materia=<idAsignatura>&grupo=<idGrupo>` para abrir ese detalle.
    const paramMateria = this.route.snapshot.queryParamMap.get('materia');
    if (paramMateria && isUuid(paramMateria)) {
      const paramGrupo = this.route.snapshot.queryParamMap.get('grupo');
      this.enlaceMateria = { materia: paramMateria, grupo: paramGrupo && isUuid(paramGrupo) ? paramGrupo : null };
      const paramSesion = this.route.snapshot.queryParamMap.get('sesion');
      const paramToma = this.route.snapshot.queryParamMap.get('toma');
      if (paramSesion && isUuid(paramSesion) && paramToma && isUuid(paramToma)) {
        this.enlaceReclamo = { sesion: paramSesion, toma: paramToma };
      }
      this.abrirMateriaDelEnlace();
    }
  }

  /**
   * Abre el detalle de la materia pedida por el enlace, una sola vez y cuando ya llegaron las materias. Solo busca entre
   * las materias del propio estudiante: un identificador ajeno o desconocido deja la lista como está.
   */
  private abrirMateriaDelEnlace(): void {
    const enlace = this.enlaceMateria;
    this.enlaceMateria = null;
    if (!enlace) return;
    // La materia del enlace puede no estar en la página visible: se busca en la lista completa del estudiante (en caché).
    this.studentService
      .getMaterias()
      .pipe(take(1))
      .subscribe({
        next: (res) => {
          const candidatas = soloMatriculasActivas(res.datos ?? []).filter((materia) => materia.id === enlace.materia);
          const materia = candidatas.find((candidata) => candidata.idGrupo === enlace.grupo) ?? candidatas[0];
          if (materia) this.verDetalleCompleto(materia);
        },
        error: () => undefined,
      });
  }


  cargarConfiguracionReclamos(): void {
    this.claimService.getConfiguracionReclamos().subscribe({
      next: (res) => {
        if (res.exitoso && res.datos) {
          this.configuracionReclamos.set(res.datos);
        }
      },
      // Sin la configuración no se conocen los topes de soportes: se informa el fallo y se reintenta al abrir la radicación.
      error: (error: unknown) => this.toast.error(getApiErrorMessage(error)),
    });
  }

  /** Si la configuración de reclamos no se pudo cargar, se vuelve a pedir al abrir la radicación. */
  private reintentarConfiguracionReclamos(): void {
    if (this.configuracionReclamos() === null) this.cargarConfiguracionReclamos();
  }

  /** Sin catálogo el formulario no deja radicar y lo informa; no se usa una lista fija de respaldo. */
  cargarCategoriasJustificacion(): void {
    this.consultasService.getCategoriasJustificacion().subscribe({
      next: (res) => this.categoriasJustificacion.set(res.datos ?? []),
      error: () => this.categoriasJustificacion.set([]),
    });
  }

  /**
   * Indicadores del tablero (materias, en riesgo, horas de falta, creditos) del backend. Mientras no llegan, o si la consulta
   * falla, quedan en `null` y la lista muestra "No disponible": jamas un cero por defecto.
   */
  cargarResumen(): void {
    this.resumen.set(null);
    this.studentService.getResumenMaterias().subscribe({
      next: (res) => this.resumen.set(res.exitoso ? res.datos : null),
      error: () => this.resumen.set(null),
    });
  }

  cargarMaterias(): void {
    this.cargarResumen();
    this.listadoMaterias.cargar();
  }

  buscarMaterias(texto: string): void {
    this.busquedaMaterias.set(texto);
    this.busquedaMaterias$.next();
  }


  verDetalleCompleto(materia: MateriaEstudianteItem): void {
    // H-18: una matrícula cancelada o retirada es de solo lectura: no abre el detalle operativo.
    if (!esMatriculaOperable(materia)) return;
    this.paginaSesiones.set(1);
    this.selectedMateria.set(materia);
    this.vistaActual.set('DETALLE');
    this.cargarSesiones(materia);
    this.iniciarRealtime(materia);
  }

  /**
   * DEC-064: el canal SSE del grupo avisa de una sesión creada manualmente o cancelada y recarga el detalle. Sin
   * polling: la lista se recarga por evento o al recuperarse la conexión.
   */
  private iniciarRealtime(materia: MateriaEstudianteItem): void {
    this.detenerRealtime();
    if (!this.realtime || !materia.idGrupo) return;
    const grupoId = materia.idGrupo;
    this.realtime.startForGroup(grupoId);

    const sub = new Subscription();
    sub.add(onRealtimeReconnect(this.realtime.connectionState$).subscribe(() => this.recargarSesionesFrescas(materia)));
    sub.add(
      this.realtime.events().subscribe((evt: RealtimeEvent) => {
        if (evt.type === REALTIME_EVENT_TYPE.SESION_MANUAL_CREADA) {
          const payload = evt.payload as SesionManualCreadaRealtimePayload;
          if (payload?.grupo !== grupoId) return;
          this.toast.info(mensajeSesionManualCreada(payload, this.sessionTimeZone.formatTemporal(payload.fechaHoraInicio)));
          this.recargarSesionesFrescas(materia);
        } else if (evt.type === REALTIME_EVENT_TYPE.SESION_CANCELADA) {
          const payload = evt.payload as SesionCanceladaRealtimePayload;
          if (payload?.grupo === grupoId) this.recargarSesionesFrescas(materia);
        }
      })
    );
    this.realtimeSub = sub;
  }

  private detenerRealtime(): void {
    if (!this.realtimeSub) return;
    this.realtimeSub.unsubscribe();
    this.realtimeSub = null;
    this.realtime?.stop();
  }

  volverALista(): void {
    this.vistaActual.set('LISTA');
    this.detenerRealtime();
    this.selectedMateria.set(null);
    this.sesiones.set([]);
    this.totalSesiones.set(0);
    this.sesionesError.set(null);
  }

  iniciarReclamo(sesion: SesionMateriaDetalle): void {
    // Sin ausencia/retardo confirmado, o con una solicitud ya existente, no se abre la radicacion.
    if (!sesion.reclamable || sesion.estadoAsistencia === 'NO_DISPONIBLE') return;
    this.errorEnvio.set(null);
    this.reintentarConfiguracionReclamos();
    this.sesionReclamar.set(sesion);
    this.tomaReclamar.set(null);
    this.limpiarSoporte();
    this.vistaActual.set('RECLAMO');
  }

  /** Reclamo de una toma: solo si el backend la marcó reclamable. */
  iniciarReclamoToma(evento: { sesion: SesionMateriaDetalle; toma: TomaSesionEstudiante }): void {
    if (!evento.toma.reclamable) return;
    this.errorEnvio.set(null);
    this.reintentarConfiguracionReclamos();
    this.sesionReclamar.set(evento.sesion);
    this.tomaReclamar.set(evento.toma);
    this.limpiarSoporte();
    this.vistaActual.set('RECLAMO');
  }

  volverADetalle(): void {
    this.vistaActual.set('DETALLE');
    this.sesionReclamar.set(null);
    this.tomaReclamar.set(null);
    this.limpiarSoporte();
  }

  ngOnDestroy(): void {
    this.cancelarSubida();
    this.detenerRealtime();
  }

  onFileSelected(event: Event): void {
    const input = event.target as HTMLInputElement;
    const file = input.files?.[0];
    // Permite volver a elegir el mismo archivo tras un error o una cancelacion.
    input.value = '';
    if (!file || this.subiendoSoporte()) return;

    this.adjuntarArchivo(file);
  }

  adjuntarArchivo(file: File): void {
    if (this.subiendoSoporte()) return;

    const maximo = this.configuracionReclamos()?.maximoSoportes ?? 3;
    if (this.archivosAdjuntos().length >= maximo) {
      const msg = `No puedes adjuntar más de ${maximo} archivos.`;
      this.errorSoporte.set(msg);
      this.toast.error(msg);
      return;
    }

    // PAR-05: el tope sale del parametro ARCHIVO/TAMANIO_MAXIMO_BYTES (GET /configuracion/reclamos); 5 MB solo es respaldo.
    const validacion = validateSoporteFile(file, this.configuracionReclamos()?.tamanioMaximoBytes);
    if (!validacion.valid) {
      this.errorSoporte.set(validacion.message ?? 'El archivo no es válido.');
      this.toast.error(validacion.message ?? mensajeUi('UI_STUDENT_COURSES_001'));
      return;
    }

    this.errorSoporte.set(null);
    const nuevoAdjunto: SoporteAdjuntoItem = {
      nombre: file.name,
      tipo: file.type,
      tamanioKb: Math.max(1, Math.round(file.size / 1024)),
      tamanioBytes: file.size,
      fechaSubida: this.sessionTimeZone.currentDate(),
      estado: 'SUBIENDO',
    };

    this.archivosAdjuntos.update((actuales) => [...actuales, nuevoAdjunto]);
    this.subiendoSoporte.set(true);

    this.subidaEnCurso = this.claimService
      .subirSoporte(file)
      .pipe(
        finalize(() => {
          this.subidaEnCurso = null;
          this.actualizarEstadoSubiendo();
        })
      )
      .subscribe({
        next: (res) => {
          if (res.exitoso && res.datos?.fileId) {
            this.archivosAdjuntos.update((actuales) =>
              actuales.map((item) =>
                item === nuevoAdjunto || (item.nombre === file.name && item.estado === 'SUBIENDO')
                  ? {
                      ...item,
                      fileId: res.datos.fileId,
                      tamanioBytes: res.datos.tamanio,
                      urlSimulada: res.datos.url,
                      estado: 'LISTO',
                    }
                  : item
              )
            );
            const primerListo = this.archivosAdjuntos().find((a) => a.estado === 'LISTO');
            this.archivoAdjunto.set(primerListo ?? null);
            this.toast.success(getApiSuccessMessage(res, mensajeUi('UI_STUDENT_COURSES_006', { nombre: file.name })));
          } else {
            this.archivosAdjuntos.update((actuales) =>
              actuales.map((item) =>
                item === nuevoAdjunto || (item.nombre === file.name && item.estado === 'SUBIENDO')
                  ? { ...item, estado: 'RECHAZADO', error: 'No fue posible almacenar el archivo adjunto.' }
                  : item
              )
            );
          }
        },
        error: (err) => {
          const mensaje = getApiErrorMessage(err);
          this.errorSoporte.set(mensaje);
          this.archivosAdjuntos.update((actuales) =>
            actuales.map((item) =>
              item === nuevoAdjunto || (item.nombre === file.name && item.estado === 'SUBIENDO')
                ? { ...item, estado: 'RECHAZADO', error: mensaje }
                : item
            )
          );
          this.toast.error(mensaje);
        },
      });
  }

  private actualizarEstadoSubiendo(): void {
    const quedanSubiendo = this.archivosAdjuntos().some((a) => a.estado === 'SUBIENDO');
    this.subiendoSoporte.set(quedanSubiendo);
  }

  removerAdjunto(index?: number): void {
    if (index !== undefined && index >= 0) {
      this.archivosAdjuntos.update((actuales) => actuales.filter((_, i) => i !== index));
      const primerListo = this.archivosAdjuntos().find((a) => a.estado === 'LISTO');
      this.archivoAdjunto.set(primerListo ?? null);
      if (this.archivosAdjuntos().length === 0) {
        this.limpiarSoporte();
      }
      this.actualizarEstadoSubiendo();
      return;
    }
    this.cancelarSubida();
    this.archivoAdjunto.set(null);
    this.archivosAdjuntos.set([]);
    this.errorSoporte.set(null);
  }

  private limpiarSoporte(): void {
    this.cancelarSubida();
    this.archivoAdjunto.set(null);
    this.archivosAdjuntos.set([]);
    this.errorSoporte.set(null);
    this.enviandoReclamo.set(false);
  }

  private cancelarSubida(): void {
    // Cancela la peticion HTTP en vuelo (HttpClient aborta al desuscribirse).
    this.subidaEnCurso?.unsubscribe();
    this.subidaEnCurso = null;
    this.subiendoSoporte.set(false);
  }

  retirarReclamo(sesion: SesionMateriaDetalle): void {
    if (!sesion.reclamoId) return;
    const materia = this.selectedMateria();
    if (!materia) return;

    this.claimService.eliminarReclamo(sesion.reclamoId).subscribe({
      next: (res) => {
        if (res.exitoso) {
          this.toast.success(getApiSuccessMessage(res, mensajeUi('UI_STUDENT_CLAIMS_002')));
          this.recargarSesionesFrescas(materia);
        }
      },
      error: (err) => this.toast.error(getApiErrorMessage(err)),
    });
  }

  /**
   * Carga la pagina actual de sesiones del grupo de la tarjeta. El backend las entrega ya filtradas por grupo, en orden
   * cronologico y con el total real: aqui no se ordena, filtra ni pagina. Un error HTTP no se presenta como "0 sesiones": se
   * guarda en `sesionesError`. Si la pagina pedida quedo fuera de rango (p. ej. se cancelo una sesion), se vuelve a pedir la
   * ultima pagina que existe.
   */
  /**
   * PERF-EST-MM: tras un cambio conocido (evento en vivo, reconexión, reclamo radicado o retirado, asistencia con PIN) la
   * página guardada en caché ya no sirve: se descarta antes de recargar para no mostrar un instante el dato viejo.
   */
  private recargarSesionesFrescas(materia: MateriaEstudianteItem): void {
    this.claimService.invalidarSesionesMateria(materia.id);
    this.cargarSesiones(materia);
  }

  cargarSesiones(materia: MateriaEstudianteItem): void {
    this.sesionesError.set(null);
    if (!isUuid(materia.id)) {
      this.sesiones.set([]);
      this.totalSesiones.set(0);
      this.sesionesError.set(loadErrorState('IDENTIFICADOR'));
      return;
    }
    this.loadingSesiones.set(true);
    const pagina = this.paginaSesiones();
    const tamano = this.tamanoSesiones();
    this.claimService.getSesionesPorMateria(materia.id, { pagina, tamano, grupoId: materia.idGrupo }).subscribe({
      next: (res) => {
        const total = res.total ?? 0;
        const ultima = Math.max(1, Math.ceil(total / tamano));
        if ((res.datos ?? []).length === 0 && total > 0 && pagina > ultima) {
          this.paginaSesiones.set(ultima);
          this.cargarSesiones(materia);
          return;
        }
        this.sesiones.set(res.datos ?? []);
        this.totalSesiones.set(total);
        this.loadingSesiones.set(false);
        this.abrirReclamoDelEnlace(materia, res.datos ?? []);
      },
      error: (err) => {
        this.sesiones.set([]);
        this.totalSesiones.set(0);
        this.sesionesError.set(
          err instanceof IdentificadorInvalidoError ? loadErrorState('IDENTIFICADOR') : classifyLoadError(err)
        );
        this.loadingSesiones.set(false);
      },
    });
  }

  /**
   * ATA D10: abre la radicación de la toma pedida por el enlace, una sola vez. Si la sesión no está en la página cargada, se
   * busca entre todas las sesiones del grupo (una sola consulta sin paginar). Solo abre una toma que el backend marcó
   * reclamable; si no aparece o ya no lo es, el estudiante queda en el detalle de la materia.
   */
  private abrirReclamoDelEnlace(materia: MateriaEstudianteItem, pagina: SesionMateriaDetalle[]): void {
    const enlace = this.enlaceReclamo;
    this.enlaceReclamo = null;
    if (!enlace) return;
    const abrir = (sesiones: SesionMateriaDetalle[]): boolean => {
      const sesion = sesiones.find((candidata) => candidata.id === enlace.sesion);
      const toma = sesion?.tomas.find((candidata) => candidata.idToma === enlace.toma);
      if (!sesion || !toma) return false;
      this.iniciarReclamoToma({ sesion, toma });
      return true;
    };
    if (abrir(pagina)) return;
    this.claimService.getSesionesPorMateria(materia.id, { grupoId: materia.idGrupo }).subscribe({
      next: (res) => {
        if (this.selectedMateria() === materia && this.vistaActual() === 'DETALLE') abrir(res.datos ?? []);
      },
      error: () => undefined,
    });
  }

  cambiarPaginaSesiones(pagina: number): void {
    this.paginaSesiones.set(pagina);
    this.reintentarSesiones();
  }

  cambiarTamanoSesiones(tamano: number): void {
    this.tamanoSesiones.set(tamano);
    this.paginaSesiones.set(1);
    this.reintentarSesiones();
  }

  /** Reintento manual o aviso del detalle (asistencia actualizada, revisión resuelta, alerta): siempre con datos frescos. */
  reintentarSesiones(): void {
    const materia = this.selectedMateria();
    if (materia) this.recargarSesionesFrescas(materia);
  }

  enviarReclamo(event: { categoria: CategoriaJustificacion; justificacion: string }): void {
    const sesion = this.sesionReclamar();
    const materia = this.selectedMateria();
    const currentUser = this.authService.currentUser();

    if (!sesion || !materia || !event.justificacion.trim()) return;
    const estadoSesion = sesion.estadoAsistencia;
    const toma = this.tomaReclamar();
    if (!sesion.reclamable || estadoSesion === 'NO_DISPONIBLE' || (toma && !toma.reclamable)) return;
    // Una sesion PARCIAL se reclama por su toma ausente (`tomaId`); el estado de la sesion no viaja al backend, que decide
    // con sus propios registros. Para un reclamo por toma el estado original es el de la toma.
    let estadoOriginal: EstadoAsistenciaSesion | undefined;
    if (toma) {
      estadoOriginal = toma.estado === 'AUSENTE' ? 'AUSENTE' : undefined;
    } else {
      estadoOriginal = estadoSesion === 'PARCIAL' ? undefined : estadoSesion;
    }
    // Sin doble envio: ni mientras sube el soporte (aun no hay fileId) ni mientras otra radicacion esta en curso.
    if (this.enviandoReclamo() || this.subiendoSoporte()) return;

    const justificacion = event.justificacion.trim();
    const soportesListos = this.archivosAdjuntos().filter((a) => (!a.estado || a.estado === 'LISTO') && !!a.fileId);
    const soporteArchivoIds = soportesListos.map((s) => s.fileId!);
    const soporte = soportesListos[0] || this.archivoAdjunto() || undefined;
    if (soporte?.fileId && !soporteArchivoIds.includes(soporte.fileId)) {
      soporteArchivoIds.push(soporte.fileId);
    }
    const intentoId = this.intentoRadicacion.idPara(
      huellaRadicacion({
        sesionId: sesion.id,
        categoria: event.categoria,
        justificacion,
        soporteId: soporte?.fileId,
        tomaId: toma?.idToma,
      })
    );

    this.enviandoReclamo.set(true);
    this.errorEnvio.set(null);
    this.claimService
      .crearReclamo(
        {
          estudianteId: currentUser?.id || 'estudiante-current',
          estudianteNombre: currentUser?.name || 'Estudiante UCO',
          estudianteCorreo: currentUser?.email || 'estudiante@uco.edu.co',
          materiaId: materia.id,
          materiaCodigo: materia.codigo ?? '',
          materiaNombre: materia.nombre,
          grupo: materia.grupo,
          sesionId: sesion.id,
          sesionNumero: sesion.numeroSesion,
          fechaSesion: sesion.fecha,
          estadoOriginal,
          idToma: toma?.idToma ?? null,
          numeroToma: toma?.numero ?? null,
          categoria: event.categoria,
          soporteAdjunto: soporte,
          soporteArchivoIds: soporteArchivoIds.length > 0 ? soporteArchivoIds : undefined,
          justificacionSolicitud: justificacion,
        },
        intentoId
      )
      .pipe(finalize(() => this.enviandoReclamo.set(false)))
      .subscribe({
        next: (res) => {
          if (res.exitoso) {
            this.intentoRadicacion.reiniciar();
            this.toast.success(getApiSuccessMessage(res, mensajeUi('UI_STUDENT_COURSES_002')));
            this.volverADetalle();
            this.recargarSesionesFrescas(materia);
          }
        },
        error: (err) => {
          if (this.resultadoIncierto(err)) {
            // El servidor pudo haber persistido la solicitud: se refresca el estado real y el reintento conserva la correlacion.
            this.recargarSesionesFrescas(materia);
          }
          if ((err as { status?: number })?.status === 404 && this.archivoAdjunto()) {
            // El soporte ya no esta disponible para radicar (inexistente, ajeno o ya usado): hay que volver a adjuntarlo.
            this.archivoAdjunto.set(null);
            this.errorSoporte.set(mensajeUi('UI_STUDENT_COURSES_003'));
            this.toast.error(mensajeUi('UI_STUDENT_COURSES_003'));
            return;
          }
          const codigo = getApiErrorCode(err);
          if (codigo === 'ERR_TOMA_NO_RECLAMABLE' || codigo === 'ERR_RECLAMO_TOMA_DUPLICADO') {
            // La toma cambió o ya tiene reclamo: se muestra el mensaje del backend y se refresca el estado real.
            this.errorEnvio.set(getApiErrorMessage(err));
            this.recargarSesionesFrescas(materia);
            return;
          }
          if (codigo === 'ERR_PLAZO_JUSTIFICACION_VENCIDO') {
            // El backend entrega el texto institucional (con la fecha limite): se muestra junto al boton, que sigue activo.
            this.errorEnvio.set(getApiErrorMessage(err));
            return;
          }
          this.toast.error(getApiErrorMessage(err));
        },
      });
  }

  /** Sin respuesta del servidor (red/timeout) o 5xx: no se sabe si la radicacion quedo persistida. */
  private resultadoIncierto(err: unknown): boolean {
    const status = (err as { status?: number })?.status;
    return status === 0 || status === 408 || (typeof status === 'number' && status >= 500);
  }

  abrirModalMatriculaGrupo(): void {
    this.errorMatriculaGrupo.set(null);
    this.programasMatriculaGrupo.set([]);
    this.modalMatriculaGrupoVisible.set(true);
  }

  cerrarModalMatriculaGrupo(): void {
    this.errorMatriculaGrupo.set(null);
    this.modalMatriculaGrupoVisible.set(false);
  }

  enviarMatriculaPorCodigo(dato: EnvioMatriculaCodigo): void {
    let credencial: { token?: string; pin?: string };
    let idPrograma: string | undefined;
    if (typeof dato === 'object' && dato !== null) {
      credencial = dato.token ? { token: dato.token } : { pin: dato.pin };
      idPrograma = dato.idPrograma;
    } else {
      const pin = String(dato || '').trim();
      if (!/^\d{6}$/.test(pin)) {
        this.errorMatriculaGrupo.set(mensajeUi('UI_STUDENT_COURSES_004'));
        this.toast.error(mensajeUi('UI_STUDENT_COURSES_004'));
        return;
      }
      credencial = { pin };
    }

    this.errorMatriculaGrupo.set(null);
    this.procesandoMatriculaGrupo.set(true);
    const envio = idPrograma
      ? this.matriculaQrService.matricularAutenticado(credencial, idPrograma)
      : this.matriculaQrService.matricularAutenticado(credencial);
    envio.subscribe({
      next: (resultado) => {
        this.procesandoMatriculaGrupo.set(false);
        this.programasMatriculaGrupo.set([]);
        this.toast.success(getApiSuccessMessage(resultado, mensajeUi('UI_STUDENT_COURSES_005')));
        this.cerrarModalMatriculaGrupo();
        this.studentService.invalidarCacheMaterias();
        this.cargarMaterias();
      },
      error: (err) => {
        this.procesandoMatriculaGrupo.set(false);
        const mensaje = getApiErrorMessage(err);
        this.errorMatriculaGrupo.set(mensaje);
        this.toast.error(mensaje);
        // DEC-078: grupo compartido y el estudiante aún no pertenece a ninguno de sus programas: se piden los programas
        // del grupo para que elija el suyo y vuelva a confirmar (el mensaje del backend ya lo explica).
        if (getApiErrorCode(err) === CODIGO_ELEGIR_PROGRAMA) {
          const enError = this.programasDelError(err);
          if (enError.length > 0) {
            this.programasMatriculaGrupo.set(enError);
          } else {
            this.cargarProgramasMatricula(credencial);
          }
        }
      },
    });
  }

  /** Lee `programasElegibles` del cuerpo del error (si el backend lo trae); nunca interpreta el texto del mensaje. */
  private programasDelError(err: unknown): ProgramaElegibleMatriculaQr[] {
    const cuerpo = (err as { error?: { programasElegibles?: unknown } } | null)?.error;
    const lista = cuerpo?.programasElegibles;
    if (!Array.isArray(lista)) {
      return [];
    }
    return lista.filter(
      (p): p is ProgramaElegibleMatriculaQr =>
        typeof p?.idPrograma === 'string' && typeof p?.nombre === 'string'
    );
  }

  private cargarProgramasMatricula(credencial: { token?: string; pin?: string }): void {
    this.matriculaQrService.validarComoEstudiante(credencial).subscribe({
      next: (curso) => this.programasMatriculaGrupo.set(curso.programasElegibles ?? []),
      error: (err: unknown) => this.errorMatriculaGrupo.set(getApiErrorMessage(err)),
    });
  }
}
