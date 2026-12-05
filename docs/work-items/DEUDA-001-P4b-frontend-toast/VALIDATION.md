# DEUDA-001 P4b: validación (fase 04 GREEN), TD-083 toast global de eventos SSE

## Implementación
- `src/app/core/realtime/avisos-tiempo-real.service.ts`: `AvisosTiempoRealService` (una suscripción a `allEvents()`, solo ESTUDIANTE, tabla evento a ruta,
  un `setTimeout` de 8000 ms por aviso, sin `setInterval`). Cada aviso conserva además `codigoTexto` para que la vista recoja el texto del catálogo remoto
  cuando llegue.
- `src/app/core/realtime/avisos-tiempo-real.component.ts`: `AvisosTiempoRealComponent` (OnPush, región `role="status"`, enlace con `routerLink`, botón de cierre).
  Posición fija `top-20 right-4` para no tapar `app-toast`. Solo clases con tokens.
- `DashboardLayoutComponent`: monta un único `<app-avisos-tiempo-real />` junto a `<app-toast>`.
- Catálogo: `UI_AVISO_TIEMPO_REAL_001..007` (UI186..UI192) en `mensajes-ui.ts`; regenerados `mensajes-ui-codigos-remotos.ts` y el `.psv`.
  `UI_AVISO_TIEMPO_REAL_006` es "Ver detalle" y no "Ver": el sync del catálogo exige de 10 a 100 caracteres por texto (MessageUcoLab).

## Compuertas (resultados reales)
| Compuerta | Resultado |
| :--- | :--- |
| `npm run test:ci` | 4197 de 4197 en verde; cobertura global: líneas 96,43 %, ramas 84,88 %, sentencias 95,6 %, funciones 95,65 % |
| `npm run verify` | lint:tokens/contraste/a11y OK; realtime LINE 96,10 % (>=90), BRANCH 88,28 % (>=80); check:mensajes-ui y catálogo OK (192 textos). `check:matriz-hu` falló una vez por desfase: se corrió `sync:matriz-hu` (74 HU, 96/349 archivos) y luego pasaron `check:matriz-hu`, `check:openapi-contract` y `build --configuration=production` |
| E2E (`ng build --configuration=e2e`, Playwright con Chrome del sistema) | 21 de 21 en verde (suite existente) |
| `sha256sum -c TESTS_FROZEN.sha256` | 5 de 5 OK |

## E2E propio: no se añade
Se probó una prueba Playwright que interceptaba `/realtime/stream/usuario` y servía un evento SSE. Falla porque el build `e2e` usa el simulador, y en modo mock
`AuthService.getValidAccessToken()` devuelve `null`, de modo que el transporte SSE nunca abre la conexión (no hay petición que interceptar). Habilitarlo exigiría
cambiar código de producción (token simulado), fuera del alcance. El comportamiento queda cubierto por los specs congelados: servicio (eventos, rol, ruta activa, 8 s,
sin `setInterval`), componente (región viva, enlace con router, cierre, texto remoto) y layout (un solo montaje, un aviso por evento, sin aviso al docente). La
prueba se descartó y no queda en el repositorio.

## Specs no congelados tocados
Ninguno. Los cinco specs congelados compilaron y pasaron sin cambios.
