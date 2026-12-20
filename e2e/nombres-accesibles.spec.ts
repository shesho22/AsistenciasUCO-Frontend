import { expect, iniciarSesion, navegarEnApp, test } from './support/fixtures';

// Cosmeticos 2026-12-20: en el recorrido del 15-dic se anoto que el boton «Guardar Facultad» no tenia nombre accesible.
// Un lector de pantalla debe encontrarlo por su rol y su nombre, igual que la accion que lo abre.

test('el formulario de facultad expone «Guardar Facultad» con nombre accesible', async ({ page }) => {
  await iniciarSesion(page, 'ADMINISTRADOR');
  await navegarEnApp(page, '/app/admin/estructura/facultades');
  await expect(page.getByRole('heading', { name: 'Gestión de Facultades' })).toBeVisible();

  await page.getByRole('button', { name: 'Nueva Facultad', exact: true }).click();

  await expect(page.getByRole('heading', { name: 'Registrar Nueva Facultad' })).toBeVisible();
  await expect(page.getByRole('button', { name: 'Guardar Facultad', exact: true })).toBeVisible();
});
