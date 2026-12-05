# DEUDA-001 P4b: pruebas en rojo (fase 03), TD-083 toast global de eventos SSE

Rama `fix/deuda-001-p4b-frontend-toast`. Solo specs y un auxiliar de pruebas; no se tocó código de producción. Sin `TESTS_FROZEN` (lo
congela el orquestador tras revisar). Decisión del responsable (2026-12-05): toast emergente en cualquier pantalla, con enlace a la
pantalla del evento; sin campana ni historial.

## Comando y resultado RED

```powershell
$env:PATH = 'C:\jtmp\node22\node-v22.23.4-win-x64;' + $env:PATH
npx ng test --watch=false --browsers=ChromeHeadlessCI `
  --include=src/app/core/realtime/avisos-tiempo-real.service.spec.ts `
  --include=src/app/core/realtime/avisos-tiempo-real.component.spec.ts `
  --include=src/app/layouts/dashboard-layout/dashboard-layout.avisos-tiempo-real.spec.ts `
  --include=src/app/core/messages/mensajes-ui.aviso-tiempo-real.spec.ts
```

El rojo es de **compilación** (el builder de Karma compila todo el programa de specs aunque se use `--include`, así que mientras no existan los
módulos nuevos `ng test` no arranca ni para el resto de la suite; es lo esperado hasta la fase 04):

- `TS2307: Cannot find module './avisos-tiempo-real.service'` (spec del servicio).
- `TS2307: Cannot find module './avisos-tiempo-real.component'` (spec del componente).
- Errores en cascada `TS18046`/`TS7006` sobre `servicio`/`a` por el tipo desconocido (desaparecen al existir el servicio).
- `Could not resolve "./avisos-tiempo-real.service"` y `"./avisos-tiempo-real.component"` (esbuild).

Con los dos módulos creados, los demás fallos esperados son de comportamiento: `app-avisos-tiempo-real` ausente del layout, `textoUi(...)`
con `TypeError` mientras los códigos `UI_AVISO_TIEMPO_REAL_*` no estén en `MENSAJES_UI`, etc. Los specs de `mensajes-ui.aviso-tiempo-real` y del
layout compilan solos (solo importan `avisos-tiempo-real.testing.ts`), pero no se pueden ejecutar aislados por lo dicho.

## Diseño que fijan los specs (el implementador lo sigue)

### Servicio `AvisosTiempoRealService` (`src/app/core/realtime/avisos-tiempo-real.service.ts`, `providedIn: 'root'`)
- `iniciar(): void` idempotente: **una sola** suscripción a `RealtimeService.allEvents()` (canal del usuario y del grupo sin duplicados).
- `detener(): void`: cancela la suscripción y los temporizadores y vacía los avisos. También se limpia en `ngOnDestroy`/`DestroyRef`.
- `avisos: Signal<readonly AvisoTiempoReal[]>` (solo lectura, el más reciente al final) y `cerrar(id: string): void`.
- `AvisoTiempoReal = { id: string (único); texto: string; textoEnlace: string; ruta: string }` (el implementador puede añadir `tipo`
  visual, los specs no lo miran).
- Dependencias que los specs reemplazan: `RealtimeService`, `AuthService` (`currentUser()` signal con `role`) y `Router` (solo se lee `url`).
- Rol: **solo ESTUDIANTE** (`currentUser()?.role === 'ESTUDIANTE'`, evaluado en cada evento). Docente, coordinador, decano y administrador no
  reciben avisos (los cuatro eventos son, para ellos, consecuencia de su propia acción o pantallas de estudiante). Sin usuario: nada.
- Los eventos no traen el usuario destinatario: el canal del usuario ya lo es; el filtro "de otro usuario" se cumple por rol y por tipo.
- Tipo de alerta: `payload.tipo === 'ADVERTENCIA'` -> riesgo; `'PERDIDA'` -> pérdida (códigos canónicos del contrato); cualquier otro valor o payload
  nulo -> sin aviso. El texto lo da el catálogo, no se interpreta texto libre.
- Sin duplicar: no se publica si `Router.url` (sin `?query` ni `#fragmento`) es igual a la ruta del evento, evaluado en el momento del evento.
- Cierre: **un único `setTimeout` cancelable por aviso, 8000 ms** (`DURACION_AVISO_MS`), independiente por aviso. Prohibido `setInterval`.
- Eventos nulos o sin `type` se ignoran sin romper el flujo.

### Tabla evento -> ruta (rutas existentes en `app.routes.ts`, rol estudiante)

| Evento SSE | Ruta del enlace | Código del texto |
| :--- | :--- | :--- |
| `RECLAMO_ASISTENCIA_RESUELTO` | `/app/estudiante/reclamos` | `UI_AVISO_TIEMPO_REAL_001` |
| `ESTUDIANTE_RETIRADO` | `/app/estudiante/mis-materias/materias` | `UI_AVISO_TIEMPO_REAL_002` |
| `SESION_CANCELADA` | `/app/estudiante/mis-materias/horarios` | `UI_AVISO_TIEMPO_REAL_003` |
| `ALERTA_INASISTENCIA` con `tipo` `ADVERTENCIA` (riesgo) | `/app/estudiante/alertas` | `UI_AVISO_TIEMPO_REAL_004` |
| `ALERTA_INASISTENCIA` con `tipo` `PERDIDA` | `/app/estudiante/alertas` | `UI_AVISO_TIEMPO_REAL_005` |

