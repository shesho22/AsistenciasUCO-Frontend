import { HttpRequest } from '@angular/common/http';

/**
 * TD-112: rutas GET del backend real que el simulador no atendia (caian en 501 MOCK_ROUTE_NOT_IMPLEMENTED y la pantalla
 * que las pide al cargar avisaba al usuario). Las formas son las de los DTO del backend (ver
 * `docs/contracts/external/backend/access-catalog.json` para las rutas y los `*Response` del backend para los campos).
 * La lista de GET que el frontend llama y el chequeo de que el simulador los atiende estan en
 * `interceptors/mock-backend-rutas.spec.ts`.
 */
export interface RespuestaRutaMock {
  datos: unknown;
  total?: number;
  /** Respuesta con `ApiPageResponse` (`elementos`, `numeroPagina`...) en vez de `ApiResponse`. */
  esPagina?: boolean;
}

export interface ErrorRutaMock {
  estado: number;
  mensaje: string;
}

export type ResultadoRutaMock = RespuestaRutaMock | ErrorRutaMock | null;

export function esErrorRutaMock(r: ResultadoRutaMock): r is ErrorRutaMock {
  return !!r && 'estado' in r;
}

const COMPARATIVA_FACULTADES = [
  {
    idFacultad: 'FAC-1', nombreFacultad: 'Facultad de Ingeniería', estaActivaFacultad: true, totalProgramas: 2, totalEstudiantes: 35,
    estudiantesRiesgo: 6, estudiantesPerdida: 2, tasaRetencion: 94.29, sesionesEjecutadas: 14, faltasSinJustaCausa: 12,
    porcentajeAusentismo: 8.5, horasDictadas: 140, horasFalta: 11.9,
  },
  {
    idFacultad: 'FAC-2', nombreFacultad: 'Facultad de Ciencias Administrativas', estaActivaFacultad: true, totalProgramas: 1, totalEstudiantes: 5,
    estudiantesRiesgo: 2, estudiantesPerdida: 0, tasaRetencion: 100, sesionesEjecutadas: 6, faltasSinJustaCausa: 3,
    porcentajeAusentismo: 10, horasDictadas: 30, horasFalta: 3,
  },
];

const TENDENCIA_AUSENTISMO = [
  { inicioIntervalo: '2026-08-03', finIntervalo: '2026-08-09', sesionesEjecutadas: 6, faltasSinJustaCausa: 4, porcentajeAusentismo: 7.5, horasDictadasEstudiante: 120, horasFalta: 9 },
  { inicioIntervalo: '2026-08-10', finIntervalo: '2026-08-16', sesionesEjecutadas: 8, faltasSinJustaCausa: 8, porcentajeAusentismo: 9.1, horasDictadasEstudiante: 140, horasFalta: 12.7 },
];

const TIPOS_PROGRAMA_ADMIN = [
  { id: 'TPR-1', codigo: 'PREGRADO', nombre: 'Pregrado', activo: true },
  { id: 'TPR-2', codigo: 'POSGRADO', nombre: 'Posgrado', activo: true },
];

const PROGRAMAS_INSTITUCION = [
  { id: 'PRG-1', codigo: 'ISIS', nombre: 'Ingeniería de Sistemas', idFacultad: 'FAC-1', nombreFacultad: 'Facultad de Ingeniería' },
  { id: 'PRG-2', codigo: 'IIND', nombre: 'Ingeniería Industrial', idFacultad: 'FAC-1', nombreFacultad: 'Facultad de Ingeniería' },
  { id: 'PRG-3', codigo: 'ADEM', nombre: 'Administración de Empresas', idFacultad: 'FAC-2', nombreFacultad: 'Facultad de Ciencias Administrativas' },
];

/** Catalogo de motivos de cancelacion que ofrece el coordinador (`MotivoCancelacionSesionResponse`: codigo y nombre). */
const MOTIVOS_CANCELACION = [
  { codigo: 'CALAMIDAD', nombre: 'Calamidad doméstica' },
  { codigo: 'FUERZA_MAYOR', nombre: 'Fuerza mayor' },
  { codigo: 'INSTITUCIONAL', nombre: 'Decisión institucional' },
];

/** Las bandejas de revision del simulador arrancan sin filas. */
const SIN_REVISIONES: unknown[] = [];

