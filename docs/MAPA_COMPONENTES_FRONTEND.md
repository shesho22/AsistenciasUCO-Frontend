# 🗺️ Mapa Integral de Componentes Frontend — GestioAsistencia

Este documento sirve como **guía y catálogo de navegación rápida** de la aplicación Angular (`GestioAsistenciaFrontend`; versión en `package.json`). Permite localizar de forma inmediata cualquier pantalla, componente hijo, modal o servicio asociado a un error reportado.

---

## 1. Arquitectura General y Flujo de Contenedores

```text
AppComponent
 ├── PublicLayoutComponent  [Rutas públicas: /login]
 │    └── LoginComponent  [Botón "¿Olvidaste tu contraseña?" solo informativo: HU177 pendiente]
 └── DashboardLayoutComponent  [Rutas privadas: /app/** (Con AuthGuard)]
      ├── Sidebar Navigation
      ├── Header & Profile Menu
      └── <router-outlet>
           ├── OverviewComponent (/app/dashboard)  [OverviewHeroComponent: sin facultad/programa (HU178) oculta sus acciones rápidas]
           ├── ProfileComponent (/app/perfil)
           ├── AttendanceControlComponent (/app/asistencia)
           ├── Docente (/app/docente/*)
           ├── Estudiante (/app/estudiante/*)
           ├── Coordinador (/app/coordinador/*)
           ├── Decano (/app/decano/*)
           └── Administrador (/app/admin/*)
```

---

## 2. Mapa Detallado por Dominios y Rutas

### 2.1 Módulo de Asistencia (`/app/asistencia`) — [Docente]
Control centralizado de sesiones y registro de asistencia en aula.
- **Ruta:** `/app/asistencia?courseId=<id>&sessionId=<id>`
- **Componente Principal:**
  - [`AttendanceControlComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/attendance/attendance-control/attendance-control.component.ts)
- **Subcomponentes:**
  - [`AttendanceControlHeaderComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/attendance/attendance-control/components/attendance-control-header.component.ts): Selector de grupos, sesiones, exportación Excel y botones de acción.
  - [`GroupSessionsOverviewComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/attendance/attendance-control/components/group-sessions-overview.component.ts): Vista **Maestro** (Bento Grid de KPIs globales, «Historial y Cronograma de Sesiones», accesos directos a QR/Matrícula). Cada sesión tiene un menú «Acciones» (`ActionMenuComponent` flotante, para que la tabla no lo recorte) con Tomar asistencia, Proyectar QR / PIN (`sessionQrEnabled`), Ver detalles, Ajustar horario y Cancelar sesión (`sessionCancelEnabled`); una sesión cancelada o pendiente de aprobación no se toma ni se proyecta, y una cancelada no se reprograma ni se vuelve a cancelar. Antes estas acciones vivían en la pestaña «Cronograma» del grupo del docente, retirada el 2026-11-18.
  - `SesionAccionesComponent`: modales y llamadas de las acciones de una sesión: detalle (lista acotada a esa sesión), ajuste de horario (`AttendanceNewSessionModalComponent` con `sesion`; `PATCH /sesiones/{id}` y recarga de la lista) y cancelación con motivo (HU047, `PATCH /docente/sesiones/{id}/cancelar`).
  - [`AttendanceControlTableComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/attendance/attendance-control/components/attendance-control-table.component.ts): Vista **Detalle** (lista de estudiantes matriculados, estados Presente/Falta/Justificada y botón Guardar).
