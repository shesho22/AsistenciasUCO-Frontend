# PAG-SERVIDOR lote 2 (frontend): validación

| Prueba | Qué comprueba |
| --- | --- |
| `coordinator-subjects.component.spec.ts` | Inscritos pide la página al servidor, cambia de página y tamaño, total del servidor, reintento |
| `group-info-modal.component.spec.ts` | numeración desde la página 2, emite cambio de página y tamaño, estado vacío |
| `attendance-control.component.spec.ts` | abrir información del grupo pide la página del padrón; error muestra aviso; matricular recarga |
| `coordinator-management.service.spec.ts` | `getInscritosGrupoPagina` arma la URL y los parámetros |

Resultado local (2026-12-07): 4232 pruebas unitarias verdes, lint y build de producción OK, E2E Playwright con mocks 21/21.
