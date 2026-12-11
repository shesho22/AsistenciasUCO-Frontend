import { Injectable, inject, signal } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiPageResponse, ApiResponse } from '../models/api-response.model';
import { ApiPageResponse as PaginaApi } from '../api/models/api-page-response.model';
import { obtenerTodasLasPaginas, paramsSinVacios } from '../api/pagination.util';
import { CoordinatorProgramService } from './coordinator-program.service';
import { EstudianteGrupoApiDto } from '../api/models/estudiante-grupo-api-dto.model';
import {
  ActualizarDocentePayload,
  DocenteCandidato,
  DocentePrograma,
  DocentesProgramaFiltro,
  FichaDocente,
  FichaDocenteFiltro,
  ResumenDocentesPrograma,
  VincularDocentePayload,
} from '../models/docente-programa.model';
import {
  DocenteItem,
  PlanEstudioItem,
  AsignaturaPlanItem,
  EstudianteDirectorioItem,
  PeriodoAcademicoItem,
  AreaConocimientoItem,
  AsignaturaAsociable,
  CaracterAsignatura,
  EstadoAsignaturaResultado,
} from '../models/role-management.model';
import { EstudianteDirectorioCoordinadorApiDto, EstudianteDirectorioPaginaApiDto } from '../api/models/estudiante-api-dto.model';
import { AsistenciaSesionItem, SesionGrupoItem } from '../models/asistencia-programa.model';
import { RecesoAcademico, RecesoAcademicoCreado, RecesoAcademicoPayload } from '../models/receso-academico.model';

/** Plan de estudio tal como llega del backend (HU081-HU083) o ya con la forma de la pantalla. */
type PlanEstudioApiDto = Partial<PlanEstudioItem> & {
  inp?: string | number | null;
  nombrePrograma?: string;
  estaActivoPlanEstudio?: boolean;
  justificacionEstado?: string;
};

/** Estudiante del directorio del coordinador (O2-B2). */
type EstudianteDirectorioApiDto = Partial<EstudianteDirectorioItem> & {
  numeroIdentificacion?: string | number | null;
  nombrePrograma?: string;
};

/** Periodo academico del backend (HU096-HU098): `nombre` como 2026-2 y `codigo` numerico. */
type PeriodoAcademicoApiDto = Omit<Partial<PeriodoAcademicoItem>, 'codigo'> & {
  codigo?: string | number;
  idInstitucion?: string;
};

/** Fila de la malla (HU082/HU083, CULM-001 B2NM). */
type AsignaturaPlanApiDto = Partial<AsignaturaPlanItem> & {
  idAsignatura?: string;
  idPlanEstudio?: string;
  codigoSemestre?: string;
  credito?: number;
  nombreArea?: string;
  nombreComponente?: string;
};

/**
 * HU081-HU083: el backend devuelve el plan con `inp`, `nombrePrograma`, `estaActivoPlanEstudio` y `totalSemestres`;
 * la pantalla trabaja con `PlanEstudioItem`. Los campos que ya vienen con la forma de la pantalla se conservan.
 */
export function normalizarPlanEstudio(raw: PlanEstudioApiDto | null | undefined): PlanEstudioItem {
  const inp = raw?.inp != null ? String(raw.inp) : '';
  return {
    id: raw?.id as string,
    codigo: raw?.codigo ?? (inp ? `INP-${inp}` : ''),
    nombre: raw?.nombre ?? (inp ? `Plan ${inp}` : 'Plan de estudio'),
    anioVigencia: raw?.anioVigencia ?? (Number(inp) || 0),
    programa: raw?.programa ?? raw?.nombrePrograma ?? '',
    facultad: raw?.facultad ?? '',
    // Certificación F3: el contrato no trae créditos ni asignaturas; sin dato se muestra "—", no un 0 inventado.
    totalCreditos: raw?.totalCreditos ?? null,
    totalSemestres: raw?.totalSemestres ?? 0,
    totalAsignaturas: raw?.totalAsignaturas ?? null,
    estado: raw?.estado ?? (raw?.estaActivoPlanEstudio === false ? 'INACTIVO' : 'VIGENTE'),
    descripcion: raw?.descripcion ?? raw?.justificacionEstado ?? '',
    ...(raw?.idPrograma ? { idPrograma: raw.idPrograma as string } : {}),
  };
}

/** Estudiante del directorio del coordinador (`GET /coordinador/estudiantes`, elementos paginados, O2-B2). */
export function normalizarEstudianteDirectorio(raw: EstudianteDirectorioApiDto | null | undefined): EstudianteDirectorioItem {
  return {
    id: raw?.id as string,
    documento: raw?.numeroIdentificacion != null ? String(raw.numeroIdentificacion) : (raw?.documento ?? ''),
    codigo: raw?.codigo ?? '',
    nombreCompleto: raw?.nombreCompleto ?? '',
    correo: raw?.correo ?? '',
    programa: raw?.nombrePrograma ?? raw?.programa ?? '',
    idPrograma: raw?.idPrograma,
    ...(raw?.semestreActual != null ? { semestreActual: raw.semestreActual } : {}),
    estadoMatricula: raw?.estadoMatricula ?? 'ACTIVO',
  };
}