- **Modales Asociados:**
  - `AttendanceEnrollmentModalComponent`: Matrícula individual manual.
  - `AttendanceNewSessionModalComponent`: Solicitud de sesiones extraordinarias o de reposición (DEC-065 (2): queda pendiente de aprobación) y, con el input `sesion`, ajuste del horario de una sesión (DEC-072: una sesión guardada que cruza la medianoche se puede editar sin tocar su horario).
  - `AttendanceProjectionModalComponent`: Proyección de clase / QR en proyector.
  - `GroupClaimsModalComponent`: Gestión de reclamos y justificaciones médicas/laborales. Un reclamo por toma muestra "Reclamo de la toma N" y se aprueba con "Estuvo presente" (solo con toma) o "Ausencia justificada"; el resultado viaja en `PATCH /docente/reclamos/{id}` (`resultado`).
  - **Tomas por puntos de control (PC, 2026-11-12):** `SessionTomasPanelComponent` (línea de tiempo con la hora de cada toma, tope `maximoTomas` = 20), `TomaAsistenciasComponent` (cabecera "Punto de control: HH:mm" y minutos del tramo; edición según `esEditable`/`editableHastaUtc` del backend, aviso de hasta cuándo se puede corregir y, ante un 409 genérico, conserva lo marcado para reintentar; el código `TOM_012` está retirado y ningún SP lo emite), `TomaFaltantesComponent` (solo lectura si la toma no es editable), `TomaCierreDialogComponent` y `ResumenSesionTomasComponent` (columna "Asistencia" con los minutos y el estado que calcula `GET /sesiones/{id}/tomas/resumen`; el frontend no calcula horas).
  - `GroupInfoModalComponent`: Sabana de asistencia e información general de estudiantes.
  - `TeacherMatriculaModalComponent`: Proyección de QR y PIN temporal de matrícula.

---

