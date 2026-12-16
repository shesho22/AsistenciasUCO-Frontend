import { parseDayToNumber, sanitizeDayName, parseTime, parseScheduleString, calcularProximaClaseDesdeItems, ClaseHorarioItem, } from './proxima-clase.util';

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
            expect(res).toHaveLength(2);
            expect(res[0]).toEqual({ dia: 'Lunes', horaInicio: '08:00', horaFin: '10:00' });
            expect(res[1]).toEqual({ dia: 'Miércoles', horaInicio: '08:00', horaFin: '10:00' });
        });

        it('detecta todos los días de la semana en la cadena', () => {
            const res = parseScheduleString('Mar Jue Vie Sab Dom 14:00 - 16:00');
            expect(res).toHaveLength(5);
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

    describe('sesiones con fecha concreta (extraordinarias)', () => {
        const base = { codigoMateria: 'X', nombreMateria: 'Extra', dia: 'Lunes', horaInicio: '08:00', horaFin: '09:00', subtitulo: 's' };

        it('una sesión con fecha futura compite por cercanía y una en curso tiene prioridad', () => {
            const ahora = Date.now();
            const futura = { ...base, nombreMateria: 'Futura', inicio: new Date(ahora + 3600000), fin: new Date(ahora + 7200000) };
            const enCurso = { ...base, nombreMateria: 'EnCurso', inicio: new Date(ahora - 600000), fin: new Date(ahora + 600000) };
            expect(calcularProximaClaseDesdeItems([futura])?.materia).toBe('Futura');
            const r = calcularProximaClaseDesdeItems([futura, enCurso]);
            expect(r?.materia).toBe('EnCurso');
            expect(r?.enCurso).toBe(true);
        });

        it('una sesión con fecha ya terminada se ignora y sin fin se asume de 2 horas', () => {
            const ahora = Date.now();
            expect(calcularProximaClaseDesdeItems([{ ...base, inicio: new Date(ahora - 4 * 3600000), fin: new Date(ahora - 3600000) }])).toBeNull();
            expect(calcularProximaClaseDesdeItems([{ ...base, inicio: new Date(ahora - 3600000) }])?.enCurso).toBe(true);
        });
    });

    describe('hora sin segundos (pruebas finales 2026-12-15)', () => {
        const item = (inicio: Date, horaInicio: string): ClaseHorarioItem => ({
            codigoMateria: 'SIS-101', nombreMateria: 'Programación I', dia: 'Jueves', horaInicio, horaFin: '11:00:00', subtitulo: 'Grupo 01',
            inicio, fin: new Date(inicio.getTime() + 2 * 3600000),
        });
        afterEach(() => vi.useRealTimers());

        it('la próxima clase de otro día dice «Jueves 09:00», no «Jueves 09:00:00»', () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date(2026, 11, 14, 8, 0));
            const pc = calcularProximaClaseDesdeItems([item(new Date(2026, 11, 17, 9, 0), '09:00:00')]);
            expect(pc?.tiempoDetalleBadge).toBe('Jueves 09:00');
        });

        it('la de hoy dice «Hoy a las 16:00», no «Hoy a las 16:00:00»', () => {
            vi.useFakeTimers();
            vi.setSystemTime(new Date(2026, 11, 14, 8, 0));
            const pc = calcularProximaClaseDesdeItems([item(new Date(2026, 11, 14, 16, 0), '16:00:00')]);
            expect(pc?.tiempoDetalleBadge).toBe('Hoy a las 16:00');
        });
    });
});
