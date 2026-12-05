# DEUDA-001 P4a: pruebas en rojo (fase 03)

Rama `fix/deuda-001-p4a-frontend-limpieza`. Solo specs; no se tocó código de producción.
Comando base (Node portátil de la CI en el PATH):

```powershell
npx ng test --watch=false --browsers=ChromeHeadlessCI --include=<spec> [--include=<spec> ...]
```

Corrida conjunta de los 13 archivos de abajo: 129 pruebas, 31 en rojo (30 + la fila de `dean-coordinadores`), el resto verde de entrada
(son guardas que deben seguir verdes: conservar lo que sí entrega el servidor).

## TD-114 (ROJO)
- `src/app/core/services/deuda-001-p4a-servicios-limpieza.spec.ts` (nuevo, 3 pruebas rojas).
- Falla: `'getDeanCourses' in CourseService.prototype` es true; `'getEstudiantesDirectorio' in CoordinatorManagementService.prototype` es true;
  `getStudentsByGroup` está en `['GroupService','StudentService']` y se espera `['StudentService']`.
- **Decisión:** el dueño de `getStudentsByGroup` es `StudentService` (ya concentra el padrón del grupo: `getPadronGrupoPagina`).
  `GroupService.getStudentsByGroup` se retira y `attendance-control.component.ts` (líneas ~705 y ~1442) pasa a `studentService`.
- Para el implementador (no se editaron, desaparecen con los métodos): bloques de `course.service.spec.ts` (`getDeanCourses`, líneas ~378, 540, 570, 580),
  `coordinator-management.service.spec.ts` (`getEstudiantesDirectorio`, ~513, 788), `group.service.spec.ts:25` y los mocks de
  `groupService.getStudentsByGroup` en los specs de `attendance-control` y `golden-path-real-mode.spec.ts` (pasan a `StudentService`).

## TD-113 (ROJO)
- `src/app/features/dashboard/overview/components/overview-rotulo-periodo.spec.ts` (nuevo): 5 rojas.
- `src/app/features/teacher/teacher-grupos/components/teacher-grupo-sin-coincidencias.spec.ts` (nuevo): 3 rojas; las 2 que verifican el texto
  literal son verdes de entrada.
- Método: el spec busca en `MENSAJES_UI` la entrada cuyo texto es «Periodo académico vigente» / «Ningún estudiante del grupo coincide con la búsqueda.»
  (el implementador elige el código), registra un texto distinto con `registrarTextoCatalogo` y exige que el componente lo pinte. Así falla mientras
  la plantilla tenga el literal. Extracto: `código del rótulo en MENSAJES_UI: Expected undefined not to be undefined`.
- Se exige además que «Semestre 2026-II» no aparezca en estudiante ni docente. Los specs existentes que ya verifican el texto siguen válidos.

## TD-119 (ROJO)
- `core/services/deuda-001-p4a-tipo-identificacion.spec.ts` (nuevo): `getCoordinadores` sin tipo del servidor -> `Expected 'CC' not to be 'CC'`.
- `features/dean/dean-coordinadores/dean-coordinadores.sin-tipo.spec.ts` (nuevo, 4 rojas): fila `Expected 'CC 1017001' to be '1017001'`; formulario
  `Expected 'tipo-1' to be ''` (al cargar el catálogo y al abrir el alta); guardar sin tipo debe avisar `UI_ADMIN_DECANOS_004` y no hacer POST.
- `features/admin/admin-decanos/admin-decanos.sin-tipo.spec.ts` (nuevo, 3 rojas): mismo patrón con `guardarDecano`.
- `features/admin/admin-facultades/admin-facultades.sin-tipo.spec.ts` (nuevo, 2 rojas): opción y vista previa del decano sin tipo no muestran «CC»; el decano con `CE` conserva «CE 87654321».
- `features/coordinator/coordinator-docentes/components/coordinator-docente-form-modal.sin-tipo.spec.ts` (nuevo, 2 rojas): el `select` arranca con valor `''`; sin elegir tipo no emite el alta.
- `shared/components/datos-persona/datos-persona.sin-tipo.spec.ts` (nuevo, 1 roja): el `select` con `tipoIdentificacionId: ''` debe tener valor `''`
  (hace falta una opción de «elegir», hoy el navegador muestra el primer tipo aunque el modelo esté vacío).
- `shared/components/user-picker-modal/datos-persona-seleccionada.spec.ts` (editado, 2 rojas): sin tipo en la persona -> `tipoIdentificacionId ''` y
  `tipoIdentificacion ''`; con tipo fuera del catálogo no preselecciona. Se reemplazó la prueba que fijaba el comportamiento viejo
  («conserva el primer tipo del catálogo») por cambio formal de decisión (plan 2.2/TD-119), no para evadir un fallo.
- `coordinator-docente-form-modal.component.spec.ts` (editado, verde): `llenarNuevo()` ahora elige el tipo y la prueba T-FE-03 de "primer tipo por defecto"
  pasó a "no preselecciona ninguno"; mismo motivo.
- Otros sitios con la misma preselección, sin spec propio (no estaban en el encargo; los cubre el mismo criterio): `dean-programa-form-modal.component.ts:170`,
  `admin-estudiantes/admision-estudiante-modal.component.ts:314`, `cargarTipos` de `admin-decanos`/`dean-coordinadores`.
- **Totales en el cliente (puntos 1 y 2 de TD-119): se queda en el cliente (decisión), sin spec.** `admin-facultades` (`totalActivas`, `totalInactivas`,
  `totalConDecano`) y el contador de `admin-decanos` se calculan sobre listados completos (`/admin/facultades`, `/admin/decanos`) que no entregan total
  del servidor hoy; `dean-programas` no tiene total del servidor verificado. Si P2/P3 agrega un total al servidor, se especifica entonces.
  Ventana de toma y marcado masivo también se quedan (el backend revalida).

## TD-CULM001-A-02 (ROJO)
- `features/attendance/attendance-control/attendance-control.component.spec.ts` (editado): el 409 `ERR_MATRICULA_DUPLICADA` debe mostrar el `message` del backend
  («Usted ya se encuentra registrado o matriculado en este grupo.») y `MENSAJE_MATRICULA_DUPLICADA_DOCENTE` no debe existir como export.
- Fallo: `Expected 'El estudiante ya tiene una matrícula activa en este grupo.' to be 'Usted ya se encuentra registrado o matriculado en este grupo.'`.
- El spec ya no importa la constante (usa `import * as` para comprobar su ausencia).

## TD-076 (ROJO)
- `features/coordinator/coordinator-consolidado/consolidado-asistencia.component.spec.ts` (editado, 3 rojas nuevas en `TD-076`).
- Hoy el consolidado **no tiene columna** de horas dictadas: la base va dentro de «% Inasistencia» («3,46 % · 2 h 15 min de 65 h»). **Decisión de este spec:**
  se agrega `th[data-testid="col-horas-dictadas"]` con el texto de catálogo «Horas dictadas por grupo» y `td[data-testid="horas-dictadas"]` por fila con
  `formatearHorasMinutos(horasDictadas)` («65 h»). La cifra de inasistencia no cambia. Si se prefiere solo rotular sin columna, ajustar el spec antes de implementar.
- Extracto: `texto del rótulo en MENSAJES_UI: Expected undefined not to be undefined`.

## Conflictos con specs existentes que debe resolver el implementador
- Los specs de métodos eliminados de TD-114 (arriba).
- El simulador `core/interceptors/mock-backend.interceptor.ts` y `core/mocks/*` conservan `'CC'` en datos de ejemplo (no se tocó, queda fuera de esta fase).