/**
 * HU096-HU098: el backend devuelve el período con `nombre` (p. ej. 2026-2), `codigo` numérico, fechas y `estado`
 * (PLANEACION, ACTIVO o CERRADO) resuelto en la base con la fecha local institucional; la pantalla muestra el nombre como
 * código y NUNCA deduce el estado con el reloj del navegador (CIERRE-W2A).
 */
export function normalizarPeriodoAcademico(raw: PeriodoAcademicoApiDto | null | undefined): PeriodoAcademicoItem {
  const fechaInicio = String(raw?.fechaInicio ?? '');
  const fechaFin = String(raw?.fechaFin ?? '');
  const estado = raw?.estado as PeriodoAcademicoItem['estado'];
  return {
    id: raw?.id as string,
    codigo: raw?.idInstitucion !== undefined ? String(raw?.nombre ?? '') : String(raw?.codigo ?? raw?.nombre ?? ''),
    nombre: raw?.idInstitucion !== undefined ? `Período ${raw?.nombre ?? ''}` : String(raw?.nombre ?? ''),
    ...(raw?.idInstitucion !== undefined ? { nombreOriginal: String(raw?.nombre ?? '') } : {}),
    fechaInicio,
    fechaFin,
    fechaLimiteNotas: raw?.fechaLimiteNotas,
    estado,
    // `esActual` se deriva del estado que ya resolvió la base (no de fechas ni del reloj del navegador)
    esActual: raw?.esActual ?? estado === 'ACTIVO',
    ...(raw?.cierreEjecutado === undefined ? {} : { cierreEjecutado: raw.cierreEjecutado }),
  };
}

/**
 * HU082/HU083: la malla agrupa por número de semestre. El backend envía `codigoSemestre` (p. ej. "S8"),
 * `credito`, `nombreArea` y `nombreComponente`; se adaptan a `AsignaturaPlanItem` conservando lo que ya venga.
 */
export function normalizarAsignaturaPlan(raw: AsignaturaPlanApiDto | null | undefined): AsignaturaPlanItem {
  const semestre = raw?.semestre ?? Number(String(raw?.codigoSemestre ?? '').replace(/\D/g, '') || 0);
  return {
    ...raw,
    // CULM-001 B2NM: la malla trae `idAsignatura` (la fila es el vínculo asignatura-plan).
    id: (raw?.id ?? raw?.idAsignatura) as string,
    planEstudioId: (raw?.planEstudioId ?? raw?.idPlanEstudio) as string,
    creditos: raw?.creditos ?? raw?.credito ?? 0,
    semestre,
    area: raw?.area ?? raw?.nombreArea ?? '',
    componente: raw?.componente ?? raw?.nombreComponente ?? '',
    // SES-GEN-01: nulo = la materia aún no tiene horas cargadas (antes se mostraba 0).
    horasSemanales: raw?.horasSemanales ?? null,
    // `codigo` y `nombre` viajan tal cual en la fila (el resto de campos ya tiene su respaldo arriba).
  } as AsignaturaPlanItem;
}

/**
 * P5/HU147 (decisión de John, 2026-11-04): cuerpo que espera el backend al crear o editar una asignatura. El área y el
 * componente viajan por su nombre (la DB los resuelve por código o nombre exactos y rechaza los que no existen); los
 * créditos son obligatorios y mayores que cero, y el semestre debe existir en el plan.
 */
export function aSolicitudAsignatura(datos: Partial<AsignaturaPlanItem>): Record<string, unknown> {
  return {
    codigo: datos.codigo,
    nombre: datos.nombre,
    creditos: datos.creditos,
    semestreNumero: datos.semestre,
    nombreArea: datos.area,
    nombreComponente: datos.componente,
    codigoCaracter: datos.codigoCaracter,
    // SES-GEN-01: horas semanales de la materia (entero; 60 min de reloj). Ausente = no cambia (en el alta, queda sin cargar).
    ...(typeof datos.horasSemanales === 'number' ? { horasSemanales: datos.horasSemanales } : {}),
  };
}

export interface DirectorioEstudiantesQuery {
  page: number;
  size: number;
  nombre?: string;
  numeroIdentificacion?: string;
  activo?: boolean;
}

@Injectable({
  providedIn: 'root',
})
export class CoordinatorManagementService {
  private readonly http = inject(HttpClient);

  private readonly docentesSignal = signal<DocentePrograma[]>([]);
  public docentes = this.docentesSignal.asReadonly();

  private readonly totalDocentesSignal = signal(0);
  public totalDocentes = this.totalDocentesSignal.asReadonly();

  private readonly planesSignal = signal<PlanEstudioItem[]>([]);
  public planes = this.planesSignal.asReadonly();

