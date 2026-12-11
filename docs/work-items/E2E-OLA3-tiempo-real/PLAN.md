# E2E ola 3 (frontend): tiempo real que no llegaba a la pantalla abierta

**Fecha:** 2026-12-09. **Origen:** pruebas E2E en navegador real del 2026-12-07/08 (John), ola 3 «Tiempo real», mensaje para
Sergio, fallas F-01, F-02, F-05 y F-06 (informes en `informes/pruebas-e2e-2026-12-07/` de la carpeta del proyecto).
**Depende de:** nada nuevo en BD ni backend. Los eventos ya se publican con la audiencia correcta
(`RealtimeAudienciaPolicy`); el problema era que el frontend no los escuchaba o no se ponía al día.
**Regla vigente que se respeta:** sin polling (AGENTS 2.4): todo se dispara por un evento SSE o por un cambio de estado de la
conexión; los únicos plazos son una ventana de agrupación tras un evento y un plazo único al entrar en reconexión.

## Cambio

| Falla | Severidad | Causa | Corrección |
| --- | --- | --- | --- |
| F-01: el estudiante no ve la marca del docente sin recargar | alta | `student-course-detail` solo recargaba con `ASISTENCIAS_SESION_ACTUALIZADAS` y `REVISION_*`; la marca de una toma llega como `ASISTENCIAS_TOMA_ACTUALIZADAS` (audiencia: grupo completo) | el detalle también recarga con `ASISTENCIAS_TOMA_ACTUALIZADAS` |
| F-02: el registro con PIN (o QR) no actualiza la lista del docente | alta | ese registro solo publica `ASISTENCIA_QR_REGISTRADA`, que escuchaba la proyección (contador) pero no `watchTomas` | `AttendanceRealtimeSyncService.watchTomas` incluye `ASISTENCIA_QR_REGISTRADA` del grupo visible, agrupando la ráfaga en una recarga cada 250 ms; la toma recargada hace que `toma-asistencias` vuelva a pedir su página |
| F-05: «Mis reclamos» y la bandeja del docente no se ponen al día tras perder la red | media | `recargarPorEventos` solo reaccionaba a eventos; lo ocurrido durante el corte no se reenvía | `recargarPorEventos` también recarga cuando el canal del grupo o el del usuario vuelve a `CONNECTED` desde `RECONNECTING`/`ERROR` (aplica a todas las pantallas que lo usan: reclamos, solicitudes de sesión, «Mi horario», retiro de matrícula) |
| F-06: con el backend caído no aparece «Se perdió la conexión…» | baja | con el backend caído el transporte reintenta sin fin y queda en `RECONNECTING`; el aviso solo salía con `ERROR`/`UNAUTHORIZED` | `connectionAlerts` avisa también si la reconexión no se logra en 30 s (`ATTENDANCE_REALTIME_LOST_ALERT_MS`); vuelve a avisar en una segunda caída tras recuperarse |

## Fuera de este paquete

- **F-04 («Mi horario» del estudiante no se actualiza al aprobar una extraordinaria):** el frontend ya escucha
  `SESION_MANUAL_CREADA` en «Mi horario», pero en esa pantalla solo está abierto el canal del usuario y ese evento no tiene la
  audiencia `DESTINATARIO` (en `RealtimeAudienciaPolicy` va a `ESTUDIANTES_AMBITO_Y_TITULAR`, solo por el canal del grupo).
  Se corrige en el backend como `SESION_CANCELADA` (H-39): audiencia `GRUPO_COMPLETO_Y_DESTINATARIO` y destinatarios = estudiantes
  activos del grupo al publicar. Queda para el backend (José Alejandro).
- **F-03 (token vencido que redirige a Keycloak):** toca la renovación de sesión de Seguridad; se trata aparte.
- **«Para revisar»** de la ola 3 (decano sin `SESION_CANCELADA`/`SESION_MANUAL_CREADA`, dos pestañas que renuevan a la vez, panel del
  coordinador que se cierra solo): no incluidos.

## Pruebas

- `student-course-detail.component.spec.ts`: recarga con `ASISTENCIAS_TOMA_ACTUALIZADAS`; ignora eventos que no son del detalle.
- `attendance-realtime-sync.service.spec.ts`: `ASISTENCIA_QR_REGISTRADA` del grupo recarga una vez por ráfaga y descarta otro
  grupo; aviso a los 30 s de reconexión fallida, sin aviso si vuelve antes y de nuevo en una segunda caída.
- `recargar-por-eventos.spec.ts`: recarga al reconectar el canal del usuario o del grupo (no en la conexión inicial) y agrupa la
  reconexión con un evento simultáneo.
- Se conservan sin cambios las pruebas existentes de estos archivos.

## Prueba en el laboratorio (2026-12-09, `stack up basico`, seguridad `baseline`)

Sesión extraordinaria creada para la prueba («Prueba E2E tiempo real», Desarrollo Web G1, 00:51–02:45): la pidió la docente
desde «+ Nueva Sesión» y la aprobó el coordinador en su bandeja. El estudiante y la docente se turnaron en el navegador; la otra
parte actuó por la API con su propio token (`Get-SpaToken.ps1`).

| Falla | Qué se hizo | Resultado |
| --- | --- | --- |
| F-01 | estudiante con el detalle de la materia abierto; la docente marca presente y luego falta | la fila pasa a «Presente» y luego a «Ausente · Reclamar esta toma» en ~2 s, sin recargar |
| F-02 | docente con la toma 2 (QR) abierta; el estudiante se registra con el PIN | la lista pasa de «0 de 4 marcados» a «1 de 4», «Presentes: 1», en ~2 s |
| F-05 | docente en «Tomar asistencia»; se detiene el backend y se vuelve a encender | al reconectar se vuelven a pedir los reclamos del grupo (`/docente/reclamos?pagina=1&tamano=15`) |
| F-06 | docente en «Tomar asistencia»; se detiene el backend | el aviso «Se perdió la conexión…» aparece a los ~30 s |

La primera prueba de F-06 mostró que cada reintento del transporte reiniciaba el plazo; se corrigió (estados repetidos ignorados)
con su prueba unitaria antes de repetirla.
