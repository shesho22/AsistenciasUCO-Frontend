/**
 * Formato unico de fechas y horas (CULM-001 transversal): zona institucional (America/Bogota) por defecto,
 * nunca la del navegador, sin segundos ni "UTC" visibles. El instante original se conserva para `title`.
 */
import { ZONA_INSTITUCIONAL } from '../../core/time/zona-institucional';

const SIN_DATO = '—';
const SOLO_HORA = /^(\d{2}):(\d{2})(?::\d{2}(?:\.\d+)?)?$/;
const SOLO_FECHA = /^(\d{4})-(\d{2})-(\d{2})$/;

export type ValorTemporal = string | Date | number | null | undefined;

/**
 * Convierte a Date. Las fechas sin hora (`2026-11-12`) son fechas civiles: se fijan al mediodia UTC y se formatean
 * con zona `UTC` (ver `zonaDe`), de modo que ninguna zona las desplaza de dia.
 */
export function aFecha(valor: ValorTemporal): Date | null {
  if (valor === null || valor === undefined || valor === '') return null;
  let fecha: Date;
  if (typeof valor === 'string') {
    const dia = SOLO_FECHA.exec(valor);
    fecha = dia ? new Date(Date.UTC(Number(dia[1]), Number(dia[2]) - 1, Number(dia[3]), 12)) : new Date(valor);
  } else {
    fecha = new Date(valor);
  }
  return Number.isNaN(fecha.getTime()) ? null : fecha;
}

/** Zona con la que formatear: las fechas civiles no se convierten; el resto usa la indicada o la institucional. */
function zonaDe(valor: ValorTemporal, timeZone: string | undefined): string {
  if (typeof valor === 'string' && SOLO_FECHA.test(valor)) return 'UTC';
  return timeZone ?? ZONA_INSTITUCIONAL;
}

function limpiar(texto: string): string {
  return texto.replaceAll(' de ', ' ').replace(/[.,]/g, '').replace(/\s+/g, ' ').trim();
}

export function formatearFechaCorta(valor: ValorTemporal, timeZone?: string): string {
  const fecha = aFecha(valor);
  if (!fecha) return SIN_DATO;
  return limpiar(new Intl.DateTimeFormat('es-CO', { weekday: 'short', day: 'numeric', month: 'short', timeZone: zonaDe(valor, timeZone) }).format(fecha));
}

export function formatearHoraCorta(valor: ValorTemporal, timeZone?: string): string {
  if (typeof valor === 'string') {
    const soloHora = SOLO_HORA.exec(valor);
    if (soloHora) return `${soloHora[1]}:${soloHora[2]}`;
  }
  const fecha = aFecha(valor);
  if (!fecha) return SIN_DATO;
  return new Intl.DateTimeFormat('es-CO', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: zonaDe(valor, timeZone) }).format(fecha);
}

export function formatearRangoHorario(inicio: ValorTemporal, fin: ValorTemporal, timeZone?: string): string {
  if (aFecha(inicio) === null && !(typeof inicio === 'string' && SOLO_HORA.test(inicio))) return SIN_DATO;
  const a = formatearHoraCorta(inicio, timeZone);
  const b = formatearHoraCorta(fin, timeZone);
  return b === SIN_DATO ? a : `${a}–${b}`;
}

export function formatearFechaHoraCorta(valor: ValorTemporal, timeZone?: string): string {
  if (aFecha(valor) === null) return SIN_DATO;
  return `${formatearFechaCorta(valor, timeZone)}, ${formatearHoraCorta(valor, timeZone)}`;
}

/**
 * Fecha civil `yyyy-MM-dd` como `dd/MM/yyyy`, sin pasar por `Date` (no se desplaza por zona horaria).
 * Cualquier otro valor ya presentable se devuelve tal cual; vacío o nulo da `—`.
 */
export function formatearFechaCivil(valor: string | null | undefined): string {
  if (valor === null || valor === undefined || valor === '') return SIN_DATO;
  const dia = SOLO_FECHA.exec(valor);
  return dia ? `${dia[3]}/${dia[2]}/${dia[1]}` : valor;
}
