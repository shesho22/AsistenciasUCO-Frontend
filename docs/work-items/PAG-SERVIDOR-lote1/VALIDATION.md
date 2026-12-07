# VALIDATION — PAG-SERVIDOR lote 1 (frontend)

Fecha: 2026-12-06. Entorno: contenedor de desarrollo (Node del repositorio, Chrome headless).

| Verificación | Resultado |
| --- | --- |
| `ng test` (suite completa) | 4221 pruebas, 0 fallas |
| `npm run lint` | sin errores |
| `tsc --noEmit` (app y spec) | sin errores |
| `check:retiro-solicitudes`, `check:registro-individual`, `check:hu-en-ui`, `check:mensajes-ui`, `check:openapi-contract`, `check:matriz-hu` | OK (matriz sincronizada con `sync:matriz-hu`) |
| `ng build --configuration production` | OK |
| E2E Playwright | queda para CI |

Pruebas nuevas o reescritas: `teacher-grupos-list` (página del servidor, nivel, decisiones), `teacher-grupos` (búsqueda con espera, apertura por id,
etiquetas de decisiones), `overview` y `overview-teacher` (total del servidor), `student-courses` y `student-courses-list` (búsqueda y página del
servidor, enlace a materia fuera de la página), `student-courses.realtime` (recarga de la página al retirarse).
