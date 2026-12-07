# PAG-SERVIDOR lote 6 (frontend): toma de asistencia, resumen y detalle de la sesión, decisiones del grupo

**Fecha:** 2026-12-07. **Pedido:** equipo y asesor (todas las tablas paginan y filtran en el servidor). **Decisión:** John (D2, en lotes
por rama y PR; 2026-12-07: la toma del docente se pagina en el servidor «con filtros y acciones en servidor»).
**Auditoría de origen:** `informes/AUDITORIA_FILTROS_PAGINACION_UTC_2026-12-06.md` (carpeta del proyecto), filas de la toma,
resumen de tomas, registros de la sesión y decisiones.
**Depende de:** BD `feat/pag-servidor-lote6` (migración 111) y backend `feat/pag-servidor-lote6`:
`GET /api/v1/tomas/{id}/asistencias/filtradas`, `POST /api/v1/tomas/{id}/asistencias/masivas`,
`GET /api/v1/sesiones/{id}/tomas/resumen/paginado` y `GET /api/v1/sesiones/{id}/registros/paginados`.

## Cambio

| Pantalla | Antes | Ahora |
| --- | --- | --- |
| Toma de asistencia del docente (`toma-asistencias`) | todas las páginas de la toma y de sus faltantes; filtro, búsqueda, conteos y acciones masivas en el navegador | una página filtrada del servidor (estado, búsqueda con espera de 300 ms, 15/30/50); los conteos de toda la toma (contador, «por validar») vienen del servidor |
| «Marcar todos presentes» / «Marcar faltantes» | marcaban en el navegador y quedaban sin guardar | primero se guarda lo marcado a mano y luego el servidor aplica la acción sobre TODA la toma y la deja guardada (presentes respeta excusas; faltantes solo toca a quien no tiene registro) |
| Resumen de la sesión (`resumen-sesion-tomas`) | todas las páginas de cada toma + resumen completo; búsqueda local | una página de `resumen/paginado` con el estado por toma (`tomas[]`) y búsqueda en el servidor |
| Detalle de la sesión (`teacher-sesion-detalle-modal`) | padrón completo del grupo + asistencias del grupo, unidos y paginados en el navegador | el modal pide `registros/paginados` (matrículas activas, último estado), con búsqueda por nombre o documento |
| Decisiones del grupo del docente (`teacher-grupo-decisiones`) | revisiones completas + página local | página del servidor (15 por defecto) |

- Las marcas sin guardar sobreviven al cambio de página, filtro o búsqueda; el contador suma las nuevas a los marcados del servidor.
- Si una recarga deja la página pedida fuera de rango, se pide la última.
- `toma-paginas.util` (`cargarTodasLasPaginas`) se retira: ya no lo usa ninguna pantalla.
- Mock backend: el simulador no atiende la toma del docente (igual que antes); las pruebas usan un servidor simulado en la spec.
