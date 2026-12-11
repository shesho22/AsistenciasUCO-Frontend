# PAG-SERVIDOR lote 5 (frontend): validación

| Prueba | Qué comprueba |
| --- | --- |
| `dean-comparativa.component.spec.ts` | 15 por página, cambio de página y de tamaño en el servidor, vacío, error con reintento, tarjetas |
| `admin-indicators.component.spec.ts` | la tabla pide cada página (15/30), error deja la tabla vacía y avisa, aviso sin institución |
| `dean-grupo-detalle.component.spec.ts` | página de 20, cambio de página y de tamaño, paginador visible para volver a 10, página fuera de rango tras recarga |
| `dean-sesiones-grupo.component.spec.ts` | 10 por página, paginador y página elegida |
| `overview.component.spec.ts`, `overview-dean.component.spec.ts` | `sinPrograma=false` para la tabla y `true` para el aviso, cambio de página en el servidor, eventos de página y tamaño |
| `dean-indicators.service.spec.ts`, `admin-indicators.service.spec.ts`, `mock-seguimiento.spec.ts` | URL y parámetros de las rutas paginadas; simulación |

Resultado local (2026-12-07): 4259 pruebas unitarias verdes (71 de 71 líneas nuevas del lote cubiertas), lint, lint:tokens y build de
producción OK, E2E Playwright con mocks 21/21.
