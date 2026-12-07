# PAG-SERVIDOR lote 4 (frontend): planes, períodos, cierre masivo y festivos

**Fecha:** 2026-12-07. **Pedido:** equipo y asesor (todas las tablas paginan y filtran en el servidor). **Decisión:** John (D2, en lotes por rama y PR).
**Auditoría de origen:** `informes/AUDITORIA_FILTROS_PAGINACION_UTC_2026-12-06.md` (carpeta del proyecto).
**Depende de:** BD `feat/pag-servidor-lote4` (migración 110) y backend `feat/pag-servidor-lote4`:
`GET /api/v1/coordinador/periodos-academicos/paginados`, `GET /api/v1/admin/cierre-masivo/historial/paginado`,
`GET /api/v1/admin/festivos?anio&pagina&tamano` y `GET /api/v1/coordinador/planes-estudio?pagina&tamano` (ya existía).

## Problema

Las tablas de planes de estudio, períodos académicos (administrador, decano y coordinador), historial de cierres masivos y festivos
del año descargaban el listado completo (o todas sus páginas) y paginaban, ordenaban o filtraban en el navegador.

## Cambio

| Pantalla | Antes | Ahora |
| --- | --- | --- |
| Coordinador › Planes (`coordinator-study-plans` + `study-plans-list`) | todas las páginas de planes + página local | `ListadoPaginado` sobre `getPlanesEstudioPagina`; el hijo recibe total, página y tamaño |
| Administrador › Períodos (`admin-periodos` + `academic-periods-tab`) | lista completa, orden y página locales | `ListadoPaginado` sobre `getPeriodosPagina` (la más reciente primero); el encabezado muestra el total del servidor |
| Coordinador › Períodos (`coordinator-periods`) | lista completa + página local | `getPeriodosPagina`; período actual y total de activos con una consulta `estado=ACTIVO` de una fila |
| Decano › Períodos (`dean-periodos`) | lista completa + búsqueda local | `getPeriodosPagina` con búsqueda (espera 300 ms), página y tamaño |
| Administrador › Cierre masivo, historial (`admin-cierre-masivo`) | historial completo + página local | `ListadoPaginado` sobre `getHistorialCierresPagina`; tras un cierre exitoso vuelve a la primera página |
| Administrador › Festivos (`admin-festivos`) | año completo + página local | `consultar(anio, pagina, tamano)`: el servidor entrega la página en `festivos` y el total del año en `totalFestivos` |

- `role-scope.interceptor`: la excepción de lectura de `GET /coordinador/periodos-academicos` para el ADMINISTRADOR se amplía a
  `/coordinador/periodos-academicos/paginados` (igual que `SecurityConfig` del backend); sin ella el interceptor respondía un 403 local.
- Los selectores de período (formularios, filtros) siguen usando la lista compartida `periodos` del servicio: son listas de opciones, no tablas.
- Mock backend: `responderListadosAdminPaginadosMock` simula períodos paginados (búsqueda sin tildes, estado, más reciente primero) e
  historial de cierres paginado.

## Fuera del lote

- Plantillas de documentos: catálogo fijo de pocas filas sin crecimiento (decisión documentada en el backend, `PAG-SERVIDOR-lote4/PLAN.md`).
