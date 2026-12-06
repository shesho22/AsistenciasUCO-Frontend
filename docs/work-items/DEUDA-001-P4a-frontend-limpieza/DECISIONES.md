# DEUDA-001 P4a — Decisiones del orquestador sobre las pruebas

## 2026-12-05 — Ajustes tras la fase 04 (antes de cualquier corrida en verde)

El implementador se detuvo, como exige el plan, al encontrar specs que no podía tocar. Ninguno de estos cambios relaja una
aserción del comportamiento exigido; todos derivan de la decisión de TD-114 (eliminar métodos sin uso) o de un falso positivo del
lint. Quedan congelados en `TESTS_FROZEN.sha256` (regenerado).

| Spec | Cambio | Motivo |
| :--- | :--- | :--- |
| `coordinator-students.component.spec.ts` | Se quita `getEstudiantesDirectorio` del spy y su `returnValue` | El método se elimina (TD-114); el componente ya usaba `getEstudiantesDirectorioPagina`, cuyas aserciones siguen intactas |
| `overview.component.spec.ts` | Se quita `getEstudiantesDirectorio` del spy, su `returnValue` y dos `expect(...).not.toHaveBeenCalled()` | El método deja de existir: "no se llama" pasa a ser estructural y lo garantiza `deuda-001-p4a-servicios-limpieza.spec.ts`. Las aserciones de que el total sale del servidor (`5007`) siguen |
| `teacher-grupos.component.spec.ts` | Se quita `getStudentsByGroup` del spy de `GroupService` | `GroupService` deja de tenerlo (TD-114); las aserciones sobre `studentService.getStudentsByGroup` siguen |
| `admin-facultades.sin-tipo.spec.ts` (congelado) | Selector `'#fac-decano-directorio option'` → `'[id="fac-decano-directorio"] option'` | `lint:tokens` toma `#fac` por un color hexadecimal literal. El selector es equivalente; la aserción no cambia |

Omisión de la fase 03: el tester no buscó llamadores de los métodos eliminados fuera de los specs que migró. Para P1 y los
paquetes siguientes, el brief del tester exige buscar todos los usos en `src/**/*.spec.ts` de lo que el plan elimina.

## 2026-12-05 — Segunda ronda: specs que contaban con la preselección del tipo (TD-119)

`npm run test:ci` dio 18 fallos en dos specs no congelados que llenaban el alta sin elegir tipo de documento y dependían de la
preselección que TD-119 elimina. El comportamiento nuevo (alta sin tipo no se envía) lo exigen los specs congelados
`admision-estudiante-modal.sin-tipo.spec.ts` y `dean-coordinadores.sin-tipo.spec.ts`.

| Spec | Cambio | Motivo |
| :--- | :--- | :--- |
| `admision-estudiante-modal.component.spec.ts` | El `beforeEach` elige `t-cc` como lo haría el usuario; se quita `expect(tipoIdentificacionId()).toBe('t-cc')` de la prueba de inicialización | El estado inicial vacío lo prueba el spec congelado `.sin-tipo`; las demás aserciones (validaciones, mensajes, POST) no cambian |
| `dean-coordinadores.component.spec.ts` | Tras `abrirFormularioRegistro()` la prueba elige `tipo-1` (10 sitios) | Igual; la aserción de que el tipo elegido viaja en el POST sigue |

Resultado de los dos specs tras el ajuste: 68/68 en verde. Ninguna aserción sobre validaciones, mensajes ni peticiones se relajó.

## 2026-12-05 — Hallazgos de auditoría I-1, I-2 e I-3

- **I-1**: `alCambiarDato` de `admin-decanos` y `dean-coordinadores` ignoraba la opción vacía; ahora limpia `tipoIdentificacionId` y `tipoIdentificacion` con el valor vacío. Un id fuera del catálogo se sigue ignorando: lo exigen `admin-decanos.component.spec.ts` y el congelado `dean-coordinadores.component.spec.ts` ("resuelve el tipo... e ignora uno inexistente"); cambiarlo obligaría a tocar una spec congelada, por lo que se dejó fuera de alcance y se reporta. Specs nuevos `*.tipo-vacio.spec.ts`.
- **I-2**: `matricula-qr` preseleccionaba `tiposIdentificacion[0]` (contra TD-119). Ahora `tipoId` inicia en `''` y `formularioCompleto()` bloquea el envío hasta elegir. La plantilla ya usa `app-datos-persona`, que trae la opción vacía. Spec nuevo `matricula-qr.tipo-vacio.spec.ts`.
- **Spec ajustada (no estaba congelada)**: `matricula-qr.component.spec.ts`. `llenarFormulario()` elige `cc-id` explícitamente y T-FE-03 verifica `tipoId() === ''` antes de elegir y `'cc-id'` después; sigue comprobando el payload (`idTipoIdentificacion = 'cc-id'`). Razón: la aserción previa esperaba la preselección que TD-119 prohíbe. Ninguna otra aserción se relajó; las demás pruebas dependían de la preselección solo por `llenarFormulario()`.
- **I-3**: código muerto retirado (`getGroupsAsCourses` e import `obtenerTodasLasPaginas` en `course.service.ts`; imports `delay`, `of`, `EstudianteGrupoApiDto`, `MOCK_ESTUDIANTES_DIRECTORIO` en `group.service.ts`; `estudiantesSignal`/`estudiantes` en `coordinator-management.service.ts`). Se comprobó con grep en `src/app` (incluidos specs) que nadie los usaba.
- **M-2**: `dean-coordinadores.component.spec.ts` está congelado; no se tocó.
