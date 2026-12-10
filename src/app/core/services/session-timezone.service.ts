import { Injectable, computed, signal } from '@angular/core';
import {
  currentDateInTimeZone,
  formatInstantInTimeZone,
  localSessionToInstants,
  LocalSessionInput,
  PresentedTemporal,
  presentTemporalValue,
  timeZoneOffsetLabel,
} from '../time/session-timezone.util';
import { ZONA_INSTITUCIONAL } from '../time/zona-institucional';
import type { ClassSession } from '../models/attendance.model';

export type TemporalPart = 'datetime' | 'date' | 'time';

/** Clave de la preferencia de zona que guardaba la version anterior; se elimina porque la zona ya no es elegible. */
const LEGACY_STORAGE_KEY = 'asistenciasuco.session-timezone';

/**
 * Zona horaria efectiva de la aplicación: SIEMPRE la institucional (`America/Bogota`), sin importar la zona del
 * navegador ni preferencias guardadas. Los instantes UTC se conservan como fuente de verdad y solo se formatean aquí
 * para presentación; nunca se persisten convertidos.
 */
@Injectable({ providedIn: 'root' })
export class SessionTimeZoneService {
  readonly zone = signal<string>(ZONA_INSTITUCIONAL);
  readonly zoneLabel = computed(() => {
    const zone = this.zone();
    return `${zone} (${timeZoneOffsetLabel(zone)}, hora institucional)`;
  });

  constructor() {
    try {
      localStorage.removeItem(LEGACY_STORAGE_KEY);
    } catch {
      // Sin almacenamiento disponible no hay preferencia que limpiar.
    }
  }

  /** Solo para pruebas: fija otra zona para verificar conversiones. La aplicación nunca la invoca. */
  setManualTimeZone(timeZone: string): void {
    new Intl.DateTimeFormat('en-US', { timeZone }).format();
    this.zone.set(timeZone);
  }

  /** Solo para pruebas: vuelve a la zona institucional. */
  setAutomatic(): void {
    this.zone.set(ZONA_INSTITUCIONAL);
  }

  currentDate(): string {
    return currentDateInTimeZone(this.zone());
  }

  toInstants(input: Omit<LocalSessionInput, 'timeZone'>): ReturnType<typeof localSessionToInstants> {
    return localSessionToInstants({ ...input, timeZone: this.zone() });
  }

  displayInstant(instant: string): { date: string; time: string } {
    return formatInstantInTimeZone(instant, this.zone());
  }

  /** Presenta un valor de la API: instante → zona efectiva; fecha-hora sin zona → literal marcada `SIN_ZONA`. */
  presentTemporal(value: string | null | undefined): PresentedTemporal | null {
    return presentTemporalValue(value, this.zone());
  }

  /** Texto `dd/MM/yyyy HH:mm` (o solo fecha/hora) en la zona efectiva; `—` si el valor no es presentable. */
  formatTemporal(value: string | null | undefined, part: TemporalPart = 'datetime'): string {
    const presented = this.presentTemporal(value);
    if (!presented) return '—';
    const [year, month, day] = presented.date.split('-');
    const date = `${day}/${month}/${year}`;
    if (part === 'date') return date;
    if (part === 'time') return presented.time;
    return `${date} ${presented.time}`;
  }

  /**
   * UTC-ZONA-001: hora `HH:mm` (o `HH:mm:ss`) de un instante en la zona efectiva del usuario. Sustituye a
   * `toLocaleTimeString`/`getHours()` sueltos, que usan la zona del navegador e ignoran la zona elegida a mano.
   * `''` si el valor no es un instante válido.
   */
  formatClock(value: string | number | Date | null | undefined, withSeconds = false): string {
    if (value === null || value === undefined || value === '') return '';
    const instant = value instanceof Date ? value : new Date(value);
    if (Number.isNaN(instant.getTime())) return '';
    return new Intl.DateTimeFormat('es-CO', {
      hour: '2-digit',
      minute: '2-digit',
      ...(withSeconds ? { second: '2-digit' } : {}),
      hourCycle: 'h23',
      timeZone: this.zone(),
    }).format(instant);
  }

  /** Rango `inicio – fin`; si el fin cae en otra fecha local (cruce de medianoche) se muestra con su fecha. */
  formatTemporalRange(start: string | null | undefined, end: string | null | undefined): string {
    const startText = this.formatTemporal(start);
    const endPresented = this.presentTemporal(end);
    if (!endPresented) return startText;
    const sameDay = this.presentTemporal(start)?.date === endPresented.date;
    return `${startText} – ${this.formatTemporal(end, sameDay ? 'time' : 'datetime')}`;
  }

  /** `true` si algún valor presentable carece de zona (v1 `LocalDateTime` o procedencia no confirmada). */
  hasUnzonedValue(values: readonly (string | null | undefined)[]): boolean {
    return values.some((value) => this.presentTemporal(value)?.kind === 'SIN_ZONA');
  }

  displaySessionDate(session: ClassSession): string {
    return session.fechaHoraInicio && session.estadoTemporal !== 'INDETERMINADA'
      ? this.displayInstant(session.fechaHoraInicio).date
      : session.date;
  }

  displaySessionEndDate(session: ClassSession): string {
    return session.fechaHoraFin && session.estadoTemporal !== 'INDETERMINADA'
      ? this.displayInstant(session.fechaHoraFin).date
      : session.endDate || session.date;
  }

  displaySessionStartTime(session: ClassSession): string {
    return session.fechaHoraInicio && session.estadoTemporal !== 'INDETERMINADA'
      ? this.displayInstant(session.fechaHoraInicio).time
      : session.startTime;
  }

  displaySessionEndTime(session: ClassSession): string {
    return session.fechaHoraFin && session.estadoTemporal !== 'INDETERMINADA'
      ? this.displayInstant(session.fechaHoraFin).time
      : session.endTime;
  }
}
