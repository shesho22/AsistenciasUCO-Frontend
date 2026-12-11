import { Injectable, signal, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable, map, tap } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiPageResponse, ApiResponse } from '../models/api-response.model';
import { paramsSinVacios } from '../api/pagination.util';
import { ApiPageResponse as PaginaServidor } from '../api/models/api-page-response.model';
import {
  DecanoItem,
  FacultadItem,
  IndicadoresFacultades,
  AreaConocimientoItem,
  TipoProgramaItem,
  ParametroAdminDto,
  ParametroActualizadoDto,
  ActualizarParametroRequest,
  CambioParametroDto,
  CierrePeriodoReporte,
  InstitucionItem,
  ProgramaInstitucionDto,
  AdmisionEstudianteDto,
  AdmisionEstudianteRequest,
} from '../models/role-management.model';
import { CorregirIdentidadPayload, ResultadoCorreccionIdentidad } from '../models/correccion-identidad.model';

/** DecanoItemDTO del backend (o una fila ya normalizada): la pantalla trabaja con `DecanoItem`. */
interface DecanoApiDto {
  id: string;
  idUsuario?: string;
  tipoIdentificacion?: string;
  tipoIdentificacionId?: string;
  numeroIdentificacion?: string | number | null;
  nombreCompleto?: string | null;
  primerNombre?: string | null;
  segundoNombre?: string | null;
  primerApellido?: string | null;
  segundoApellido?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  correo?: string;
  idFacultad?: string | null;
  nombreFacultad?: string;
  facultad?: string;
  fechaAsignacion?: string;
  estado?: DecanoItem['estado'];
  estaActivoDecano?: boolean | null;
  estaActivo?: boolean | null;
}

/** Filtro común de las listas paginadas del administrador (PAG-SERVIDOR lote 3). */
export interface FiltroPaginaAdmin {
  busqueda?: string | null;
  pagina: number;
  tamano: number;
}

/** FacultadItemDTO del backend (HU109-HU111, HU117). */
interface FacultadApiDto {
  id: string;
  codigo?: string;
  nombreFacultad?: string;
  nombre?: string;
  idDecano?: string;
  decanoId?: string;
  nombreCompletoDecano?: string;
  decanoNombre?: string;
  idInstitucion?: string;
  estaActivaFacultad?: boolean | null;
  totalProgramas?: unknown;
  totalEstudiantes?: unknown;
}

/** Página de parámetros: `ApiPageResponse` o, en despliegues anteriores, `ApiResponse` con `datos` y `total`. */
interface ParametrosPaginaApiDto {
  exitoso?: boolean;
  elementos?: ParametroAdminDto[];
  datos?: ParametroAdminDto[];
  numeroPagina?: number;
  tamanoPagina?: number;
  totalElementos?: number;
  total?: number;
  totalPaginas?: number;
}

@Injectable({
  providedIn: 'root',
})
export class AdminManagementService {
  private readonly http = inject(HttpClient);

  // Decanos
  private readonly _decanos = signal<DecanoItem[]>([]);
  decanos = this._decanos.asReadonly();

  // Instituciones
  private readonly _instituciones = signal<InstitucionItem[]>([]);
  instituciones = this._instituciones.asReadonly();

  // Facultades
  private readonly _facultades = signal<FacultadItem[]>([]);
  facultades = this._facultades.asReadonly();

  // Áreas de Conocimiento
  private readonly _areas = signal<AreaConocimientoItem[]>([]);
  areas = this._areas.asReadonly();

  // Tipos de Programa
  private readonly _tiposPrograma = signal<TipoProgramaItem[]>([]);
  tiposPrograma = this._tiposPrograma.asReadonly();

  // Parámetros Institucionales
  private readonly _parametros = signal<ParametroAdminDto[]>([]);
  parametros = this._parametros.asReadonly();

  // Auditoría

  // Reportes Cierre Masivo
  private readonly _reportesCierre = signal<CierrePeriodoReporte[]>([]);
  reportesCierre = this._reportesCierre.asReadonly();

