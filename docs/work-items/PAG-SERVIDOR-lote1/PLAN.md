# PAG-SERVIDOR lote 1 (frontend): Mis grupos del docente y Mis materias del estudiante

**Fecha:** 2026-12-06. **Pedido:** equipo y asesor (todas las tablas paginan y filtran en el servidor). **Decisión:** John (D2, en lotes por rama y PR).
**Auditoría de origen:** `informes/AUDITORIA_FILTROS_PAGINACION_UTC_2026-12-06.md` (carpeta del proyecto).
**Depende de:** backend `feat/pag-servidor-lote1` (`GET /api/v1/docente/grupos`, `GET /api/v1/estudiante/materias/paginadas`) y BD migración 108.
Esta rama parte de `feat/utc-zona-sesiones-futuras` (UTC-ZONA-001); se fusiona después de ella.

## Problema

«Mis grupos» (docente), la tabla de cursos del inicio del docente y «Mis materias» (estudiante) pedían la lista completa y buscaban,
filtraban por nivel formativo y paginaban en el navegador (`paginarEnCliente`).

## Cambio

| Pantalla | Antes | Ahora |
| --- | --- | --- |
| Docente › Mis grupos (`teacher-grupos`) | `getTeacherCourses()` + filtro y página locales | `ListadoPaginado` sobre `CourseService.getTeacherCoursesPage({busqueda, idTipoPrograma, pagina, tamano})`; búsqueda con espera de 300 ms; nivel formativo va al servidor |
| Inicio del docente (`overview`) | cursos completos | `ListadoPaginado` de 15 filas; el KPI usa `totalElementos` del servidor |
| Estudiante › Mis materias (`student-courses`) | `getMaterias()` + filtro y página locales | `ListadoPaginado` sobre `StudentManagementService.getMateriasPagina({busqueda, pagina, tamano})` (12 por página) |

- Abrir un grupo desde un enlace (`?grupo=`) o desde «Decisiones»: `CourseService.getTeacherCourseById(id)` usa el filtro `grupoId` del servidor,
  así funciona aunque el grupo no esté en la página visible. Las etiquetas del panel de decisiones salen de las propias revisiones
  (`GrupoConDecisiones`: «Asignatura · Grupo»).
- Abrir una materia desde un enlace del estudiante: busca en la lista completa en caché (`getMaterias()`), que se mantiene para selectores.
- Los horarios siguen llegando de `/docente/horarios` y `/estudiante/horarios`; se cruzan con la página recibida.
- El inicio del docente ya no arma la «próxima clase» desde los cursos (rama muerta: los cursos no traen horario propio); solo usa el horario del servidor.
- Modelos: `codigoAsignatura` (docente y estudiante) y `nombreDocente` (estudiante), aditivos y opcionales.
- Tiempo real (H-39): el retiro del estudiante recarga la página actual de materias.

## Fuera de este lote

Las demás listas que aún paginan en el navegador (lotes 2 a 6 de la auditoría).