### Componente `AvisosTiempoRealComponent` (`src/app/core/realtime/avisos-tiempo-real.component.ts`, selector `app-avisos-tiempo-real`)
- Standalone, `OnPush`, sin `@Input`. Llama a `servicio.iniciar()` al crearse y `detener()` al destruirse.
- Contenedor siempre presente `data-testid="avisos-tiempo-real"` con `role="status"` y `aria-live="polite"` (región viva vacía cuando no hay avisos).
- Cada aviso `data-testid="aviso-tiempo-real"` con el texto, `a[data-testid="aviso-enlace"]` (`routerLink` a la ruta; `href` = ruta; al pulsar navega
  con el router y cierra el aviso) y `button[data-testid="aviso-cerrar"]` (`type="button"`, `aria-label` = `UI_AVISO_TIEMPO_REAL_007`).
- Todo texto con `mensajeUi(...)` (se actualiza cuando llega el del catálogo remoto); ningún literal en la plantilla. Estilos con tokens (`lint:tokens`).
- Se monta **una sola vez** en `DashboardLayoutComponent` (`imports` y plantilla), junto a `<app-toast>`. El `ToastService` existente no se
  reutiliza porque no admite enlace ni varios avisos; no se modifica.

### Códigos UI nuevos (reservados; último libre antes: UI185)

| Código canónico | Remoto | Texto propuesto |
| :--- | :--- | :--- |
| `UI_AVISO_TIEMPO_REAL_001` | UI186 | Tu reclamo de asistencia fue resuelto. |
| `UI_AVISO_TIEMPO_REAL_002` | UI187 | Te retiraron de un grupo. |
| `UI_AVISO_TIEMPO_REAL_003` | UI188 | Se canceló una sesión de tu horario. |
| `UI_AVISO_TIEMPO_REAL_004` | UI189 | Estás en riesgo de perder una materia por inasistencia. |
| `UI_AVISO_TIEMPO_REAL_005` | UI190 | Perdiste una materia por inasistencia. |
| `UI_AVISO_TIEMPO_REAL_006` | UI191 | Ver |
| `UI_AVISO_TIEMPO_REAL_007` | UI192 | Cerrar aviso |

Los textos son propuesta (los specs solo exigen que existan, no vacíos, distintos entre sí, sin marcadores `{x}` y con remotos UI186 a UI192 en
ese orden). Tras añadirlos a `mensajes-ui.ts` el implementador corre `npm run sync:mensajes-ui-catalogo` (regenera
`mensajes-ui-codigos-remotos.ts` y `docs/messages/mensajes-ui-messageucolab.psv`) y `npm run check:mensajes-ui` / `check:mensajes-ui-catalogo`.

## Specs (nuevos)

| Archivo | Cubre |
| :--- | :--- |
| `src/app/core/realtime/avisos-tiempo-real.testing.ts` | Auxiliar solo para specs (constantes de códigos, rutas, eventos, stubs). No es producción |
| `src/app/core/realtime/avisos-tiempo-real.service.spec.ts` | 1 los 4 eventos con texto de catálogo y enlace; 2 riesgo/pérdida; 3 sin duplicar con la ruta activa; 4 otros tipos y roles; 5 sin `setInterval`, cierre a 8 s, `cerrar`, `detener` |
| `src/app/core/realtime/avisos-tiempo-real.component.spec.ts` | 6 región `role="status"`/`aria-live`, enlace y navegación con el router, botón de cierre accesible, texto remoto reactivo, suscripción/desuscripción |
| `src/app/layouts/dashboard-layout/dashboard-layout.avisos-tiempo-real.spec.ts` | 7 un solo `<app-avisos-tiempo-real>` en el layout, un solo aviso por evento, sin aviso al docente |
| `src/app/core/messages/mensajes-ui.aviso-tiempo-real.spec.ts` | Los siete códigos en `MENSAJES_UI` y sus remotos UI186 a UI192 |

## Tareas del implementador que los specs no cubren
- **Simulador (mock) y E2E:** `mock-backend.interceptor.ts` no emite eventos SSE (el realtime no pasa por él). Para un E2E de Playwright hay que
  interceptar `/realtime/stream` (ruta del canal del usuario) y servir un evento; anótese como tarea del paquete, no bloquea los specs.
- `ng build`, `npm run lint`, `npm run lint:tokens`, `sync:matriz-hu` si aplica, y que `npm run test:ci` mantenga el umbral de cobertura.
- Verificación visual: el aviso no debe tapar `app-toast` (ambos fijos arriba a la derecha; ubicar el de avisos debajo o a la izquierda).

## Dudas para el orquestador
1. Alcance por rol: se fijó solo ESTUDIANTE. El docente titular también recibe `RECLAMO_ASISTENCIA_RESUELTO`, `ESTUDIANTE_RETIRADO` y `SESION_CANCELADA`
   por el contrato, pero son efectos de su propia acción. Si se quiere para el docente (por ejemplo la alerta de pérdida), habría que añadir rutas y textos.
2. Los eventos no llevan identidad del destinatario; se asume que el canal del usuario ya es el filtro. El spec no puede probar "otro usuario" más allá de rol y tipo.
3. `RealtimeService` no expone solo el canal del usuario; se usa `allEvents()` (une grupo y usuario sin duplicados). Un estudiante no abre canal de grupo, así que no hay riesgo de aviso ajeno.
