import { CancelacionSesion, EstadoSesion, EstadoSolicitudSesion } from './sesion-estado.model';

/** HU064/HU060/HU061: consultas de solo lectura del coordinador sobre su programa. */
export interface GrupoProgramaItem {
  id: string;
  codigo: number | null;
  nombre: string;
  idAsignatura: string | null;
  nombreAsignatura: string;
  idDocente: string | null;
  /** Nombre del docente titular que entrega el backend; null si no hay o no es visible para el coordinador. */
  nombreDocente?: string | null;
  capacidadMaxima: number | null;
  estudiantesActivos: number | null;
  cuposDisponibles: number | null;
  habilitado: boolean;
  inicioPeriodo: string | null;
  finPeriodo: string | null;
  /** Horario semanal del grupo (CIERRE-W2A), de lunes a domingo; vacío si aún no tiene horario. */
  franjas?: { codigoDia: string; nombreDia?: string | null; horaInicio: string; horaFin: string }[];
  /** DEC-077: programa responsable del grupo (único que lo gestiona); null si no tiene. */
  idProgramaResponsable?: string | null;
  nombreProgramaResponsable?: string | null;
  /** DEC-077: true solo si el coordinador autenticado es el del programa responsable. */
  esResponsable?: boolean;
  /** E2E H-32: período académico del grupo (id y nombre que entrega el servidor). */
  idPeriodoAcademico?: string | null;
  nombrePeriodoAcademico?: string | null;
}

export interface SesionGrupoItem {
  id: string;
  idGrupo: string;
  codigoGrupo: number | null;
  nombreGrupo: string;
  nombre: string;
  numero: number | null;
  codigo: string;
  numeroSemana: number | null;
  /** v1: `LocalDateTime` sin zona; se presenta literal, nunca se reinterpreta (APP-04). */
  fechaHoraInicio: string | null;
  fechaHoraFin: string | null;
  /** APP-04 (aditivo): instantes UTC con `Z`, presentes solo si `estadoTemporal = CONFIRMADA`. */
  fechaHoraInicioUtc?: string | null;
  fechaHoraFinUtc?: string | null;
  estadoTemporal?: 'CONFIRMADA' | 'INDETERMINADA' | null;
  /** CULM-001 B.1 (aditivo): estado de la sesion y detalle de la cancelacion. */
  estado?: EstadoSesion;
  cancelacion?: CancelacionSesion | null;
  /** DEC-065 (2): solicitud de sesión extraordinaria (null = sesión programada o manual anterior). */
  estadoSolicitud?: EstadoSolicitudSesion | null;
  pendienteAprobacion?: boolean;
}

export interface AsistenciaSesionItem {
  idDetalleAsistencia: string;
  idSesion: string;
  nombreSesion: string;
  idEstudiante: string | null;
  numeroIdentificacion: string | null;
  nombreCompleto: string;
  asistio: boolean;
  codigoRazonCausa: string | null;
  nombreRazonCausa: string | null;
  fechaHoraInicio: string | null;
  fechaHoraFin: string | null;
}

