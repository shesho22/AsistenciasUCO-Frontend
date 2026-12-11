# PAG-SERVIDOR lote 3 (frontend): validación

| Prueba | Qué comprueba |
| --- | --- |
| `admin-facultades.component.spec.ts` | la tabla pide la página al servidor (15 por página), cambia de página y tamaño, totales de la página |
| `admin-facultades.sin-tipo.spec.ts` | el modal de decano funciona con la página del servidor |
| `admin-decanos.component.spec.ts` | página, búsqueda con espera, filtro de estado, verificación de registro contra el servidor |
| `dean-areas.component.spec.ts` | página, búsqueda con espera, el total del catálogo no cambia al buscar, error 403 |
| `overview.component.spec.ts` | el inicio del administrador pide la página de decanos |
| `admin-management.service.spec.ts` | `getFacultadesPagina`, `getDecanosPagina`, `getAreasPagina` arman URL y parámetros y normalizan |
| `mock-backend.interceptor.spec.ts` | las tres rutas simuladas filtran por búsqueda y estado |

Resultado local (2026-12-07): 4241 pruebas unitarias verdes (líneas nuevas del lote cubiertas al 98 %), lint, lint:tokens y build de producción OK,
E2E Playwright con mocks 21/21.
