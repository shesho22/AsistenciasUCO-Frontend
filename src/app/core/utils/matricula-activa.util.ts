/**
 * H-18: una materia sin el dato `esMatriculaActiva` (respuesta anterior del backend) se trata como activa. Solo las
 * activas sirven para operar (registrar asistencia, reclamar, QR, horario); las demás se muestran en solo lectura.
 */
export function esMatriculaOperable(materia: { esMatriculaActiva?: boolean | null }): boolean {
  return materia.esMatriculaActiva !== false;
}

/** Deja solo las materias con matrícula activa (o sin dato, por compatibilidad). */
export function soloMatriculasActivas<T extends { esMatriculaActiva?: boolean | null }>(materias: readonly T[]): T[] {
  return materias.filter(esMatriculaOperable);
}
