import { expect, Page, test as base } from '@playwright/test';

/**
 * TD-106: utilidades de los E2E contra el laboratorio real (modo `baseline`, Authorization Code + PKCE).
 *
 * Las credenciales NUNCA viven en el repositorio: la clave comun de prueba se lee de `E2E_LAB_PASSWORD` y los usuarios
 * de `E2E_LAB_USER_<ROL>` (con los nombres del laboratorio como valor por defecto, que no son secretos). Ver README.md.
 */
export type Rol = 'ADMINISTRADOR' | 'DECANO' | 'COORDINADOR' | 'DOCENTE' | 'ESTUDIANTE';

export interface CuentaLab {
  rol: Rol;
  usuario: string;
  /** Enlaces del menu lateral que el rol debe ver (nombres de la SPA, no dependen de los datos). */
  modulos: string[];
  /** Rutas de solo lectura que se abren dentro de la SPA y el encabezado `h1` esperado. */
  lecturas: { ruta: string; titulo: RegExp }[];
}

const USUARIOS_POR_DEFECTO: Record<Rol, string> = {
  ADMINISTRADOR: 'uco-administrador',
  DECANO: 'uco-decano',
  COORDINADOR: 'uco-coordinador',
  DOCENTE: 'uco-docente',
  ESTUDIANTE: 'uco-estudiante',
};

function usuario(rol: Rol): string {
  return process.env[`E2E_LAB_USER_${rol}`] || USUARIOS_POR_DEFECTO[rol];
}

export const CUENTAS: Record<Rol, CuentaLab> = {
  ADMINISTRADOR: {
    rol: 'ADMINISTRADOR',
    usuario: usuario('ADMINISTRADOR'),
    modulos: ['Personas', 'Organigrama', 'Configuración', 'Indicadores'],
    lecturas: [{ ruta: '/app/admin/periodos', titulo: /Períodos Académicos/ }],
  },
  DECANO: {
    rol: 'DECANO',
    usuario: usuario('DECANO'),
    modulos: ['Mi Facultad', 'Seguimiento', 'Directorio', 'Períodos Académicos'],
    lecturas: [{ ruta: '/app/decano/seguimiento', titulo: /Seguimiento/ }],
  },
  COORDINADOR: {
    rol: 'COORDINADOR',
    usuario: usuario('COORDINADOR'),
    modulos: ['Asistencia', 'Solicitudes de sesión', 'Programa', 'Planes de Estudio', 'Estudiantes del Programa'],
    lecturas: [{ ruta: '/app/coordinador/asistencia', titulo: /Asistencia/ }],
  },
  DOCENTE: {
    rol: 'DOCENTE',
    usuario: usuario('DOCENTE'),
    modulos: ['Mis Grupos', 'Tomar Asistencia', 'Solicitudes de sesión', 'Justificaciones', 'Mis Horarios'],
    lecturas: [{ ruta: '/app/docente/grupos', titulo: /Grupos/ }],
  },
  ESTUDIANTE: {
    rol: 'ESTUDIANTE',
    usuario: usuario('ESTUDIANTE'),
    modulos: ['Mis Materias', 'Mis Reclamos', 'Mis Alertas'],
    lecturas: [{ ruta: '/app/estudiante/alertas', titulo: /Alertas/ }],
  },
};

/** Respuestas HTTP >= 400 de la API durante la prueba (la API real no debe fallar en recorridos de lectura). */
export interface FalloApi {
  metodo: string;
  url: string;
  estado: number;
}

export const test = base.extend<{ fallosApi: FalloApi[] }>({
  fallosApi: [
    async ({ page }, use) => {
      const fallos: FalloApi[] = [];
      page.on('response', (respuesta) => {
        const url = respuesta.url();
        if (url.includes('/api/') && respuesta.status() >= 400) {
          fallos.push({ metodo: respuesta.request().method(), url, estado: respuesta.status() });
        }
      });
      const errores: Error[] = [];
      page.on('pageerror', (error) => errores.push(error));
      await use(fallos);
      expect(errores.map((e) => e.message), 'excepciones no controladas en la pagina').toEqual([]);
    },
    { auto: true },
  ],
});

export { expect };

function claveLab(): string {
  const clave = process.env['E2E_LAB_PASSWORD'];
  if (!clave) {
    throw new Error(
      'Falta E2E_LAB_PASSWORD (clave comun de prueba del laboratorio; ver docs/CREDENCIALES_PRUEBAS_LOCAL.md fuera del repo).',
    );
  }
  return clave;
}

/**
 * Login real: boton de la SPA -> BFF del PDP -> formulario de Keycloak (security-baseline) -> retorno a la SPA, que
 * obtiene su access token por PKCE y lo guarda solo en memoria.
 */
export async function iniciarSesionLab(page: Page, rol: Rol): Promise<CuentaLab> {
  const cuenta = CUENTAS[rol];
  await page.goto('/login');
  // Con SSO vigente la SPA puede reautenticar sola (prompt=none) y llegar directo al panel.
  const boton = page.getByRole('button', { name: /Ingresar con cuenta institucional|Reintentar inicio de sesión/ });
  const destino = /[/]app[/]/;
  await Promise.race([boton.waitFor({ state: 'visible' }), page.waitForURL(destino)]).catch(() => undefined);
  if (!destino.test(page.url())) {
    await boton.click();
    await page.locator('#username').waitFor({ state: 'visible', timeout: 30_000 });
    await page.locator('#username').fill(cuenta.usuario);
    await page.locator('#password').fill(claveLab());
    await page.locator('#kc-login').click();
  }
  await expect(page).toHaveURL(/[/]app[/]dashboard/, { timeout: 45_000 });
  return cuenta;
}

/** Cierra la sesion de la SPA y la sesion SSO (logout del BFF) para que el siguiente rol inicie desde cero. */
export async function cerrarSesionLab(page: Page): Promise<void> {
  await page.getByRole('button', { name: 'Cerrar sesión' }).click();
  await expect(page).not.toHaveURL(/[/]app[/]/, { timeout: 30_000 });
}

/** Navega dentro de la SPA sin recargar (la sesion vive solo en memoria: una recarga completa reautentica). */
export async function navegarEnApp(page: Page, ruta: string): Promise<void> {
  await page.evaluate((destino) => {
    window.history.pushState({}, '', destino);
    window.dispatchEvent(new PopStateEvent('popstate', { state: {} }));
  }, ruta);
}