  // ================= DECANOS =================
  getDecanos(): Observable<ApiResponse<DecanoItem[]>> {
    return this.http.get<ApiResponse<DecanoApiDto[]>>(`${environment.apiUrl}/admin/decanos`).pipe(
      map((res) => {
        if (res && res.exitoso && Array.isArray(res.datos)) {
          // Deduplicar decanos por ID para que cada autoridad aparezca una única vez en el catálogo
          const decanosMap = new Map<string, DecanoApiDto>();
          for (const item of res.datos) {
            if (item.id && !decanosMap.has(item.id)) {
              decanosMap.set(item.id, item);
            }
          }

          const normalizados: DecanoItem[] = Array.from(decanosMap.values()).map((raw) => this.normalizarDecano(raw));

          this._decanos.set(normalizados);
          return { ...res, datos: normalizados };
        }
        return res as unknown as ApiResponse<DecanoItem[]>;
      })
    );
  }

  /** Lleva el DecanoItemDTO del backend (o una fila ya normalizada) al modelo de presentación. */
  private normalizarDecano(raw: DecanoApiDto): DecanoItem {
    const nombreCompleto = (raw.nombreCompleto || '').trim();
    // CIERRE-W1B: el backend entrega nombres y apellidos; la pantalla no parte el nombre completo.
    const nombres = raw.nombres ?? '';
    const apellidos = raw.apellidos ?? '';

    const estaActivo = raw.estaActivoDecano ?? raw.estaActivo;
    return {
      id: raw.id,
      idUsuario: raw.idUsuario,
      tipoIdentificacion: raw.tipoIdentificacion || undefined,
      tipoIdentificacionId: raw.tipoIdentificacionId,
      numeroIdentificacion: String(raw.numeroIdentificacion || ''),
      nombreCompleto,
      primerNombre: raw.primerNombre ?? undefined,
      segundoNombre: raw.segundoNombre ?? undefined,
      primerApellido: raw.primerApellido ?? undefined,
      segundoApellido: raw.segundoApellido ?? undefined,
      nombres,
      apellidos,
      correo: raw.correo || '',
      idFacultad: raw.idFacultad || undefined,
      facultad: raw.nombreFacultad || raw.facultad || 'Sin Facultad Asignada',
      nombreFacultad: raw.nombreFacultad || raw.facultad || 'Sin Facultad Asignada',
      fechaAsignacion: raw.fechaAsignacion || '',
      estado: raw.estado || (estaActivo === false ? 'INACTIVO' : 'ACTIVO'),
      estaActivoDecano: estaActivo ?? true,
    };
  }

  /** PAG-SERVIDOR lote 3: una página de decanos (un decano por fila) buscada, filtrada por estado y paginada en el servidor. */
  getDecanosPagina(filtro: FiltroPaginaAdmin & { estaActivo?: boolean | null }): Observable<PaginaServidor<DecanoItem>> {
    return this.http
      .get<PaginaServidor<DecanoApiDto>>(`${environment.apiUrl}/admin/decanos/paginados`, {
        params: paramsSinVacios({ busqueda: filtro.busqueda, estaActivo: filtro.estaActivo, pagina: filtro.pagina, tamano: filtro.tamano }),
      })
      .pipe(map((res) => ({ ...res, elementos: (res.elementos ?? []).map((raw) => this.normalizarDecano(raw)) })));
  }

  createDecano(nuevoDecano: Omit<DecanoItem, 'id'> | Record<string, unknown>): Observable<ApiResponse<DecanoItem>> {
    return this.http.post<ApiResponse<DecanoItem>>(`${environment.apiUrl}/admin/decanos`, nuevoDecano);
  }

  /** A.2-8: cambia el estado del decano; `datos` llega como DecanoItemDTO y se normaliza para la tarjeta. */
  toggleDecanoStatus(id: string): Observable<ApiResponse<DecanoItem | null>> {
    return this.http
      .patch<ApiResponse<DecanoApiDto | null>>(`${environment.apiUrl}/admin/decanos/${id}/toggle`, {})
      .pipe(
        map((res) =>
          res?.exitoso && res.datos
            ? { ...res, datos: this.normalizarDecano(res.datos) }
            : (res as unknown as ApiResponse<DecanoItem | null>)
        )
      );
  }

  // ================= FACULTADES Y ÁREAS =================
  cargarFacultades(): Observable<ApiResponse<FacultadItem[]>> {
    return this.http.get<ApiResponse<FacultadApiDto[]>>(`${environment.apiUrl}/admin/facultades`).pipe(
      map((res) => {
        if (res.exitoso && Array.isArray(res.datos)) {
          const items: FacultadItem[] = res.datos.map((dto) => this.normalizarFacultad(dto));
          this._facultades.set(items);
          return { ...res, datos: items };
        }
        return { ...res, datos: [] };
      })
    );
  }

