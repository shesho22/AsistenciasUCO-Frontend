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
