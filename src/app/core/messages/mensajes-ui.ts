/**
 * VAL-oleada3 MSG-06: catálogo único de los textos que el frontend muestra por su cuenta (avisos, toasts y respaldos).
 *
 * Los errores del backend ya llegan resueltos por su catálogo de mensajes en `ApiErrorResponse.message` y se muestran tal
 * cual (`getApiErrorMessage`); este catálogo cubre solo los textos locales y los respaldos cuando el backend no envía texto.
 * Ningún toast escribe su texto: usa `mensajeUi('CODIGO', parametros)`. Los marcadores `{nombre}` se llenan con los
 * parámetros. `scripts/check-mensajes-ui.mjs` (en `npm run verify`) rechaza toasts con texto literal y códigos que no
 * estén aquí.
 */
import { textoCatalogo, versionTextosCatalogo } from './catalogo-mensajes-ui';

export const MENSAJES_UI = {
  // Autenticación institucional (antes AUTH_MESSAGES_FALLBACK en auth.service.ts).
  AUTH_ERROR_DESCONOCIDO: 'Error en la autenticación institucional.',
  AUTH_FIELDS_REQUIRED: 'Por favor ingresa tu usuario y contraseña.',
  AUTH_FORBIDDEN: 'La sesión fue autenticada, pero no tiene permiso para acceder (403). Contacta al administrador.',
  AUTH_GENERIC_ERROR: 'Usuario o contraseña incorrectos.',
  AUTH_INVALID_CREDENTIALS: 'Credenciales inválidas. Verifica tu usuario y contraseña institucional.',
  AUTH_INVALID_RESPONSE: 'Respuesta de autenticación inválida.',
  AUTH_NETWORK_ERROR: 'No se pudo establecer conexión con el servidor de autenticación institucional.',
  AUTH_NO_ROLE_ASSIGNED: 'Tu cuenta no tiene un rol o identidad institucional válidos. Contacta al administrador del sistema.',
  AUTH_UNAUTHENTICATED: 'El servidor no aceptó la sesión institucional (401). Inicia sesión nuevamente.',
  // Respaldo por código semántico del contrato de errores (api-error.util.ts).
  API_ERROR_CAMPOS_FORMULARIO: 'Error en datos del formulario: {detalles}.',
  API_ERROR_CONFLICT: 'Existe un conflicto con el estado actual de los datos. Actualice e intente nuevamente.',
  API_ERROR_DEFAULT: 'No fue posible completar la operación. Intente nuevamente.',
  API_ERROR_FEATURE_UNAVAILABLE: 'Esta funcionalidad no está disponible por el momento.',
  API_ERROR_FORBIDDEN: 'No tiene los permisos institucionales requeridos para realizar esta acción.',
  API_ERROR_INTERNAL_ERROR: 'Ocurrió un error en el servidor al procesar la solicitud. Por favor intente más tarde.',
  API_ERROR_INVALID_REQUEST: 'La solicitud no pudo ser interpretada. Verifique los datos e intente nuevamente.',
  API_ERROR_NETWORK_ERROR: 'No fue posible conectar con el servidor. Verifique su conexión de red.',
  API_ERROR_RESOURCE_NOT_FOUND: 'El recurso solicitado no fue encontrado en el sistema.',
  API_ERROR_UNAUTHORIZED: 'Su sesión institucional ha caducado. Por favor inicie sesión nuevamente.',
  API_ERROR_VALIDATION_ERROR: 'Los datos enviados no son válidos. Verifique los campos del formulario.',
  // Avisos de las pantallas (toasts).
  UI_ADMIN_AUDITORIA_001: 'ID de correlación copiado al portapapeles.',
  UI_ADMIN_DECANOS_001: 'Los datos se corrigieron; la cuenta de acceso queda pendiente de sincronizar.',
  UI_ADMIN_DECANOS_002: 'Los datos del decano fueron corregidos.',
  UI_ADMIN_DECANOS_003: 'Estado actualizado.',
  UI_ADMIN_DECANOS_004: 'El campo Tipo de Documento es obligatorio.',
  UI_ADMIN_DECANOS_005: 'El campo Primer Nombre es obligatorio.',
  UI_ADMIN_DECANOS_006: 'El campo Primer Apellido es obligatorio.',
  UI_ADMIN_DECANOS_007: 'Correo institucional inválido.',
  UI_ADMIN_DECANOS_008: 'La contraseña inicial de acceso es obligatoria.',
  UI_ADMIN_DECANOS_009: 'Decano registrado exitosamente.',
  UI_ADMIN_DECANOS_010: 'El profesional {nombres} {apellidos} ya está nombrado como Decano.',
  UI_ADMIN_DECANOS_011: 'Datos de {nombres} {apellidos} precargados. Defina la contraseña y guarde para confirmar.',
  UI_ADMIN_DECANOS_012: 'El nombre de la facultad debe tener entre 3 y 50 caracteres.',
  UI_ADMIN_DECANOS_013: 'El nombre de la facultad es obligatorio y debe tener entre 3 y 50 caracteres.',
  UI_ADMIN_DECANOS_014: 'Seleccione la institución de la facultad.',
  UI_ADMIN_DECANOS_015: 'Seleccione la facultad existente.',
  UI_ADMIN_EMAIL_MANAGEMENT_001: 'No fue posible cargar el catálogo de plantillas.',
  UI_ADMIN_EMAIL_MANAGEMENT_002: 'Texto restaurado a la versión activa.',
  UI_ADMIN_EMAIL_MANAGEMENT_003: 'No fue posible generar la vista previa institucional.',
  UI_ADMIN_EMAIL_MANAGEMENT_004: 'Error al guardar la nueva versión de la plantilla.',
  UI_ADMIN_EMAIL_MANAGEMENT_005: 'No fue posible consultar la cola outbox.',
  UI_ADMIN_EMAIL_MANAGEMENT_006: 'Notificación reprogramada para reintento inmediato.',
  UI_ADMIN_EMAIL_MANAGEMENT_007: 'Error al solicitar el reintento de la notificación.',
  UI_ADMIN_EMAIL_MANAGEMENT_008: 'No se pudo consultar el estado del servicio de notificaciones.',
  UI_ADMIN_EMAIL_MANAGEMENT_009: 'Correo de prueba enviado con éxito.',
  UI_ADMIN_EMAIL_MANAGEMENT_010: 'Versión v{version} guardada y activada con éxito.',
  UI_ADMIN_EMAIL_MANAGEMENT_011: 'Versión v{version} guardada pero pendiente de activación.',
  UI_ADMIN_EMAIL_MANAGEMENT_012: 'Versión v{version} activada como la plantilla oficial.',
  UI_ADMIN_EMAIL_MANAGEMENT_013: 'Error al activar la versión v{version}.',
  UI_ADMIN_EMAIL_MANAGEMENT_014: 'Servicio de notificaciones',
  UI_ADMIN_EMAIL_MANAGEMENT_015: 'Servicio no disponible',
  UI_ADMIN_EMAIL_MANAGEMENT_016: 'Los correos se entregan por el servicio institucional de notificaciones.',
  UI_ADMIN_EMAIL_MANAGEMENT_017: 'No fue posible conectar con el servicio de notificaciones.',
  UI_ADMIN_EMAIL_MANAGEMENT_018: 'Aplicación de origen',
  UI_ADMIN_EMAIL_MANAGEMENT_019: 'Las plantillas y la cola no se pueden consultar hasta que el servicio se restablezca.',
  UI_ADMIN_EMAIL_MANAGEMENT_020: 'Reintentar',
  UI_ADMIN_ESTUDIANTES_001: 'Los datos del estudiante fueron corregidos.',
  UI_ADMIN_FACULTADES_001: 'Facultad actualizada correctamente.',
  UI_ADMIN_FACULTADES_002: 'Facultad registrada exitosamente.',
  UI_ADMIN_FACULTADES_003: 'No fue posible cambiar el estado de la facultad.',
  UI_ADMIN_FACULTADES_004: 'No se pudo asignar el decano.',
  UI_ADMIN_FACULTADES_005: 'No se pudo asignar el decano en este momento.',
  UI_ADMIN_FACULTADES_006: 'Facultad activada correctamente.',
  UI_ADMIN_FACULTADES_007: 'Facultad desactivada correctamente.',
  UI_ADMIN_FACULTADES_008: 'Decano(a) {decano} asignado(a) exitosamente a {facultad}.',
  UI_ADMIN_FACULTADES_009: 'Selecciona el decano titular de la facultad.',
  UI_ADMIN_PERIODOS_001: 'Período académico guardado.',
  UI_ADMIN_PERIODOS_002: 'Período {codigo} eliminado.',
  UI_ADMIN_PERIODOS_003: 'No se pudo guardar el período académico.',
  UI_ADMIN_PERIODOS_004: 'Período creado y días de receso registrados.',
  UI_ADMIN_PERIODOS_005: 'El período se creó, pero algunos días de receso no se registraron.',
  UI_ADMIN_PERIODOS_006: '¿Eliminar el período {codigo}? Solo es posible si no tiene grupos ni sesiones.',
  UI_ADMIN_RECESOS_001: 'Día de receso registrado.',
  UI_ADMIN_RECESOS_002: 'No se pudo registrar el día de receso.',
  UI_ADMIN_RECESOS_003: 'Día de receso retirado.',
  // HU178: aviso para el administrador que aún no tiene institución asignada (KPI_004; estado informativo, no un error).
  UI_ADMIN_SIN_INSTITUCION_001: 'Aún no tiene una institución asignada',
  UI_ADMIN_SIN_INSTITUCION_002: 'Solicítela al soporte institucional. Cuando la tenga, aquí verá los datos de la institución.',
  UI_ADMIN_SYSTEM_001: 'Debe seleccionar un período válido para ejecutar el cierre.',
  UI_ADMISION_ESTUDIANTE_MODAL_001: 'Estudiante admitido exitosamente. {aviso}',
  UI_ADMISION_ESTUDIANTE_MODAL_002: 'Estudiante admitido. La cuenta de acceso quedó en estado {estado}. {aviso}',
  UI_COORDINATOR_DOCENTES_001: 'Estado del docente actualizado.',
  UI_COORDINATOR_DOCENTES_002: 'Docente actualizado.',
  UI_COORDINATOR_DOCENTES_003: 'Docente vinculado al programa.',
  UI_COORDINATOR_DOCENTES_004: 'El primer nombre y el primer apellido no pueden quedar vacíos.',
  UI_COORDINATOR_DOCENTES_005: 'Revisa el documento y el motivo de la corrección.',
  UI_COORDINATOR_DOCENTES_006: 'No hay cambios para guardar.',
  UI_COORDINATOR_DOCENTES_007: 'Completa todos los campos obligatorios: documento, nombre, apellido y correo.',
  UI_COORDINATOR_DOCENTES_008: 'Selecciona un docente de la lista.',
  UI_COORDINATOR_GROUPS_001: 'No fue posible cargar los grupos.',
  UI_COORDINATOR_GROUPS_002: 'Grupo guardado.',
  UI_COORDINATOR_GROUPS_003: 'No fue posible guardar el grupo.',
  UI_COORDINATOR_GROUPS_004: 'El cupo máximo debe ser un número entero mayor o igual a 1, o dejarse vacío para no cambiarlo.',
  UI_COORDINATOR_SESIONES_GRUPO_001: 'Sesión cancelada.',
  UI_COORDINATOR_SESIONES_GRUPO_002: 'La fecha desde no puede ser posterior a la fecha hasta.',
  UI_COORDINATOR_SOLICITUDES_SESION_001: 'Sesión aprobada.',
  UI_COORDINATOR_SOLICITUDES_SESION_002: 'Solicitud rechazada.',
  UI_COORDINATOR_STUDY_PLANS_001: 'Estado del plan de estudio actualizado.',
  // HU178: aviso para el coordinador que aún no tiene programa asignado (estado informativo, no un error).
  UI_COORDINATOR_SIN_PROGRAMA_001: 'Aún no tiene un programa asignado',
  UI_COORDINATOR_SIN_PROGRAMA_002: 'Solicítelo al decano de su facultad. Cuando lo tenga, aquí verá los datos de su programa.',
  UI_DEAN_COMPARATIVA_001: '{falta} de falta sobre {base} del período',
  UI_DEAN_COMPARATIVA_002: '{falta} de falta sobre {base} dictadas',
  UI_DEAN_COORDINADORES_001: 'El cambio se guardó. La cuenta de acceso se sincronizará pronto.',
  UI_DEAN_COORDINADORES_002: 'Cambio guardado.',
  UI_DEAN_COORDINADORES_004: 'El campo Contraseña Inicial IAM es obligatorio.',
  UI_DEAN_COORDINADORES_005: 'Coordinador registrado exitosamente.',
  UI_DEAN_COORDINADORES_006: 'El profesional {nombres} {apellidos} ya coordina un programa académico.',
  UI_DEAN_COORDINADORES_007: 'Datos de {nombres} {apellidos} precargados. Defina el programa y guarde.',
  UI_DEAN_COORDINADORES_008: 'Seleccione el programa existente.',
  UI_DEAN_COORDINADORES_009: 'Seleccione el tipo de programa.',
  UI_DEAN_COORDINADORES_010: 'El nombre del programa es obligatorio.',
  UI_DEAN_COORDINADORES_011: 'El nombre del programa no puede superar {maximo} caracteres.',
  UI_DEAN_PROGRAMAS_GESTION_001: 'Programa actualizado.',
  UI_DEAN_PROGRAMAS_GESTION_002: 'Programa creado.',
  UI_DEAN_PROGRAMAS_GESTION_003: 'Estado del programa actualizado.',
  // HU178: aviso para el decano que aún no tiene facultad asignada (estado informativo, no un error).
  UI_DEAN_SIN_FACULTAD_001: 'Aún no tiene una facultad asignada',
  UI_DEAN_SIN_FACULTAD_002: 'Solicítela al administrador. Cuando la tenga, aquí verá los datos de su facultad.',
  UI_ERROR_GLOBAL_001: 'Ocurrió un error inesperado. Si se repite, recarga la página y reporta el código de referencia.',
  UI_ERROR_REFERENCIA: 'Código de referencia: {id}',
  UI_ERROR_INTERCEPTOR_001: 'Acceso denegado: No cuenta con los permisos necesarios para realizar esta acción.',
  UI_LOGIN_001: 'No se pudo iniciar el acceso institucional. Puedes reintentar.',
  UI_LOGIN_002: 'Los campos Correo Institucional y Contraseña son obligatorios.',
  UI_LOGIN_003: 'El campo Correo Institucional es obligatorio.',
  UI_LOGIN_004: 'El campo Contraseña es obligatorio.',
  UI_LOGIN_005: 'El campo Correo Institucional debe tener un formato de correo válido (ej. usuario@uco.edu.co).',
  UI_PARAMETRO_EDICION_MODAL_001: 'Parámetro actualizado exitosamente.',
  UI_ROLE_GUARD_001: 'Acceso denegado: No cuenta con los permisos necesarios para acceder a esta sección.',
  // DEC-072: una sesión empieza y termina el mismo día (no cruza la medianoche).
  UI_SESION_HORARIO_MISMO_DIA: 'La hora de fin debe ser posterior a la de inicio; una sesión no puede pasar de la medianoche.',
  // DEC-065 (2): solicitudes de sesión extraordinaria (antes en core/models/sesion-manual.util.ts).
  UI_SESION_SOLICITUD_APROBADA: 'La coordinación aprobó la sesión extraordinaria {nombre}.',
  UI_SESION_SOLICITUD_APROBADA_SIN_NOMBRE: 'La coordinación aprobó la sesión extraordinaria.',
  UI_SESION_SOLICITUD_NUEVA: 'Nueva solicitud de sesión extraordinaria de {docente}.',
  UI_SESION_SOLICITUD_NUEVA_SIN_DOCENTE: 'Nueva solicitud de sesión extraordinaria.',
  UI_SESION_SOLICITUD_RECHAZADA_O_CANCELADA: 'La coordinación rechazó o canceló la sesión {nombre}.',
  UI_SESION_SOLICITUD_RECHAZADA_O_CANCELADA_SIN_NOMBRE: 'La coordinación rechazó o canceló una sesión del grupo.',
  UI_SESION_SOLICITUD_REGISTRADA: 'La sesión queda pendiente hasta que el coordinador del programa la apruebe.',
  UI_SOPORTE_DESCARGADO: 'Soporte "{nombre}" descargado.',
  UI_STUDENT_CLAIMS_001: 'Esta solicitud no tiene un soporte descargable.',
  UI_STUDENT_CLAIMS_002: 'Solicitud retirada.',
  UI_STUDENT_CLAIMS_003: 'Retirar solicitud de revisión',
  UI_STUDENT_CLAIMS_004: '¿Retirar esta solicitud? Dejará de estar pendiente y el docente ya no la evaluará.',
  UI_STUDENT_CLAIMS_005: 'Sí, retirar solicitud',
  UI_STUDENT_CLAIMS_006: 'Decisión definitiva. La apelación se hace por el conducto regular de la universidad, fuera de aquí.',
  UI_STUDENT_COURSES_001: 'El archivo no es válido.',
  UI_STUDENT_COURSES_002: 'Reclamo enviado.',
  UI_STUDENT_COURSES_003: 'El soporte adjunto ya no está disponible. Adjúntalo nuevamente.',
  UI_STUDENT_COURSES_004: 'Ingresa el PIN de 6 dígitos que proyecta tu docente.',
  UI_STUDENT_COURSES_005: '¡Matrícula confirmada exitosamente en el grupo!',
  UI_STUDENT_COURSES_006: 'Archivo "{nombre}" cargado y analizado correctamente.',
  UI_STUDY_PLAN_FORM_001: 'El INP del plan debe ser un año (por ejemplo 2027) o un año con periodo (por ejemplo 20271).',
  UI_STUDY_PLAN_FORM_PAGE_001: 'Plan de estudio registrado.',
  UI_STUDY_PLAN_FORM_PAGE_002: 'Plan de estudio modificado.',
  UI_STUDY_PLAN_MESH_PAGE_001: 'Asignatura asociada al plan.',
  UI_STUDY_PLAN_MESH_PAGE_002: 'Asignatura quitada del plan.',
  UI_STUDY_PLAN_MESH_PAGE_003: 'Semestre {semestre} agregado al plan.',
  UI_STUDY_PLAN_MESH_PAGE_004: 'Semestre {semestre} vacío eliminado.',
  UI_STUDY_PLAN_MESH_PAGE_005: 'La asignatura quedó inactiva.',
  UI_STUDY_PLAN_MESH_PAGE_006: 'La asignatura quedó activa.',
  UI_SUBJECT_FORM_PAGE_001: 'Asignatura registrada en el plan.',
  UI_SUBJECT_FORM_PAGE_002: 'Asignatura modificada.',
  UI_TEACHER_CLAIMS_001: 'Justificación procesada.',
  UI_TEACHER_CLAIMS_002: 'Este soporte no contiene un fileId descargable en el contrato actual.',
  UI_TEACHER_GRUPO_DECISIONES_001: 'Un estudiante cruzó el umbral de cancelación: revisa Decisiones pendientes',
  UI_TEACHER_GRUPOS_001: 'Error al cargar grupos.',
  UI_TEACHER_GRUPOS_005: 'El campo Fecha de la Sesión es obligatorio.',
  UI_TEACHER_GRUPOS_006: 'Los campos Hora Inicio y Hora Fin de la sesión son obligatorios.',
  UI_TEACHER_GRUPOS_007: 'La zona horaria cambió mientras editabas. Se recargó el horario original; revísalo antes de guardar.',
  UI_MESSAGE_ADMINISTRATION_001: 'No se pudo cargar la administración de mensajes. Avisa al administrador técnico.',
  UI_TEACHER_GRUPOS_008: 'Sesión actualizada.',
  UI_TEACHER_GRUPOS_009: 'No se pudo identificar al estudiante a retirar.',
  UI_TEACHER_GRUPOS_011: 'Sesión cancelada. Estudiantes notificados: {notificados}.',
  UI_TEACHER_MATRICULA_MODAL_001: 'La matrícula por código quedó cerrada.',
  UI_TEACHER_MATRICULA_MODAL_002: 'PIN de matrícula copiado al portapapeles.',
  UI_TEACHER_MATRICULA_MODAL_003: 'Enlace de matrícula copiado al portapapeles.',
  UI_TEACHER_RETIRO_ESTUDIANTE_MODAL_003: 'El motivo del retiro es obligatorio.',
  UI_TEACHER_RETIRO_ESTUDIANTE_MODAL_004: 'El motivo no puede superar {maximo} caracteres.',
  UI_TEACHER_REVISION_DECISION_MODAL_001: 'No hay acciones disponibles para esta revisión: el caso no espera tu decisión.',
  UI_TEACHER_RETIRO_ESTUDIANTE_MODAL_001: '{nombre} fue retirado del grupo.',
  UI_TEACHER_RETIRO_ESTUDIANTE_MODAL_002: 'El estudiante fue retirado del grupo.',
  UI_VERIFY_EMAIL_001: 'Este enlace ya se usó o venció. Pide a quien registró tu cuenta que te lo reenvíe.',
  UI_VERIFY_EMAIL_002: 'Inicia sesión con tu correo {correo}.',
} as const;