  /** E2E P3 F5: total, activas, inactivas y con decano de las facultades, sin traer la lista completa. */
  getIndicadoresFacultades(): Observable<IndicadoresFacultades> {
    return this.http
      .get<ApiResponse<IndicadoresFacultades>>(`${environment.apiUrl}/admin/facultades/indicadores`)
      .pipe(map((res) => res.datos ?? { total: 0, activas: 0, inactivas: 0, conDecano: 0 }));
  }

  /** Lleva el FacultadItemDTO del backend al modelo de presentación (lista completa y página del servidor). */
  private normalizarFacultad(dto: FacultadApiDto): FacultadItem {
    return {
      id: dto.id,
      codigo: dto.codigo || (dto.nombreFacultad ? dto.nombreFacultad.substring(0, 4).toUpperCase() : 'FAC'),
      nombre: dto.nombreFacultad || dto.nombre || '',
      decanoId: dto.idDecano || dto.decanoId,
      decanoNombre: dto.nombreCompletoDecano || dto.decanoNombre || 'Sin asignar',
      idInstitucion: dto.idInstitucion,
      estado: (dto.estaActivaFacultad ?? true) ? 'ACTIVO' : 'INACTIVO',
      totalProgramas: typeof dto.totalProgramas === 'number' ? dto.totalProgramas : undefined,
      totalEstudiantes: typeof dto.totalEstudiantes === 'number' ? dto.totalEstudiantes : undefined,
    };
  }

  /**
   * PAG-SERVIDOR lote 3: una página de facultades buscada, filtrada por estado y paginada en el servidor
   * (`GET /admin/facultades/paginadas`). La lista completa (`cargarFacultades`) se mantiene para selectores y validaciones.
   */
  getFacultadesPagina(filtro: FiltroPaginaAdmin & { estaActiva?: boolean | null }): Observable<PaginaServidor<FacultadItem>> {
    return this.http
      .get<PaginaServidor<FacultadApiDto>>(`${environment.apiUrl}/admin/facultades/paginadas`, {
        params: paramsSinVacios({ busqueda: filtro.busqueda, estaActiva: filtro.estaActiva, pagina: filtro.pagina, tamano: filtro.tamano }),
      })
      .pipe(map((res) => ({ ...res, elementos: (res.elementos ?? []).map((dto) => this.normalizarFacultad(dto)) })));
  }

