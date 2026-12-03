import { Injectable, inject } from '@angular/core';
import { HttpClient } from '@angular/common/http';
import { Observable, delay, map, of } from 'rxjs';
import { environment } from '../../../environments/environment';
import { ApiDataResponse, ApiVoidDataResponse } from '../api/models/api-data-response.model';

/** Respuesta de `POST /api/v1/public/verificar-correo`: el mensaje institucional ya viene listo del catalogo. */
export interface EmailVerificationResultDto {
  mensaje: string;
  /** H-55: correo con el que la persona inicia sesion; el backend lo envia solo al activar una cuenta. */
  correoAcceso?: string;
}

/**
 * IDENT-001: verificacion publica del correo (token de un solo uso del enlace) y reenvio del enlace por el docente.
 * El token viaja solo en el cuerpo del POST; nunca se guarda ni se coloca en la URL de la peticion.
 */
@Injectable({ providedIn: 'root' })
export class EmailVerificationService {
  private readonly http = inject(HttpClient);


  /**
   * @param password IDENT-002: contrasena que define el titular al activar una cuenta registrada por otra persona.
   * @returns el mensaje institucional de exito que debe mostrarse y, al activar, el correo de acceso (H-55).
   */
  verifyEmail(token: string, password?: string): Observable<EmailVerificationResultDto> {
    if (environment.useFrontendMocks) {
      // Simulador: al activar (con contrasena) el backend real tambien entrega el correo de acceso (H-55).
      const resultado: EmailVerificationResultDto =
        password === undefined
          ? { mensaje: 'Su correo fue verificado. Ya puede iniciar sesión.' }
          : { mensaje: 'Su cuenta quedó activa. Ya puede iniciar sesión.', correoAcceso: 'persona.demo@uco.edu.co' };
      return of(resultado).pipe(delay(300));
    }
    return this.http
      .post<ApiDataResponse<EmailVerificationResultDto>>(
        `${environment.apiUrl}/public/verificar-correo`,
        password === undefined ? { token } : { token, password }
      )
      .pipe(map((response) => response.datos));
  }

  /**
   * H-27: `true` si el enlace sigue vigente. No lo consume (la activacion o verificacion real lo hace despues); un token
   * invalido, vencido o ya usado responde `false` sin distinguir el motivo. El token viaja solo en el cuerpo.
   */
  enlaceVigente(token: string): Observable<boolean> {
    if (environment.useFrontendMocks) {
      return of(true).pipe(delay(300));
    }
    return this.http
      .post<ApiDataResponse<{ vigente: boolean }>>(`${environment.apiUrl}/public/verificar-correo/estado`, { token })
      .pipe(map((response) => response.datos.vigente));
  }

  resendVerification(grupoId: string, estudianteId: string): Observable<ApiVoidDataResponse> {
    if (environment.useFrontendMocks) {
      return of({ exitoso: true, datos: null } as ApiVoidDataResponse).pipe(delay(300));
    }
    return this.http.post<ApiVoidDataResponse>(
      `${environment.apiUrl}/grupos/${encodeURIComponent(grupoId)}/estudiantes/${encodeURIComponent(estudianteId)}/reenviar-verificacion`,
      {}
    );
  }
}
