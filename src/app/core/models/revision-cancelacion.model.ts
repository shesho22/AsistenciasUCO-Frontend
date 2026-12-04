/**
 * Valores conocidos: 'PENDIENTE_DOCENTE', 'MANTENIDO', 'PROPUESTA_COORDINACION', 'PROPUESTA_DECANATURA',
 * 'PROPUESTA', 'APROBADA', 'RECHAZADA', 'RECHAZADO', 'CANCELADO_POR_INASISTENCIA'.
 */
export type EstadoRevisionCancelacion = string;

/** Valores conocidos: 'MANTENER', 'PROPONER_CANCELACION', 'PROPONER'. */
export type DecisionDocente = string;

/**
 * Valores conocidos: 'CONFIRMAR_CANCELACION', 'APROBAR', 'RECHAZAR_PROPUESTA', 'RECHAZAR', 'ESCALAR_DECANO',
 * 'ESCALAR'.
 */
export type DecisionResolutor = string;

/** Valores conocidos: 'COORDINADOR', 'DECANO'. */
export type PerfilResolutor = string;

export interface RevisionCancelacion {
  id: string;
  idMatricula?: string;
  idGrupo?: string;
  codigoGrupo?: number | string;
  nombreGrupo?: string;
  idAsignatura?: string;
  nombreAsignatura?: string;
  idEstudiante?: string;
  nombreEstudiante?: string;
  numeroIdentificacionEstudiante?: string | null;
  porcentajeInasistencia?: number;
  estado: EstadoRevisionCancelacion;
  nombreEstado?: string;
  motivoDocente?: string | null;
  fechaPropuestaDocente?: string | null;
  fechaDecisionDocenteUtc?: string | null;
  motivoResolutor?: string | null;
  motivoResolucion?: string | null;
  fechaResolucion?: string | null;
  fechaResolucionUtc?: string | null;
  escaladoADecano?: boolean;
  requiereAccionDocente?: boolean;
  requiereAccionResolutor?: boolean;
  /** Solo en las bandejas del coordinador y del decano; la del docente no lo envía (TD-118: el docente nunca resuelve). */
  esResolutorActual?: boolean;
  accionesPermitidas?: string[];
  perfilResolutorActual?: PerfilResolutor;
  fechaEscalamientoUtc?: string | null;
  estudiante?: { id: string; nombreCompleto: string };
  estadoMatricula?: string;
  grupo?: { id: string; codigo: number | string; nombre: string };
  asignatura?: { id: string; nombre: string };
  docente?: { id: string; nombreCompleto: string };
  programa?: { id: string; nombre: string };
  porcentajeCreacion?: number;
  porcentajeActual?: number;
  umbralPerdida?: number;
  /** CIERRE-W3I: nivel de permanencia vigente que clasifica el servidor (REGULAR, RIESGO o PERDIDA); el semaforo solo lo pinta. */
  codigoPermanenciaActual?: string | null;
  horasFalta?: number;
  horasDictadas?: number;
  fechaCreacionUtc?: string;
  decisionDocente?: string;
  decisionResolucion?: string | null;
  resolutor?: { id: string; nombreCompleto: string } | null;
}

export interface MarcaRevisionResumen {
  id: string;
  estado: EstadoRevisionCancelacion | string;
  nombreEstado?: string;
  requiereAccionDocente?: boolean;
  requiereAccionResolutor?: boolean;
  perfilResolutorActual?: PerfilResolutor | null;
  accionesPermitidas?: string[];
}

export interface MarcaInasistencia {
  id?: string;
  /**
   * Valores conocidos: 'RIESGO', 'PERDIDA_PENDIENTE', 'PENDIENTE_DOCENTE', 'MANTENIDO', 'PROPUESTA_COORDINACION',
   * 'PROPUESTA_DECANATURA', 'PROPUESTA', 'RECHAZADO', 'CANCELADO_POR_INASISTENCIA'.
   */
  estado?: string;
  nombreEstado?: string;
  requiereAccionDocente?: boolean;
  requiereAccionResolutor?: boolean;
  perfilResolutorActual?: PerfilResolutor | null;
  accionesPermitidas?: string[];
  porcentaje?: number;
  idRevision?: string | null;
  fechaRevision?: string | null;
  motivo?: string | null;
  advertenciaVigente?: boolean;
  fechaAdvertenciaUtc?: string | null;
  perdidaVigente?: boolean;
  fechaPerdidaUtc?: string | null;
  revision?: MarcaRevisionResumen | null;
}

export type MarcaRevisionDocente = MarcaInasistencia;

export interface FiltroRevisionesCancelacion {
  idPrograma?: string;
  programaId?: string;
  idGrupo?: string;
  grupoId?: string;
  estado?: EstadoRevisionCancelacion;
  soloPendientes?: boolean;
  pagina?: number;
  tamano?: number;
}

export interface DecisionDocentePayload {
  decision: DecisionDocente;
  motivo?: string;
}

export interface DecisionResolutorPayload {
  decision: DecisionResolutor;
  motivo: string;
}

/** TD-117: total de revisiones pendientes del rol y, si hay exactamente una, el grupo al que pertenece. */
export interface ResumenRevisionesPendientes {
  total: number;
  grupoUnicoId: string | null;
}
