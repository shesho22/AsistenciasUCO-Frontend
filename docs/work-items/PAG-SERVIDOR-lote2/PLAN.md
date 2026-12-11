# PAG-SERVIDOR lote 2 (frontend): inscritos del grupo (coordinador) y padrón del modal de información del grupo

**Fecha:** 2026-12-07. **Pedido:** equipo y asesor (todas las tablas paginan y filtran en el servidor). **Decisión:** John (D2, en lotes por rama y PR).
**Auditoría de origen:** `informes/AUDITORIA_FILTROS_PAGINACION_UTC_2026-12-06.md` (carpeta del proyecto).
**Depende de:** backend `feat/pag-servidor-lote2` (`GET /api/v1/coordinador/grupos/{grupoId}/estudiantes`). Sin cambios de BD.

## Problema

- Coordinador › Materias del programa › Inscritos pedía el padrón completo (`getEstudiantesPorGrupo`) y paginaba en el navegador (`paginarEnCliente`).
- Docente › Toma de asistencia › Información del grupo cargaba el padrón completo y el modal paginaba en el navegador.

## Cambio

| Pantalla | Antes | Ahora |
| --- | --- | --- |
| Coordinador › Inscritos (`coordinator-subjects`) | `getEstudiantesPorGrupo()` + página local | `CoordinatorManagementService.getInscritosGrupoPagina(grupoId, {pagina, tamano})`; el total sale de `totalElementos` |
| Docente › Información del grupo (`group-info-modal`) | padrón completo + página local | `ListadoPaginado` sobre `StudentService.getPadronGrupoPagina`; el modal recibe filas, total, página y tamaño, y emite `paginaChange` / `tamanoPaginaChange` |

- Matricular un estudiante desde el modal recarga la página actual.
- Mock backend: `/coordinador/grupos/{id}/estudiantes` responde igual que la ruta del docente.

## Fuera de este lote

La lista de la toma de asistencia (#15) y el resumen de tomas (#16) van en el lote 6, según la decisión pendiente de John.
