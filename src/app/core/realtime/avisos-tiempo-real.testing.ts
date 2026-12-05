import { signal } from '@angular/core';
import { Subject, merge } from 'rxjs';
import { RealtimeEvent } from './model/realtime-event.model';
import { CodigoMensajeUi, mensajeUi } from '../messages/mensajes-ui';
import { UserRole } from '../models/user.model';

/**
 * DEUDA-001 P4b, TD-083: ayudas compartidas por los specs del toast global de eventos SSE. No es código de producción:
 * solo lo importan archivos `.spec.ts`. Los códigos UI_AVISO_TIEMPO_REAL_* se reservan en RED.md.
 */
export const CODIGOS_AVISO = {
  RECLAMO_RESUELTO: 'UI_AVISO_TIEMPO_REAL_001',
  ESTUDIANTE_RETIRADO: 'UI_AVISO_TIEMPO_REAL_002',
  SESION_CANCELADA: 'UI_AVISO_TIEMPO_REAL_003',
  ALERTA_RIESGO: 'UI_AVISO_TIEMPO_REAL_004',
  ALERTA_PERDIDA: 'UI_AVISO_TIEMPO_REAL_005',
  ENLACE: 'UI_AVISO_TIEMPO_REAL_006',
  CERRAR: 'UI_AVISO_TIEMPO_REAL_007',
} as const;

/** Tabla evento -> ruta de la pantalla del estudiante (rutas existentes en app.routes.ts). */
export const RUTAS_AVISO = {
  RECLAMO_ASISTENCIA_RESUELTO: '/app/estudiante/reclamos',
  ESTUDIANTE_RETIRADO: '/app/estudiante/mis-materias/materias',
  SESION_CANCELADA: '/app/estudiante/mis-materias/horarios',
  ALERTA_INASISTENCIA: '/app/estudiante/alertas',
} as const;

/** Duración del aviso antes de cerrarse solo: un único setTimeout cancelable por aviso (sin setInterval). */
export const DURACION_AVISO_MS = 8000;

/** Texto del catálogo por código; falla (TypeError) mientras el código no exista en MENSAJES_UI. */
export function textoUi(codigo: string): string {
  return mensajeUi(codigo as CodigoMensajeUi);
}

let secuencia = 0;
export function evento(type: string, payload: unknown = {}, eventId?: string): RealtimeEvent {
  secuencia += 1;
  return { eventId: eventId ?? `evt-${secuencia}`, type, occurredAt: '2026-12-05T15:00:00Z', correlationId: null, payload };
}

export const EVENTO_RECLAMO_RESUELTO = () =>
  evento('RECLAMO_ASISTENCIA_RESUELTO', { grupo: 'g1', reclamo: 'r1', decision: 'APROBADA' });
export const EVENTO_RETIRADO = () => evento('ESTUDIANTE_RETIRADO', { grupo: 'g1', estudiante: 'e1' });
export const EVENTO_SESION_CANCELADA = () =>
  evento('SESION_CANCELADA', { grupo: 'g1', sesion: 's1', tipo: 'DOCENTE', fechaHoraInicioUtc: '2026-12-07T13:00:00Z' });
export const EVENTO_ALERTA = (tipo: string) =>
  evento('ALERTA_INASISTENCIA', { grupo: 'g1', alerta: 'a1', estudianteGrupo: 'eg1', tipo, porcentajeInasistencia: 16, umbral: 15 });

/** Stubs mínimos de RealtimeService y AuthService para los specs del aviso. */
export function crearEscenario(rolInicial: UserRole | null = 'ESTUDIANTE') {
  /** Canal del usuario (el único que escucha el aviso). */
  const eventos$ = new Subject<RealtimeEvent>();
  /** Canal del grupo abierto: nunca debe producir aviso (decisión del orquestador 2026-12-05, hallazgo 3). */
  const grupo$ = new Subject<RealtimeEvent>();
  const persona = (rol: UserRole | null) => (rol ? { id: 'u1', name: 'Persona', email: 'p@uco.edu.co', role: rol } : null);
  const usuario = signal<ReturnType<typeof persona>>(persona(rolInicial));
  return {
    eventos$,
    grupo$,
    ponerRol(nuevo: UserRole | null) {
      usuario.set(persona(nuevo));
    },
    /** Rol principal y roles efectivos del perfil (hallazgo 6). */
    ponerRoles(principal: UserRole, roles: UserRole[]) {
      usuario.set({ ...persona(principal)!, roles } as ReturnType<typeof persona>);
    },
    realtimeStub: {
      userEvents: () => eventos$.asObservable(),
      allEvents: () => merge(eventos$, grupo$),
      events: () => grupo$.asObservable(),
      startForUser: () => undefined,
      stopUser: () => undefined,
    },
    authStub: { currentUser: usuario.asReadonly() },
  };
}
