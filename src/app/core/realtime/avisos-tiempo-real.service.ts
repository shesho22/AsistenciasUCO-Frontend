import { DestroyRef, Injectable, Signal, inject, signal } from '@angular/core';
import { Router } from '@angular/router';
import { Subscription } from 'rxjs';
import { AuthService } from '../services/auth.service';
import { hasAnyRole } from '../models/user.model';
import { CodigoMensajeUi, mensajeUi } from '../messages/mensajes-ui';
import { RealtimeEvent } from './model/realtime-event.model';
import { RealtimeService } from './realtime.service';

/** Duración del aviso antes de cerrarse solo (un setTimeout cancelable por aviso; sin polling). */
export const DURACION_AVISO_MS = 8000;

/** Máximo de avisos visibles a la vez; al llegar otro se descarta el más antiguo. */
export const MAX_AVISOS_VISIBLES = 3;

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
 * DEUDA-001 P4b, TD-083: aviso global de eventos SSE relevantes para el estudiante. Una sola suscripción al
 * canal del usuario (`RealtimeService.userEvents()`, nunca el del grupo); sin historial ni campana.
 */
@Injectable({ providedIn: 'root' })
export class AvisosTiempoRealService {
  private readonly realtime = inject(RealtimeService);
  private readonly auth = inject(AuthService);
  private readonly router = inject(Router);

  private readonly avisosSignal = signal<readonly AvisoTiempoReal[]>([]);
  private readonly temporizadores = new Map<string, ReturnType<typeof setTimeout>>();
  /** Pausas activas por aviso (puntero y foco suman); con alguna, el cierre automático no corre. */
  private readonly pausas = new Map<string, number>();
  private suscripcion: Subscription | null = null;
  private secuencia = 0;

  readonly avisos: Signal<readonly AvisoTiempoReal[]> = this.avisosSignal.asReadonly();

  constructor() {
    inject(DestroyRef).onDestroy(() => this.detener());
  }

  iniciar(): void {
    if (this.suscripcion) return;
    this.suscripcion = this.realtime.userEvents().subscribe((evento) => this.alRecibir(evento));
  }

  detener(): void {
    this.suscripcion?.unsubscribe();
    this.suscripcion = null;
    this.temporizadores.forEach((t) => clearTimeout(t));
    this.temporizadores.clear();
    this.pausas.clear();
    this.avisosSignal.set([]);
  }

  /** Detiene el cierre automático mientras el puntero o el foco estén en el aviso (cada llamada suma una pausa). */
  pausar(id: string): void {
    if (!this.avisosSignal().some((a) => a.id === id)) return;
    this.pausas.set(id, (this.pausas.get(id) ?? 0) + 1);
    this.cancelarTemporizador(id);
  }

  /** Quita una pausa; al quedar sin ninguna, el aviso vuelve a contar sus 8 s completos. */
  reanudar(id: string): void {
    const pausas = this.pausas.get(id);
    if (pausas === undefined) return;
    if (pausas > 1) {
      this.pausas.set(id, pausas - 1);
      return;
    }
    this.pausas.delete(id);
    this.programarCierre(id);
  }

  cerrar(id: string): void {
    this.cancelarTemporizador(id);
    this.pausas.delete(id);
    if (this.avisosSignal().some((a) => a.id === id)) {
      this.avisosSignal.update((lista) => lista.filter((a) => a.id !== id));
    }
  }

  private alRecibir(evento: RealtimeEvent | null | undefined): void {
    const usuario = this.auth.currentUser();
    if (!evento?.type || !usuario || !hasAnyRole(usuario, ['ESTUDIANTE'])) return;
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
    this.programarCierre(id);
    while (this.avisosSignal().length > MAX_AVISOS_VISIBLES) {
      this.cerrar(this.avisosSignal()[0].id);
    }
  }

  private programarCierre(id: string): void {
    this.temporizadores.set(id, setTimeout(() => this.cerrar(id), DURACION_AVISO_MS));
  }

  private cancelarTemporizador(id: string): void {
    const temporizador = this.temporizadores.get(id);
    if (temporizador !== undefined) {
      clearTimeout(temporizador);
      this.temporizadores.delete(id);
    }
  }

  private rutaActiva(): string {
    return this.router.url.split(/[?#]/)[0];
  }
}
