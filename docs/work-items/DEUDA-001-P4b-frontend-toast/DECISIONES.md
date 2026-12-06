# DEUDA-001 P4b: decisiones tras la revisión independiente

## 2026-12-05, decisión del orquestador: cambios autorizados a specs congelados
Sin quitar ningún caso ni relajar aserciones. Los hashes de `TESTS_FROZEN.sha256` se recalculan con estos cambios.

| Archivo congelado | Cambio | Razón |
| :--- | :--- | :--- |
| `avisos-tiempo-real.testing.ts` | El stub de `RealtimeService` expone `userEvents()` (canal del usuario, el `eventos$` de siempre), `events()`/`allEvents()` del grupo con un `grupo$` aparte; añade `ponerRoles()` | Hallazgo 3: la premisa de RED.md "el estudiante no abre canal de grupo" es falsa (`student-courses.component.ts` y `student-course-detail.component.ts` lo abren). Por `allEvents()` llegaría `SESION_CANCELADA` sin destinatarios (p. ej. el rechazo de una solicitud que nunca conoció). El servicio escucha solo el canal del usuario |
| `avisos-tiempo-real.service.spec.ts` | Caso nuevo: un evento solo por el canal del grupo no produce aviso. Las dos pruebas de cancelación de temporizadores pasan a verificar `clearTimeout` con el id devuelto por `setTimeout` | Hallazgo 4: en Angular 22 `fakeAsync` vacía los temporizadores pendientes, así que las pruebas anteriores no fallaban sin `clearTimeout` |
| `dashboard-layout.avisos-tiempo-real.spec.ts` | El doble de `RealtimeService` alimenta `userEvents` en vez de `allEvents` | Mismo hallazgo 3 |

Demostración del hallazgo 4: quitando temporalmente `clearTimeout` de `cerrar()` y `detener()` fallan 7 pruebas (las 2 reforzadas, el descarte por tope, y 4 de pausa/reanudación); se restauró sin commitear.

## Specs no congelados tocados (obsoletos por el cambio, sin relajar aserciones)
| Spec | Cambio | Motivo |
| :--- | :--- | :--- |
| `student-course-detail.realtime.spec.ts` (C-F-49) | Antes exigía `toast.warning` ante `ALERTA_INASISTENCIA`; ahora exige que no se emita y que se recargue (`retry.emit`) | Corrección 2: el aviso global sustituye al toast con literal y `payload.mensaje` (doble aviso) |
| `dashboard-layout.component.spec.ts`, `dashboard-layout.faltas-reclamables.spec.ts` | Sus dobles de `RealtimeService` añaden `userEvents` (flujo vacío) | El layout monta el aviso, que ahora se suscribe a `userEvents()`; el doble no lo tenía y el montaje lanzaba `TypeError` |

## Correcciones y especificaciones nuevas
1. `student-alerts.component` recarga las alertas ante `ALERTA_INASISTENCIA` (`student-alerts.alerta-realtime.spec.ts`); el aviso global sigue suprimido en esa ruta.
2. Se retira el `toast.warning` del detalle de materia (y su inyección de `ToastService`); la recarga se conserva.
3. Capa y posición: pila abajo a la derecha, `z-[65]` (por encima del toast `z-[60]`, de los modales `z-50` y `z-[60]`, por debajo del selector `z-[70]`); `pointer-events-none` en la pila para no tapar la pantalla.
4. Accesibilidad: pausa del cierre con puntero o foco (`pausar`/`reanudar` con cuenta por aviso); región viva `aria-atomic="false"` solo con texto, controles fuera de ella; anillo `focus-visible:ring-primary-300` en enlace y botón; al cerrar con el foco dentro pasa al botón del aviso vecino o a `#contenido-principal`.
5. Tope de 3 avisos (`MAX_AVISOS_VISIBLES`), descartando el más antiguo y cancelando su temporizador.
6. Rol: `hasAnyRole(usuario, ['ESTUDIANTE'])` (roles efectivos).
7. `RealtimeService.userEvents()` nuevo (`realtime.service.user-events.spec.ts`).
Especificaciones nuevas: `avisos-tiempo-real.auditoria.spec.ts`.
