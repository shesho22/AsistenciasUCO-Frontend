import { DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { EMPTY, debounceTime, filter, merge } from 'rxjs';
import { REALTIME_EVENT_TYPE } from './model/realtime-event.model';
import { RealtimeService } from './realtime.service';
import { onRealtimeReconnect } from './realtime-reconnect-trigger';

/** Eventos que cambian la lista de solicitudes de sesión extraordinaria (ATA D6; la aprobación llega como SESION_MANUAL_CREADA). */
export const EVENTOS_SOLICITUDES_SESION: readonly string[] = [
  REALTIME_EVENT_TYPE.SESION_SOLICITUD_CREADA,
  REALTIME_EVENT_TYPE.SESION_SOLICITUD_RECHAZADA,
  REALTIME_EVENT_TYPE.SESION_MANUAL_CREADA,
];

/** H-39: eventos que cambian la bandeja de reclamos del docente, el estado de los del estudiante y el contador de «Justificaciones». */
export const EVENTOS_RECLAMOS: readonly string[] = [
  REALTIME_EVENT_TYPE.RECLAMO_ASISTENCIA_RADICADO,
  REALTIME_EVENT_TYPE.RECLAMO_ASISTENCIA_RETIRADO,
  REALTIME_EVENT_TYPE.RECLAMO_ASISTENCIA_RESUELTO,
];

/** H-39: el retiro de una matrícula cambia «Mis materias» del estudiante. */
export const EVENTOS_RETIRO_MATRICULA: readonly string[] = [REALTIME_EVENT_TYPE.ESTUDIANTE_RETIRADO];

/** H-39: una sesión cancelada o creada manualmente cambia el calendario semanal («Mi horario»). */
export const EVENTOS_CALENDARIO_SESIONES: readonly string[] = [
  REALTIME_EVENT_TYPE.SESION_CANCELADA,
  REALTIME_EVENT_TYPE.SESION_MANUAL_CREADA,
];

/** Ventana para agrupar una ráfaga de eventos (varios del mismo cambio) en una sola recarga; no es sondeo: solo corre tras un evento. */
const AGRUPAR_RAFAGA_MS = 250;

/**
 * H-39: recarga una pantalla cuando el servidor avisa por SSE (canales del grupo y del usuario, sin duplicados) de un evento de los
 * `tipos` dados, y también al reconectarse un canal caído (E2E ola 3 F-05). `recargar` vuelve a pedir al servidor la página vigente;
 * la pantalla no calcula nada con el evento. Sin polling.
 */
export function recargarPorEventos(
  realtime: RealtimeService | null,
  destroyRef: DestroyRef,
  tipos: readonly string[],
  recargar: () => void
): void {
  if (!realtime) return;
  // E2E ola 3 F-05: lo que pasó mientras la red estaba caída no se reenvía; al reconectarse cualquiera de los dos canales
  // se vuelve a pedir la página vigente, igual que tras un evento.
  const reconexiones$ = merge(
    realtime.connectionState$ ? onRealtimeReconnect(realtime.connectionState$) : EMPTY,
    realtime.userConnectionState$ ? onRealtimeReconnect(realtime.userConnectionState$) : EMPTY
  );
  merge(
    realtime.allEvents().pipe(filter((evento) => !!evento && tipos.includes(evento.type))),
    reconexiones$
  )
    .pipe(debounceTime(AGRUPAR_RAFAGA_MS), takeUntilDestroyed(destroyRef))
    .subscribe(() => recargar());
}
