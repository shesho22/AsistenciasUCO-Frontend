/**
 * Espejo exacto de `AsignaturaDocenteDTO` (GET /api/v1/docente/asignaturas y, paginado, GET /api/v1/docente/grupos).
 * Una fila por asignación académica (asignatura + grupo) del docente autenticado.
 */
export interface AsignaturaDocenteApiDto {
  idAsignatura: string;
  nombreAsignatura: string;
  idGrupo: string;
  nombreGrupo: string;
  idPrograma: string;
  nombrePrograma: string;
  /** Estudiantes con matrícula activa en el grupo (uv_grupo); ausente en backends anteriores. */
  estudiantesActivos?: number | null;
  /** Cupo máximo del grupo (uv_grupo); ausente en backends anteriores. */
  capacidadMaximaPermitida?: number | null;
  /** HU058: tipo de programa (nivel formativo) del grupo; nulo si el grupo no tiene programa. */
  idTipoPrograma?: string | null;
  nombreTipoPrograma?: string | null;
  /** H-56: nombre del docente titular del grupo; ausente en backends anteriores. */
  nombreDocente?: string | null;
  /** E2E H-32: período académico del grupo; ausente en backends anteriores. */
  idPeriodoAcademico?: string | null;
  nombrePeriodoAcademico?: string | null;
  /** PAG-SERVIDOR lote 1: código de la asignatura; solo lo trae la página de GET /docente/grupos. */
  codigoAsignatura?: string | null;
}
