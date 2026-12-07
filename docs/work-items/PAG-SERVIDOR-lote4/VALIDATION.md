# PAG-SERVIDOR lote 4 (frontend): validación

| Prueba | Qué comprueba |
| --- | --- |
| `coordinator-study-plans.component.spec.ts`, `study-plans-list.component.spec.ts` | la tabla de planes pide la página al servidor (15 por página) y emite cambios de página y tamaño |
| `admin-periodos.component.spec.ts`, `academic-periods-tab.component.spec.ts` | la tabla de períodos usa la página y el total del servidor |
| `coordinator-periods.component.spec.ts` | página del servidor, período actual y total de activos con `estado=ACTIVO` |
| `dean-periodos.component.spec.ts` | página, búsqueda con espera, cambio de tamaño y error |
| `admin-cierre-masivo.component.spec.ts`, `admin-cierre-masivo.rcn012.spec.ts` | historial paginado en el servidor, error con reintento, recarga desde la página 1 tras un cierre |
| `admin-festivos.component.spec.ts` | festivos pedidos por página (15) con el total del año |
| `coordinator-management.service.spec.ts`, `admin-management.service.spec.ts`, `admin-festivos.service.spec.ts` | URL, parámetros sin vacíos y normalización |
| `role-scope.interceptor.spec.ts` | el ADMINISTRADOR puede leer `coordinador/periodos-academicos/paginados`; DOCENTE no |
| `mock-backend.interceptor.spec.ts` | rutas simuladas de períodos (búsqueda, estado, orden) e historial de cierres |

Resultado local (2026-12-07): 4250 pruebas unitarias verdes (71 de 71 líneas nuevas del lote cubiertas), lint, lint:tokens y build de
producción OK, E2E Playwright con mocks 21/21.