### 2.2 Módulo de Docente (`/app/docente/*`)
- **Grupos del Docente:**
  - **Ruta:** `/app/docente/grupos`
  - **Componente:** [`TeacherGruposComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/teacher/teacher-grupos/teacher-grupos.component.ts)
  - **Función:** Lista todos los cursos del docente; al hacer clic en un grupo navega de inmediato a `/app/asistencia?courseId=<id>` (Vista Bento Grid).
  - **Hub del grupo:** abre en la Planilla (ATA D9, sin modo Hoy) y tiene las pestañas Planilla, Reclamos y Matrícula (`?pestana=`). La pestaña «Cronograma» se retiró el 2026-11-18: el cronograma y sus acciones por sesión están en «Historial y Cronograma de Sesiones» de `/app/asistencia`. Un `?pestana=SESIONES` viejo abre la Planilla.
  - **Padrón del grupo (HU051):** en el hub del grupo, `TeacherGrupoEstudiantesComponent` muestra el estado de cada matrícula y el botón "Retirar" (solo activas), que abre `TeacherRetiroEstudianteModalComponent` (motivo obligatorio; `POST /api/v1/docente/grupos/{grupoId}/estudiantes/{estudianteId}/retiro`).
  - **Grupos (F3, 2026-11-02):** el docente crea sus propios grupos con el botón "Nuevo grupo" de la lista, que abre `TeacherGrupoFormComponent`: asignatura (de los programas con los que tiene vínculo activo), código, nombre y horario inicial con el editor compartido `FranjasEditorComponent`. El grupo queda a su nombre y el período lo toma la DB (el más reciente). Los datos del formulario (su `idDocente` y las asignaturas) salen de `GET /api/v1/docente/oferta-creacion-grupos` (`CourseService.getOfertaCreacionGrupos`); `POST /grupos` lo admite DOCENTE solo para crear. Los cambios posteriores de datos u horario los hace el coordinador en `/app/coordinador/grupos` o los solicita el docente (F6). El horario semanal se consulta en la lista y en la pestaña Horarios del hub. **Sesiones (F2, 2026-11-02):** al guardar un grupo con horario, el backend precarga sus sesiones futuras; no hay pantalla nueva y el aviso está en el editor de franjas.
  - **Solicitudes de ingreso (retiradas en CULM-001 A.1):** la pestaña del hub y la bandeja ya no existen. El docente matricula con el QR o PIN de matrícula o por matrícula manual; un retirado se vuelve a matricular por la misma vía (DEC-009).
- **Horarios del Docente:**
  - **Ruta:** `/app/docente/horarios`
  - **Componente:** `TeacherScheduleComponent`
- **Reclamos y Excusas Docente:**
  - **Ruta:** `/app/docente/reclamos`
  - **Componente:** `TeacherClaimsComponent`

---

### 2.3 Módulo de Estudiante (`/app/estudiante/*`)
- **Horario Personal del Estudiante:**
  - **Ruta:** `/app/estudiante/horarios`
  - **Componente:** `StudentScheduleComponent`
- **Mis Materias y Auto-Asistencia:**
  - **Ruta:** `/app/estudiante/materias`
  - **Componente:** `StudentCoursesComponent`
  - **Subcomponentes:**
    - `StudentCoursesListComponent`: Tarjetas de asignaturas inscritas, con buscador por nombre, código, grupo o docente sin distinguir tildes (HU007, CERT-CULM001).
    - `StudentCourseDetailComponent`: Detalle de asistencias acumuladas y porcentaje de inasistencia (alerta de 20 %; el frontend no lo calcula: lo entrega el backend con el denominador `horasPeriodo`, que incluye las sesiones extraordinarias aprobadas, desde `uv_resumen_asistencia_estudiante_grupo`). El estado de cada sesión sale de `estadoAsistencia` (Presente, Ausente, Justificada, "Parcial: X de Y minutos", No disponible); un desplegable "Tomas" lista cada toma con su hora y estado, y cada toma con `reclamable = true` tiene el botón "Reclamar esta toma" (el reclamo viaja con `tomaId`); si la toma ya tiene reclamo se ve su estado y resultado. Una sesión sin tomas conserva el reclamo por sesión. Incluye `MotivosJustificacionComponent` (HU016: motivos para justificar una inasistencia, del catálogo `GET /categorias-justificacion`).
    - `StudentClaimFormComponent`: Radicación de reclamos e incapacidades. La categoría sale del catálogo de solo consulta y muestra su descripción (HU005).
    - `StudentCourseEnrollFormComponent`: Matrícula por código.
  - **Modales:**
    - `StudentAutoAsistenciaModalComponent`: Marcación de asistencia; la validación de la red Wi-Fi del campus la hace el backend y el cliente solo muestra el rechazo.
    - `StudentMatriculaCodigoModalComponent`: Auto-matrícula vía código/PIN de aula.
- **Mis Reclamos (HU010/HU011, consulta):**
  - **Ruta:** `/app/estudiante/reclamos` (menú ESTUDIANTE "Mis Reclamos")
  - **Componente:** `StudentClaimsComponent` (`features/student/student-claims`): solicitudes propias con estado, respuesta del docente y soporte; filtro por estado y paginación del servidor; descarga del soporte por `GET /archivos/{fileId}`. Si el reclamo es de una toma muestra "Toma N · HH:mm" y, al aprobarse, "Aprobado: estuvo presente" o "Aprobado: ausencia justificada".
- **Plan de Estudios (HU018):**
  - **Ruta:** `/app/estudiante/mis-materias/plan` (tercera pestaña de "Mis materias")
  - **Componente:** `StudentStudyPlanComponent` (`features/student/student-study-plan`): planes activos de los programas del estudiante, con un acordeón por semestre, los créditos y el carácter de cada asignatura y la marca "Cursando". Solo consulta, con `PlanEstudioEstudianteService` (`GET /estudiante/plan-estudio`).
- **Barra de horas de cada materia (HU019):** `StudentCoursesListComponent` muestra en cada tarjeta las horas asistidas, las dictadas a la fecha y las programadas del grupo (`horasProgramadas` de `GET /estudiante/materias`), junto a los créditos.

---

### 2.4 Módulo de Coordinador (`/app/coordinador/*`)
> Separado en vistas y rutas independientes con soporte de deep-linking (UX-006). Rutas en [`app.routes.ts`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/app.routes.ts) con `data.roles: ['COORDINADOR']`. Sidebar en [`dashboard-layout.component.ts`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/layouts/dashboard-layout/dashboard-layout.component.ts). Servicio de datos: [`CoordinatorManagementService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/coordinator-management.service.ts).

| Ruta | Sidebar | Componente Contenedor | Hijo Presentacional | Spec |
| :--- | :--- | :--- | :--- | :--- |
| `/app/coordinador/docentes` | Gestión de Docentes | [`CoordinatorDocentesComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-docentes/coordinator-docentes.component.ts) (lista en tabla y contadores de activos e inactivos, HU095) | [`CoordinatorDocenteFichaModalComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-docentes/components/coordinator-docente-ficha-modal.component.ts) (ficha con historial, HU094) | ✅ |
| `/app/coordinador/planes-estudio` | Planes de Estudio | [`CoordinatorStudyPlansComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/coordinator-study-plans.component.ts) | [`StudyPlansListComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/components/study-plans-list.component.ts) | ✅ |
| `/app/coordinador/planes-estudio/nuevo` · `/:planId/editar` | — (deep-link) | [`CoordinatorStudyPlanFormPageComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/pages/study-plan-form-page.component.ts) | [`StudyPlanFormComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/components/study-plan-form.component.ts) | ✅ |
| `/app/coordinador/planes-estudio/:planId/malla` | — (deep-link) | [`CoordinatorStudyPlanMeshPageComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/pages/study-plan-mesh-page.component.ts) | [`StudyPlanMeshComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/components/study-plan-mesh.component.ts) (créditos = suma de la malla cargada, 2026-11-06; [spec](../src/app/features/coordinator/coordinator-study-plans/components/study-plan-mesh.component.spec.ts)). HU074 (2026-11-19): icono «Inactivar/Activar asignatura» en las acciones de cada tarjeta, con confirmación (`ConfirmDialogComponent`) y `PATCH /coordinador/asignaturas/{id}/estado` con el estado deseado (`{ estaActiva }`, idempotente; la acción queda deshabilitada hasta que termina la recarga); insignia «Inactiva» | ✅ |
| `/app/coordinador/planes-estudio/:planId/asignaturas/nueva` · `/:asignaturaId/editar` | — (deep-link) | [`CoordinatorSubjectFormPageComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/pages/subject-form-page.component.ts) | [`SubjectFormComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/components/subject-form.component.ts) | ✅ |
| `/app/coordinador/periodos` | Períodos Académicos | [`CoordinatorPeriodsComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-periods/coordinator-periods.component.ts) | [`AcademicPeriodsTabComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-study-plans/components/academic-periods-tab.component.ts) | ✅ |
| `/app/coordinador/estudiantes` | Estudiantes del Programa | [`CoordinatorStudentsComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-students/coordinator-students.component.ts) | — (Directorio paginado del padrón estudiantil de la carrera) | ✅ |
| `/app/coordinador/sin-programa` | — (aviso) | [`SinEntidadAsignadaComponent`](../src/app/shared/components/sin-entidad-asignada/sin-entidad-asignada.component.ts) (`data.rol: COORDINADOR`) | HU178: aviso único para el coordinador sin programa asignado. `coordinadorConProgramaGuard` lleva aquí desde Programa, Asistencia, Solicitudes de sesión, Planes de estudio, Estudiantes y Revisiones de cancelación (desde 2026-11-19) cuando `GET /usuarios/perfil` no trae vínculo COORDINADOR; el panel principal muestra el mismo aviso y su encabezado no ofrece «Gestionar Docentes» ni «Planes de Estudio y Malla». | [spec](../src/app/shared/components/sin-entidad-asignada/sin-entidad-asignada.component.spec.ts) |
| `/app/coordinador/grupos` | Grupos y Horarios | [`CoordinatorGroupsComponent`](../src/app/features/coordinator/coordinator-groups/coordinator-groups.component.ts) | — (F1: crear y editar grupos del programa con su horario semanal; POST/PUT `/grupos` con `franjas`) | ✅ |
| `/app/coordinador/materias` | Materias del Programa | [`CoordinatorSubjectsComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-subjects/coordinator-subjects.component.ts) | — (Catálogo de grupos ofertados, consulta de inscritos y asignaturas curriculares) | ✅ |
| `/app/coordinador/asistencias` | Asistencias del Programa | [`CoordinatorAttendanceComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/coordinator/coordinator-attendance/coordinator-attendance.component.ts) | — (HU064/HU060/HU061: grupos → sesiones → detalle de asistencia, solo lectura) | ✅ |
| `/app/coordinador/consolidado-asistencia` | Consolidado de Asistencia | [`ConsolidadoAsistenciaComponent`](../src/app/features/coordinator/coordinator-consolidado/consolidado-asistencia.component.ts) (HU061: grupos del programa por cohorte, materia y docente) | — | [spec](../src/app/features/coordinator/coordinator-consolidado/consolidado-asistencia.component.spec.ts) |

---

### 2.5 Módulo de Decano (`/app/decano/*`)
> Separado en vistas independientes por dominio funcional (UX-006). Rutas con `data.roles: ['DECANO']`. Servicios: [`CourseService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/course.service.ts), [`SessionService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/session.service.ts), [`AdminManagementService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/admin-management.service.ts), [`CoordinatorManagementService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/coordinator-management.service.ts), [`DeanManagementService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/dean-management.service.ts).

| Ruta | Sidebar | Componente | Responsabilidad | Spec |
| :--- | :--- | :--- | :--- | :--- |
| `/app/decano/facultad` | Mi Facultad | [`DeanFacultyComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-faculty/dean-faculty.component.ts) | Resumen ejecutivo de la facultad, ficha institucional, KPIs y accesos rápidos. | ✅ |
| `/app/decano/grupos` | Grupos de la Facultad | [`DeanGruposComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-grupos/dean-grupos.component.ts) | Listado paginado y buscador reactivo de grupos de la facultad y métricas de aforo. | ✅ |
| `/app/decano/grupos/:grupoId` | — (deep-link) | [`DeanGrupoDetalleComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-grupo-detalle/dean-grupo-detalle.component.ts) | Ficha resumen del grupo seleccionado y cronograma de sesiones registradas. | ✅ |
| `/app/decano/programas` | Programas y Planes | [`DeanProgramasTabComponent`](../src/app/features/dean/dean-mi-facultad/dean-programas-tab.component.ts) con [`DeanProgramasGestionComponent`](../src/app/features/dean/dean-programas/components/dean-programas-gestion.component.ts) | Catálogo de programas académicos y planes de estudio adscritos a la facultad (HU108: planes desde `/decano/estructura`). HU112: tabla unificada [`DeanProgramasCreditosComponent`](../src/app/features/dean/dean-programas/components/dean-programas-creditos.component.ts) desde `/decano/programas-creditos`; las tarjetas toman de ella créditos y asignaturas (una consulta, no una malla por plan). | ✅ |
| `/app/decano/programas/:planId` | — (deep-link) | [`DeanPlanMallaComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-plan-malla/dean-plan-malla.component.ts) | Vista dedicada de solo lectura de la malla curricular y asignaturas por semestre (HU108: `/decano/planes-estudio/{id}/asignaturas`); insignia «Inactiva» si la asignatura está inactiva (HU074, sin acción). | ✅ |
| `/app/decano/periodos` | Períodos Académicos | [`DeanPeriodosComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-periodos/dean-periodos.component.ts) | Consulta del calendario académico y vigencias semestrales. | ✅ |
| `/app/decano/infraestructura` | Áreas de Conocimiento | [`DeanInfraestructuraComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-infraestructura/dean-infraestructura.component.ts) | Consulta de áreas de conocimiento. Sin sedes ni espacios físicos (HU020/HU140 descartadas, 2026-11-06). | ✅ |
| `/app/decano/coordinadores` | Gestión de Coordinadores | [`DeanCoordinadoresComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-coordinadores/dean-coordinadores.component.ts) | Administración y nombramiento de coordinadores de programa. La tarjeta muestra `nombreFacultad`, `totalDocentes` y `totalGrupos` de `/decano/coordinadores` (2026-11-06); sin dato oculta la facultad y muestra "—". | — |
| `/app/decano/estudiantes` | Estudiantes de la Facultad | [`DeanEstudiantesComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-estudiantes/dean-estudiantes.component.ts) | HU104/HU105: directorio, búsqueda por nombre o documento y ficha con matrículas. HU157: la ficha incluye el historial completo ([`HistorialEstudianteComponent`](../src/app/shared/components/historial-estudiante/historial-estudiante.component.ts)) limitado a la facultad. | ✅ |
| `/app/decano/estructura` | Estructura de la Facultad | [`DeanEstructuraComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-estructura/dean-estructura.component.ts) | HU109/HU119: árbol Facultad → Programa → Plan. | ✅ |
| `/app/decano/cronograma` | Cronograma de Sesiones | [`DeanCronogramaComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/dean/dean-cronograma/dean-cronograma.component.ts) | HU145: sesiones de la facultad por rango de fechas. Desde 2026-11-06 usa `resolveSessionInstant` (APP-04): la sesión CONFIRMADA se muestra en la zona efectiva desde su instante UTC. | ✅ |
| `/app/decano/docentes` | Docentes de la Facultad | [`DeanDocentesComponent`](../src/app/features/dean/dean-docentes/dean-docentes.component.ts) | HU128: docentes con vínculo activo, filtrables por programa, nombre o documento y estado. | ✅ |
| `/app/decano/asignaturas` | Búsqueda de Asignaturas | [`DeanAsignaturasComponent`](../src/app/features/dean/dean-asignaturas/dean-asignaturas.component.ts) | HU143: asignaturas de la facultad por código o nombre, con programa, plan, semestre y créditos. | ✅ |
| `/app/decano/consolidado-asistencia` | Consolidado de Asistencia | [`ConsolidadoAsistenciaComponent`](../src/app/features/coordinator/coordinator-consolidado/consolidado-asistencia.component.ts) con `data.comoDecano` | HU061: grupos de la facultad por cohorte, materia y docente | [spec](../src/app/features/coordinator/coordinator-consolidado/consolidado-asistencia.component.spec.ts) |
| `/app/decano/sin-facultad` | — (aviso) | [`SinEntidadAsignadaComponent`](../src/app/shared/components/sin-entidad-asignada/sin-entidad-asignada.component.ts) (`data.rol: DECANO`) | HU178: aviso único para el decano sin facultad asignada. `decanoConFacultadGuard` lleva aquí desde Mi facultad, Seguimiento, Directorio, los detalles de grupo y de plan y Revisiones de cancelación (desde 2026-11-19) cuando `GET /usuarios/perfil` no trae vínculo DECANO; el panel principal muestra el mismo aviso y su encabezado no ofrece «Gestionar Coordinadores». Períodos no lleva la guarda: es el calendario institucional. | [spec](../src/app/shared/components/sin-entidad-asignada/sin-entidad-asignada.component.spec.ts) |

---

### 2.6 Módulo de Administrador Institucional (`/app/admin/*`)
> Separado en vistas independientes en el commit `a3bbebc` (HU116). Rutas con `data.roles: ['ADMINISTRADOR', 'ADMIN']`. Servicio: [`AdminManagementService`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/core/services/admin-management.service.ts).

| Ruta | Sidebar | Componente | Spec |
| :--- | :--- | :--- | :--- |
| `/app/admin/facultades` | Gestión de Facultades | [`AdminFacultadesComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/admin/admin-facultades/admin-facultades.component.ts) | ✅ |
| `/app/admin/decanos` | Gestión de Decanos | [`AdminDecanosComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/admin/admin-decanos/admin-decanos.component.ts) (HU159: "Corregir datos" del decano con `CorreccionIdentidadModalComponent`) | — |
| `/app/admin/docentes` | Docentes de la Institución | [`DeanDocentesComponent`](../src/app/features/dean/dean-docentes/dean-docentes.component.ts) con `data.comoAdministrador` (HU136: docentes con vínculo activo de toda la institución; filtros de facultad, programa, estado y búsqueda; solo consulta) | [spec](../src/app/features/dean/dean-docentes/dean-docentes.component.spec.ts) |
| `/app/admin/areas` | Áreas de Conocimiento | [`AdminAreasComponent`](../src/app/features/admin/admin-areas/admin-areas.component.ts) (HU150: solo consulta sobre `CatalogoSoloConsultaComponent`; HU151/HU152 descartadas, regla de John 2026-11-04) | [spec](../src/app/features/admin/admin-areas/admin-areas.component.spec.ts) |
| `/app/admin/periodos` | Períodos Académicos | [`AdminPeriodosComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/admin/admin-periodos/admin-periodos.component.ts) | ✅ |
| `/app/admin/estudiantes` | Estudiantes | [`AdminEstudiantesComponent`](../src/app/features/admin/admin-estudiantes/admin-estudiantes.component.ts) (HU157: buscador de la institución y ficha unificada con historial) | ✅ |
| `/app/admin/asignaturas` | Búsqueda de Asignaturas | [`DeanAsignaturasComponent`](../src/app/features/dean/dean-asignaturas/dean-asignaturas.component.ts) con `data.comoAdministrador` (HU143: toda la institución, filtro por facultad) | ✅ |
| `/app/admin/sistema` | Sistema & Auditoría | [`AdminSystemComponent`](file:///c:/Proyectos/GestioAsistencia/GestioAsistenciaFrontend/src/app/features/admin/admin-system/admin-system.component.ts) | — |
| ↳ pestaña "Trazabilidad y Auditoría" | — | [`AdminAuditoriaComponent`](../src/app/features/admin/admin-system/admin-auditoria.component.ts) (HU172: rastro real paginado; 7 días por defecto, máximo 90, solo asistencia por defecto) | [spec](../src/app/features/admin/admin-system/admin-auditoria.component.spec.ts) |
| `/app/admin/catalogos` | Tipos de Programa | [`AdminCatalogsComponent`](../src/app/features/admin/admin-catalogs/admin-catalogs.component.ts) (HU154: solo consulta sobre [`CatalogoSoloConsultaComponent`](../src/app/shared/components/catalogo-solo-consulta/catalogo-solo-consulta.component.ts); regla de John 2026-11-04, catálogos base sin CRUD; desde 2026-11-06 muestra "Cargando…" hasta la primera respuesta) | [spec](../src/app/features/admin/admin-catalogs/admin-catalogs.component.spec.ts) |
| `/app/admin/configuracion/catalogos` (`/app/admin/estados` redirige aquí con `?catalogo=estados-reclamo`) | Catálogos del sistema | [`AdminCatalogosSistemaComponent`](../src/app/features/admin/admin-catalogs/admin-catalogos-sistema.component.ts) (HU154/HU155/HU167: una tarjeta, un selector y una tabla con los catálogos predefinidos de solo consulta; `?catalogo=` en la URL) | [spec](../src/app/features/admin/admin-catalogs/admin-catalogos-sistema.component.spec.ts) |


---

### 2.7 Patrón de Separación de Vistas (referencia para nuevas pantallas)
Aplicado en Admin (`a3bbebc`), Decano y Coordinador (`UX-006`). Usarlo cuando una pantalla acumule pestañas de dominios distintos o sub-vistas controladas por signals sin URL.

1. **Una ruta por dominio funcional** en `app.routes.ts` (`loadComponent`, `roleGuard`, `data.roles`) y **una entrada de sidebar** por ruta de primer nivel.
2. **Maestro-detalle con URL:** listas en `/<rol>/<recurso>`, detalle/formularios en `/<rol>/<recurso>/:id[/accion]` (deep-link y botón “atrás” funcionales). Nada de `subVista.set(...)` para navegar entre pantallas completas.
3. **Carpeta por vista:** `features/<rol>/<rol>-<recurso>/<rol>-<recurso>.component.ts` + `.spec.ts`.
4. **Ruta antigua:** conservar como vista resumen o con `redirectTo` hacia la nueva vista principal.
5. **Hijos presentacionales** (`components/`) con `input()`/`output()` sin dependencias de servicios; el contenedor por ruta orquesta servicios y `Router`.

---

## 3. Catálogo de Componentes Reutilizables (`src/app/shared/components`)

| Componente | Selector | Propósito |
| :--- | :--- | :--- |
| `ButtonComponent` | `app-button` | Botones Aurora Design System con variantes (primary, secondary, danger, ghost) y estado `loading`. |
| `BadgeComponent` | `app-badge` | Etiquetas de estado (presente, ausente, justificada, borrador, finalizada). |
| `CardComponent` | `app-card` | Contenedores redondeados con sombra y borde cálido (`warm-200`). |
| `ModalComponent` | `app-modal` | Ventanas modales accesibles con backdrop difuminado y foco gestionado. |
| `FormSelectComponent` | `app-form-select` | Selects reactivos estilizados compatibles con formularios y Signals. |
| `FormFieldComponent` | `app-form-field` | Wrappers de inputs con etiquetas y mensajes de error automáticos. |
| `CorreccionDocumentoComponent` | `app-correccion-documento` | HU159: tipo y número de documento y motivo de la corrección. Solo lectura si `IDENTIDAD.PERMITIR_CORREGIR_DOCUMENTO` está apagado; exige motivo si cambia el documento (o siempre, con `motivoSiempre`). Lo usan los modales de HU121 y HU092. |
| `CorreccionIdentidadModalComponent` | `app-correccion-identidad-modal` | HU159: corrección de nombres, apellidos y documento con motivo obligatorio (estudiante desde la ficha del coordinador, decano desde Decanos del administrador). |
| `AvatarComponent` | `app-avatar` | Avatar de usuario con iniciales o fotografía y anillos de color por rol. |
| `PaginationComponent` | `app-pagination` | Controles de paginación para consultas con `ApiPageResponse<T>`. |
| `TablaDatosComponent` | `app-tabla-datos` | Tabla de listados: cabecera fija, ancho mínimo con desplazamiento horizontal, esqueleto que conserva la altura, mensaje de vacío y paginación 15/30/50 (`paginarEnCliente` para listas en memoria). |
| `ToastComponent` | `app-toast` | Notificaciones flotantes reactivas. |
| `EmptyStateComponent` | `app-empty-state` | Ilustración y mensaje cuando una lista o consulta no arroja datos. |

---

## 4. Guía Rápida para Diagnóstico de Problemas en Frontend

1. **Problema de Espaciado / Layout pegado:**
   - *Causa habitual:* El selector de Angular (`app-*`) es elemento inline por defecto.
   - *Solución:* Incluir `host: { class: 'block w-full' }` en el `@Component`, o usar `flex flex-col gap-6` en el padre en lugar de `space-y-*`.
2. **El estado no se actualiza o no responde:**
   - *Verificar:* Todos los componentes usan `ChangeDetectionStrategy.OnPush` y Angular Signals (`signal()`, `computed()`). Prohibido mutar arreglos directamente (`lista.push()`); siempre usar `lista.update(prev => [...prev, nuevo])`.
3. **Pérdida de Reactividad en Tiempo Real:**
   - *Verificar:* `AttendanceRealtimeSyncService` conectado al SSE `/api/v1/realtime/stream`. Las reconexiones deben reflejarse en los signals del componente.