  crearFacultad(item: { nombre: string; idDecano: string; idInstitucion?: string; codigo?: string }): Observable<ApiResponse<FacultadApiDto>> {
    return this.http.post<ApiResponse<FacultadApiDto>>(`${environment.apiUrl}/admin/facultades`, {
      nombre: item.nombre,
      idDecano: item.idDecano,
      idInstitucion: item.idInstitucion,
    }).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          const dto = res.datos;
          const decanoObj = this._decanos().find((d) => d.id === (dto.idDecano || item.idDecano));
          const nuevoItem: FacultadItem = {
            id: dto.id,
            codigo: '',
            nombre: dto.nombreFacultad || dto.nombre || item.nombre,
            decanoId: dto.idDecano || item.idDecano,
            decanoNombre: dto.nombreCompletoDecano || (decanoObj ? (decanoObj.nombreCompleto || `${decanoObj.nombres} ${decanoObj.apellidos}`.trim()) : 'Decano Titular'),
            estado: (dto.estaActivaFacultad ?? true) ? 'ACTIVO' : 'INACTIVO',
            totalProgramas: 0,
            totalEstudiantes: 0,
          };
          this._facultades.update((prev) => [nuevoItem, ...prev]);
        }
      })
    );
  }

  /** HU110 (nombre) y HU117 (decano): solo se envian los campos indicados y la señal refleja la respuesta del backend. */
  actualizarFacultad(
    id: string,
    cambios: { nombre?: string; idDecano?: string }
  ): Observable<ApiResponse<FacultadItem>> {
    return this.http
      .put<ApiResponse<FacultadApiDto>>(`${environment.apiUrl}/admin/facultades/${id}`, cambios)
      .pipe(map((res) => this.aplicarFacultadRespuesta(id, res)));
  }

  /** HU111: recibe el estado deseado (idempotente); la señal solo cambia con la respuesta exitosa. */
  cambiarEstadoFacultad(id: string, activa: boolean): Observable<ApiResponse<FacultadItem>> {
    return this.http
      .patch<ApiResponse<FacultadApiDto>>(`${environment.apiUrl}/admin/facultades/${id}/estado`, { activa })
      .pipe(map((res) => this.aplicarFacultadRespuesta(id, res)));
  }

  private aplicarFacultadRespuesta(id: string, res: ApiResponse<FacultadApiDto>): ApiResponse<FacultadItem> {
    if (!res.exitoso || !res.datos) {
      return { ...res, datos: undefined as unknown as FacultadItem };
    }
    const dto = res.datos;
    const actual = this._facultades().find((f) => f.id === id);
    const item: FacultadItem = {
      ...actual,
      id: dto.id ?? id,
      codigo: actual?.codigo ?? '',
      nombre: dto.nombreFacultad || dto.nombre || actual?.nombre || '',
      decanoId: dto.idDecano ?? actual?.decanoId,
      decanoNombre: dto.nombreCompletoDecano || actual?.decanoNombre || 'Sin asignar',
      estado: (dto.estaActivaFacultad ?? true) ? 'ACTIVO' : 'INACTIVO',
    };
    this._facultades.update((prev) => prev.map((f) => (f.id === id ? item : f)));
    return { ...res, datos: item };
  }

  cargarAreas(): Observable<ApiResponse<AreaConocimientoItem[]>> {
    return this.http.get<ApiResponse<AreaConocimientoItem[]>>(`${environment.apiUrl}/admin/areas`).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this._areas.set(res.datos);
        }
      })
    );
  }

  /** PAG-SERVIDOR lote 3: una página de áreas (catálogo de solo consulta) buscada y paginada en el servidor. */
  getAreasPagina(filtro: FiltroPaginaAdmin): Observable<PaginaServidor<AreaConocimientoItem>> {
    return this.http.get<PaginaServidor<AreaConocimientoItem>>(`${environment.apiUrl}/admin/areas/paginadas`, {
      params: paramsSinVacios({ busqueda: filtro.busqueda, pagina: filtro.pagina, tamano: filtro.tamano }),
    });
  }

  // ================= TIPOS DE PROGRAMA (HU154, solo consulta) =================
  cargarTiposPrograma(): Observable<ApiResponse<TipoProgramaItem[]>> {
    return this.http.get<ApiResponse<TipoProgramaItem[]>>(`${environment.apiUrl}/admin/tipos-programa`).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this._tiposPrograma.set(res.datos);
        }
      })
    );
  }

  // ================= PARÁMETROS INSTITUCIONALES =================
  cargarParametros(filtro?: {
    grupo?: string;
    texto?: string;
    soloEditables?: boolean;
    pagina?: number;
    tamano?: number;
  }): Observable<ApiPageResponse<ParametroAdminDto> & { datos: ParametroAdminDto[] }> {
    let params = new HttpParams();
    if (filtro?.grupo) params = params.set('grupo', filtro.grupo);
    if (filtro?.texto) params = params.set('texto', filtro.texto);
    if (filtro?.soloEditables !== undefined && filtro?.soloEditables !== null) {
      params = params.set('soloEditables', String(filtro.soloEditables));
    }
    if (filtro?.pagina) params = params.set('pagina', String(filtro.pagina));
    if (filtro?.tamano) params = params.set('tamano', String(filtro.tamano));

    return this.http.get<ParametrosPaginaApiDto | null>(`${environment.apiUrl}/admin/parametros`, { params }).pipe(
      map((res) => {
        const elementos: ParametroAdminDto[] = res?.elementos ?? res?.datos ?? [];
        this._parametros.set(elementos);
        return {
          exitoso: res?.exitoso ?? true,
          elementos,
          datos: elementos,
          numeroPagina: res?.numeroPagina ?? filtro?.pagina ?? 1,
          tamanoPagina: res?.tamanoPagina ?? filtro?.tamano ?? elementos.length,
          totalElementos: res?.totalElementos ?? res?.total ?? elementos.length,
          totalPaginas: res?.totalPaginas ?? 1,
        };
      })
    );
  }

  actualizarParametro(
    id: string,
    payload: ActualizarParametroRequest
  ): Observable<ApiResponse<ParametroActualizadoDto>> {
    return this.http.put<ApiResponse<ParametroActualizadoDto>>(
      `${environment.apiUrl}/admin/parametros/${id}`,
      payload
    );
  }

  /** Historial de cambios de un parámetro (`GET /admin/parametros/{id}/cambios`), del más reciente al más antiguo. */
  consultarCambiosParametro(
    id: string,
    pagina = 1,
    tamano = 10
  ): Observable<ApiPageResponse<CambioParametroDto>> {
    const params = new HttpParams().set('pagina', String(pagina)).set('tamano', String(tamano));
    return this.http.get<ApiPageResponse<CambioParametroDto>>(
      `${environment.apiUrl}/admin/parametros/${id}/cambios`,
      { params }
    );
  }

  // ================= CIERRE MASIVO =================
  /** Historial de cierres masivos (`GET /admin/cierre-masivo/historial`); el backend devuelve la lista completa. */
  cargarHistorialCierres(): Observable<ApiResponse<CierrePeriodoReporte[]>> {
    return this.http
      .get<ApiResponse<CierrePeriodoReporte[]> | null>(`${environment.apiUrl}/admin/cierre-masivo/historial`)
      .pipe(
        map((res) => {
          const datos = res?.datos ?? [];
          this._reportesCierre.set(datos);
          return { ...(res ?? { exitoso: true }), exitoso: res?.exitoso ?? true, datos } as ApiResponse<CierrePeriodoReporte[]>;
        })
      );
  }

  /**
   * PAG-SERVIDOR lote 4: una página del historial (`GET /admin/cierre-masivo/historial/paginado`), el más reciente primero; la tabla
   * ya no descarga el historial completo.
   */
  getHistorialCierresPagina(pagina: number, tamano: number): Observable<PaginaServidor<CierrePeriodoReporte>> {
    return this.http.get<PaginaServidor<CierrePeriodoReporte>>(`${environment.apiUrl}/admin/cierre-masivo/historial/paginado`, {
      params: paramsSinVacios({ pagina, tamano }),
    });
  }

  /** `POST /admin/cierre-masivo`: el contrato solo acepta `idPeriodoAcademico` (el backend rechaza campos extra). */
  ejecutarCierreMasivo(idPeriodoAcademico: string): Observable<ApiResponse<void>> {
    return this.http.post<ApiResponse<void>>(`${environment.apiUrl}/admin/cierre-masivo`, {
      idPeriodoAcademico,
    });
  }

  // ================= INSTITUCIONES =================
  getInstituciones(): Observable<ApiResponse<InstitucionItem[]>> {
    return this.http.get<ApiResponse<InstitucionItem[]>>(`${environment.apiUrl}/admin/instituciones`).pipe(
      tap((res) => {
        if (res.exitoso && res.datos) {
          this._instituciones.set(res.datos);
        }
      })
    );
  }

  // ================= D.4 (HU156): ADMISIÓN Y CORRECCIÓN DE ESTUDIANTES =================

  /** HU156: busca programas de la institución del administrador (GET /admin/programas). */
  getProgramasInstitucion(filtro?: {
    texto?: string | null;
    idFacultad?: string | null;
    pagina?: number;
    tamano?: number;
  }): Observable<ApiPageResponse<ProgramaInstitucionDto>> {
    let params = new HttpParams();
    if (filtro?.texto) params = params.set('texto', filtro.texto);
    if (filtro?.idFacultad) params = params.set('idFacultad', filtro.idFacultad);
    if (filtro?.pagina !== undefined && filtro?.pagina !== null) params = params.set('pagina', filtro.pagina.toString());
    if (filtro?.tamano !== undefined && filtro?.tamano !== null) params = params.set('tamano', filtro.tamano.toString());

    return this.http.get<ApiPageResponse<ProgramaInstitucionDto>>(`${environment.apiUrl}/admin/programas`, { params });
  }

  /** HU156: admite un estudiante en un programa institucional (POST /admin/estudiantes/admision). */
  admitirEstudiante(payload: AdmisionEstudianteRequest): Observable<ApiResponse<AdmisionEstudianteDto>> {
    return this.http.post<ApiResponse<AdmisionEstudianteDto>>(`${environment.apiUrl}/admin/estudiantes/admision`, payload);
  }

  /** HU156: corrección de datos de identidad de un estudiante por el administrador (PUT /admin/estudiantes/{idEstudiante}/identidad). */
  corregirIdentidadEstudiante(
    idEstudiante: string,
    payload: CorregirIdentidadPayload
  ): Observable<ApiResponse<ResultadoCorreccionIdentidad>> {
    return this.http.put<ApiResponse<ResultadoCorreccionIdentidad>>(
      `${environment.apiUrl}/admin/estudiantes/${encodeURIComponent(idEstudiante)}/identidad`,
      payload
    );
  }

  // HU161/HU162/HU164 descartadas (decision de John 2026-11-05): Institucion es un catalogo de solo consulta.
}
