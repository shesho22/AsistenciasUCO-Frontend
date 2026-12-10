import {
  parseDayToNumber,
  sanitizeDayName,
  parseTime,
  parseScheduleString,
  calcularProximaClaseDesdeItems,
  ClaseHorarioItem,
} from './proxima-clase.util';

describe('proxima-clase.util', () => {
  describe('parseDayToNumber', () => {
    it('retorna el número correcto para cada día', () => {
      expect(parseDayToNumber('Domingo')).toBe(0);
      expect(parseDayToNumber('dom')).toBe(0);
      expect(parseDayToNumber('Lunes')).toBe(1);
      expect(parseDayToNumber('lun')).toBe(1);
      expect(parseDayToNumber('Martes')).toBe(2);
      expect(parseDayToNumber('mar')).toBe(2);
      expect(parseDayToNumber('Miércoles')).toBe(3);
      expect(parseDayToNumber('miercoles')).toBe(3);
      expect(parseDayToNumber('mie')).toBe(3);
      expect(parseDayToNumber('Jueves')).toBe(4);
      expect(parseDayToNumber('jue')).toBe(4);
      expect(parseDayToNumber('Viernes')).toBe(5);
      expect(parseDayToNumber('vie')).toBe(5);
      expect(parseDayToNumber('Sábado')).toBe(6);
      expect(parseDayToNumber('sabado')).toBe(6);
      expect(parseDayToNumber('sab')).toBe(6);
    });

    it('retorna -1 para días inválidos o vacíos', () => {
      expect(parseDayToNumber('')).toBe(-1);
      expect(parseDayToNumber('desconocido')).toBe(-1);
    });
  });

  describe('sanitizeDayName', () => {
    it('capitaliza y normaliza nombres de días', () => {
      expect(sanitizeDayName('dom')).toBe('Domingo');
      expect(sanitizeDayName('LUNES')).toBe('Lunes');
      expect(sanitizeDayName('martes')).toBe('Martes');
      expect(sanitizeDayName('miercoles')).toBe('Miércoles');
      expect(sanitizeDayName('jueves')).toBe('Jueves');
      expect(sanitizeDayName('viernes')).toBe('Viernes');
      expect(sanitizeDayName('sabado')).toBe('Sábado');
      expect(sanitizeDayName('invalido')).toBe('invalido');
    });
  });

  describe('parseTime', () => {
    it('convierte cadenas de tiempo en objeto con horas y minutos', () => {
      expect(parseTime('08:30')).toEqual({ hours: 8, minutes: 30 });
      expect(parseTime('14:05:00')).toEqual({ hours: 14, minutes: 5 });
    });

    it('retorna null para formatos inválidos o nulos', () => {
      expect(parseTime('')).toBeNull();
      expect(parseTime('invalido')).toBeNull();
      expect(parseTime('xx:yy')).toBeNull();
    });
  });

  describe('parseScheduleString', () => {
    it('extrae días y horas desde cadenas complejas de horario', () => {
      const res = parseScheduleString('Lunes y Miércoles 08:00 - 10:00');
      expect(res).toHaveSize(2);
      expect(res[0]).toEqual({ dia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' });
      expect(res[1]).toEqual({ dia: 'Miércoles', horaInicio: '08:00', horaFin: '10:00' });
    });

    it('detecta todos los días de la semana en la cadena', () => {
      const res = parseScheduleString('Mar Jue Vie Sab Dom 14:00 - 16:00');
      expect(res).toHaveSize(5);
    });

    it('retorna array vacío si el formato no contiene horas o es nulo', () => {
      expect(parseScheduleString('')).toEqual([]);
      expect(parseScheduleString('Solo texto sin horario')).toEqual([]);
    });
  });

  describe('calcularProximaClaseDesdeItems', () => {
    it('retorna null si la lista de items está vacía o no tiene horarios válidos', () => {
      expect(calcularProximaClaseDesdeItems([])).toBeNull();

      const itemsInvalidos: ClaseHorarioItem[] = [
        {
          codigoMateria: 'X',
          nombreMateria: 'Invalida',
          dia: 'dia-invalido',
          horaInicio: 'invalida',
          horaFin: 'invalida',
          subtitulo: 'Sub',
        },
      ];
      expect(calcularProximaClaseDesdeItems(itemsInvalidos)).toBeNull();
    });

    it('identifica y calcula la próxima clase futura o en curso', () => {
      const items: ClaseHorarioItem[] = [
        {
          codigoMateria: 'IS-401',
          nombreMateria: 'Arquitectura de Software',
          dia: 'Lunes',
          horaInicio: '06:00',
          horaFin: '08:00',
          aula: 'Aula 201',
          subtitulo: 'Grupo 1',
        },
        {
          codigoMateria: 'IS-402',
          nombreMateria: 'Bases de Datos II',
          dia: 'Miércoles',
          horaInicio: '10:00',
          horaFin: '12:00',
          aula: 'Lab 3',
          subtitulo: 'Grupo 2',
        },
        {
          codigoMateria: 'IS-403',
          nombreMateria: 'Sistemas Distribuidos',
          dia: 'Viernes',
          horaInicio: '14:00',
          horaFin: '16:00',
          subtitulo: 'Grupo 1',
        },
      ];

      const resultado = calcularProximaClaseDesdeItems(items);
      expect(resultado).toBeTruthy();
      expect(resultado?.materia).toBeDefined();
      expect(resultado?.codigo).toBeDefined();
      expect(resultado?.dia).toBeDefined();
      expect(resultado?.tiempoRestanteTexto).toBeDefined();
      expect(resultado?.tiempoDetalleBadge).toBeDefined();
    });
  });

  describe('hora de pared de Bogotá (E2E ola 4), sin importar la zona del navegador', () => {
    const clase = { codigoMateria: 'X', nombreMateria: 'Lunes', dia: 'Lunes', horaInicio: '10:00', horaFin: '12:00', subtitulo: 's' };
    // Lunes 14-dic-2026 08:30 en Bogotá = 13:30 UTC (en Tokio ya es lunes 22:30; en Los Ángeles, lunes 05:30).
    const ahora = new Date('2026-12-14T13:30:00Z');

    it('calcula el instante de inicio con las 10:00 de Bogotá y dice «Hoy en 1h 30m»', () => {
      const r = calcularProximaClaseDesdeItems([clase], ahora);
      expect(r?.fechaProxima.toISOString()).toBe('2026-12-14T15:00:00.000Z');
      expect(r?.enCurso).toBeFalse();
      expect(r?.tiempoRestanteTexto).toBe('Hoy en 1h 30m');
    });

    it('una clase de 08:00 a 09:00 en Bogotá está en curso a las 08:30 de Bogotá', () => {
      const r = calcularProximaClaseDesdeItems([{ ...clase, horaInicio: '08:00', horaFin: '09:00' }], ahora);
      expect(r?.enCurso).toBeTrue();
      expect(r?.tiempoRestanteTexto).toBe('¡En curso ahora!');
    });

    it('usa el día de la semana de Bogotá: a las 23:30 del domingo de Bogotá (04:30Z del lunes) el lunes es «Mañana»', () => {
      const domingoNoche = new Date('2026-12-14T04:30:00Z');
      const r = calcularProximaClaseDesdeItems([{ ...clase, horaInicio: '06:00', horaFin: '08:00' }], domingoNoche);
      expect(r?.fechaProxima.toISOString()).toBe('2026-12-14T11:00:00.000Z');
      expect(r?.tiempoRestanteTexto).toContain('Mañana');
    });
  });

  describe('sesiones con fecha concreta (extraordinarias)', () => {
    const base = { codigoMateria: 'X', nombreMateria: 'Extra', dia: 'Lunes', horaInicio: '08:00', horaFin: '09:00', subtitulo: 's' };

    it('una sesión con fecha futura compite por cercanía y una en curso tiene prioridad', () => {
      const ahora = Date.now();
      const futura = { ...base, nombreMateria: 'Futura', inicio: new Date(ahora + 3_600_000), fin: new Date(ahora + 7_200_000) };
      const enCurso = { ...base, nombreMateria: 'EnCurso', inicio: new Date(ahora - 600_000), fin: new Date(ahora + 600_000) };
      expect(calcularProximaClaseDesdeItems([futura])?.materia).toBe('Futura');
      const r = calcularProximaClaseDesdeItems([futura, enCurso]);
      expect(r?.materia).toBe('EnCurso');
      expect(r?.enCurso).toBeTrue();
    });

    it('una sesión con fecha ya terminada se ignora y sin fin se asume de 2 horas', () => {
      const ahora = Date.now();
      expect(calcularProximaClaseDesdeItems([{ ...base, inicio: new Date(ahora - 4 * 3_600_000), fin: new Date(ahora - 3_600_000) }])).toBeNull();
      expect(calcularProximaClaseDesdeItems([{ ...base, inicio: new Date(ahora - 3_600_000) }])?.enCurso).toBeTrue();
    });
  });
});
