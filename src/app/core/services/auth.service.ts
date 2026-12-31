import { consumirRetornoQr, esRutaAsistenciaQr, guardarRetornoQr } from '../utils/qr-return-url.util';
import { Injectable, OnDestroy, inject, signal, computed, effect } from '@angular/core';
import { EstudiantePortalCacheService } from './estudiante-portal-cache.service';
import { Router } from '@angular/router';
import { Observable, of } from 'rxjs';
import { ApiResponse } from '../models/api-response.model';
import { RolConEntidad, User, UserRole, VinculoInstitucional, entidadACargo } from '../models/user.model';
import { MOCK_USERS_BY_ROLE, MOCK_USERS_LIST } from '../mocks/user.mock';
import { environment } from '../../../environments/environment';
import {
  BaselineOidcConfig,
  BASELINE_HTTP_TIMEOUT_MS,
  buildAuthorizeUrl,
  buildInteractiveLoginUrl,
  buildLogoutUrl,
  clearPending,
  exchangeCode,
  loadPending,
  parseCallback,
  pkceChallenge,
  randomUrlSafe,
  isPublicRoute,
  recentSilentAttempt,
  safeInternalPath,
  savePending,
  withBaselineTimeout,
} from '../security/baseline-oidc';
import { BrowserNavigator } from '../security/browser-navigator';
import { SILENT_RETURN_PATH, SilentAuthFrame } from '../security/silent-auth-frame';
import { CambiosSinGuardarService } from './cambios-sin-guardar.service';
import { esCodigoMensajeUi, mensajeUi } from '../messages/mensajes-ui';
import { quitarBarrasFinales } from '../utils/barras-finales.util';


/** Compatibilidad del modo legacy: el refresh token solo existe en memoria y sessionStorage.
 * El modo baseline no entra por este canal: no existe refresh token accesible desde JavaScript. */
const SESSION_REFRESH_TOKEN_KEY = 'gestio_session_refresh_token';

/** Claves residuales de versiones anteriores que pudieran quedar en el navegador del usuario. */
const LEGACY_STORAGE_KEYS = [
  'gestio_access_token',
  'gestio_refresh_token',
  'gestio_current_user',
  'gestio_asistencia_mock_role',
] as const;

/** Canal BroadcastChannel para sincronización de sesión entre pestañas sin transmitir datos sensibles. */
const AUTH_BROADCAST_CHANNEL = 'uco_auth_bus';

/** Tras un fallo del marco oculto no se reintenta de inmediato (varias peticiones seguidas esperarían cada una). */
const SILENT_FRAME_RETRY_MS = 10_000;

const API_RESOURCE_CLIENT_ID = 'asistencias-api';

const VALID_INSTITUTIONAL_ROLES: readonly UserRole[] = [
  'ADMINISTRADOR',
  'DECANO',
  'COORDINADOR',
  'DOCENTE',
  'ESTUDIANTE',
];

// Forma general de UUID (RFC 4122, cualquier versión/variante): valida que
// idUsuario sea un identificador institucional real, no una versión concreta.
const UUID_PATTERN =
  /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

interface JwtTokenPayload {
  sub?: string;
  idUsuario?: string;
  email?: string;
  preferred_username?: string;
  given_name?: string;
  family_name?: string;
  name?: string;
  numeroIdentificacion?: string;
  exp?: number;
  iat?: number;
  realm_access?: {
    roles?: string[];
  };
  resource_access?: {
    [key: string]: {
      roles?: string[];
    };
  };
}

function parseJwt(token: string): JwtTokenPayload | null {
  try {
    const base64Url = token.split('.')[1];
    if (!base64Url) return null;
    const unpadded = base64Url.replaceAll('-', '+').replaceAll('_', '/');
    // base64url (JWT) no lleva padding; atob() sí lo requiere.
    const base64 = unpadded.padEnd(unpadded.length + ((4 - (unpadded.length % 4)) % 4), '=');
    const jsonPayload = decodeURIComponent(
      atob(base64)
        .split('')
        .map((c) => '%' + ('00' + c.charCodeAt(0).toString(16)).slice(-2))
        .join('')
    );
    return JSON.parse(jsonPayload) as JwtTokenPayload;
  } catch {
    // Token ilegible: se trata como ausente (sin registrar el contenido del token).
    return null;
  }
}

/**
 * HU178: etiqueta del área del decano y del coordinador mientras llega su perfil y cuando el perfil confirma que no
 * tienen su entidad a cargo (facultad o programa). Nunca un nombre de facultad o de programa quemado.
 */
const DEPARTAMENTO_PENDIENTE: Readonly<Record<RolConEntidad, string>> = {
  DECANO: 'Decanatura',
  COORDINADOR: 'Coordinación de programa',
};
const DEPARTAMENTO_SIN_ENTIDAD: Readonly<Record<RolConEntidad, string>> = {
  DECANO: 'Sin facultad asignada',
  COORDINADOR: 'Sin programa asignado',
};

function esRolConEntidad(role: UserRole): role is RolConEntidad {
  return role === 'DECANO' || role === 'COORDINADOR';
}

/** HU178: vínculos válidos de `GET /usuarios/perfil`; `undefined` si el perfil no trae la lista. */
function mapearVinculos(valor: unknown): VinculoInstitucional[] | undefined {
  if (!Array.isArray(valor)) {
    return undefined;
  }
  return valor
    .filter(
      (v): v is VinculoInstitucional =>
        !!v && typeof v.rol === 'string' && typeof v.nombreEntidad === 'string' && v.nombreEntidad.trim() !== ''
    )
    .map((v) => ({ rol: v.rol, nombreEntidad: v.nombreEntidad }));
}

