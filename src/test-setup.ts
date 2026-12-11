/**
 * Preparación global de las pruebas unitarias (Vitest + jsdom).
 *
 * - Jasmine retiraba los espías (`spyOn`) y el reloj simulado al terminar cada prueba; Vitest no lo hace por
 *   omisión, así que aquí se restauran para que una prueba no contamine a la siguiente.
 * - jsdom no implementa algunas API de navegador que las pruebas espían o invocan (antes las daba Chrome): se
 *   declaran como funciones vacías y configurables para poder espiarlas.
 */
import { afterAll, afterEach, vi } from 'vitest';

// Las rutas perezosas y los componentes grandes se transforman la primera vez que se importan: 5 s no alcanzan en frío (app.routes importa las 49 rutas perezosas).
vi.setConfig({ testTimeout: 90_000 });

afterEach(() => {
  vi.restoreAllMocks();
  vi.useRealTimers();
});

// Con `isolate: false` un `@defer` cuyo chunk sigue cargando al terminar el archivo falla despues con EnvironmentTeardownError:
// se da un respiro al final de cada archivo para que las importaciones diferidas en curso terminen.
afterAll(() => new Promise<void>((resolver) => setTimeout(resolver, 300)));

function definirSiFalta(objetivo: object, nombre: string, valor: unknown): void {
  if (!(nombre in objetivo)) {
    Object.defineProperty(objetivo, nombre, { value: valor, configurable: true, writable: true });
  }
}

definirSiFalta(Element.prototype, 'scrollIntoView', () => undefined);
definirSiFalta(Element.prototype, 'requestFullscreen', () => Promise.resolve());
definirSiFalta(Document.prototype, 'exitFullscreen', () => Promise.resolve());
definirSiFalta(window, 'requestIdleCallback', (callback: () => void) => window.setTimeout(callback, 1));
definirSiFalta(window, 'cancelIdleCallback', (id: number) => window.clearTimeout(id));
Object.defineProperty(Document.prototype, 'fullscreenElement', { get: () => null, configurable: true });
definirSiFalta(navigator, 'clipboard', { writeText: () => Promise.resolve(), readText: () => Promise.resolve('') });
