# PAG-SERVIDOR lote 5 (frontend): comparativas, sesiones del grupo e inicio del decano

**Fecha:** 2026-12-07. **Pedido:** equipo y asesor (todas las tablas paginan y filtran en el servidor). **Decisión:** John (D2, en lotes por rama y PR).
**Auditoría de origen:** `informes/AUDITORIA_FILTROS_PAGINACION_UTC_2026-12-06.md` (carpeta del proyecto), filas 8, 9, 11 y 22.
**Depende de:** backend `feat/pag-servidor-lote5`: `GET /api/v1/decano/comparativa-programas/paginada` y
`GET /api/v1/admin/comparativa-facultades/paginada`. Sin cambios de BD.

## Cambio

| Pantalla | Antes | Ahora |
| --- | --- | --- |
| Decano › Seguimiento › Comparativa (`dean-comparativa`) | comparativa completa + página local | `ListadoPaginado` sobre `getComparativaPagina` (tabla y tarjetas) |
| Administrador › Indicadores, ausentismo por facultad (`admin-indicators`) | comparativa completa + página local | `getComparativaPagina`: la tabla pide cada página; un error deja la tabla vacía y avisa como antes |
| Decano › Detalle de grupo, sesiones (`dean-grupo-detalle`) | todas las páginas de `GET /decano/sesiones` + página local | solo la página visible (`idGrupo`, `pagina`, `tamano`); si una recarga en tiempo real deja la página fuera de rango, pide la última |
| Decano › Consolidado, sesiones del grupo (`dean-sesiones-grupo`) | primeras 50 sesiones | `ListadoPaginado` de 10 por página con paginador |
| Inicio del decano (`overview` + `overview-dean`) | 100 coordinadores, separados en el navegador | tabla con la página del servidor (`sinPrograma=false`); aviso aparte con `sinPrograma=true` |

- La comparativa completa del decano sigue alimentando el selector de programas del aforo.
- `DeanFacultadService.getTodasLasSesionesGrupo` se retira (ya no la usa ninguna pantalla).
- Mock backend: la comparativa de programas paginada (`mock-seguimiento`).