  private readonly asignaturasSignal = signal<Record<string, AsignaturaPlanItem[]>>({});

  private readonly periodosSignal = signal<PeriodoAcademicoItem[]>([]);
  public periodos = this.periodosSignal.asReadonly();

  private readonly programaService = inject(CoordinatorProgramService);

  /** S4: el programa seleccionado por el coordinador (nulo mientras no se conozcan sus programas). */
  private programaIdActual(): string | null {
    return this.programaService.programaId();
  }

  /**
   * Carga planes de estudio y periodos academicos (endpoints /coordinador/**) bajo demanda.
   * Ya no se dispara desde el constructor: el servicio es `providedIn: 'root'` y un estudiante o docente
   * que lo inyecte no debe generar peticiones administrativas (403). Lo invocan solo las pantallas
   * de Coordinador, Decano y Administrador que consumen las senales `planes` / `periodos`.
   */
  cargarDatosAcademicosBase(): void {
    this.getPlanesEstudio().subscribe({ error: () => undefined });
    this.getPeriodosAcademicos().subscribe({ error: () => undefined });
  }

  /**
   * Solo periodos academicos (GET /coordinador/periodos-academicos, lectura compartida). Para el ADMINISTRADOR:
   * /coordinador/planes-estudio exige alcance de programa o facultad y le responde 403 (ADM-16).
   */
  cargarPeriodosAcademicosBase(): void {
    this.getPeriodosAcademicos().subscribe({ error: () => undefined });
  }

  // --- DOCENTES DEL PROGRAMA (HU062/HU063/HU089/HU091; HU090 retirada 2026-11-18) ---
  getDocentesPrograma(filtro: DocentesProgramaFiltro): Observable<ApiResponse<DocentePrograma[]>> {
    let params = new HttpParams().set('pagina', filtro.pagina).set('tamano', filtro.tamano);
    const busqueda = filtro.busqueda?.trim();
    if (busqueda) {
      params = params.set('busqueda', busqueda);
    }
    if (filtro.estaActivo !== undefined) {
      params = params.set('estaActivo', filtro.estaActivo);
    }
    return this.http
      .get<ApiResponse<DocentePrograma[]>>(`${environment.apiUrl}/coordinador/docentes`, { params })
      .pipe(
        tap((res) => {
          if (res.exitoso) {
            this.docentesSignal.set(res.datos ?? []);
            this.totalDocentesSignal.set(res.total ?? 0);
          }
        })
      );
  }

  /**
   * Compatibilidad para consumidores de solo lectura (resumen del dashboard y lista de respaldo del picker) que aun
   * trabajan con {@link DocenteItem}. Reutiliza el directorio paginado del servidor; no mantiene datos propios.
   */
  getDocentes(): Observable<ApiResponse<DocenteItem[]>> {
    return this.getDocentesPrograma({ pagina: 1, tamano: 100 }).pipe(
      map((res) => ({
        ...res,
        datos: (res.datos ?? []).map(
          (d): DocenteItem => ({
            id: d.idDocente,
            tipoIdentificacion: d.codigoTipoIdentificacion,
            numeroIdentificacion: String(d.numeroIdentificacion),
            primerNombre: d.primerNombre,
            segundoNombre: d.segundoNombre ?? '',
            primerApellido: d.primerApellido,
            segundoApellido: d.segundoApellido ?? '',
            nombres: [d.primerNombre, d.segundoNombre].filter(Boolean).join(' '),
            apellidos: [d.primerApellido, d.segundoApellido].filter(Boolean).join(' '),
            correo: d.correo,
            departamento: '',
            especialidad: '',
            estado: d.estaActivo ? 'ACTIVO' : 'INACTIVO',
            totalGruposAsignados: d.totalGruposPrograma,
          })
        ),
      }))
    );
  }

  getCandidatosDocente(busqueda: string): Observable<ApiResponse<DocenteCandidato[]>> {
    const params = new HttpParams().set('busqueda', busqueda);
    return this.http.get<ApiResponse<DocenteCandidato[]>>(`${environment.apiUrl}/coordinador/docentes/candidatos`, { params });
  }

  /** No actualiza la lista local: la pantalla recarga desde el servidor tras la respuesta (sin actualizacion optimista). */
  vincularDocente(payload: VincularDocentePayload): Observable<ApiResponse<DocentePrograma>> {
    return this.http.post<ApiResponse<DocentePrograma>>(`${environment.apiUrl}/coordinador/docentes`, payload);
  }

  /** HU092. Como en la vinculacion, la lista se recarga desde el servidor (sin actualizacion optimista). */
  actualizarDocente(idDocente: string, payload: ActualizarDocentePayload): Observable<ApiResponse<DocentePrograma>> {
    return this.http.put<ApiResponse<DocentePrograma>>(`${environment.apiUrl}/coordinador/docentes/${idDocente}`, payload);
  }

