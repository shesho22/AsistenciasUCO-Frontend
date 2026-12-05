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
