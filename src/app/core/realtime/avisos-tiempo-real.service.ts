import { DestroyRef, Injectable, Signal, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { CodigoMensajeUi, mensajeUi } from '../messages/mensajes-ui';
import { RealtimeEvent } from './model/realtime-event.model';
import { RealtimeService } from './realtime.service';

/** Duración del aviso antes de cerrarse solo (un setTimeout cancelable por aviso; sin polling). */
export const DURACION_AVISO_MS = 8000;

/** Aviso emergente de un evento SSE del estudiante, con enlace a la pantalla del evento. */
export interface AvisoTiempoReal {
  readonly id: string;
  /** Texto resuelto del catálogo de mensajes UI en el momento de publicar. */
  readonly texto: string;
  readonly textoEnlace: string;
  readonly ruta: string;
  /** Código del texto; la vista lo vuelve a resolver para recibir el del catálogo remoto cuando llegue. */
  readonly codigoTexto: CodigoMensajeUi;
}

interface DestinoAviso {
  readonly codigo: CodigoMensajeUi;
  readonly ruta: string;
}

const RUTA_ALERTAS = '/app/estudiante/alertas';

/** Devuelve el destino del aviso o null si el evento no produce aviso. Solo evalúa códigos canónicos. */
function destinoDeEvento(evento: RealtimeEvent): DestinoAviso | null {
  switch (evento.type) {
    case 'RECLAMO_ASISTENCIA_RESUELTO':
      return { codigo: 'UI_AVISO_TIEMPO_REAL_001', ruta: '/app/estudiante/reclamos' };
    case 'ESTUDIANTE_RETIRADO':
      return { codigo: 'UI_AVISO_TIEMPO_REAL_002', ruta: '/app/estudiante/mis-materias/materias' };
    case 'SESION_CANCELADA':
      return { codigo: 'UI_AVISO_TIEMPO_REAL_003', ruta: '/app/estudiante/mis-materias/horarios' };
    case 'ALERTA_INASISTENCIA': {
      const tipo = (evento.payload as { tipo?: unknown } | null | undefined)?.tipo;
      if (tipo === 'ADVERTENCIA') return { codigo: 'UI_AVISO_TIEMPO_REAL_004', ruta: RUTA_ALERTAS };
      if (tipo === 'PERDIDA') return { codigo: 'UI_AVISO_TIEMPO_REAL_005', ruta: RUTA_ALERTAS };
      return null;
    }
    default:
      return null;
  }
}

/**
 * DEUDA-001 P4b, TD-083: aviso global de eventos SSE relevantes para el estudiante. Una sola suscripción a
 * `RealtimeService.allEvents()`; sin historial ni campana.
 */
@Injectable({ providedIn: 'root' })
export class AvisosTiempoRealService {
  private readonly realtime = inject(RealtimeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly avisosSignal = signal<readonly AvisoTiempoReal[]>([]);
  private readonly temporizadores = new Map<string, ReturnType<typeof setTimeout>>();
  private suscripcion: Subscription | null = null;
  private secuencia = 0;

  readonly avisos: Signal<readonly AvisoTiempoReal[]> = this.avisosSignal.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detener());
  }

  iniciar(): void {
    if (this.suscripcion) return;
    this.suscripcion = this.realtime.allEvents().subscribe((evento) => this.alRecibir(evento));
  }

  detener(): void {
    this.suscripcion?.unsubscribe();
    this.suscripcion = null;
    this.temporizadores.forEach((t) => clearTimeout(t));
    this.temporizadores.clear();
    this.avisosSignal.set([]);
  }

  cerrar(id: string): void {
    const temporizador = this.temporizadores.get(id);
    if (temporizador !== undefined) {
      clearTimeout(temporizador);
      this.temporizadores.delete(id);
    }
    if (this.avisosSignal().some((a) => a.id === id)) {
      this.avisosSignal.update((lista) => lista.filter((a) => a.id !== id));
    }
  }

  private alRecibir(evento: RealtimeEvent | null | undefined): void {
    if (!evento?.type || this.auth.currentUser()?.role !== 'ESTUDIANTE') return;
    const destino = destinoDeEvento(evento);
    if (!destino || this.rutaActiva() === destino.ruta) return;
    this.secuencia += 1;
    const id = `aviso-${this.secuencia}`;
    this.avisosSignal.update((lista) => [
      ...lista,
      {
        id,
        texto: mensajeUi(destino.codigo),
        textoEnlace: mensajeUi('UI_AVISO_TIEMPO_REAL_006'),
        ruta: destino.ruta,
        codigoTexto: destino.codigo,
      },
    ]);
    this.temporizadores.set(id, setTimeout(() => this.cerrar(id), DURACION_AVISO_MS));
  }

  private rutaActiva(): string {
    return this.router.url.split(/[?#]/)[0];
  }
}