function paginaDe<T>(filas: T[], req: HttpRequest<unknown>): RespuestaRutaMock {
  const tamano = Math.max(Number(req.params.get('tamano')) || 10, 1);
  const pagina = Math.max(Number(req.params.get('pagina')) || 1, 1);
  const inicio = (pagina - 1) * tamano;
  return { datos: filas.slice(inicio, inicio + tamano), total: filas.length, esPagina: true };
}

/** `null` si la peticion no es una de estas rutas. Solo atiende GET. */
export function respuestaRutasBackend(req: HttpRequest<unknown>, url: string): ResultadoRutaMock {
  if (req.method !== 'GET') return null;
  const ruta = url.split('?')[0];

  // Configuracion que las pantallas piden al cargar (parametros del Catalogo: ARCHIVO, REGISTRO, IDENTIDAD).
  if (ruta.endsWith('/configuracion/reclamos')) {
    return { datos: { maximoSoportes: 3, tamanioMaximoBytes: 5 * 1024 * 1024, tiposPermitidos: ['application/pdf', 'image/png', 'image/jpeg'], limiteSubidasPorMinuto: 10, diasLimiteJustificacion: 5 } };
  }
  if (ruta.endsWith('/configuracion/registro-estudiante')) return { datos: { dominioCorreo: '@uco.edu.co' } };
  if (ruta.endsWith('/configuracion/identidad')) return { datos: { permitirCorregirDocumento: true } };

  if (ruta.endsWith('/coordinador/sesiones/motivos-cancelacion')) return { datos: MOTIVOS_CANCELACION, total: MOTIVOS_CANCELACION.length };

  // Bandejas de revision de cancelacion por inasistencia (docente, coordinador y decano): paginadas, sin filas en el simulador.
  if (/\/(?:docente|coordinador|decano)\/revisiones-cancelacion$/.test(ruta)) return paginaDe(SIN_REVISIONES, req);

  // Sesiones v2: la lista del grupo la sirve el servicio con datos locales en modo mock; aqui solo se evita el 501.
  if (/\/v2\/sesiones\/grupo\/[^/]+$/.test(ruta)) return { datos: [], total: 0 };
  if (/\/v2\/sesiones\/[^/]+$/.test(ruta)) return { estado: 404, mensaje: 'La sesión no existe o no pertenece a un grupo del usuario.' };

  // Indicadores del administrador.
  if (ruta.endsWith('/admin/comparativa-facultades')) return { datos: COMPARATIVA_FACULTADES, total: COMPARATIVA_FACULTADES.length };
  if (ruta.endsWith('/admin/comparativa-facultades/paginada')) return paginaDe(COMPARATIVA_FACULTADES, req);
  if (ruta.endsWith('/admin/tendencia-ausentismo')) return { datos: TENDENCIA_AUSENTISMO, total: TENDENCIA_AUSENTISMO.length };

  // Catalogos y estructura del administrador.
  if (ruta.endsWith('/admin/tipos-programa')) return { datos: TIPOS_PROGRAMA_ADMIN, total: TIPOS_PROGRAMA_ADMIN.length };
  if (ruta.endsWith('/admin/programas')) {
    const texto = (req.params.get('texto') ?? '').trim().toLowerCase();
    const idFacultad = req.params.get('idFacultad');
    return paginaDe(
      PROGRAMAS_INSTITUCION.filter(
        (p) => (!idFacultad || p.idFacultad === idFacultad) && (!texto || `${p.codigo} ${p.nombre}`.toLowerCase().includes(texto)),
      ),
      req,
    );
  }

  // Candidatos a docente del programa, bitacora de un estudiante y asistencias de un grupo: sin filas en el simulador.
  if (ruta.endsWith('/coordinador/docentes/candidatos')) return { datos: [], total: 0 };
  if (/\/coordinador\/estudiantes\/[^/]+\/bitacora$/.test(ruta)) return { datos: [], total: 0 };
  if (/\/grupos\/[^/]+\/asistencias$/.test(ruta)) return { datos: [], total: 0 };

  // Recesos de un periodo (administrador y consulta de decano y coordinador): sin recesos registrados.
  if (/\/periodos-academicos\/[^/]+\/recesos$/.test(ruta)) return { datos: [], total: 0 };

  return null;
}