/** Identidad institucional resuelta por el backend (`GET /api/v1/auth/me`). */
interface InstitutionalIdentity {
  idUsuario: string;
  roles: UserRole[];
}

type IdentityResolution =
  | { status: 'resolved'; identity: InstitutionalIdentity }
  | { status: 'unauthenticated' }
  | { status: 'forbidden' }
  | { status: 'rejected' }
  | { status: 'unavailable' };

function isValidUuid(value: unknown): value is string {
  return typeof value === 'string' && UUID_PATTERN.test(value);
}

/** Marcador neutro del nombre mientras no se hidrata el perfil (el token no trae nombre); no es un dato real. */
export const NOMBRE_MARCADOR_SESION = 'Usuario Institucional';

@Injectable({
  providedIn: 'root',
})
export class AuthService implements OnDestroy {
  private readonly router = inject(Router);
  /** PERF-EST-MM: la caché del portal del estudiante pertenece al usuario autenticado; se vacía al cambiar o cerrar sesión. */
  private readonly estudiantePortalCache = inject(EstudiantePortalCacheService);

  // ── Signals públicos ──────────────────────────────────────────────────────
  currentUser = signal<User | null>(null);
  token = signal<string | null>(null);
  isAuthenticated = computed(() => !!this.token());
  private readonly mockModeSignal = signal<boolean>(environment.useMocks);
  isMockMode = computed(() => this.mockModeSignal());
  /**
   * true desde que el usuario pide cerrar sesión hasta que el navegador abandona la SPA. Permite a los
   * layouts tapar la interfaz mientras se navega al logout del PDP, en vez de re-pintarla sin usuario.
   */
  readonly cerrandoSesion = signal<boolean>(false);
  /** Mensaje de autenticación para la pantalla de login (cuenta sin rol, retorno inválido, etc.). */
  authError = signal<string | null>(null);
  /**
   * Un SECURITY_PROVIDER desconocido NO se convierte en legacy: la aplicación queda sin autenticación y la
   * pantalla de login lo informa.
   */
  securityConfigError = computed(() =>
    environment.security.provider === 'invalid'
      ? 'Configuración de seguridad inválida: SECURITY_PROVIDER debe ser "legacy" o "baseline".'
      : null
  );

  // ── Estado interno de renovación ──────────────────────────────────────────
  /**
   * Refresh token vigente en memoria. Se replica en sessionStorage
   * (SESSION_REFRESH_TOKEN_KEY) solo para restaurar la sesión tras F5; siempre
   * se modifica mediante `storeRefreshToken` para mantener ambos sincronizados.
   * NUNCA se persiste en localStorage (AGENTS.md §3.3).
   */
  private readonly refreshTokenInMemory = signal<string | null>(null);

  /**
   * Promise de renovación en vuelo para serializar llamadas concurrentes
   * (complementado por la cola BehaviorSubject del AuthInterceptor).
   */
  private refreshInFlight: Promise<boolean> | null = null;
  private baselineRenewalStarted = false;
  /** Renovación en el marco oculto en vuelo (PB-11): las peticiones simultáneas comparten una sola. */
  private silentRenewalInFlight: Promise<boolean> | null = null;
  private silentRenewalFailedAt = 0;
  /** Shared only by the app initializer and authGuard for this document's startup restoration. */
  private startupSessionPromise: Promise<boolean> | null = null;
  /** True while a silent OIDC full-page navigation is taking the browser to the identity provider. */
  private authenticationRedirectPending = false;
  private readonly navigator = inject(BrowserNavigator);
  private readonly silentFrame = inject(SilentAuthFrame);
  private readonly cambiosSinGuardar = inject(CambiosSinGuardarService);

  // ── BroadcastChannel multi-pestaña ────────────────────────────────────────
  private readonly authChannel = new BroadcastChannel(AUTH_BROADCAST_CHANNEL);

  setMockMode(enabled: boolean): void {
    // Persistir ambos estados evita que un USE_MOCKS=true definido por runtime
    // reaparezca al eliminar la preferencia local durante el mismo arranque.
    localStorage.setItem('USE_MOCKS', String(enabled));
    // En producción el modo simulado no existe (sus datos no viajan en el bundle).
    this.mockModeSignal.set(enabled && !environment.production);
  }

  constructor() {
    effect(() => this.estudiantePortalCache.asegurarPropietario(this.currentUser()?.id ?? null));
    // Limpieza defensiva: eliminar claves residuales de versiones anteriores.
    this.purgeLegacyStorage();
    if (this.isBaselineMode()) {
      // Una sesión BFF no admite refresh tokens accesibles desde JavaScript.
      this.storeRefreshToken(null);
    }

    // Escuchar eventos de otras pestañas (LOGOUT, SESSION_EXPIRED).
    this.authChannel.onmessage = (event: MessageEvent) => {
      const { type } = (event.data ?? {}) as { type?: string };
      if (type === 'LOGOUT' || type === 'SESSION_EXPIRED') {
        // Limpiar signals en memoria y el refresh token de ESTA pestaña (su
        // sessionStorage es propio) sin re-emitir el evento (evita bucle).
        this.token.set(null);
        this.currentUser.set(null);
        this.storeRefreshToken(null);
        const currentUrl: string = this.router.url ?? '';
        if (!currentUrl.startsWith('/login')) {
          void this.router.navigate(['/login']);
        }
      }
    };
  }