  /** HU093: activa/inactiva SOLO el vinculo con el programa. La lista se recarga desde el servidor. */
  cambiarEstadoDocente(idDocente: string, estaActivo: boolean): Observable<ApiResponse<DocentePrograma>> {
    return this.http.patch<ApiResponse<DocentePrograma>>(`${environment.apiUrl}/coordinador/docentes/${idDocente}/estado`, { estaActivo });
  }

  /** HU094: ficha del docente con su historial de grupos en el programa y el resumen de carga. */
  getFichaDocente(idDocente: string, filtro: FichaDocenteFiltro): Observable<ApiResponse<FichaDocente>> {
    let params = new HttpParams().set('pagina', filtro.pagina).set('tamano', filtro.tamano);
    if (filtro.idPeriodoAcademico) {
      params = params.set('idPeriodoAcademico', filtro.idPeriodoAcademico);
    }
    return this.http.get<ApiResponse<FichaDocente>>(`${environment.apiUrl}/coordinador/docentes/${idDocente}/ficha`, { params });
  }

  /** HU095: consolidado del directorio docente del programa (total, activos e inactivos). */
  getResumenDocentes(): Observable<ApiResponse<ResumenDocentesPrograma>> {
    return this.http.get<ApiResponse<ResumenDocentesPrograma>>(`${environment.apiUrl}/coordinador/docentes/resumen`);
  }

  // --- PLANES DE ESTUDIO ---
  getAsignaturasPlan(planId: string): AsignaturaPlanItem[] {
    return this.asignaturasSignal()[planId] || [];
  }

