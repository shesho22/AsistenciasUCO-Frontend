# PAG-SERVIDOR lote 3 (frontend): facultades, decanos, áreas e inicio del administrador

**Fecha:** 2026-12-07. **Pedido:** equipo y asesor (todas las tablas paginan y filtran en el servidor). **Decisión:** John (D2, en lotes por rama y PR).
**Auditoría de origen:** `informes/AUDITORIA_FILTROS_PAGINACION_UTC_2026-12-06.md` (carpeta del proyecto).
**Depende de:** BD `feat/pag-servidor-lote3` (migración 109) y backend `feat/pag-servidor-lote3`:
`GET /api/v1/admin/facultades/paginadas`, `GET /api/v1/admin/decanos/paginados`, `GET /api/v1/admin/areas/paginadas`.

## Problema

Las tablas de facultades, decanos y áreas, y el directorio de decanos del inicio del administrador, pedían el listado completo y
filtraban y paginaban en el navegador.

## Cambio

| Pantalla | Antes | Ahora |
| --- | --- | --- |
| Administrador › Facultades (`admin-facultades`) | `facultadesFiltradas` + `pagedFacultades` locales | `ListadoPaginado` sobre `getFacultadesPagina` (búsqueda por facultad o decano, estado); búsqueda con espera de 300 ms |
| Administrador › Decanos (`admin-decanos`) | `filteredDecanos` + `decanosPagina` locales | `getDecanosPagina` (búsqueda por nombre, documento o facultad, estado); total del servidor |
| Decano › Áreas (`dean-areas`) | `areasFiltradas` + página local | `getAreasPagina` (búsqueda por código o nombre); el indicador conserva el total del catálogo |
| Inicio administrador (`overview` + `overview-admin`) | `getDecanos` + página local | `ListadoPaginado` sobre `getDecanosPagina`; el componente hijo recibe filas, total, página y tamaño |

- Facultades sigue pidiendo el listado completo una vez para los indicadores (total, activas, inactivas, decanaturas) y la validación de nombre
  repetido; la tabla usa solo la página del servidor y se recarga tras crear, editar, cambiar estado o asignar decano.
- Decanos: al crear o elegir una persona del directorio, la verificación de “ya registrado” se hace en el servidor (búsqueda por documento o
  correo) y no en la página visible; si la consulta falla, usa la página visible.
- Mock backend: `responderListadosAdminPaginadosMock` simula las tres rutas con búsqueda sin tildes y filtro de estado.