  isBaselineMode(): boolean {
    return environment.security.provider === 'baseline';
  }

  ngOnDestroy(): void {
    this.authChannel.close();
  }

  /** Refresh token de sesión persistido en sessionStorage (null si no hay o el storage no está disponible). */
  private readPersistedRefreshToken(): string | null {
    try {
      return sessionStorage.getItem(SESSION_REFRESH_TOKEN_KEY);
    } catch {
      return null;
    }
  }

  /**
   * Fija (o borra, con `null`) el refresh token en memoria y en sessionStorage.
   * Si sessionStorage no está disponible la sesión sigue funcionando solo en
   * memoria (sin restauración tras F5).
   */
  private storeRefreshToken(token: string | null): void {
    this.refreshTokenInMemory.set(token);
    try {
      if (token) {
        sessionStorage.setItem(SESSION_REFRESH_TOKEN_KEY, token);
      } else {
        sessionStorage.removeItem(SESSION_REFRESH_TOKEN_KEY);
      }
    } catch {
      // Storage bloqueado o lleno: continuar solo con la copia en memoria.
    }
  }

  /** Elimina del navegador toda clave sensible que pudo haber dejado una versión anterior. */
  private purgeLegacyStorage(): void {
    for (const key of LEGACY_STORAGE_KEYS) {
      localStorage.removeItem(key);
    }
  }

  /** VAL-oleada3 MSG-06: los textos de autenticación salen del catálogo de mensajes del frontend (códigos AUTH_*). */
  private resolveAuthMessage(code: string): string {
    return code.startsWith('AUTH_') && esCodigoMensajeUi(code) ? mensajeUi(code) : mensajeUi('AUTH_ERROR_DESCONOCIDO');
  }

  /**
   * Punto común del arranque: APP_INITIALIZER y authGuard esperan la misma restauración para que la navegación
   * protegida no envíe al usuario a /login mientras el estado aún está vacío.
   */
  initializeSessionOnce(): Promise<boolean> {
    this.startupSessionPromise ??= this.initKeycloak();
    return this.startupSessionPromise;
  }

  /** Inicializa/restaura la sesión. Puede invocarse de nuevo fuera del arranque (p. ej. durante callbacks OIDC). */
  initKeycloak(): Promise<boolean> {
    return this.initializeSession();
  }

  /** Indica que el arranque ya inició una redirección OIDC silenciosa de página completa. */
  hasPendingAuthenticationRedirect(): boolean {
    return this.authenticationRedirectPending;
  }

  /**
   * H-72: true cuando el access token ya venció y la re-autenticación silenciosa de página completa está en marcha. Las
   * peticiones HTTP no deben salir con ese token (responderían 401 en consola): la página está por recargarse.
   */
  tokenVencidoConRenovacionEnCurso(): boolean {
    if (!this.authenticationRedirectPending) return false;
    const exp = parseJwt(this.token() ?? '')?.exp;
    return typeof exp === 'number' && exp <= Math.floor(Date.now() / 1000);
  }

  private async initializeSession(): Promise<boolean> {
    if (this.mockModeSignal()) {
      const initialRole: UserRole = 'DOCENTE';
      this.loginAsMockUser(initialRole, false);
      return true;
    }

    if (environment.security.provider === 'invalid') {
      this.clearSession();
      return false;
    }

    if (this.isBaselineMode()) {
      return this.initBaselineSession();
    }

    const currentToken = this.token();
    if (currentToken) {
      const payload = parseJwt(currentToken);
      const nowSeconds = Math.floor(Date.now() / 1000);
      if (payload?.exp && payload.exp > nowSeconds + 10) {
        return true;
      }
    }

    // Restaurar con el refresh token en memoria o, tras F5, con el de sessionStorage.
    const refreshToken = this.refreshTokenInMemory() || this.readPersistedRefreshToken();
    if (!refreshToken) {
      return false;
    }

    const restored = await this.refreshAccessToken(refreshToken);
    if (!restored) {
      this.token.set(null);
      this.currentUser.set(null);
      this.storeRefreshToken(null);
      return false;
    }
    return true;
  }

  /**
   * Restaura la sesión del modo baseline (Authorization Code + PKCE contra el realm central).
   *  1. Con `?code&state` (retorno del IdP) intercambia el código y deja el access token SOLO en memoria.
   *  2. Con `?error=login_required` no hay sesión SSO: el usuario ve el login.
   *  3. Sin parámetros intenta una re-autenticación silenciosa (prompt=none) contra la sesión SSO; la página se
   *     redirige y esta promesa no se resuelve. Un intento reciente evita bucles de redirección.
   * No existe refresh token en JavaScript ni se persiste ninguna credencial.
   */
  private async initBaselineSession(): Promise<boolean> {
    this.token.set(null);
    this.currentUser.set(null);
    this.storeRefreshToken(null);
    this.authError.set(null);

    const callback = parseCallback(window.location.search);
    if (callback.code || callback.error) {
      return this.completeBaselineCallback(callback);
    }

    // Rutas publicas (QR de matricula, verificacion de correo): sin sesion no se redirige al IdP; la pagina se muestra tal cual.
    if (isPublicRoute(window.location.pathname)) {
      clearPending();
      return false;
    }

    if (recentSilentAttempt()) {
      clearPending();
      return false;
    }
    try {
      await this.redirectToBaselineAuthorize(true, this.currentReturnPath());
      return false;
    } catch {
      this.authenticationRedirectPending = false;
      clearPending();
      this.replaceBaselineUrl('/login');
      this.authError.set(this.resolveAuthMessage('AUTH_NETWORK_ERROR'));
      return false;
    }
  }

