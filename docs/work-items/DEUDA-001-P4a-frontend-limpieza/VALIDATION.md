# DEUDA-001 P4a: validación (fase 04 GREEN)

Node 22.23.4 (CI). Rama `fix/deuda-001-p4a-frontend-limpieza`.

| Compuerta | Comando | Resultado |
| :--- | :--- | :--- |
| Pruebas unitarias | `npm run test:ci` | 4148 de 4148 en verde |
| Cobertura global | (mismo) | líneas 96,42 %, ramas 84,81 %, sentencias 95,58 % |
| Cobertura realtime | `npm run coverage:realtime:check` | líneas 96,17 % (>= 90), ramas 87,74 % (>= 80) |
| Matriz HU | `npm run sync:matriz-hu` | regenerada (74 HU, 96/345 archivos); `check:matriz-hu` PASS |
| Verificación completa | `npm run verify` | exit 0 (lint:tokens, tests, cobertura, checks de mensajes, catálogo MessageUcoLab, openapi, build de producción) |
| E2E Playwright (simulador, Chrome del sistema) | `ng build --configuration=e2e` + config temporal fuera del repo con `channel: 'chrome'` | 21 de 21 en verde |
| Pruebas congeladas | `sha256sum -c TESTS_FROZEN.sha256` | 32 de 32 OK |

Notas:
- Con el build de producción el E2E falla en el login (no trae el simulador); hace falta el build `e2e`.
- Se quitó el import `computed` sin uso de `coordinator-docente-form-modal.component.ts`.
- El simulador no requirió cambios: los métodos retirados del cliente no tenían rutas propias; conserva `'CC'` solo en datos de ejemplo.

## Hallazgos de auditoría I-1, I-2, I-3 (2026-12-05)

Tras los commits `test` (rojo: 10 fallos por la razón esperada) y `fix`, más el `refactor` de código muerto:

| Hallazgo | Corrección | Prueba |
| :--- | :--- | :--- |
| I-1 | `alCambiarDato` de decanos y coordinadores limpia el tipo al recibir `''` | `admin-decanos.tipo-vacio.spec.ts`, `dean-coordinadores.tipo-vacio.spec.ts` (2 pruebas cada uno) |
| I-2 | `matricula-qr` ya no preselecciona el primer tipo; el envío se bloquea hasta elegir | `matricula-qr.tipo-vacio.spec.ts` (4); `matricula-qr.component.spec.ts` ajustada (no congelada) |
| I-3 | Se retiran `getGroupsAsCourses`, imports sin uso y `estudiantes` del coordinador | tsc `--noUnusedLocals` y eslint limpios en esos archivos |

Límite: un id fuera del catálogo se sigue ignorando (no se limpia) porque el spec congelado `dean-coordinadores.component.spec.ts` lo exige; ver DECISIONES.md. M-2 no se tocó (spec congelada).

Resultados: `npm run test:ci` 4148 de 4148; `npm run verify` exit 0 (matriz HU regenerada: 74 HU, 96/345 archivos); E2E con `ng build --configuration=e2e` y Chrome del sistema 21 de 21; `sha256sum -c TESTS_FROZEN.sha256` 32 de 32 OK.
