/**
 * HU112 (programas y créditos), HU128 (docentes por programa), HU143 (búsqueda de asignaturas) y HU157 (buscador de
 * estudiantes del administrador y ficha unificada con historial). Solo lectura.
 */
export interface ProgramaCreditosItem {
  idPrograma: string;
  nombrePrograma: string;
  nombreTipoPrograma: string | null;
  nombreModalidad: string | null;
  nombreJornada: string | null;
  programaActivo: boolean;
  /** Nulo si el programa todavía no tiene plan de estudio (totales en 0). */
  idPlanEstudio: string | null;
  inpPlanEstudio: number | null;
  planActivo: boolean;
  totalSemestres: number;
  totalAsignaturas: number;
  totalCreditos: number;
}

export interface DocenteFacultadItem {
  idDocente: string;
  numeroIdentificacion: string | null;
  nombreCompleto: string;
  correo: string | null;
  activo: boolean;
  programas: string | null;
  totalProgramas: number;
  totalGrupos: number;
  /** HU136: falso para un docente retirado de todos sus programas (solo en la vista del administrador). */
  tieneVinculoActivo?: boolean;
  /** CIERRE-W1B: nombres separados, agrupados y tipo de documento tal como los entrega el backend. */
  primerNombre?: string | null;
  segundoNombre?: string | null;
  primerApellido?: string | null;
  segundoApellido?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  idTipoIdentificacion?: string | null;
  codigoTipoIdentificacion?: string | null;
}

export interface AsignaturaInstitucionItem {
  idAsignatura: string;
  codigo: string;
  nombre: string;
  creditos: number | null;
  nombreArea: string | null;
  nombreComponente: string | null;
  /**
   * CULM-001 B2NM: una asignatura puede estar en varios planes. Texto con los programas y planes donde está vinculada
   * (el backend retiró nombrePrograma, idPlanEstudio, idFacultad y nombreFacultad).
   */
  planes: string | null;
  totalPlanes: number;
  activa: boolean;
}

export interface EstudianteInstitucionItem {
  idEstudiante: string;
  numeroIdentificacion: string | null;
  nombreCompleto: string;
  correo: string | null;
  activo: boolean;
  facultades: string | null;
  programas: string | null;
  totalGrupos: number;
  /** CIERRE-W1B: nombres separados y agrupados tal como los entrega el backend. */
  primerNombre?: string | null;
  segundoNombre?: string | null;
  primerApellido?: string | null;
  segundoApellido?: string | null;
  nombres?: string | null;
  apellidos?: string | null;
  /** Código corto del tipo de documento (CC, TI...); ausente si el backend no lo entrega. */
  tipoIdentificacion?: string | null;
  /** E2E H-30: `false` = la cuenta tiene el correo sin verificar; nulo o ausente = el backend no lo informa. */
  correoConfirmado?: boolean | null;
}

export interface ResumenAsistencia {
  sesionesEjecutadas: number;
  asistencias: number;
  faltasSinJustaCausa: number;
  excusas: number;
  porcentajeInasistencia: number | null;
  codigoPermanencia: string | null;
  /** NB-2: asistencias, faltas y excusas cuentan tomas; sesionesEjecutadas cuenta sesiones. Opcionales: ausentes si el backend no los entrega. */
  tomasDictadas?: number;
  horasDictadas?: number | null;
  horasFalta?: number | null;
}

/** Una matrícula del historial; el grupo, el período y el resumen son nulos si el programa no tiene grupos. */
export interface MatriculaHistorial {
  idFacultad: string;
  nombreFacultad: string;
  idPrograma: string;
  nombrePrograma: string;
  inpPlanEstudio: number | null;
  idPeriodoAcademico: string | null;
  codigoPeriodo: string | null;
  nombrePeriodo: string | null;
  idGrupo: string | null;
  codigoGrupo: number | null;
  idAsignatura: string | null;
  nombreAsignatura: string | null;
  codigoEstadoEstudiante: string | null;
  nombreEstadoEstudiante: string | null;
  resumen: ResumenAsistencia | null;
}

export interface FichaUnificadaEstudiante {
  idEstudiante: string;
  tipoIdentificacion: string | null;
  numeroIdentificacion: string | null;
  nombreCompleto: string;
  correo: string | null;
  activo: boolean;
  matriculas: MatriculaHistorial[];
}

/** Filtro común de los listados paginados: el backend aplica sus valores por defecto a lo que llegue vacío. */
/** HU136: vínculo de los docentes en la vista del administrador. */
export type EstadoVinculoDocente = 'ACTIVO' | 'SIN_VINCULO' | 'TODOS';

export interface FiltroListado {
  busqueda?: string | null;
  estadoVinculo?: EstadoVinculoDocente | null;
  estaActivo?: boolean | null;
  idPrograma?: string | null;
  idFacultad?: string | null;
  estaActiva?: boolean | null;
  pagina: number;
  tamano: number;
}