  /** Retorno del IdP (`?code&state` o `?error`): intercambia el código por el access token, que queda SOLO en memoria. */
  private async completeBaselineCallback(callback: ReturnType<typeof parseCallback>): Promise<boolean> {
    const pending = loadPending();
    clearPending();
    if (callback.error) {
      this.replaceBaselineUrl('/login');
      if (callback.error !== 'login_required' && callback.error !== 'interaction_required') {
        this.authError.set(this.resolveAuthMessage('AUTH_GENERIC_ERROR'));
      }
      return false;
    }
    if (!pending || !callback.code || callback.state !== pending.state) {
      this.replaceBaselineUrl('/login');
      this.authError.set(this.resolveAuthMessage('AUTH_INVALID_RESPONSE'));
      return false;
    }
    try {
      const { accessToken } = await exchangeCode(this.baselineConfig(), callback.code, pending.verifier);
      const payload = parseJwt(accessToken);
      const resolution = payload
        ? await this.fetchInstitutionalIdentity(accessToken)
        : ({ status: 'rejected' } as IdentityResolution);
      if (resolution.status === 'unavailable') {
        this.clearSession();
        clearPending();
        this.replaceBaselineUrl('/login');
        this.authError.set(this.resolveAuthMessage('AUTH_NETWORK_ERROR'));
        return false;
      }
      if (resolution.status === 'unauthenticated' || resolution.status === 'forbidden') {
        this.clearSession();
        clearPending();
        this.replaceBaselineUrl('/login');
        this.authError.set(
          this.resolveAuthMessage(
            resolution.status === 'unauthenticated' ? 'AUTH_UNAUTHENTICATED' : 'AUTH_FORBIDDEN'
          )
        );
        return false;
      }
      const user =
        payload && resolution.status === 'resolved' ? this.mapIdentityToUser(payload, resolution.identity) : null;
      if (!user) {
        this.replaceBaselineUrl('/login');
        this.authError.set(this.resolveAuthMessage('AUTH_NO_ROLE_ASSIGNED'));
        return false;
      }
      this.token.set(accessToken);
      this.currentUser.set(user);
      // El JWT de baseline no trae claims de nombre: el nombre visible se hidrata desde el perfil de la DB (HU006) sin
      // retrasar la navegacion. Si el perfil esta apagado o falla, la sesion sigue con los datos del token.
      void this.fetchProfileFromBackend(accessToken);
      // CULM-001 B.2 (NB-8): el estudiante que abrio el QR sin sesion vuelve a esa URL (clave de un solo uso).
      const retornoQr = consumirRetornoQr();
      const target = retornoQr
        ?? (pending.returnUrl === '/' || pending.returnUrl.startsWith('/login')
          ? this.homePathForRole(user.role)
          : pending.returnUrl);
      this.replaceBaselineUrl(target);
      return true;
    } catch {
      this.clearSession();
      clearPending();
      this.replaceBaselineUrl('/login');
      this.authError.set(this.resolveAuthMessage('AUTH_NETWORK_ERROR'));
      return false;
    }
  }

  /**
   * Login interactivo: lo realiza el BFF del PDP (aprovisiona la identidad del usuario en el catálogo de seguridad
   * y establece la sesión SSO central) y vuelve a la SPA, que obtiene entonces su access token por PKCE.
   * La SPA nunca recibe ni envía contraseñas.
   */
  startBaselineLogin(returnUrl?: string): void {
    if (this.securityConfigError()) {
      return;
    }
    const target = safeInternalPath(returnUrl ?? this.currentReturnPath());
    clearPending();
    const returnTo = `${window.location.origin}/login?returnUrl=${encodeURIComponent(target)}`;
    this.navigator.assign(buildInteractiveLoginUrl(this.baselineConfig(), returnTo));
  }

  private baselineConfig(): BaselineOidcConfig {
    return {
      issuerUrl: environment.security.baselineIssuerUrl,
      clientId: environment.security.baselineClientId,
      redirectUri: `${window.location.origin}/login`,
      pdpUrl: environment.security.baselineUrl,
    };
  }

  private async redirectToBaselineAuthorize(silent: boolean, returnUrl: string): Promise<void> {
    const state = randomUrlSafe(16);
    const verifier = randomUrlSafe(48);
    // La bandera se arma antes del primer await: así el interceptor ya sabe que el navegador está por salir hacia el IdP.
    if (silent) this.authenticationRedirectPending = true;
    const challenge = await pkceChallenge(verifier);
    // La URL del QR (con su token) solo se conserva en sessionStorage; nunca viaja al IdP.
    if (esRutaAsistenciaQr(returnUrl)) guardarRetornoQr(returnUrl);
    savePending({ state, verifier, returnUrl: safeInternalPath(returnUrl), silent, createdAt: Date.now() });
    this.navigator.assign(buildAuthorizeUrl(this.baselineConfig(), { state, challenge, silent }));
  }

  /** Ruta interna actual de la SPA; en /login conserva el `returnUrl` solicitado. */
  private currentReturnPath(): string {
    const path = window.location.pathname || '/';
    if (path.startsWith('/login')) {
      return safeInternalPath(new URLSearchParams(window.location.search).get('returnUrl'));
    }
    return safeInternalPath(`${path}${window.location.search}`);
  }