  /** Lista los planes (páginas de 100 hasta agotarlas; la UI aún no pagina esta lista, contrato §4.1). */
  getPlanesEstudio(programaId?: string | null): Observable<ApiResponse<PlanEstudioItem[]>> {
    return obtenerTodasLasPaginas<PlanEstudioItem>(
      this.http,
      `${environment.apiUrl}/coordinador/planes-estudio`,
      paramsPrograma(programaId)
    ).pipe(
      map(({ elementos, total }) => ({ exitoso: true, datos: elementos.map(normalizarPlanEstudio), total })),
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.planesSignal.set(res.datos);
        }
      })
    );
  }

  /**
   * PAG-SERVIDOR lote 4: una página de planes del programa (`GET /coordinador/planes-estudio?pagina&tamano`); la tabla de planes
   * ya no descarga todas las páginas.
   */
  getPlanesEstudioPagina(pagina: number, tamano: number): Observable<PaginaApi<PlanEstudioItem>> {
    return this.http
      .get<PaginaApi<PlanEstudioItem>>(`${environment.apiUrl}/coordinador/planes-estudio`, {
        params: paramsPrograma(this.programaIdActual()).set('pagina', pagina).set('tamano', tamano),
      })
      .pipe(map((page) => ({ ...page, elementos: (page.elementos ?? []).map(normalizarPlanEstudio) })));
  }

  /** Total de planes activos (vigentes): `totalElementos` del servidor con el filtro `estaActivo` y una página de un elemento. */
  getTotalPlanesVigentes(): Observable<number> {
    return this.http
      .get<PaginaApi<PlanEstudioItem>>(`${environment.apiUrl}/coordinador/planes-estudio`, {
        params: paramsPrograma(this.programaIdActual()).set('estaActivo', true).set('pagina', 1).set('tamano', 1),
      })
      .pipe(map((p) => Number(p.totalElementos ?? 0)));
  }

  /**
   * HU079. Contrato del backend (`GuardarPlanEstudioRequest`): el cuerpo es solo `{ inp }` (entero positivo, año de
   * vigencia); el programa sale del coordinador autenticado. Cualquier otro campo responde 400 `FIELD_UNKNOWN`. La
   * respuesta es `ApiDataResponse<Void>`: la lista se recarga al volver.
   */
  crearPlanEstudio(inp: number): Observable<ApiResponse<null>> {
    return this.http.post<ApiResponse<null>>(`${environment.apiUrl}/coordinador/planes-estudio`, { inp });
  }

  /** HU080. Mismo contrato que {@link crearPlanEstudio}: solo cambia el INP del plan. */
  actualizarPlanEstudio(id: string, inp: number): Observable<ApiResponse<null>> {
    return this.http.put<ApiResponse<null>>(`${environment.apiUrl}/coordinador/planes-estudio/${id}`, { inp });
  }

  /** HU081. El backend responde sin datos: la pantalla recarga la lista tras el exito. */
  toggleEstadoPlanEstudio(id: string): Observable<ApiResponse<PlanEstudioItem>> {
    return this.http.patch<ApiResponse<PlanEstudioItem>>(`${environment.apiUrl}/coordinador/planes-estudio/${id}/toggle-estado`, {}).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.planesSignal.update((prev) => prev.map((p) => (p.id === id ? res.datos : p)));
        }
      })
    );
  }

  /**
   * Una página de la malla del plan: semestre, carácter (código), búsqueda y paginación los resuelve el servidor
   * (`totalElementos` es el total real). Un plan ajeno o inexistente responde 404 (PLA_002).
   */
  getAsignaturasPlanPagina(
    planId: string,
    filtro: { semestre?: number | null; caracter?: string | null; busqueda?: string | null; pagina: number; tamano: number }
  ): Observable<PaginaApi<AsignaturaPlanItem>> {
    return this.http
      .get<PaginaApi<AsignaturaPlanItem>>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas`, {
        params: paramsSinVacios({ ...filtro, semestre: filtro.semestre || null }),
      })
      .pipe(map((page) => ({ ...page, elementos: (page.elementos ?? []).map(normalizarAsignaturaPlan) })));
  }

  /** Malla vigente del plan (vínculos activos). Lee todas las páginas: solo para pantallas que necesitan la lista completa (selectores). */
  getAsignaturasPorPlan(planId: string): Observable<ApiResponse<AsignaturaPlanItem[]>> {
    return obtenerTodasLasPaginas<AsignaturaPlanItem>(
      this.http,
      `${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas`
    ).pipe(
      map(({ elementos, total }) => ({ exitoso: true, datos: elementos.map(normalizarAsignaturaPlan), total })),
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.asignaturasSignal.update((map) => ({ ...map, [planId]: res.datos }));
        }
      })
    );
  }

  crearAsignaturaPlan(planId: string, datos: Partial<AsignaturaPlanItem>): Observable<ApiResponse<AsignaturaPlanItem>> {
    return this.http.post<ApiResponse<AsignaturaPlanItem>>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas`, aSolicitudAsignatura(datos)).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.asignaturasSignal.update((map) => ({
            ...map,
            [planId]: [...(map[planId] || []), res.datos],
          }));
          this.planesSignal.update((prev) =>
            prev.map((p) =>
              p.id === planId
                ? {
                    ...p,
                    totalAsignaturas: (p.totalAsignaturas ?? 0) + 1,
                    totalCreditos: (p.totalCreditos ?? 0) + (Number(res.datos?.creditos) || 0),
                  }
                : p
            )
          );
        }
      })
    );
  }

  actualizarAsignaturaPlan(planId: string, asigId: string, cambios: Partial<AsignaturaPlanItem>): Observable<ApiResponse<AsignaturaPlanItem>> {
    return this.http.put<ApiResponse<AsignaturaPlanItem>>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas/${asigId}`, aSolicitudAsignatura(cambios)).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.asignaturasSignal.update((map) => {
            const list = map[planId] || [];
            return {
              ...map,
              [planId]: list.map((a) => (a.id === asigId ? res.datos : a)),
            };
          });
        }
      })
    );
  }

  /** F-COO-005: asocia una asignatura existente al plan (201). Errores ASI_003, PLA_004 y PLA_006 con el mensaje del backend. */
  asociarAsignaturaPlan(
    planId: string,
    cuerpo: { idAsignatura: string; semestreNumero: number; codigoCaracter: string }
  ): Observable<ApiResponse<AsignaturaPlanItem>> {
    return this.http.post<ApiResponse<AsignaturaPlanItem>>(
      `${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas-asociadas`,
      cuerpo
    );
  }

  /** F-COO-005: quita la asignatura del plan (200). ASI_005 explica el bloqueo por grupos o asistencia. */
  desvincularAsignaturaPlan(planId: string, asigId: string): Observable<ApiResponse<null>> {
    return this.http
      .delete<ApiResponse<null>>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas/${asigId}`)
      .pipe(
        tap((res) => {
          if (res.exitoso) {
            this.asignaturasSignal.update((mapa) => ({
              ...mapa,
              [planId]: (mapa[planId] || []).filter((a) => a.id !== asigId),
            }));
          }
        })
      );
  }

  /**
   * HU074: deja la asignatura (no el vínculo con el plan) en el estado pedido y devuelve el estado real en que quedó.
   * Envía `{ estaActiva }` con el estado DESEADO: es idempotente (si ya estaba así, el backend responde 200 sin cambio y
   * con el mismo mensaje), así un doble envío o un reintento no deshace la acción. 200 trae ASI_011 / ASI_012 en
   * `mensajeUsuario`; 409 ASI_009 (grupos vigentes o futuros) y ASI_006 (compartida con programas que el coordinador no
   * coordina) llegan con el mensaje del catálogo para getApiErrorMessage. La asignatura es una sola en todos los planes:
   * el caché de cada plan que la tenga se actualiza con `datos.estaActivaAsignatura` (estado real, no el pedido).
   */
  cambiarEstadoAsignatura(idAsignatura: string, estaActiva: boolean): Observable<ApiResponse<EstadoAsignaturaResultado>> {
    return this.http
      .patch<ApiResponse<EstadoAsignaturaResultado>>(`${environment.apiUrl}/coordinador/asignaturas/${idAsignatura}/estado`, {
        estaActiva,
      })
      .pipe(
        tap((res) => {
          const estado = res.datos?.estaActivaAsignatura;
          if (res.exitoso && typeof estado === 'boolean') {
            this.asignaturasSignal.update((mapa) =>
              Object.fromEntries(
                Object.entries(mapa).map(([plan, lista]) => [
                  plan,
                  lista.map((a) => (a.id === idAsignatura ? { ...a, estaActivaAsignatura: estado } : a)),
                ])
              )
            );
          }
        })
      );
  }

  /** Asignaturas que todavía no están en el plan, paginadas y con búsqueda por código o nombre. */
  buscarAsignaturasAsociables(
    planId: string,
    filtro: { busqueda?: string | null; pagina: number; tamano: number }
  ): Observable<ApiPageResponse<AsignaturaAsociable>> {
    return this.http.get<ApiPageResponse<AsignaturaAsociable>>(
      `${environment.apiUrl}/coordinador/planes-estudio/${planId}/asignaturas-asociables`,
      { params: parametrosConsulta({ busqueda: filtro.busqueda, pagina: filtro.pagina, tamano: filtro.tamano }) }
    );
  }

  /** Catálogo de carácter de la asignatura (obligatoria u optativa). */
  getCaracteresAsignatura(): Observable<{ exitoso: boolean; datos: CaracterAsignatura[] }> {
    return this.http.get<{ exitoso: boolean; datos: CaracterAsignatura[] }>(
      `${environment.apiUrl}/coordinador/caracteres-asignatura`
    );
  }

  /**
   * Una fila por (asignatura, plan) del programa; programaId es obligatorio con varios programas. La búsqueda, el carácter
   * (código del catálogo `getCaracteresAsignatura`) y la paginación los resuelve el servidor: `totalElementos` es el total
   * real del filtro.
   */
  getAsignaturasPrograma(filtro: {
    busqueda?: string | null;
    estaActiva?: boolean | null;
    caracter?: string | null;
    pagina: number;
    tamano: number;
  }): Observable<PaginaApi<AsignaturaPlanItem>> {
    return this.http
      .get<PaginaApi<AsignaturaPlanItem>>(`${environment.apiUrl}/coordinador/asignaturas`, {
        params: parametrosConsulta({ ...filtro, programaId: this.programaIdActual() }),
      })
      .pipe(map((p) => ({ ...p, elementos: (p.elementos ?? []).map(normalizarAsignaturaPlan) })));
  }

  /** Total de vínculos asignatura-plan del programa (`totalElementos` del servidor, página de un elemento). */
  getTotalAsignaturasVinculadas(): Observable<number> {
    return this.getAsignaturasPrograma({ pagina: 1, tamano: 1 }).pipe(map((p) => Number(p.totalElementos ?? 0)));
  }

  /** P5: áreas de conocimiento reales para el formulario de asignaturas (GET /admin/areas, lectura compartida). */
  getAreasConocimiento(): Observable<ApiResponse<AreaConocimientoItem[]>> {
    return this.http.get<ApiResponse<AreaConocimientoItem[]>>(`${environment.apiUrl}/admin/areas`);
  }

  // --- PERÍODOS ACADÉMICOS ---
  getPeriodosAcademicos(): Observable<ApiResponse<PeriodoAcademicoItem[]>> {
    return this.http.get<ApiResponse<PeriodoAcademicoItem[]>>(`${environment.apiUrl}/coordinador/periodos-academicos`).pipe(
      map((res) => (res.datos ? { ...res, datos: res.datos.map((p) => normalizarPeriodoAcademico(p)) } : res)),
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.periodosSignal.set(res.datos);
        }
      })
    );
  }

  /**
   * PAG-SERVIDOR lote 4: una página de períodos (`GET /coordinador/periodos-academicos/paginados`) con la búsqueda (código o nombre,
   * sin tildes) y el estado resueltos en el servidor, la más reciente primero. No toca la lista compartida de los selectores.
   */
  getPeriodosPagina(filtro: {
    busqueda?: string | null;
    estado?: PeriodoAcademicoItem['estado'] | null;
    pagina: number;
    tamano: number;
  }): Observable<PaginaApi<PeriodoAcademicoItem>> {
    return this.http
      .get<PaginaApi<PeriodoAcademicoItem>>(`${environment.apiUrl}/coordinador/periodos-academicos/paginados`, {
        params: paramsSinVacios({ busqueda: filtro.busqueda, estado: filtro.estado, pagina: filtro.pagina, tamano: filtro.tamano }),
      })
      .pipe(map((page) => ({ ...page, elementos: (page.elementos ?? []).map((p) => normalizarPeriodoAcademico(p)) })));
  }

  /** Total de períodos en un estado (PLANEACION, ACTIVO o CERRADO): el servidor filtra y entrega `total`; no toca la lista compartida. */
  getTotalPeriodosPorEstado(estado: PeriodoAcademicoItem['estado']): Observable<number> {
    return this.http
      .get<ApiResponse<PeriodoAcademicoItem[]>>(`${environment.apiUrl}/coordinador/periodos-academicos`, {
        params: parametrosConsulta({ estado }),
      })
      .pipe(map((res) => Number(res.total ?? res.datos?.length ?? 0)));
  }

  crearPeriodoAcademico(datos: Partial<PeriodoAcademicoItem>): Observable<ApiResponse<PeriodoAcademicoItem>> {
    return this.http.post<ApiResponse<PeriodoAcademicoItem>>(`${environment.apiUrl}/admin/periodos-academicos`, datos).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.periodosSignal.update((prev) => [res.datos, ...prev]);
        }
      })
    );
  }

  actualizarPeriodoAcademico(id: string, cambios: Partial<PeriodoAcademicoItem>): Observable<ApiResponse<PeriodoAcademicoItem>> {
    return this.http.put<ApiResponse<PeriodoAcademicoItem>>(`${environment.apiUrl}/admin/periodos-academicos/${id}`, cambios).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this.periodosSignal.update((prev) => prev.map((p) => (p.id === id ? res.datos : p)));
        }
      })
    );
  }

  /** HU098. El backend rechaza con 409 si el período tiene grupos o sesiones; la pantalla recarga tras el éxito. */
  eliminarPeriodoAcademico(id: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${environment.apiUrl}/admin/periodos-academicos/${id}`).pipe(
      tap((res) => {
        if (res.exitoso) {
          this.periodosSignal.update((prev) => prev.filter((p) => p.id !== id));
        }
      })
    );
  }

  /**
   * DEC-081: días de receso del período. El administrador los lee por su ruta; decano y coordinador, por la de consulta
   * (`soloLectura`). Orden por fecha, el que entrega el backend.
   */
  getRecesosPeriodo(idPeriodo: string, soloLectura = false): Observable<ApiResponse<RecesoAcademico[]>> {
    const base = soloLectura ? 'coordinador' : 'admin';
    return this.http.get<ApiResponse<RecesoAcademico[]>>(`${environment.apiUrl}/${base}/periodos-academicos/${idPeriodo}/recesos`);
  }

  /** DEC-081: registra un día de receso; el backend cancela sus clases y avisa por correo. */
  crearRecesoPeriodo(idPeriodo: string, receso: RecesoAcademicoPayload): Observable<ApiResponse<RecesoAcademicoCreado>> {
    return this.http.post<ApiResponse<RecesoAcademicoCreado>>(`${environment.apiUrl}/admin/periodos-academicos/${idPeriodo}/recesos`, receso);
  }

  /** DEC-081: retira un día que todavía no canceló clases (409 REC_010 si ya las canceló). */
  retirarRecesoPeriodo(idPeriodo: string, idReceso: string): Observable<ApiResponse<null>> {
    return this.http.delete<ApiResponse<null>>(`${environment.apiUrl}/admin/periodos-academicos/${idPeriodo}/recesos/${idReceso}`);
  }

  agregarSemestrePlan(planId: string): Observable<ApiResponse<{ planEstudioId: string }>> {
    return this.http.post<ApiResponse<{ planEstudioId: string }>>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/semestres`, {});
  }

  eliminarSemestrePlan(planId: string, semestreNumero: number): Observable<ApiResponse<{ planEstudioId: string; semestreEliminado: number }>> {
    return this.http.delete<ApiResponse<{ planEstudioId: string; semestreEliminado: number }>>(`${environment.apiUrl}/coordinador/planes-estudio/${planId}/semestres/${semestreNumero}`);
  }

  // --- DIRECTORIO INSTITUCIONAL DE ESTUDIANTES ---
  getEstudiantesDirectorioPagina(
    query: DirectorioEstudiantesQuery
  ): Observable<EstudianteDirectorioPaginaApiDto> {
    if (environment.useFrontendMocks) {
      return this.http
        .get<ApiPageResponse<EstudianteDirectorioItem>>(`${environment.apiUrl}/coordinador/estudiantes`)
        .pipe(
          map((response) => {
            const start = query.page * query.size;
            const filtered = (response.elementos || [])
              .map(normalizarEstudianteDirectorio)
              .filter((item) => !query.nombre || item.nombreCompleto.toLowerCase().includes(query.nombre.toLowerCase()))
              .filter((item) => query.activo === undefined || (item.estadoMatricula === 'ACTIVO') === query.activo);
            const items = filtered
              .slice(start, start + query.size)
              .map((item) => ({
                id: item.id,
                idUsuario: item.id,
                tipoIdentificacionId: '',
                numeroIdentificacion: Number(item.documento) || 0,
                primerApellido: '',
                segundoApellido: '',
                primerNombre: item.nombreCompleto,
                segundoNombre: '',
                nombreCompleto: item.nombreCompleto,
                correo: item.correo,
                estaActivoUsuario: item.estadoMatricula === 'ACTIVO',
                ...(item.idPrograma ? { idPrograma: item.idPrograma } : {}),
                nombrePrograma: item.programa,
                semestreActual: item.semestreActual ?? null,
              }));
            const totalItems = filtered.length;
            return {
              items,
              totalItems,
              totalPages: Math.ceil(totalItems / query.size),
              page: query.page,
              size: query.size,
            };
          })
        );
    }

    // Fuente real: GET /coordinador/estudiantes (paginado en el servidor; trae programa y semestre del vínculo).
    let params = paramsPrograma(this.programaIdActual())
      .set('pagina', query.page + 1)
      .set('tamano', query.size);
    const busqueda = query.nombre || query.numeroIdentificacion;
    if (busqueda) params = params.set('busqueda', busqueda);
    if (query.activo !== undefined) params = params.set('estaActivo', query.activo);
    return this.http
      .get<ApiPageResponse<EstudianteDirectorioCoordinadorApiDto>>(`${environment.apiUrl}/coordinador/estudiantes`, { params })
      .pipe(
        map((pagina) => ({
          // El listado del programa no trae el estado del usuario: el filtro `estaActivo` es el único dato disponible.
          items: (pagina.elementos ?? []).map((e) => ({ ...e, estaActivoUsuario: e.estaActivoUsuario ?? query.activo ?? true })),
          totalItems: pagina.totalElementos ?? 0,
          totalPages: pagina.totalPaginas ?? 0,
          page: query.page,
          size: query.size,
        }))
      );
  }

  /**
   * Fija o limpia (`null`) el semestre del estudiante en un programa del coordinador.
   * 403 SEC_002, 404 EST_008, 400 EST_009 (rango): el mensaje lo entrega el backend.
   */
  actualizarSemestreEstudiante(
    idEstudiante: string,
    idPrograma: string,
    semestreActual: number | null
  ): Observable<ApiResponse<{ semestreActual: number | null }>> {
    return this.http.put<ApiResponse<{ semestreActual: number | null }>>(
      `${environment.apiUrl}/coordinador/estudiantes/${idEstudiante}/programas/${idPrograma}/semestre`,
      { semestreActual }
    );
  }

  /** Total de estudiantes del programa activos o inactivos: lo cuenta el servidor (`totalItems` con el filtro `activo`, página de uno). */
  getTotalEstudiantesPorEstado(activo: boolean): Observable<number> {
    return this.getEstudiantesDirectorioPagina({ page: 0, size: 1, activo }).pipe(map((p) => Number(p.totalItems ?? 0)));
  }

  /**
   * PAG-SERVIDOR lote 2: una página de los inscritos del grupo (`GET /coordinador/grupos/{id}/estudiantes`). La página y el
   * total los resuelve el servidor (solo estudiantes de los programas del coordinador); filas `EstudianteGrupoDTO`.
   */
  getInscritosGrupoPagina(grupoId: string, filtro: { pagina: number; tamano: number }): Observable<PaginaApi<EstudianteGrupoApiDto>> {
    const params = new HttpParams().set('pagina', filtro.pagina).set('tamano', filtro.tamano);
    return this.http.get<PaginaApi<EstudianteGrupoApiDto>>(`${environment.apiUrl}/coordinador/grupos/${grupoId}/estudiantes`, { params });
  }

  // --- HU064/HU060/HU061: GRUPOS, SESIONES Y ASISTENCIAS DEL PROGRAMA (SOLO LECTURA) ---
  // Los grupos del programa los pide CourseService.getCoordinatorCoursesPage (GET /coordinador/grupos, paginado en el servidor).
  getSesionesGrupo(
    grupoId: string,
    filtro: { desde?: string | null; hasta?: string | null; pagina: number; tamano: number }
  ): Observable<ApiResponse<SesionGrupoItem[]>> {
    return this.http.get<ApiResponse<SesionGrupoItem[]>>(`${environment.apiUrl}/coordinador/grupos/${grupoId}/sesiones`, {
      params: parametrosConsulta(filtro),
    });
  }

  getAsistenciasSesion(
    sesionId: string,
    filtro: { asistio?: boolean | null; pagina: number; tamano: number }
  ): Observable<ApiResponse<AsistenciaSesionItem[]>> {
    return this.http.get<ApiResponse<AsistenciaSesionItem[]>>(
      `${environment.apiUrl}/coordinador/sesiones/${sesionId}/asistencias`,
      { params: parametrosConsulta(filtro) }
    );
  }
}

function paramsPrograma(programaId: string | null | undefined): HttpParams {
  return programaId ? new HttpParams().set('programaId', programaId) : new HttpParams();
}

/** Omite los filtros vacios para que el backend aplique sus valores por defecto. */
function parametrosConsulta(filtro: Record<string, string | number | boolean | null | undefined>): HttpParams {
  let params = new HttpParams();
  for (const [clave, valor] of Object.entries(filtro)) {
    if (valor !== null && valor !== undefined && String(valor).trim() !== '') {
      params = params.set(clave, String(valor).trim());
    }
  }
  return params;
}
