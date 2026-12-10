import { SessionTimeZoneService } from './session-timezone.service';
import { ZONA_INSTITUCIONAL } from '../time/zona-institucional';

function simulateBrowserZone(zone: string | undefined): jasmine.Spy {
  const original = Intl.DateTimeFormat.prototype.resolvedOptions;
  return spyOn(Intl.DateTimeFormat.prototype, 'resolvedOptions').and.callFake(function (
    this: Intl.DateTimeFormat
  ) {
    return { ...original.call(this), timeZone: zone } as Intl.ResolvedDateTimeFormatOptions;
  });
}

describe('SessionTimeZoneService', () => {
  let service: SessionTimeZoneService;

  beforeEach(() => {
    localStorage.removeItem('asistenciasuco.session-timezone');
    service = new SessionTimeZoneService();
  });

  afterEach(() => {
    localStorage.removeItem('asistenciasuco.session-timezone');
  });

  it('recalcula la presentación del mismo instante al cambiar de zona', () => {
    service.setManualTimeZone('America/Bogota');
    expect(service.displayInstant('2026-07-16T01:00:00Z')).toEqual({ date: '2026-07-15', time: '20:00' });

    service.setManualTimeZone('Europe/Berlin');
    expect(service.displayInstant('2026-07-16T01:00:00Z')).toEqual({ date: '2026-07-16', time: '03:00' });
  });

  it('UTC-ZONA-001: formatClock da la hora del instante en la zona efectiva, con o sin segundos', () => {
    service.setManualTimeZone('America/Bogota');
    expect(service.formatClock('2026-07-16T01:00:05Z')).toBe('20:00');
    expect(service.formatClock(Date.parse('2026-07-16T01:00:05Z'), true)).toBe('20:00:05');
    expect(service.formatClock(new Date('2026-07-16T00:00:00Z'))).toBe('19:00');

    service.setManualTimeZone('Europe/Berlin');
    expect(service.formatClock('2026-07-16T01:00:05Z')).toBe('03:00');

    expect(service.formatClock(null)).toBe('');
    expect(service.formatClock('')).toBe('');
    expect(service.formatClock('no-es-fecha')).toBe('');
  });

  it('E2E-O4-F01: la zona efectiva es siempre America/Bogota, aunque el navegador este en Asia/Tokyo', () => {
    simulateBrowserZone('Asia/Tokyo');
    const fresh = new SessionTimeZoneService();

    expect(fresh.zone()).toBe(ZONA_INSTITUCIONAL);
    expect(fresh.zone()).toBe('America/Bogota');
    expect(fresh.zoneLabel()).toContain('America/Bogota');
    expect(fresh.zoneLabel()).toContain('institucional');
    // 18/10 19:00-22:00 en Bogota = 19/10 00:00-03:00 UTC: en Tokyo seria 09:00 del 19/10.
    expect(fresh.formatTemporal('2026-10-19T00:00:00Z')).toBe('18/10/2026 19:00');
    expect(fresh.formatTemporalRange('2026-10-19T00:00:00Z', '2026-10-19T03:00:00Z')).toBe('18/10/2026 19:00 – 22:00');
    expect(fresh.formatClock('2026-10-19T00:00:00Z')).toBe('19:00');
  });

  it('E2E-O4-F01: una preferencia vieja guardada en localStorage no cambia la zona y se elimina', () => {
    localStorage.setItem('asistenciasuco.session-timezone', 'Asia/Tokyo');

    const reloaded = new SessionTimeZoneService();

    expect(reloaded.zone()).toBe('America/Bogota');
    expect(localStorage.getItem('asistenciasuco.session-timezone')).toBeNull();
  });

  it('E2E-O4-F01: el cambio de zona del navegador con la pestana abierta no altera la zona', () => {
    const fresh = new SessionTimeZoneService();
    simulateBrowserZone('Europe/Berlin');

    document.dispatchEvent(new Event('visibilitychange'));
    window.dispatchEvent(new Event('focus'));

    expect(fresh.zone()).toBe('America/Bogota');
  });

  it('la fecha actual se calcula en Bogota', () => {
    jasmine.clock().install();
    try {
      // 2026-12-11T03:00Z = 10/12 22:00 en Bogota, aunque ya sea 11/12 en UTC.
      jasmine.clock().mockDate(new Date('2026-12-11T03:00:00Z'));
      expect(service.currentDate()).toBe('2026-12-10');
    } finally {
      jasmine.clock().uninstall();
    }
  });

  it('APP-04 CASO 2: el rango muestra la fecha del fin cuando cruza medianoche en la zona efectiva', () => {
    service.setManualTimeZone('America/Bogota');
    expect(service.formatTemporalRange('2026-07-16T01:00:00Z', '2026-07-16T03:00:00Z'))
      .toBe('15/07/2026 20:00 – 22:00');

    service.setManualTimeZone('Europe/Berlin');
    expect(service.formatTemporalRange('2026-07-15T20:00:00Z', '2026-07-15T23:00:00Z'))
      .toBe('15/07/2026 22:00 – 16/07/2026 01:00');
    expect(service.formatTemporal('no-es-fecha')).toBe('—');
    expect(service.formatTemporal('2026-07-16T01:00:00Z', 'date')).toBe('16/07/2026');
  });
});
