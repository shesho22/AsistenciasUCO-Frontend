import { Injectable, inject } from '@angular/core';
import { HttpClient, HttpParams } from '@angular/common/http';
import { Observable } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiDataResponse } from '../api/models/api-data-response.model';
import {
  AccionMasivaToma,
  AsistenciaToma,
  CierreToma,
  FaltanteToma,
  FiltroEstadoToma,
  LoteToma,
  LoteTomaRequest,
  ModoToma,
  PaginaApi,
  PaginaTomaFiltrada,
  RegistroSesion,
  RegistroTomaRequest,
  ResumenTomasEstudiante,
  ResumenTomasEstudiantePaginado,
  TomaAsistencia,
  TomasSesion,
} from '../models/toma-asistencia.model';

/** CULM-001 B.2 (CONTRACT 3.2.5). Los errores del backend se propagan sin traducir. */
@Injectable({ providedIn: 'root' })
export class TomaAsistenciaService {
  private readonly http = inject(HttpClient);

  private get api(): string {
    return environment.apiUrl;
  }

  abrirToma(sesionId: string, modo: ModoToma): Observable<ApiDataResponse<TomaAsistencia>> {
    return this.http.post<ApiDataResponse<TomaAsistencia>>(`${this.api}/sesiones/${sesionId}/tomas`, { modo });
  }

  consultarTomas(sesionId: string): Observable<ApiDataResponse<TomasSesion>> {
    return this.http.get<ApiDataResponse<TomasSesion>>(`${this.api}/sesiones/${sesionId}/tomas`);
  }

  /** Minutos y estado por estudiante de la sesión; el cálculo es del backend. */
  consultarResumenSesion(sesionId: string): Observable<ApiDataResponse<ResumenTomasEstudiante[]>> {
    return this.http.get<ApiDataResponse<ResumenTomasEstudiante[]>>(`${this.api}/sesiones/${sesionId}/tomas/resumen`);
  }

  cerrarToma(tomaId: string, marcarAusentes: boolean | null): Observable<ApiDataResponse<CierreToma>> {
    return this.http.post<ApiDataResponse<CierreToma>>(`${this.api}/tomas/${tomaId}/cierre`, { marcarAusentes });
  }

  registrarAsistencias(tomaId: string, registros: RegistroTomaRequest[]): Observable<ApiDataResponse<LoteToma>> {
    const cuerpo: LoteTomaRequest = { registros };
    return this.http.post<ApiDataResponse<LoteToma>>(`${this.api}/tomas/${tomaId}/asistencias`, cuerpo);
  }

  consultarAsistencias(tomaId: string, pagina: number, tamano: number): Observable<PaginaApi<AsistenciaToma>> {
    return this.http.get<PaginaApi<AsistenciaToma>>(`${this.api}/tomas/${tomaId}/asistencias`, {
      params: this.paginacion(pagina, tamano),
    });
  }

  consultarFaltantes(tomaId: string, pagina: number, tamano: number): Observable<PaginaApi<FaltanteToma>> {
    return this.http.get<PaginaApi<FaltanteToma>>(`${this.api}/tomas/${tomaId}/faltantes`, {
      params: this.paginacion(pagina, tamano),
    });
  }

  /** PAG-SERVIDOR lote 6: página de la toma con el filtro por estado, la búsqueda y los conteos resueltos en el servidor. */
  consultarAsistenciasFiltradas(
    tomaId: string,
    filtro: { estado: FiltroEstadoToma; busqueda: string },
    pagina: number,
    tamano: number
  ): Observable<PaginaTomaFiltrada> {
    return this.http.get<PaginaTomaFiltrada>(`${this.api}/tomas/${tomaId}/asistencias/filtradas`, {
      params: this.conBusqueda(this.paginacion(pagina, tamano).set('estado', filtro.estado), filtro.busqueda),
    });
  }

  /** PAG-SERVIDOR lote 6: marcar todos presentes o los faltantes como falta, en el servidor y ya guardado. */
  marcarMasivo(tomaId: string, accion: AccionMasivaToma): Observable<ApiDataResponse<LoteToma>> {
    return this.http.post<ApiDataResponse<LoteToma>>(`${this.api}/tomas/${tomaId}/asistencias/masivas`, { accion });
  }

  /** PAG-SERVIDOR lote 6: resumen de la sesión paginado en el servidor, con el estado de cada estudiante en cada toma. */
  consultarResumenSesionPaginado(
    sesionId: string,
    busqueda: string,
    pagina: number,
    tamano: number
  ): Observable<PaginaApi<ResumenTomasEstudiantePaginado>> {
    return this.http.get<PaginaApi<ResumenTomasEstudiantePaginado>>(`${this.api}/sesiones/${sesionId}/tomas/resumen/paginado`, {
      params: this.conBusqueda(this.paginacion(pagina, tamano), busqueda),
    });
  }

  /** PAG-SERVIDOR lote 6: detalle de la sesión (documento y último registro) paginado en el servidor. */
  consultarRegistrosSesion(sesionId: string, busqueda: string, pagina: number, tamano: number): Observable<PaginaApi<RegistroSesion>> {
    return this.http.get<PaginaApi<RegistroSesion>>(`${this.api}/sesiones/${sesionId}/registros/paginados`, {
      params: this.conBusqueda(this.paginacion(pagina, tamano), busqueda),
    });
  }

  private conBusqueda(params: HttpParams, busqueda: string): HttpParams {
    const limpia = busqueda.trim();
    return limpia === '' ? params : params.set('busqueda', limpia);
  }

  private paginacion(pagina: number, tamano: number): HttpParams {
    return new HttpParams().set('pagina', String(pagina)).set('tamano', String(tamano));
  }
}
