---
status: active
type: normative
scope: backend
owner: backend-team
last-reviewed: 2026-12-05
---

# Contrato backend del Golden Path (LB-001B.4)

Insumo para la verificación frontend y para LB-001C. **No es OpenAPI** ni congela la representación HTTP final de campos temporales. Extraído de controllers, DTOs, `SecurityConfig` y tests del checkout (rama `sergio`); no describe endpoints fuera del Golden Path. Evidencia: [VALIDATION](../work-items/LB-001B.4-final-backend-contract-closure/VALIDATION.md), [AUDIT](../work-items/LB-001B.4-final-backend-contract-closure/AUDIT.md). Contrato DB consumido: `docs/contracts/external/db/DB_BASELINE_CONTRACT.md` (SHA-256 `45e48c5a0ab321d0c8cbffb55ee224e3b6fd29febc39a62ca723b2b209945aec`).

## A. Endpoints y B. Roles (RBAC de `SecurityConfig`, prefijo `ROLE_`)

| # | Endpoint | Roles HTTP | Ownership adicional |
|---|---|---|---|
| 1 | `GET /api/v1/docente/horarios` | DOCENTE | horario del docente autenticado (Usuario→Docente) |
| 2 | `GET /api/v1/sesiones/grupo/{grupoId}` | DOCENTE | titularidad sobre el grupo (`InstitutionalScopePort`) |
| 3 | `GET /api/v1/grupos/{grupoId}/estudiantes` | DOCENTE, COORDINADOR, ADMINISTRADOR | docente: titularidad del grupo |
| 4 | `GET /api/v1/grupos/{grupoId}/asistencias?sesionId=` | DOCENTE, COORDINADOR, ADMINISTRADOR | docente: titularidad del grupo; `sesionId` opcional |
| 5 | `POST /api/v1/asistencias/lote` | DOCENTE | titularidad de la sesión (SP: `SEC_002`) |
| 6 | `GET /api/v1/realtime/stream?grupoId=` | autenticado (capa HTTP) | el gateway resuelve el ámbito por rol (SP `usp_consultar_audiencias_realtime_grupo`: docente titular, estudiante con matrícula activa, coordinador o decano con ámbito, administrador de la institución) al suscribirse y filtra por tipo con `RealtimeAudienciaPolicy`; sin ámbito 403 |
| 7 | `POST /api/v1/sesiones` | DOCENTE | scope docente resuelto desde JWT (publicado hoy) |
| 8 | `PUT /api/v1/sesiones/{sesionId}` (legacy, `deprecated`; coexiste con #9 hasta migrar consumidores, LB-001C.2A) | DOCENTE | scope docente resuelto desde JWT (publicado hoy) |
| 9 | `PATCH /api/v1/sesiones/{sesionId}` (mismo caso de uso, request y respuesta que #8; `operationId=actualizarSesion`) | DOCENTE | scope docente resuelto desde JWT |

Sin Bearer: 401. Rol no permitido o titularidad ajena: 403. Endpoints legacy (`POST /asistencias/consultas/grupo`, `POST /sesiones/cierres`, etc.) están fuera de este contrato.

## C. Request / response

Envelopes de éxito (`infrastructure/.../controller/response`): `ApiListResponse<T> {exitoso, datos[], total}`, `ApiDataResponse<T> {exitoso, datos}`, `ApiMessageResponse {exitoso, mensaje}`.

| # | Status | Cuerpo |
|---|---|---|
| 1 | 200 | `ApiListResponse<HorarioDocenteDTO>`: `id, idDocente, idGrupo, codigoMateria, nombreMateria, seccion, dia, horaInicio (LocalTime), horaFin (LocalTime), totalEstudiantes`. Sin `aula`. |
| 2 | 200 | `ApiListResponse<SesionConsultadaDTO>`: `sesion, grupo, nombre, numero, codigo, numeroSemana, codigoGrupo, nombreGrupo, fechaHoraInicio, fechaHoraFin` (LocalDateTime sin zona; ver I). Sin estado de sesión, `descripcion`, `aula`, `tipo`. |
| 3 | 200 | `ApiListResponse<EstudianteGrupoDTO>`: `id, idEstudiante, documento, nombreCompleto, correo, codigoEstado, nombreEstado`. Devuelve todos los estudiantes del grupo para DOCENTE titular y ADMINISTRADOR de la institución; para COORDINADOR, solo los que tienen `EstudiantePrograma` en sus programas (grupo fuera de ámbito: 403). Sin filtrar por `codigoEstado` (filtrado activo = decisión del consumidor, DR-007). |
| 4 | 200 | `ApiListResponse<AsistenciaConsultadaDTO>`: `asistencia, estudiante, grupo, sesion, presente, estado, observacion`. Lista completa AS-IS (todos para DOCENTE titular y ADMINISTRADOR de la institución; para COORDINADOR, solo estudiantes con `EstudiantePrograma` en sus programas; grupo fuera de ámbito: 403), sin `page/size/sort/q` (DR-010 RESOLVED, Opción A). Sin orden público garantizado (no hay `ORDER BY` contractual); el consumidor no debe asumir ningún orden. |
| 5 | 201 | Request `{ "sesionId": UUID, "registros": [ { "estudianteId": UUID, "estado": "AN"\|"SJC"\|"EX" } ] }`; `estado` se normaliza trim+mayúsculas. Respuesta `ApiMessageResponse` (`"Asistencias de sesion registradas correctamente."`). El ejecutor sale del principal autenticado, no del body. Operación atómica: ante error no se escribe nada ni se publica evento. CULM-001 B: escribe en la toma vigente (la abierta o, si no hay, la última); una sesión cancelada responde 409 `ERR_SESION_CANCELADA` (además de `ERR_SESION_NO_INICIADA`, `ERR_SESION_CERRADA` y `ERR_SESION_HORARIO_INDETERMINADO`). |
| 6 | 200 `text/event-stream` | Ver K. `grupoId` (UUID) obligatorio. |
| 7 | 201 | Request `{ "grupo": UUID, "nombre", "fechaHoraInicio", "fechaHoraFin" }` (fechas string ISO local, sin zona). Respuesta `ApiMessageResponse`. El ejecutor sale del principal autenticado (`usuarioEjecutor`), no del body. Cualquier otro campo (`tema`, `topic`, `descripcion`, `aula`, `tipo`, `status`, `room`, `docente`) → 400 `FIELD_UNKNOWN` (DR-001/DR-004). |
| 8 | 200 | Request `{ "nombre", "fechaHoraInicio", "fechaHoraFin" }`. Respuesta `ApiDataResponse<Void>` = `{ "exitoso": true, "datos": null }`. Cualquier otro campo (`tema`, `topic`, `descripcion`, `aula`, `tipo`, `status`, `room`, `docente`) → 400 `FIELD_UNKNOWN`. |

Nota Sesion (CULM-001 B, golden path 1.3.0): `Sesion` y `SesionV2` agregan `estado` (`PROGRAMADA`|`CANCELADA`) y `cancelacion` (`null` si está programada; si no, `{ tipo: DOCENTE|FESTIVO, motivo, nombreFestivo|null, fechaCancelacionUtc }`), ambos requeridos. Nota Sesion (LB-001B.4A/4B): `nombre` es el único texto de la sesión; los códigos de validación son `ERR_NOMBRE_SESION_*`. `Sesion.nombre`: string requerido, `minLength=1`, `maxLength=50` (alineado con la DB congelada `NVARCHAR(50)`, decisión humana; cierra [TD-048](../baseline/TECHNICAL_DEBT.md#td-048)). Aplica a creación, actualización y lectura. Un `nombre` de 51+ caracteres en `POST /sesiones` responde 400 `VALIDATION_ERROR` con `details[].field=nombre`, `details[].code=FIELD_INVALID_LENGTH`; en `PUT /sesiones/{id}` (sin validador HTTP) lo rechaza el Domain con `ERR_NOMBRE_SESION_LONGITUD_INVALIDA` ("El nombre de la sesion debe tener entre 1 y 50 caracteres.").

Historial golden path: 1.4.0 (CULM-001-B2NM): solo descripciones (ámbito por `EstudiantePrograma`, 403 de ámbito); sin cambios de schema.

Historial golden path: 1.6.0 (CULM-001-D, D.9-c, F-TRX-016/F-TRX-019, DEC-044 (11)): `GET /api/v1/realtime/stream` declara la respuesta 406 (`Accept` incompatible, `ApiErrorResponse` JSON, no 500), abre con el comentario SSE `: conectado` y acepta `grupoId` sin distinguir mayúsculas; se publica `POST /api/v1/realtime/emit` (solo ADMINISTRADOR; cuerpo `{tipo, audiencia, payload}` validado contra el catálogo y la política de audiencia: 200, 400 `VALIDATION_ERROR`, 401, 403). `GET /api/v1/realtime/status` también es solo ADMINISTRADOR (fuera de este contrato). Sin cambios de schemas existentes.

Historial golden path: 1.7.0 (DEC-065 (2), HU030/HU047): `Sesion` y `SesionV2` agregan `estadoSolicitud` (`PENDIENTE`|`APROBADA`|`RECHAZADA`; `null` si la sesión no nació como solicitud) y `pendienteAprobacion` (boolean). Cambio aditivo en respuestas: la sesión que crea el docente queda pendiente del aval del coordinador y no admite tomas ni asistencia hasta su aprobación. Los endpoints del coordinador (`GET /api/v1/coordinador/sesiones/solicitudes`, `POST .../aprobacion`, `POST .../rechazo`) quedan fuera de este contrato.

Historial golden path: 1.8.0 (E2E 2026-11-30, H-46): `SesionV2` agrega `tieneAsistencia` (boolean, requerido): la sesión ya tiene asistencia o una toma registrada y la base de datos no permite cancelarla (misma regla de `usp_cancelar_sesion`, `ufn_sesion_tiene_asistencia`). Cambio aditivo en la respuesta de `GET /api/v2/sesiones/{id}` y `GET /api/v2/sesiones/grupo/{id}`; `Sesion` (v1) no cambia.

Historial golden path: 1.9.0 (A1 Reglas, N5): `CancelacionSesion.tipo` agrega `COORDINADOR` (cancelación del coordinador o rechazo de una solicitud de sesión). Cambio aditivo en una enumeración de respuesta; ver `ADDENDUM_A1_COORDINADOR_CANCELACION.md`.

Historial golden path: 2.0.0 (TD-006): `numeroIdentificacion` pasa de `integer` a `string` (4 a 20 caracteres, solo A-Z y 0-9, sin espacios, en mayúsculas) en el parámetro de consulta de `GET /api/v1/estudiantes` y en `EstudianteResumen`. Cambio incompatible de tipo; ver `ADDENDUM_TD006_IDENTIFICACION_TEXTO.md`.

Historial golden path: 2.1.0 (TD-006B): solo descripciones. La base de datos valida `numeroIdentificacion` con la regla de su tipo de documento (catálogo `TipoIdentificacion`: `admiteLetras`, `longitudMinima`, `longitudMaxima`) y rechaza con `ERR_NUMERO_IDENTIFICACION_INVALIDO`; `GET /api/v1/tipos-identificacion` (fuera del golden path) expone esos tres campos. Cambio aditivo; ver `ADDENDUM_TD006B_IDENTIFICACION_POR_TIPO.md`.

## D. AttendanceStatus

Dominio cerrado `AN | SJC | EX` (`RegistroAsistenciaSesionDomain.ESTADOS_VALIDOS`; DB: `RC_001` para códigos inexistentes). Escritura: otro valor → 400 `VALIDATION_ERROR`/`ERR_ESTADO_ASISTENCIA_INVALIDO` sin escrituras. Lectura: `AsistenciaConsultadaEntity` **falla cerrado** ante estado legacy/desconocido/ausente (DR-006, Opción A); no se traduce ni se oculta. Riesgo registrado: `RazonCausa` conserva códigos históricos (`CPI`, `CPVP`) que harían fallar el listado completo ([TD-045](../baseline/TECHNICAL_DEBT.md#td-045)).

## E. Ausencia de registro

La lectura (4) solo devuelve asistencias persistidas (`INNER JOIN` desde `uv_detalle_asistencia`). **Ausencia = sin fila.** El backend no sintetiza `AN` ni ningún estado por estudiante sin registro; el frontend la presenta como «Sin registrar» (DR-002).

Nota Consolidado (TD-076, DEUDA-001 P3): en `ConsolidadoGrupoDTO` (consolidado de asistencia por grupo, coordinador y decano) el campo `horasDictadas` son las **horas dictadas por grupo** (las horas del grupo, una vez), no la suma institucional por estudiante; los porcentajes usan `D = horas × estudiantes activos`. Aclaración semántica: el cálculo y la firma no cambian.

## F. Envelope de error HTTP

`ApiErrorResponse { timestamp (OffsetDateTime), status, error, code, message, path, correlationId, details[] }`; `details` (`{field, code, message}`, códigos `FIELD_REQUIRED|FIELD_INVALID_FORMAT|FIELD_INVALID_LENGTH|FIELD_OUT_OF_RANGE|FIELD_INVALID_TYPE|FIELD_INVALID_UUID|FIELD_UNKNOWN|FIELD_INVALID_VALUE`) se omite si está vacío. Status derivado de `ErrorKind` (`ApiErrorCatalog`). La serialización común de errores emitidos por la cadena de seguridad (401/403 previos al controller) es [TD-021](../baseline/TECHNICAL_DEBT.md#td-021), abierta: verificar en LB-001C.

## G. Códigos semánticos (`code`)

| `code` | HTTP | Origen en el Golden Path |
|---|---:|---|
| `UNAUTHORIZED` | 401 | sin/invalid Bearer |
| `FORBIDDEN` | 403 | rol/titularidad; DB `SEC_001`, `SEC_002`, `EST_004` |
| `VALIDATION_ERROR` | 400 | DB `ATT_001`, `ATT_002`, `ATT_003`, `GEN_002`, `RC_001`, `SES_004`, `SES_017` (solape: la sesión se cruza con otra del grupo o del docente en ese horario; `SesionErrorCode.SES_017`, `ErrorKind.VALIDATION`); validación de request |
| `INVALID_REQUEST` | 400 | cuerpo/tipos no interpretables |
| `RESOURCE_NOT_FOUND` | 404 | DB `SES_001` |
| `FEATURE_UNAVAILABLE` | 501 | DB `SES_003` (cierre legacy; fuera del Golden Path) |
| `CONFLICT` | 409 | conflicto de estado |
| `ERR_DB_CONFLICTO_NATIVO` | 409 | conflicto de origen nativo de SQL Server (2627, 2601, 547), por SP de lectura o por `[NUMBER=n]` de `DBCODE=SYS_001`; distinto del `CONFLICT` de negocio que decide la BD |
| `ERR_BD_NO_DISPONIBLE` | 503 | SQL Server sin conexión, y errores nativos 1205 (interbloqueo) y 1222 (lock timeout), por SP de lectura o `[NUMBER=n]` de `SYS_001`; con `Retry-After` |
| `INTERNAL_ERROR` / `ERR_DB_UNCLASSIFIED` | 500 | DBCODE desconocido/malformado (fail-closed), mensaje sin DBCODE o error no clasificado |
| `ERR_DB_SYSTEM_ERROR` | 500 | `DBCODE=SYS_001` (error nativo de un SP de comando); con `[NUMBER=n]` conocido se traduce: 2627/2601/547 → 409 `ERR_DB_CONFLICTO_NATIVO`, 1205/1222 → 503, 8152/2628 → 400 `VALIDATION_ERROR`, 9820 → 500 `ERR_DB_NATIVE_CONFIGURATION`; sin número o con otro → 500 |
| `ERR_DB_TECHNICAL_REJECTION` | 500 | DB `ALR_002`, `ERR_CAPACIDAD_GRUPO_INVALIDA` (fallo técnico conocido) |
| `ERR_DB_NATIVE_CONFIGURATION` | 500 | error nativo 9820 (zona horaria inválida) |
| `ERR_DB_CATALOG_INCONSISTENT` | 500 | DB `CAT_001`..`CAT_009`, `CORR_001`, `KPI_002` (catálogo o configuración inconsistente) |
| `ERR_*` de catálogo de feature (p. ej. `ERR_ESTADO_ASISTENCIA_INVALIDO`, `ERR_FECHA_HORA_INVALIDA`) | según `ErrorKind` | validaciones de Application/HTTP |

## H. DBCODE es interno

El canal `DBCODE=<código>|<detalle>` (parser estricto `^DBCODE=([A-Z0-9_]+)\|(.*)$`, `DbTechnicalError`/`DbFailureClassifier`) es **exclusivamente DB↔backend**. `DBCODE`, `mensajeTecnicoResultado` y el detalle **nunca** forman parte del contrato ni de la respuesta al frontend. Sin marcador DBCODE al inicio del mensaje técnico no hay clasificador textual (retirado en TD-007): el fallo es `ERR_DB_UNCLASSIFIED` (500). El único dato adicional que el backend lee es el campo estructurado `[NUMBER=n]` del detalle de `DBCODE=SYS_001` (`ufn_obtener_detalle_error`) y, en SP de lectura, `SQLException.getErrorCode()`; ambos son códigos numéricos estables, no texto libre.

## I. Temporal

- `Horario`: hora local institucional (`LocalTime`, día como texto); sin zona.
- `Sesion.fechaHoraInicio/fechaHoraFin`: semántica UTC en persistencia; los lectores usan `JdbcValueMapper.toLocalDateTimeUtc` (independiente de `TimeZone.getDefault()`).
- `RealtimeEvent.occurredAt`: `Instant` UTC, ISO-8601 con sufijo `Z`.
- La **representación HTTP final** de los campos `LocalDateTime` de sesión (hoy ISO local sin zona en request y response) se congela en **LB-001C** ([TD-005](../baseline/TECHNICAL_DEBT.md#td-005)). El frontend no debe asumir una zona.

## J. Correlación

`X-Correlation-Id`: `CorrelationIdFilter` acepta un UUID canónico del cliente; si falta o es inválido (formato, UUID cero, CRLF codificado) lo reemplaza por un UUID generado (no responde error) y siempre lo devuelve en la respuesta; se propaga a auditoría, logs y `@idCorrelacion` de los SP. `ApiErrorResponse.correlationId` lo refleja.

## K. Envelope realtime

SSE: `id=eventId`, `event=type`, `data=RealtimeEventResponse { eventId (UUID), type, occurredAt (Instant, ISO-8601 Z), correlationId, payload }`; no expone `traceId/spanId` ni campo `version`. Evento del Golden Path: `ASISTENCIAS_SESION_ACTUALIZADAS`, payload `{ grupo: UUID texto, sesion: UUID texto, totalRegistros: número }`, publicado tras persistencia exitosa. Filtro por `payload.grupo`; heartbeat = comentario SSE cada 25 s, no evento de negocio. Detalle: [REALTIME_EVENT_STANDARD](REALTIME_EVENT_STANDARD.md).

## L. Fuente de verdad

**HTTP es la fuente de verdad; SSE es una señal de notificación** best-effort, sin replay ni garantía de orden/entrega. Ante un evento, o al reconectar, el frontend recarga por HTTP (endpoint 4). Una pérdida de evento no implica pérdida de datos.

## M. Límite de despliegue

`SINGLE_INSTANCE_OK`: el provider `local-sse` (`Sinks` en memoria, una JVM) es correcto con una instancia. `MULTI_INSTANCE_PROVIDER_REQUIRED`: con más de una réplica se requiere un provider distribuido neutral decidido por ADR ([TD-003](../baseline/TECHNICAL_DEBT.md#td-003), LB-005). No implementado. HTTP y DB no guardan estado por réplica.

## Fuera de este contrato

OpenAPI y congelación temporal HTTP (LB-001C); paginación/orden (DR-010 RESOLVED Opción A: listas completas AS-IS; la paginación es una future feature con contrato propio); `usp_sincronizar_usuario`, `usp_registrar_o_actualizar_plan_estudio`, `usp_registrar_estudiante_en_grupo_usuario_no_existente` ([TD-043](../baseline/TECHNICAL_DEBT.md#td-043)); validación E2E manual ([MV-001](../baseline/MANUAL_VALIDATION_LEDGER.md)).