export type CodigoMensajeUi = keyof typeof MENSAJES_UI;

export type ParametrosMensajeUi = Readonly<Record<string, string | number | null | undefined>>;

/**
 * Texto con sus marcadores `{nombre}` llenos; un marcador sin parámetro queda tal cual.
 *
 * VAL MSG-06: el texto sale del catálogo de MessageUcoLab cuando ya llegó (`catalogo-mensajes-ui.ts`); mientras tanto,
 * o si MessageUcoLab no responde, se usa el de este archivo como respaldo. Dentro de una plantilla o un `computed` el
 * texto se actualiza solo cuando llega el del catálogo.
 */
export function mensajeUi(codigo: CodigoMensajeUi, parametros: ParametrosMensajeUi = {}): string {
  versionTextosCatalogo();
  return (textoCatalogo(codigo) ?? MENSAJES_UI[codigo]).replace(/\{(\w+)\}/g, (marcador, nombre: string) => {
    const valor = parametros[nombre];
    return valor === null || valor === undefined ? marcador : String(valor);
  });
}

/** Indica si un código que llega como texto (por ejemplo de otra capa) existe en el catálogo. */
export function esCodigoMensajeUi(codigo: string): codigo is CodigoMensajeUi {
  return Object.hasOwn(MENSAJES_UI, codigo);
}
