# DEUDA-001 P4a: validación (fase 04 GREEN)

Node 22.23.4 (CI). Rama `fix/deuda-001-p4a-frontend-limpieza`.

| Compuerta | Comando | Resultado |
| :--- | :--- | :--- |
| Pruebas unitarias | `npm run test:ci` | 4140 de 4140 en verde |
| Cobertura global | (mismo) | líneas 96,40 %, ramas 84,81 %, sentencias 95,57 % |
| Cobertura realtime | `npm run coverage:realtime:check` | líneas 96,17 % (>= 90), ramas 87,74 % (>= 80) |
| Matriz HU | `npm run sync:matriz-hu` | regenerada (74 HU, 96/342 archivos); `check:matriz-hu` PASS |
| Verificación completa | `npm run verify` | exit 0 (lint:tokens, tests, cobertura, checks de mensajes, catálogo MessageUcoLab, openapi, build de producción) |
| E2E Playwright (simulador, Chrome del sistema) | `ng build --configuration=e2e` + config temporal fuera del repo con `channel: 'chrome'` | 21 de 21 en verde |
| Pruebas congeladas | `sha256sum -c TESTS_FROZEN.sha256` | 28 de 28 OK |

Notas:
- Con el build de producción el E2E falla en el login (no trae el simulador); hace falta el build `e2e`.
- Se quitó el import `computed` sin uso de `coordinator-docente-form-modal.component.ts`.
- El simulador no requirió cambios: los métodos retirados del cliente no tenían rutas propias; conserva `'CC'` solo en datos de ejemplo.
