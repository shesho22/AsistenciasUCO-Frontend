# PAG-SERVIDOR lote 6 (frontend): validación

| Prueba | Qué comprueba |
| --- | --- |
| `toma-asistencias.component.spec.ts` | servidor simulado que filtra, busca, pagina y cuenta: página del servidor con marcas que sobreviven al cambio de página, página fuera de rango, búsqueda con espera y filtro de estado en el servidor, acciones masivas (sin confirmar, con confirmación, nada que hacer, cancelar, guardar primero lo marcado, 409 de ventana), lotes de 200, «por validar» con conteos de toda la toma |
| `resumen-sesion-tomas.component.spec.ts` | página del resumen con el estado por toma, búsqueda con espera, cambio de página y de tamaño, página fuera de rango, sin tomas, error |
| `teacher-sesion-detalle-modal.component.spec.ts` | página de 15 pedida al servidor, cambio de página y de tamaño, búsqueda por documento, total del título sin búsqueda, error y modal cerrado |
| `sesion-acciones.component.spec.ts` | «Ver detalles» abre el modal y este pide la primera página |
| `teacher-grupo-decisiones.component.spec.ts` | página del servidor de las decisiones del grupo |
| `toma-asistencia.service.spec.ts` | URL, método y parámetros de las cuatro rutas nuevas (búsqueda solo si no está vacía) |

Resultado local (2026-12-07): 4269 pruebas unitarias verdes (179 de 179 líneas nuevas del lote cubiertas), lint, lint:tokens y build de
producción OK, E2E Playwright con mocks 21/21.
