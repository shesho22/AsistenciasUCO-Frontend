import { ClassSession } from './attendance.model';

export interface Course {
  id: string;
  /** Código de materia; ausente cuando el contrato de origen no lo entrega (no se sintetiza). */
  code?: string;
  name: string;
  section: string;
  /** Vacío cuando el grupo aún no tiene horario semanal. */
  schedule: string;
  /**
   * OUT_OF_GOLDEN_PATH: HorarioDocente no entrega aula (BACKEND_GOLDEN_PATH_CONTRACT §C.1), por lo
   * que el mapping real nunca lo asigna. Solo lo usan verticales legacy (grupos/mocks/decano/coordinador).
   */
  room?: string;
  /** Ausente cuando el contrato de origen no entrega el total de estudiantes. */
  enrolledStudentsCount?: number;
  cupoMaximo?: number;
  docenteName?: string;
  docenteId?: string;
  colorCategory: 'emerald' | 'amber' | 'blue' | 'purple';
  sessions?: ClassSession[];
  /** `idAsignatura` de la asignación académica (GET /docente/asignaturas). */
  asignaturaId?: string;
  dias?: string[];
  horaInicio?: string;
  horaFin?: string;
  /** HU058: tipo de programa (nivel formativo) del grupo (GET /docente/asignaturas). */
  idTipoPrograma?: string;
  nombreTipoPrograma?: string;
  /** F1: horario semanal del grupo (GET /grupos). */
  franjas?: FranjaHorario[];
  /** CULM-001 B2NM: nombres de los programas del grupo (GET /decano/grupos). */
  programas?: string[];
  /** DEC-077 (GET /coordinador/grupos): programa responsable del grupo y si el coordinador autenticado puede gestionarlo. */
  nombreProgramaResponsable?: string | null;
  esResponsable?: boolean;
  /** E2E H-32: período académico del grupo (GET /coordinador/grupos y /docente/asignaturas); dos grupos del mismo nombre se distinguen por él. */
  idPeriodoAcademico?: string | null;
  nombrePeriodoAcademico?: string | null;
}

/** F1: franja del horario semanal de un grupo. `dia` es el código de dbo.Dia (LU, MA, MI, JU, VI, SA, DO). */
export interface FranjaHorario {
  dia: string;
  nombreDia?: string;
  horaInicio: string;
  horaFin: string;
}