  private replaceBaselineUrl(path: string): void {
    try {
      window.history.replaceState({}, '', safeInternalPath(path));
    } catch {
      // Sin History API la navegación del router corrige la URL.
    }
  }

  /** Aterrizaje posterior al login: el Panel principal para todos los roles (P3 C5). */
  private homePathForRole(_role: UserRole): string {
    return '/app/dashboard';
  }

  async loginWithCredentials(usernameInput: string, passwordInput: string): Promise<User> {
    if (environment.security.provider === 'invalid') {
      throw new Error(this.securityConfigError() ?? 'Configuración de seguridad inválida.');
    }

    if (this.isBaselineMode()) {
      // El modo baseline no acepta password grant ni recibe credenciales en la SPA.
      this.startBaselineLogin();
      throw new Error('Redirigiendo al inicio de sesión institucional.');
    }

    const username = (usernameInput || '').trim();
    const password = passwordInput || '';

    if (!username || !password) {
      throw new Error(this.resolveAuthMessage('AUTH_FIELDS_REQUIRED'));
    }

    if (this.mockModeSignal()) {
      const foundMock = MOCK_USERS_LIST.find(
        (u) =>
          u.email.toLowerCase() === username.toLowerCase() ||
          u.role.toLowerCase() === username.toLowerCase()
      );
      const roleToUse: UserRole = foundMock ? foundMock.role : 'DOCENTE';
      this.loginAsMockUser(roleToUse, true);
      return this.currentUser()!;
    }

    const keycloakUrl = quitarBarrasFinales(environment.keycloak.url);
    const tokenEndpoint = `${keycloakUrl}/realms/${environment.keycloak.realm}/protocol/openid-connect/token`;

    const body = new URLSearchParams({
      client_id: environment.keycloak.clientId,
      grant_type: 'password',
      username: username,
      password: password,
      scope: 'openid email profile',
    });

    let response: Response;
    try {
      response = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });
    } catch (networkError) {
      throw new Error(this.resolveAuthMessage('AUTH_NETWORK_ERROR'), { cause: networkError });
    }

    if (!response.ok) {
      let errorCode = 'AUTH_GENERIC_ERROR';
      try {
        const errorJson = await response.json();
        // En OAuth 2.0 (RFC 6749 §5.2), 'invalid_grant' es el estándar inmutable para credenciales inválidas.
        // Se evalúa el código formal y nunca cadenas libres en inglés ('Invalid user credentials').
        if (errorJson?.error === 'invalid_grant') {
          errorCode = 'AUTH_INVALID_CREDENTIALS';
        }
      } catch {
        // Ignorar error al parsear cuerpo
      }
      throw new Error(this.resolveAuthMessage(errorCode));
    }

    const tokenData = await response.json();
    const accessToken: string = tokenData.access_token;
    const refreshToken: string | undefined = tokenData.refresh_token;

    const payload = parseJwt(accessToken);
    if (!payload) {
      throw new Error(this.resolveAuthMessage('AUTH_INVALID_RESPONSE'));
    }

    const user = this.mapPayloadToUser(payload);
    if (!user) {
      throw new Error(this.resolveAuthMessage('AUTH_NO_ROLE_ASSIGNED'));
    }

    // Access token y usuario SOLO en memoria — NUNCA en localStorage (AGENTS.md §3.3).
    // El refresh token va a memoria + sessionStorage (restauración tras F5). Si
    // Keycloak no lo devuelve no se fabrica uno, y se descarta cualquier residual.
    this.token.set(accessToken);
    this.currentUser.set(user);
    this.storeRefreshToken(refreshToken ?? null);

    await this.fetchProfileFromBackend(accessToken);

    this.navigateForRole(user.role);
    return this.currentUser() || user;
  }

  /**
   * Renueva el access token. Sin refresh token explícito, las llamadas simultáneas (interceptor HTTP, canal del grupo,
   * canal del usuario) comparten una sola petición: con rotación de refresh token en Keycloak, dos peticiones con el
   * mismo token harían fallar la segunda o invalidarían la sesión.
   */
  refreshAccessToken(refreshTokenStr?: string): Promise<boolean> {
    if (refreshTokenStr) {
      return this.ejecutarRefresh(refreshTokenStr);
    }
    this.refreshInFlight ??= this.ejecutarRefresh().finally(() => {
      this.refreshInFlight = null;
    });
    return this.refreshInFlight;
  }

  private async ejecutarRefresh(refreshTokenStr?: string): Promise<boolean> {
    if (this.isBaselineMode()) {
      return false;
    }

    // Prioridad: parámetro explícito > signal en memoria. NUNCA localStorage.
    // (La restauración tras F5 la orquesta initKeycloak pasando el de sessionStorage.)
    const refreshToken = refreshTokenStr || this.refreshTokenInMemory();
    if (!refreshToken) return false;

    const keycloakUrl = quitarBarrasFinales(environment.keycloak.url);
    const tokenEndpoint = `${keycloakUrl}/realms/${environment.keycloak.realm}/protocol/openid-connect/token`;

    const body = new URLSearchParams({
      client_id: environment.keycloak.clientId,
      grant_type: 'refresh_token',
      refresh_token: refreshToken,
    });

    try {
      const response = await fetch(tokenEndpoint, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/x-www-form-urlencoded',
        },
        body: body.toString(),
      });

      if (!response.ok) {
        return false;
      }

      const tokenData = await response.json();
      const accessToken: string = tokenData.access_token;
      const newRefreshToken: string = tokenData.refresh_token || refreshToken;

      const payload = parseJwt(accessToken);
      if (!payload) return false;

      const user = this.mapPayloadToUser(payload);
      if (!user) return false;

      // Access token y usuario en memoria; el refresh token (rotado o el vigente
      // si Keycloak no rota) también en sessionStorage. Nada en localStorage.
      this.token.set(accessToken);
      this.currentUser.set(user);
      this.storeRefreshToken(newRefreshToken);

      void this.fetchProfileFromBackend(accessToken);
      return true;
    } catch {
      return false;
    }
  }

  /**
   * Resuelve un access token utilizable para llamadas autenticadas (p.ej. el
   * transporte realtime), refrescándolo si está próximo a expirar. Nunca lee
   * localStorage directamente fuera de este servicio.
   */
  async getValidAccessToken(minValiditySeconds = 30): Promise<string | null> {
    if (this.mockModeSignal()) {
      return null;
    }

    const currentToken = this.token();
    if (!currentToken) {
      return null;
    }

    const payload = parseJwt(currentToken);
    const nowSeconds = Math.floor(Date.now() / 1000);

    if (payload?.exp && payload.exp > nowSeconds + minValiditySeconds) {
      return currentToken;
    }

    if (this.isBaselineMode()) {
      // Con cambios sin guardar y el token aún vigente la petición (p. ej. el guardado) sale ya: esperar al marco podría
      // agotar la vigencia y acabar en una recarga que borra lo escrito. La renovación sigue en segundo plano.
      if (payload?.exp && payload.exp > nowSeconds && this.cambiosSinGuardar.hayCambios()) {
        void this.renewInSilentFrame();
        return currentToken;
      }
      // PB-11: primero en un marco oculto, sin recargar la página. La redirección completa queda como respaldo.
      if (await this.renewInSilentFrame()) {
        return this.token();
      }
      // La sesión se cerró o cambió mientras se esperaba al marco: no hay nada que renovar.
      if (this.token() !== currentToken) {
        return this.token();
      }
      // E2E ola 3 F-03: la renovación es una redirección completa; con cambios sin guardar (marcas de asistencia) y el
      // token aún sin vencer se difiere: la petición sale con el token vigente (p. ej. el guardado) y la renovación se
      // hace cuando ya no hay nada por perder. Con el token vencido no hay alternativa a renovar.
      if (payload?.exp && payload.exp > Math.floor(Date.now() / 1000) && this.cambiosSinGuardar.hayCambios()) {
        return currentToken;
      }
      // Sin refresh token en JavaScript: el access token por expirar se renueva con una re-autenticación silenciosa
      // contra la sesión SSO (la página se redirige y vuelve a la misma ruta). Si la sesión SSO ya no existe, el
      // retorno `login_required` deja al usuario en el login.
      if (!this.baselineRenewalStarted) {
        this.baselineRenewalStarted = true;
        void this.redirectToBaselineAuthorize(true, this.currentReturnPath()).catch(() => {
          // La navegación no pudo iniciar: se libera la bandera para que la próxima petición reintente la renovación.
          this.authenticationRedirectPending = false;
          this.baselineRenewalStarted = false;
        });
      }
      return null;
    }

    const refreshed = await this.refreshAccessToken();
    return refreshed ? this.token() : null;
  }

  /** Renueva el access token en el marco oculto; `false` si no se pudo y corresponde la redirección completa. */
  private renewInSilentFrame(): Promise<boolean> {
    if (this.silentRenewalInFlight) return this.silentRenewalInFlight;
    if (this.baselineRenewalStarted || Date.now() - this.silentRenewalFailedAt < SILENT_FRAME_RETRY_MS) {
      return Promise.resolve(false);
    }
    this.silentRenewalInFlight = this.runSilentRenewal()
      .catch(() => false)
      .then((renewed) => {
        this.silentRenewalFailedAt = renewed ? 0 : Date.now();
        this.silentRenewalInFlight = null;
        return renewed;
      });
    return this.silentRenewalInFlight;
  }

  private async runSilentRenewal(): Promise<boolean> {
    const previousToken = this.token();
    const previousUser = this.currentUser();
    const previousSubject = parseJwt(previousToken ?? '')?.sub;
    if (!previousUser || !previousSubject) return false;

    // El estado PKCE del marco vive solo en memoria: no toca el de la redirección completa.
    const config: BaselineOidcConfig = {
      ...this.baselineConfig(),
      redirectUri: `${window.location.origin}${SILENT_RETURN_PATH}`,
    };
    const state = randomUrlSafe(16);
    const verifier = randomUrlSafe(48);
    const challenge = await pkceChallenge(verifier);
    const callback = await this.silentFrame.authorize(buildAuthorizeUrl(config, { state, challenge, silent: true }));
    if (!callback.code || callback.state !== state) return false;

    const { accessToken } = await exchangeCode(config, callback.code, verifier);
    // Otra persona pudo iniciar sesión en el mismo navegador: su token nunca se mezcla con la pantalla actual.
    if (parseJwt(accessToken)?.sub !== previousSubject) return false;

    // Igual que en la redirección completa, el backend confirma identidad y roles. Si cambiaron se recarga la sesión; si
    // el backend no responde se conserva la identidad ya resuelta (el backend autoriza cada petición de todos modos).
    const resolution = await this.fetchInstitutionalIdentity(accessToken);
    if (resolution.status === 'resolved') {
      const { idUsuario, roles } = resolution.identity;
      const previousRoles = previousUser.roles ?? [previousUser.role];
      if (idUsuario !== previousUser.id || roles.length !== previousRoles.length || !roles.every((r) => previousRoles.includes(r))) {
        return false;
      }
    } else if (resolution.status !== 'unavailable') {
      return false;
    }

    // Se cerró la sesión mientras tanto: no se revive.
    if (this.token() !== previousToken || this.cerrandoSesion()) return false;
    this.token.set(accessToken);
    return true;
  }

  loginAsMockUser(role: UserRole, navigateToApp: boolean = true): void {
    const selectedUser = MOCK_USERS_BY_ROLE[role] || MOCK_USERS_BY_ROLE.DOCENTE;
    this.currentUser.set(selectedUser);
    const mockToken = `mock-jwt-token-${role.toLowerCase()}-${selectedUser.id}`;
    this.token.set(mockToken);

    if (navigateToApp) {
      this.navigateForRole(role);
    }
  }

  navigateForRole(role: UserRole): void {
    void this.router.navigate([this.homePathForRole(role)]);
  }

  login(): Observable<ApiResponse<User | null>> {
    return of({
      idTransaccion: 'tx-login-info',
      exitoso: true,
      mensajeUsuario: 'Utiliza el formulario de inicio de sesión de Angular.',
      datos: this.currentUser(),
    });
  }

  async logout(): Promise<void> {
    if (this.isBaselineMode()) {
      // La navegación al PDP es de página completa y tarda: la interfaz queda tapada hasta que el navegador sale.
      this.cerrandoSesion.set(true);
      this.clearSession(true);
      clearPending();
      // El endpoint oficial invalida la sesión BFF del PDP y la sesión SSO central, y vuelve a la SPA.
      this.navigator.assign(buildLogoutUrl(this.baselineConfig()));
      return;
    }
    this.clearSession(true);
    void this.router.navigate(['/login']);
  }

  clearSession(broadcast = false): void {
    this.token.set(null);
    this.currentUser.set(null);
    this.storeRefreshToken(null);
    // Limpieza defensiva de claves que pudieran haber quedado de versiones anteriores.
    this.purgeLegacyStorage();

    if (broadcast) {
      try {
        this.authChannel.postMessage({ type: 'LOGOUT' });
      } catch {
        // Ignorar si el canal no está disponible.
      }
    }
  }

  /** Expira la sesión definitivamente: limpia estado, notifica otras pestañas y redirige al login. */
  notifySessionExpired(): void {
    this.token.set(null);
    this.currentUser.set(null);
    this.storeRefreshToken(null);
    this.purgeLegacyStorage();
    try {
      this.authChannel.postMessage({ type: 'SESSION_EXPIRED' });
    } catch {
      // Ignorar si el canal no está disponible.
    }
    if (!(this.router.url ?? '').startsWith('/login')) {
      void this.router.navigate(['/login'], {
        queryParams: { returnUrl: this.router.url ?? '/' },
      });
    }
  }


  /**
   * HU178: resuelve cuando termina la hidratación del perfil en curso (o de inmediato si no hay ninguna). Las vistas
   * que dependen de los vínculos del perfil (la facultad del decano) la esperan antes de decidir.
   */
  perfilListo(): Promise<void> {
    return this.perfilEnCurso ?? Promise.resolve();
  }

  private perfilEnCurso: Promise<void> | null = null;

  fetchProfileFromBackend(token?: string): Promise<User | null> {
    const hidratacion = this.hidratarPerfil(token);
    const enCurso = hidratacion.then(() => undefined);
    this.perfilEnCurso = enCurso;
    void enCurso.then(() => {
      if (this.perfilEnCurso === enCurso) {
        this.perfilEnCurso = null;
      }
    });
    return hidratacion;
  }

  private async hidratarPerfil(token?: string): Promise<User | null> {
    if (this.mockModeSignal()) {
      return this.currentUser();
    }

    const authToken = token || this.token();
    if (!authToken) return null;

    try {
      const res = await fetch(`${environment.apiUrl}/usuarios/perfil`, {
        // API Bearer-only: no se adjuntan cookies del navegador.
        credentials: 'omit',
        headers: {
          Authorization: `Bearer ${authToken}`,
        },
      });

      if (!res.ok) {
        return null;
      }

      const json = await res.json();
      const dbData = json.datos;
      if (!dbData) return null;

      const current = this.currentUser();
      if (!current) return null;

      // Nombre visible: el DTO del perfil (HU006) lo entrega como `nombreCompleto`. En modo baseline el JWT no trae
      // claims de nombre, asi que sin esto la interfaz se queda con el texto generico de respaldo.
      const nombreVisible =
        dbData.nombreCompleto ||
        dbData.name ||
        [dbData.primerNombre, dbData.primerApellido].filter(Boolean).join(' ') ||
        current.name;

      // HU178: los vínculos del perfil dicen qué entidad tiene a cargo cada rol; sin vínculo DECANO el decano no tiene
      // facultad y sin vínculo COORDINADOR el coordinador no tiene programa. Si el perfil no los informa quedan
      // desconocidos (no se presume nada).
      const vinculos = mapearVinculos(dbData.vinculos) ?? current.vinculos;
      const department =
        esRolConEntidad(current.role) && vinculos
          ? (entidadACargo({ vinculos }, current.role) ?? DEPARTAMENTO_SIN_ENTIDAD[current.role])
          : current.department;

      const syncedUser: User = {
        ...current,
        primerNombre: dbData.primerNombre || current.primerNombre,
        segundoNombre: dbData.segundoNombre || current.segundoNombre,
        primerApellido: dbData.primerApellido || current.primerApellido,
        segundoApellido: dbData.segundoApellido || current.segundoApellido,
        numeroIdentificacion: dbData.numeroIdentificacion || current.numeroIdentificacion,
        name: nombreVisible,
        email: dbData.email || dbData.correo || current.email,
        status: dbData.estado || current.status,
        department,
        vinculos,
      };

      this.currentUser.set(syncedUser);
      // Perfil sincronizado solo en signal de memoria — sin localStorage.
      return syncedUser;
    } catch {
      // Sin perfil del backend se conserva la identidad del token.
      return null;
    }
  }

  /**
   * Consulta al backend la identidad institucional del Bearer. El backend es quien vincula (la primera vez, por
   * correo verificado) `issuer + subject → Usuario.id` y devuelve el UUID y los roles efectivos: la SPA no exige
   * `idUsuario` en el token ni envía UUID o correo alguno. Un 401/403 o una respuesta inválida es un rechazo; un
   * fallo de red o un 5xx indica que el servicio no está disponible (no se concede sesión en ningún caso).
   */
  private async fetchInstitutionalIdentity(accessToken: string): Promise<IdentityResolution> {
    try {
      return await withBaselineTimeout(async (signal) => {
        const response = await fetch(environment.apiUrl + '/auth/me', {
          // API Bearer-only: no se adjuntan cookies del navegador.
          credentials: 'omit',
          headers: { Authorization: 'Bearer ' + accessToken },
          signal,
        });
        if (response.status >= 500) {
          return { status: 'unavailable' };
        }
        if (response.status === 401) {
          return { status: 'unauthenticated' };
        }
        if (response.status === 403) {
          return { status: 'forbidden' };
        }
        if (!response.ok) {
          return { status: 'rejected' };
        }
        try {
          const datos = (await response.json())?.datos;
          const roles = Array.isArray(datos?.roles)
            ? VALID_INSTITUTIONAL_ROLES.filter((role) => datos.roles.includes(role))
            : [];
          if (!isValidUuid(datos?.idUsuario) || roles.length === 0) {
            return { status: 'rejected' };
          }
          return { status: 'resolved', identity: { idUsuario: datos.idUsuario, roles } };
        } catch {
          return { status: 'rejected' };
        }
      }, BASELINE_HTTP_TIMEOUT_MS);
    } catch {
      return { status: 'unavailable' };
    }
  }
  /**
   * Construye el `User` con la identidad institucional del backend. Del JWT solo se leen datos de presentación
   * (nombre, correo): ni el UUID ni los roles salen del token. El rol principal es el de mayor jerarquía según
   * `VALID_INSTITUTIONAL_ROLES` y `roles` conserva todos los efectivos.
   */
  private mapIdentityToUser(payload: JwtTokenPayload, identity: InstitutionalIdentity): User | null {
    const primaryRole = VALID_INSTITUTIONAL_ROLES.find((r) => identity.roles.includes(r));
    if (!primaryRole) {
      return null;
    }
    return { ...this.buildUser(payload, identity.idUsuario, primaryRole), roles: [...identity.roles] };
  }

  /**
   * Mapea el JWT institucional a un `User`. Únicamente
   * `resource_access["asistencias-api"].roles` es fuente válida de rol RBAC
   * (contrato del backend); `realm_access` y el client del frontend
   * (`asistencias-uco-frontend`) se ignoran deliberadamente. Sin rol
   * institucional válido o sin `idUsuario` UUID, la sesión se considera
   * inválida (devuelve `null`) en lugar de asumir un rol/identidad por defecto.
   */
  private mapPayloadToUser(payload: JwtTokenPayload): User | null {
    const apiRoles: string[] = payload.resource_access?.[API_RESOURCE_CLIENT_ID]?.roles || [];
    const primaryRole = VALID_INSTITUTIONAL_ROLES.find((r) => apiRoles.includes(r));

    if (!primaryRole) {
      return null;
    }

    if (!isValidUuid(payload.idUsuario)) {
      return null;
    }

    return this.buildUser(payload, payload.idUsuario, primaryRole);
  }

  private buildUser(payload: JwtTokenPayload, id: string, primaryRole: UserRole): User {
    const fullName = [payload.given_name, payload.family_name].filter(Boolean).join(' ') ||
      payload.name ||
      // Nunca el usuario tecnico (preferred_username): hasta hidratar el perfil se muestra un marcador neutro.
      NOMBRE_MARCADOR_SESION;

    return {
      id,
      primerNombre: payload.given_name || fullName.split(' ')[0] || '',
      primerApellido: payload.family_name || fullName.split(' ')[1] || '',
      name: fullName,
      email: payload.email || `${payload.preferred_username || 'usuario'}@uco.edu.co`,
      role: primaryRole,
      institutionName: 'Universidad Católica de Oriente',
      department: this.getDepartmentForRole(primaryRole),
      status: 'active',
      numeroIdentificacion: payload.numeroIdentificacion,
    };
  }

  private getDepartmentForRole(role: UserRole): string {
    switch (role) {
      case 'ADMINISTRADOR':
        return 'Administración Institucional';
      case 'DECANO':
      case 'COORDINADOR':
        // HU178: la facultad o el programa real llega con el perfil (vínculo del rol); antes se mostraba uno quemado ajeno.
        return DEPARTAMENTO_PENDIENTE[role];
      case 'DOCENTE':
        return 'Docencia Académica';
      case 'ESTUDIANTE':
        return 'Comunidad Estudiantil';
      default:
        return 'Comunidad Académica';
    }
  }
}
