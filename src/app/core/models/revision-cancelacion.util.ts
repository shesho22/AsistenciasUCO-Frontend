import { RevisionCancelacion } from './revision-cancelacion.model';
import { REALTIME_EVENT_TYPE, RealtimeEvent } from '../realtime/model/realtime-event.model';

/**
 * Tipos de evento que cambian una revisión de cancelación (creada, propuesta/decidida, resuelta, reasignada o escalada).
 * El backend los publica a sus destinatarios por el canal del usuario (H-01, E2E 2026-11-30): las vistas de revisiones y
 * el contador del menú recargan con cualquiera de ellos.
 */
export const EVENTOS_REVISION_CANCELACION: ReadonlySet<string> = new Set<string>([
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_CREADA,
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_DECIDIDA,
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_PROPUESTA,
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_RESUELTA,
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_RESOLUCION,
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_REASIGNADA,
  REALTIME_EVENT_TYPE.REVISION_CANCELACION_ESCALADA,
]);

/** Verdadero si el evento cambia una revisión de cancelación; tolera eventos nulos del transporte. */
export function esEventoRevisionCancelacion(evento: RealtimeEvent | null | undefined): boolean {
  return !!evento && EVENTOS_REVISION_CANCELACION.has(evento.type);
}

/** Grupo del payload de un evento de revisión o alerta, si viene (los eventos del canal del usuario lo traen siempre). */
export function grupoDelEvento(evento: RealtimeEvent | null | undefined): string | null {
  const payload = evento?.payload as { grupo?: unknown } | null | undefined;
  return typeof payload?.grupo === 'string' && payload.grupo ? payload.grupo : null;
}

/** % de inasistencia vigente de una revisión: el backend lo entrega; el cliente solo elige el campo disponible. */
export function porcentajeRevision(rev: RevisionCancelacion): number | null {
  return rev.porcentajeActual ?? rev.porcentajeInasistencia ?? rev.porcentajeCreacion ?? null;
}

export function nombreEstudianteRevision(rev: RevisionCancelacion): string {
  return rev.estudiante?.nombreCompleto || rev.nombreEstudiante || 'Estudiante';
}
