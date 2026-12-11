import { cerrarSesionLab, CUENTAS, expect, iniciarSesionLab, navegarEnApp, Rol, test } from './support/lab';

// TD-106: un recorrido de solo lectura por rol contra el backend real y Security Baseline (login PKCE). No crea ni
// modifica datos: el unico "efecto" idempotente es abrir y cerrar sesion (el cierre se ejercita en la prueba de DOCENTE).

const ROLES: Rol[] = ['ADMINISTRADOR', 'DECANO', 'COORDINADOR', 'DOCENTE', 'ESTUDIANTE'];

for (const rol of ROLES) {
  test.describe(`Laboratorio real: ${rol}`, () => {
    test('inicia sesion por PKCE, ve su menu y abre una lectura sin errores de API', async ({ page, fallosApi }) => {
      const cuenta = await iniciarSesionLab(page, rol);
      expect(CUENTAS[rol].usuario).toBeTruthy();

      const menu = page.getByRole('complementary').getByRole('navigation');
      for (const modulo of cuenta.modulos) {
        await expect(menu.getByRole('link', { name: modulo, exact: true })).toBeVisible();
      }

      for (const lectura of cuenta.lecturas) {
        await navegarEnApp(page, lectura.ruta);
        await expect(page.getByRole('main').getByRole('heading', { level: 1, name: lectura.titulo })).toBeVisible();
      }
      await expect(page.getByRole('main').getByRole('alert')).toHaveCount(0);
      expect(fallosApi, 'respuestas de la API con estado >= 400').toEqual([]);

      if (rol === 'DOCENTE') {
        await cerrarSesionLab(page);
      }
    });
  });
}

test('el token no se guarda en el almacenamiento del navegador (solo memoria)', async ({ page }) => {
  await iniciarSesionLab(page, 'ESTUDIANTE');
  const claves = await page.evaluate(() => [
    ...Object.keys(window.localStorage),
    ...Object.keys(window.sessionStorage),
  ]);
  const almacenado = await page.evaluate(() =>
    JSON.stringify([window.localStorage, window.sessionStorage]).match(/eyJ[A-Za-z0-9_-]{10,}/g),
  );
  expect(almacenado, `claves de almacenamiento: ${claves.join(', ')}`).toBeNull();
});