/**
 * HU061: consolidado de asistencia por grupo. La cohorte es el período académico del grupo (decisión de John,
 * 2026-11-04); el coordinador ve su programa, el decano su facultad y el administrador su institución.
 */
export interface ConsolidadoGrupoItem {
  idGrupo: string;
  codigoGrupo: number | null;
  nombreGrupo: string | null;
  idPeriodoAcademico: string | null;
  nombrePeriodoAcademico: string | null;
  idPrograma: string | null;
  nombrePrograma: string | null;
  idAsignatura: string | null;
  nombreAsignatura: string | null;
  idDocente: string | null;
  nombreDocente: string | null;
  estudiantesActivos: number;
  sesionesEjecutadas: number;
  asistencias: number;
  faltasSinJustaCausa: number;
  excusas: number;
  /** Calculado por horas (D.8), sobre horasDictadas × estudiantes activos del programa en el grupo. */
  porcentajeAsistencia: number;
  porcentajeInasistencia: number;
  estudiantesRiesgo: number;
  estudiantesPerdida: number;
  /** Horas dictadas del grupo (por estudiante). */
  horasDictadas: number;
  /** Los cuatro porcentajes suman 100 (el backend reparte el redondeo). */
  porcentajeExcusa: number;
  /** Solo horas ya dictadas sin registro de asistencia. */
  porcentajeSinRegistro: number;
  /** Horas aún no dictadas; con él los cinco porcentajes suman 100. Ausente en respuestas anteriores. */
  porcentajePorDictar?: number | null;
  /** CIERRE-W3I: nivel de permanencia del grupo que clasifica el servidor (REGULAR, RIESGO o PERDIDA). */
  codigoPermanencia?: string | null;
}

export interface FiltroConsolidado {
  idPeriodoAcademico?: string | null;
  idPrograma?: string | null;
  idAsignatura?: string | null;
  idDocente?: string | null;
  pagina: number;
  tamano: number;
}

/** HU172: un evento del rastro de auditoría (solo lectura, solo administrador). */
export interface EventoAuditoriaItem {
  id: string;
  ocurridoEn: string;
  idActor: string | null;
  tipoActor: string;
  nombreActor: string | null;
  accion: string;
  tipoRecurso: string;
  idRecurso: string | null;
  /** Valores conocidos: 'SUCCESS', 'FAILURE'. */
  resultado: string;
  idTraza: string | null;
  idCorrelacion?: string | null;
  metodoHttp: string;
  ruta: string;
  estadoHttp: number;
  ipCliente: string | null;
  codigoError: string | null;
  metadatos?: string | null;
  metadata?: string | null;
  accionAsistencia: boolean;
}

/** Rango [desde, hasta) en ISO-8601 con zona; sin rango el backend usa los últimos 7 días (máximo 90). */
export interface FiltroAuditoria {
  desde?: string | null;
  hasta?: string | null;
  accion?: string | null;
  resultado?: string | null;
  idCorrelacion?: string | null;
  soloAdministracion?: boolean | null;
  soloAsistencia?: boolean | null;
  pagina: number;
  tamano: number;
}

/** HU147: componentes de formación (BAS, INS, ESP); fijos por regla de negocio. */
export interface ComponenteFormacionItem {
  idComponente: string;
  codigo: string;
  nombre: string;
  totalAsignaturas: number;
}

/** HU155: estado de un catálogo de negocio de solo consulta (estados de solicitudes o del estudiante en el grupo). */
/** HU005/HU016: categoría (motivo) para justificar una inasistencia; catálogo de solo consulta. */
export interface CategoriaJustificacionItem {
  id: string;
  codigo: string;
  /** Texto que el formulario de reclamo envía como `categoria` (contrato vigente del radicado). */
  nombre: string;
  descripcion: string | null;
  /** CULM-001 D.2 (HU014): indica si la categoría exige adjuntar al menos un soporte documental. */
  requiereSoporte?: boolean;
}

export interface EstadoSistemaItem {
  catalogo: 'SOLICITUD' | 'ESTUDIANTE_GRUPO';
  id: string;
  codigo: string;
  nombre: string;
}

/** Una opción (id y nombre) de los filtros de materia y docente del consolidado. */
export interface OpcionConsolidado {
  id: string;
  nombre: string;
}

/**
 * CIERRE-W2A: `GET /coordinador|decano/consolidado-asistencia/opciones`. Asignaturas y docentes (titulares) con grupos dentro
 * del ámbito del usuario para el período consultado, completos y ordenados por nombre.
 */
export interface OpcionesConsolidado {
  asignaturas: OpcionConsolidado[];
  docentes: OpcionConsolidado[];
}
