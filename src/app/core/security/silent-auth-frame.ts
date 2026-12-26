import { Injectable } from '@angular/core';
import { BaselineCallback, parseCallback } from './baseline-oidc';

/** Página mínima de retorno del marco oculto; Nginx solo permite embeberla desde este mismo origen. */
export const SILENT_RETURN_PATH = '/assets/silent-check-sso.html';
/** Tiempo máximo que se espera al IdP dentro del marco antes de pasar a la redirección de página completa. */
export const SILENT_FRAME_TIMEOUT_MS = 6_000;

/**
 * PB-11: re-autenticación silenciosa (prompt=none) en un marco oculto, para renovar el access token sin recargar la
 * página ni perder lo escrito. Solo acepta el mensaje del propio marco y del propio origen. Aislado para poder
 * sustituirlo en pruebas.
 */
@Injectable({ providedIn: 'root' })
export class SilentAuthFrame {
  authorize(url: string, timeoutMs = SILENT_FRAME_TIMEOUT_MS): Promise<BaselineCallback> {
    return new Promise((resolve, reject) => {
      const marco = document.createElement('iframe');
      marco.style.display = 'none';
      marco.title = 'Renovación de la sesión';
      marco.setAttribute('aria-hidden', 'true');

      const cerrar = () => {
        clearTimeout(limite);
        window.removeEventListener('message', alRecibir);
        marco.remove();
      };
      const alRecibir = (evento: MessageEvent) => {
        if (evento.origin !== window.location.origin || evento.source !== marco.contentWindow) return;
        if (typeof evento.data !== 'string' || !evento.data.startsWith('?')) return;
        cerrar();
        resolve(parseCallback(evento.data));
      };
      const limite = setTimeout(() => {
        cerrar();
        reject(new Error('El proveedor de identidad no respondió en el marco oculto.'));
      }, timeoutMs);

      window.addEventListener('message', alRecibir);
      marco.src = url;
      document.body.append(marco);
    });
  }
}
