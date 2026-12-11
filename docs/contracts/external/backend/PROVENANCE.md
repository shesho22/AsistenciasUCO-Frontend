# Provenance — BACKEND_GOLDEN_PATH_CONTRACT

SOURCE_REPOSITORY: C:\Users\josev\AsistenciasUCO\AsistenciasUCO
SOURCE_CONTRACT: docs\contracts\BACKEND_GOLDEN_PATH_CONTRACT.md
SOURCE_SHA256: 9b4830b468b58b49793658454a7b34deec20d2d9681943aa8f1e3942b15d8c62
SOURCE_CONTRACT_STATE: backend C.2A (fila 8 PUT legacy/deprecated, fila 9 PATCH `actualizarSesion`)
BACKEND_OPENAPI: docs\contracts\openapi\openapi-golden-path.yaml (canónico externo; NO copiado al frontend)
BACKEND_OPENAPI_SHA256: 72a3097bbae2a296ed6690bf89c239f56697764f25100b930d941a699736da54
COPIED_AT: 2026-09-24T17:58:18-0500 (local)
SOURCE_READ_ONLY: YES
COPY: byte-for-byte (verified with cmp and sha256sum)

## Historial
- Copia previa (LB-001B/MV-001): SHA-256 02a174564defb17313b7e74aee10351aa8452f161e8fab196403f40ede3db121, copiada 2026-09-24T00:59:48-0500. Anterior a C.2A: NO contenía PATCH; no representa C.2A.
- LB-001C.2B.1: sincronizada con el contrato backend C.2A (SHA arriba).

## OpenAPI golden path (VAL PRU-03, 2026-11-14)
- Archivo: `openapi-golden-path.yaml`, copia byte a byte de `AsistenciasUCO-Infra/docs/contracts/openapi/openapi-golden-path.yaml`
  en `origin/develop` 40658ce (ultimo cambio del contrato: fbcd977, 2026-11-09).
- SHA-256: c2e6d28f4842d70cf9d43b3e3f87c9f54d80fad9fc8ceb4a8c726a3bb391e95f (igual al `.sha256` publicado en Infra).
- Cambia la decision anterior ("NO copiado al frontend"): la lista de chequeo VAL (PRU-03) pide que el frontend valide sus
  DTO contra el contrato. `scripts/check-openapi-contract.mjs` (en `npm run verify` y en el CI) verifica el hash y la
  conformidad. Para actualizarla: copiar de nuevo desde Infra, regenerar el `.sha256` y anotar aqui el commit.
- Hallazgo del 2026-11-14: `CancelacionSesion.tipo` del contrato solo lista DOCENTE y FESTIVO; el frontend acepta tambien
  COORDINADOR (DEC-065). El contrato va atrasado; la compuerta lo informa como aviso.


## OpenAPI golden path 1.8.0 (E2E H-46, 2026-12-01)
- `openapi-golden-path.yaml`, `BACKEND_GOLDEN_PATH_CONTRACT.md` y sus `.sha256`: copia byte a byte de la rama
  `fix/e2e-baja-g-contrato` de Infra (commit 4003960, PR AsistenciasUCO/AsistenciasUCO-Infra#81), igual a la del Backend
  (PR alejovh12/AsistenciasUCO#194). `SesionV2` agrega `tieneAsistencia`.
- SHA-256 del yaml: 3c85f7c2dcac02ca5ab1f828ca1aa9dee36b440e6a8675167f93770c7ce2b0f9.

## access-catalog.json (TD-112, 2026-12-10)
- Archivo: `access-catalog.json`, copia byte a byte de `GestioAsistenciaBackend/infra/security-baseline/access-catalog.json`
  en `develop` (backend da488862; ultimo cambio del catalogo: 1a1a83a5). SHA-256 en `access-catalog.sha256`.
- Uso: `scripts/check-simulador-rutas.mjs` (en `npm run verify`) comprueba el hash y que cada ruta HTTP que el frontend llama
  (metodo + ruta) este publicada por el backend. Para actualizarla: copiar de nuevo desde el backend, regenerar el `.sha256`
  (`sha256sum access-catalog.json > access-catalog.sha256`) y anotar aqui el commit.

## OpenAPI golden path 2.0.0 (TD-006, 2026-12-11)
- `openapi-golden-path.yaml`, `BACKEND_GOLDEN_PATH_CONTRACT.md` y sus `.sha256`: copia byte a byte de la rama `feat/td006-identificacion-texto` de Infra
  (version 2.0.0 sobre la 1.9.0 de A1). `numeroIdentificacion` pasa de integer a string; ver `ADDENDUM_TD006_IDENTIFICACION_TEXTO.md` en Infra.

## OpenAPI golden path 2.1.0 (TD-006B, 2026-12-11)
- `openapi-golden-path.yaml`, `BACKEND_GOLDEN_PATH_CONTRACT.md` y sus `.sha256`: copia byte a byte de la rama `docs/td006b-identificacion-por-tipo`
  de Infra (version 2.1.0, solo descripciones: regla del numero de identificacion por tipo); ver `ADDENDUM_TD006B_IDENTIFICACION_POR_TIPO.md` en Infra.
