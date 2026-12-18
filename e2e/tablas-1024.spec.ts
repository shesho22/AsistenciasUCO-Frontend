import { expect, iniciarSesion, navegarEnApp, test, Rol } from './support/fixtures';

// Pruebas finales 2026-12-15 (UX menores): a 1024 px (portátil pequeño, menú lateral abierto) las tablas de Decanos del
// administrador y de Justificaciones del docente se cortaban y la columna de acciones solo se veía desplazando de lado.
// Cada tabla debe caber en su marco: sin desplazamiento horizontal.

async function desbordeHorizontal(page: import('@playwright/test').Page): Promise<number> {
  return page.locator('main table').first().evaluate((tabla) => {
    let marco = tabla.parentElement;
    while (marco && !['auto', 'scroll'].includes(getComputedStyle(marco).overflowX)) marco = marco.parentElement;
    return marco ? marco.scrollWidth - marco.clientWidth : 0;
  });
}

const casos: { rol: Rol; ruta: string; nombre: string; titulo: string }[] = [
  { rol: 'ADMINISTRADOR', ruta: '/app/admin/personas/decanos', nombre: 'Decanos', titulo: 'Gestión de Decanos' },
  { rol: 'DOCENTE', ruta: '/app/docente/reclamos', nombre: 'Justificaciones', titulo: 'Justificaciones de Asistencia' },
];

for (const caso of casos) {
  test(`a 1024 px la tabla de ${caso.nombre} cabe sin desplazamiento horizontal`, async ({ page }) => {
    await page.setViewportSize({ width: 1024, height: 768 });
    await iniciarSesion(page, caso.rol);
    await navegarEnApp(page, caso.ruta);
    // Esperar la pantalla destino: el panel inicial también tiene tablas
    await expect(page.getByRole('heading', { name: caso.titulo })).toBeVisible();
    await expect(page.locator('main table tbody tr td').nth(1)).toBeVisible();

    expect(await desbordeHorizontal(page)).toBeLessThanOrEqual(1);
  });
}
