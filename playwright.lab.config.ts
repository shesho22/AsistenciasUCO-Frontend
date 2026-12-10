import { defineConfig, devices } from '@playwright/test';

/**
 * TD-106: E2E contra el laboratorio real (backend real, proveedor `baseline`, login PKCE contra Security Baseline).
 *
 * NO forma parte de la CI por defecto (la CI no tiene laboratorio): `playwright.config.ts` solo ve `e2e/`, esta
 * configuracion solo ve `e2e-lab/`. Uso: `npm run e2e:lab` con el laboratorio arriba y las variables de `e2e-lab/README.md`.
 * No levanta ningun servidor: la SPA ya corre en el stack (por defecto http://localhost:4200).
 */
const baseURL = process.env['E2E_LAB_BASE_URL'] || 'http://localhost:4200';

export default defineConfig({
  testDir: './e2e-lab',
  testMatch: '**/*.lab.spec.ts',
  // El laboratorio es un estado compartido y un solo realm SSO: un worker y sin paralelismo entre pruebas.
  fullyParallel: false,
  workers: 1,
  forbidOnly: !!process.env['CI'],
  retries: 0,
  timeout: 90_000,
  expect: { timeout: 20_000 },
  reporter: [['list'], ['html', { outputFolder: 'playwright-report-lab', open: 'never' }]],
  outputDir: 'test-results-lab',
  use: {
    baseURL,
    locale: 'es-CO',
    timezoneId: 'America/Bogota',
    trace: 'off',
    screenshot: 'only-on-failure',
    video: 'off',
  },
  projects: [
    {
      name: 'lab',
      use: { ...devices['Desktop Chrome'], viewport: { width: 1366, height: 900 } },
    },
  ],
});
