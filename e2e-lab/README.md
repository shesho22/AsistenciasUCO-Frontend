# E2E contra el laboratorio real (TD-106)

Recorridos de Playwright contra el **backend real** y **Security Baseline** (modo `baseline`, Authorization Code + PKCE).
Son distintos de los E2E de `e2e/`, que corren contra el simulador (`USE_MOCKS`) y en modo `legacy` y forman parte de la CI.
Esta suite **no corre en la CI** (no hay laboratorio): usa su propia configuracion, `playwright.lab.config.ts`.

## Requisitos

1. Laboratorio arriba con frontend y backend en modo baseline: `.\AsistenciasUCO-Infra\infra.ps1 stack up basico`
   (guia: `AsistenciasUCO-Infra/docs/runbooks/PRUEBAS_LOCALES.md`). Comprueba que `stack status` muestra `seguridad=baseline`
   y que la SPA responde en `http://localhost:4200`.
2. Datos de prueba cargados (`infra.ps1 datos-prueba cargar -Yes`) para que existan los cinco usuarios por rol.
3. Chromium de Playwright: `npx playwright install chromium` (una vez por maquina).

## Credenciales

Nunca se escriben en el repositorio. Salen de `C:\Proyectos\GestionAsistencia\docs\CREDENCIALES_PRUEBAS_LOCAL.md`
(fuera de Git; no se copia). Se pasan por variables de entorno:

| Variable | Significado | Por defecto |
| :--- | :--- | :--- |
| `E2E_LAB_PASSWORD` | Clave comun de prueba de los usuarios del realm `security-baseline` (obligatoria) | ninguno |
| `E2E_LAB_USER_ADMINISTRADOR` / `_DECANO` / `_COORDINADOR` / `_DOCENTE` / `_ESTUDIANTE` | Usuario de Keycloak del rol | `uco-administrador`, `uco-decano`, `uco-coordinador`, `uco-docente`, `uco-estudiante` |
| `E2E_LAB_BASE_URL` | URL de la SPA | `http://localhost:4200` |

Solo para hosts locales (`localhost`, `*.localhost`). No apuntes esta suite a ningun otro entorno.

## Ejecucion

```powershell
cd GestioAsistenciaFrontend
$env:E2E_LAB_PASSWORD = '<clave comun de prueba>'   # leerla del archivo de credenciales, no pegarla en scripts versionados
npm run e2e:lab
npx playwright show-report playwright-report-lab
```

## Que cubre

- Un recorrido de **solo lectura** por rol (administrador, decano, coordinador, docente, estudiante): login real PKCE por el
  formulario de Keycloak, menu lateral del rol, apertura de una pantalla de lectura y comprobacion de que **ninguna
  llamada a `/api/` responde con estado >= 400** ni hay alertas ni excepciones de pagina.
- El docente ademas cierra sesion (logout del BFF), que es la unica escritura y es idempotente.
- El access token no aparece en `localStorage` ni `sessionStorage` (solo en memoria).
- No hay recorrido de escritura de datos de negocio: ninguna escritura de la UI es idempotente en el laboratorio
  (los periodos, grupos y sesiones no se pueden borrar desde la interfaz), asi que se dejo fuera a proposito.

Los textos de menu y encabezados son los de la SPA y no dependen de los datos sembrados; si un rol muestra otro menu
(p. ej. cuentas sin programa o facultad, rutas `sin-programa` / `sin-facultad`), la prueba falla y es hallazgo real.
