/**
 * Zona horaria de la institucion (UCO). Todas las fechas y horas de sesiones, festivos, plazos y auditoria se
 * interpretan y se muestran en esta zona, sin importar la del navegador (decision 2026-12-10, E2E ola 4).
 * Colombia no tiene horario de verano: el desfase es fijo (UTC-05:00).
 */
export const ZONA_INSTITUCIONAL = 'America/Bogota';

/** Desfase fijo de la zona institucional en el formato de `DatePipe` (`+hhmm`). */
export const DESFASE_INSTITUCIONAL = '-0500';
