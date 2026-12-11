import { HorarioEstudianteApiDto, MateriaEstudianteApiDto, SesionMateriaEstudianteApiDto, } from '../api/models/estudiante-portal-api-dto.model';
import { NO_INFORMADO, StudentPortalMapper, normalizeDia, normalizeLocalTime, } from './student-portal.mapper';

const ASIGNATURA = 'e2f3a4b5-0000-0000-0000-000000000001';
const GRUPO = 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6d';
const GRUPO_2 = 'a1b2c3d4-e5f6-7a8b-9c0d-1e2f3a4b5c6e';

describe('StudentPortalMapper', () => {
    describe('materias (MateriaEstudianteDTO real)', () => {
        const dto: MateriaEstudianteApiDto = {
            idAsignatura: ASIGNATURA,
            nombreAsignatura: 'Arquitectura de Software',
            idGrupo: GRUPO,
            nombreGrupo: 'Grupo 001 - Arq Software',
        };

        it('mapea idAsignatura -> id, nombreAsignatura -> nombre, y conserva idGrupo/nombreGrupo por separado', () => {
            const materia = StudentPortalMapper.toMateria(dto)!;
            expect(materia.id).toBe(ASIGNATURA);
            expect(materia.nombre).toBe('Arquitectura de Software');
            expect(materia.idGrupo).toBe(GRUPO);
            expect(materia.grupo).toBe('Grupo 001 - Arq Software');
            expect(materia.claveGrupo).toBe(`${ASIGNATURA}:${GRUPO}`);
        });

        it('H-18 conserva el estado de matrícula del backend y deja null lo ausente (se trata como activa)', () => {
            const cancelada = StudentPortalMapper.toMateria({ ...dto, codigoEstadoMatricula: 'CI', nombreEstadoMatricula: ' Cancelada por inasistencia ', esMatriculaActiva: false })!;
            expect(cancelada.codigoEstadoMatricula).toBe('CI');
            expect(cancelada.nombreEstadoMatricula).toBe('Cancelada por inasistencia');
            expect(cancelada.esMatriculaActiva).toBe(false);
            const activa = StudentPortalMapper.toMateria({ ...dto, codigoEstadoMatricula: 'A', nombreEstadoMatricula: 'Activa', esMatriculaActiva: true })!;
            expect(activa.esMatriculaActiva).toBe(true);
            const ausente = StudentPortalMapper.toMateria(dto)!;
            expect(ausente.codigoEstadoMatricula).toBeNull();
            expect(ausente.nombreEstadoMatricula).toBeNull();
            expect(ausente.esMatriculaActiva).toBeNull();
        });

        it('no inventa codigo, docente, aula, horario, creditos ni indicadores de asistencia', () => {
            const materia = StudentPortalMapper.toMateria(dto)!;
            expect(materia.codigo).toBeNull();
            expect(materia.docente).toBeNull();
            expect(materia.aula).toBeNull();
            expect(materia.horario).toBeNull();
            expect(materia.creditos).toBeNull();
            expect(materia.indicadores).toBeNull();
            expect(materia.estado).toBeNull();
            expect(JSON.stringify(materia)).not.toContain('NaN');
        });

        it('varios grupos de una misma asignatura producen identidades compuestas distintas', () => {
            const materias = StudentPortalMapper.toMaterias([
                dto,
                { ...dto, idGrupo: GRUPO_2, nombreGrupo: 'Grupo 002' },
            ]);
            expect(materias).toHaveLength(2);
            expect(materias[0].id).toBe(materias[1].id);
            expect(new Set(materias.map((m) => m.claveGrupo)).size).toBe(2);
        });

        it('descarta filas sin UUID valido para que ninguna ruta se arme con undefined', () => {
            const materias = StudentPortalMapper.toMaterias([
                { ...dto, idAsignatura: undefined as unknown as string },
                { ...dto, idAsignatura: 'undefined' },
                { ...dto, idGrupo: '' },
                dto,
            ]);
            expect(materias).toHaveLength(1);
            expect(materias[0].id).toBe(ASIGNATURA);
        });

        it('usa un texto honesto cuando falta el nombre', () => {
            const materia = StudentPortalMapper.toMateria({ ...dto, nombreAsignatura: '  ', nombreGrupo: '' })!;
            expect(materia.nombre).toBe(NO_INFORMADO);
            expect(materia.grupo).toBe(NO_INFORMADO);
        });

        it('tolera una respuesta sin datos', () => {
            expect(StudentPortalMapper.toMaterias(undefined)).toEqual([]);
            expect(StudentPortalMapper.toMaterias(null)).toEqual([]);
        });

        it('mapea las horas y sesiones programadas del grupo que entrega el backend', () => {
            const materia = StudentPortalMapper.toMateria({ ...dto, horasProgramadas: 8.97, sesionesProgramadas: 5 })!;
            expect(materia.horasProgramadas).toBe(8.97);
            expect(materia.sesionesProgramadas).toBe(5);

            const sinSesiones = StudentPortalMapper.toMateria({ ...dto, horasProgramadas: 0, sesionesProgramadas: 0 })!;
            expect(sinSesiones.horasProgramadas).toBe(0);
            expect(sinSesiones.sesionesProgramadas).toBe(0);
        });

        it('sin carga horaria o con un valor inválido deja null, nunca un cero inventado', () => {
            const ausente = StudentPortalMapper.toMateria(dto)!;
            expect(ausente.horasProgramadas).toBeNull();
            expect(ausente.sesionesProgramadas).toBeNull();

            for (const invalido of [null, -1, Number.NaN, Number.POSITIVE_INFINITY, '8' as unknown as number]) {
                const materia = StudentPortalMapper.toMateria({ ...dto, horasProgramadas: invalido, sesionesProgramadas: invalido })!;
                expect(materia.horasProgramadas, String(invalido)).toBeNull();
                expect(materia.sesionesProgramadas, String(invalido)).toBeNull();
            }
        });
    });

    describe('horarios (HorarioEstudianteDTO real)', () => {
        const dto: HorarioEstudianteApiDto = {
            id: 'b1b2b3b4-0000-4000-8000-000000000001',
            idEstudiante: 'c1c2c3c4-0000-4000-8000-000000000001',
            idGrupo: GRUPO,
            codigoMateria: 'ARQ-01',
            nombreMateria: 'Arquitectura de Software',
            grupo: 'G1',
            dia: 'MIERCOLES',
            horaInicio: '08:00:00',
            horaFin: '10:00:00',
            docente: 'Ana Gómez',
        };

        it('normaliza dia (con o sin tilde, cualquier capitalizacion) y horas a HH:mm', () => {
            const h = StudentPortalMapper.toHorario(dto)!;
            expect(h.dia).toBe('Miércoles');
            expect(h.horaInicio).toBe('08:00');
            expect(h.horaFin).toBe('10:00');
            expect(h.docente).toBe('Ana Gómez');
            expect(h.aula).toBeNull();
        });

        it('reconoce el sabado y las demas variantes de dia', () => {
            expect(normalizeDia('SABADO')).toBe('Sábado');
            expect(normalizeDia('Sábado')).toBe('Sábado');
            expect(normalizeDia('lunes')).toBe('Lunes');
            expect(normalizeDia('DOMINGO')).toBeNull();
            expect(normalizeDia(undefined)).toBeNull();
        });

        it('acepta LocalTime como texto con o sin segundos y como arreglo [h, m]', () => {
            expect(normalizeLocalTime('08:00')).toBe('08:00');
            expect(normalizeLocalTime('14:30:00')).toBe('14:30');
            expect(normalizeLocalTime([7, 5])).toBe('07:05');
            expect(normalizeLocalTime('25:00')).toBeNull();
            expect(normalizeLocalTime('abc')).toBeNull();
            expect(normalizeLocalTime(null)).toBeNull();
        });

        it('descarta filas con dia u hora irreconocibles en vez de inventarlos', () => {
            const horarios = StudentPortalMapper.toHorarios([
                dto,
                { ...dto, id: 'b1b2b3b4-0000-4000-8000-000000000002', dia: 'DOMINGO' },
                { ...dto, id: 'b1b2b3b4-0000-4000-8000-000000000003', horaInicio: 'x' },
            ]);
            expect(horarios).toHaveLength(1);
        });

        it('mapea las sesiones de lunes a sabado en el formato real del backend, sin NaN ni undefined', () => {
            const dias = ['LUNES', 'MARTES', 'MIERCOLES', 'JUEVES', 'VIERNES', 'SABADO'];
            const horarios = StudentPortalMapper.toHorarios(dias.map((dia, i) => ({ ...dto, id: `b1b2b3b4-0000-4000-8000-00000000010${i}`, dia, horaInicio: '07:00:00', horaFin: '09:30:00' })));

            expect(horarios.map((h) => h.dia)).toEqual(['Lunes', 'Martes', 'Miércoles', 'Jueves', 'Viernes', 'Sábado']);
            horarios.forEach((h) => {
                expect(h.horaInicio).toBe('07:00');
                expect(h.horaFin).toBe('09:30');
                expect(JSON.stringify(h)).not.toMatch(/NaN|undefined/);
            });
        });

        it('sin filas devuelve una lista vacia y no inventa horarios', () => {
            expect(StudentPortalMapper.toHorarios([])).toEqual([]);
        });

        it('un docente vacio queda null (no se inventa)', () => {
            expect(StudentPortalMapper.toHorario({ ...dto, docente: ' ' })!.docente).toBeNull();
        });
    });

    describe('sesiones (SesionMateriaEstudianteDTO real)', () => {
        const formato = (utc: string) => ({ date: utc.slice(0, 10), time: utc.slice(11, 16) });
        const dto: SesionMateriaEstudianteApiDto = {
            id: 'd1d2d3d4-0000-4000-8000-000000000001',
            nombre: 'Introducción',
            numero: 1,
            codigo: 'SES-01',
            numeroSemana: 1,
            idGrupo: GRUPO,
            codigoGrupo: 'G1',
            nombreGrupo: 'Grupo 001',
            fechaHoraInicio: '2026-10-19T13:00:00Z',
            fechaHoraFin: '2026-10-19T15:00:00Z',
        };

        it('con instante UTC explicito lo presenta con el formateador de zona y conserva el instante', () => {
            const s = StudentPortalMapper.toSesion(dto, ASIGNATURA, formato)!;
            expect(s.temporalidad).toBe('UTC');
            expect(s.fechaHoraInicioUtc).toBe('2026-10-19T13:00:00Z');
            expect(s.fecha).toBe('2026-10-19');
            expect(s.horario).toBe('13:00 - 15:00');
            expect(s.materiaId).toBe(ASIGNATURA);
            expect(s.grupoId).toBe(GRUPO);
            expect(s.tema).toBe('Introducción');
            expect(s.numeroSesion).toBe(1);
        });

        describe('sesión cancelada (HU047, CULM-001 B.1)', () => {
            const cancelacion = {
                tipo: 'DOCENTE' as const,
                motivo: 'Incapacidad médica del docente',
                nombreFestivo: null,
                fechaCancelacionUtc: '2026-10-19T12:00:00Z',
            };

            it('B1-F-24 mapea estado y cancelacion; sin ellos asume PROGRAMADA sin cancelación', () => {
                const programada = StudentPortalMapper.toSesion(dto, ASIGNATURA, formato)!;
                expect(programada.estado).toBe('PROGRAMADA');
                expect(programada.cancelacion).toBeNull();

                const cancelada = StudentPortalMapper.toSesion({ ...dto, estado: 'CANCELADA', cancelacion, estadoAsistencia: 'NO_DISPONIBLE' }, ASIGNATURA, formato)!;
                expect(cancelada.estado).toBe('CANCELADA');
                expect(cancelada.cancelacion).toEqual(cancelacion);
            });

            it('B1-F-24 una sesión cancelada nunca es reclamable aunque el dto lo insinúe', () => {
                const s = StudentPortalMapper.toSesion({ ...dto, estado: 'CANCELADA', cancelacion, estadoAsistencia: 'AUSENTE', reclamable: true }, ASIGNATURA, formato)!;
                expect(s.reclamable).toBe(false);
            });

            it('B1-F-24 el dto sin codigo (ya no lo entrega el backend) no rompe el mapeo', () => {
                const { codigo: _omitido, ...sinCodigo } = dto;
                const s = StudentPortalMapper.toSesion({ ...sinCodigo, nombre: '' } as SesionMateriaEstudianteApiDto, ASIGNATURA, formato)!;
                expect(s.tema).toBe('Sesión 1');
            });
        });

        it('convierte un offset a UTC antes de formatear', () => {
            const s = StudentPortalMapper.toSesion({ ...dto, fechaHoraInicio: '2026-10-19T08:00:00-05:00', fechaHoraFin: '2026-10-19T10:00:00-05:00' }, ASIGNATURA, formato)!;
            expect(s.fechaHoraInicioUtc).toBe('2026-10-19T13:00:00Z');
            expect(s.horario).toBe('13:00 - 15:00');
        });

        it('APP-04: usa fechaHoraInicioUtc/FinUtc del backend aunque la hora v1 venga sin zona', () => {
            const s = StudentPortalMapper.toSesion({
                ...dto,
                fechaHoraInicio: '2026-08-17T13:00:00',
                fechaHoraFin: '2026-08-17T15:00:00',
                fechaHoraInicioUtc: '2026-08-17T13:00:00Z',
                fechaHoraFinUtc: '2026-08-17T15:00:00Z',
                estadoTemporal: 'CONFIRMADA',
            }, ASIGNATURA, (utc: string) => ({ date: utc.slice(0, 10), time: utc === '2026-08-17T13:00:00Z' ? '08:00' : '10:00' }))!;
            expect(s.temporalidad).toBe('UTC');
            expect(s.fechaHoraInicioUtc).toBe('2026-08-17T13:00:00Z');
            expect(s.horario).toBe('08:00 - 10:00');
        });

        it('APP-04: procedencia INDETERMINADA (sin instantes UTC) sigue sin reinterpretarse', () => {
            const s = StudentPortalMapper.toSesion({
                ...dto,
                fechaHoraInicio: '2026-10-13T08:00:00',
                fechaHoraFin: '2026-10-13T10:00:00',
                fechaHoraInicioUtc: null,
                fechaHoraFinUtc: null,
                estadoTemporal: 'INDETERMINADA',
            }, ASIGNATURA, () => {
                throw new Error('no debe formatear instantes sin zona');
            })!;
            expect(s.temporalidad).toBe('SIN_ZONA');
            expect(s.fechaHoraInicioUtc).toBeUndefined();
        });

        it('una hora sin zona (LocalDateTime actual) NO se reinterpreta: se muestra tal cual y se marca SIN_ZONA', () => {
            const s = StudentPortalMapper.toSesion({ ...dto, fechaHoraInicio: '2026-10-19T13:00:00', fechaHoraFin: '2026-10-19T15:00:00' }, ASIGNATURA, () => {
                throw new Error('no debe formatear instantes sin zona');
            })!;
            expect(s.temporalidad).toBe('SIN_ZONA');
            expect(s.fechaHoraInicioUtc).toBeUndefined();
            expect(s.fecha).toBe('2026-10-19');
            expect(s.horario).toBe('13:00 - 15:00');
        });

        it('sin fecha valida muestra "No informado" y no revienta', () => {
            const s = StudentPortalMapper.toSesion({ ...dto, fechaHoraInicio: 'basura', fechaHoraFin: '' }, ASIGNATURA, formato)!;
            expect(s.fecha).toBe(NO_INFORMADO);
            expect(s.horario).toBe(NO_INFORMADO);
        });

        it('un DTO sin campos de asistencia (backend anterior) queda NO_DISPONIBLE y jamas se asume AUSENTE ni reclamable', () => {
            const s = StudentPortalMapper.toSesion(dto, ASIGNATURA, formato)!;
            expect(s.estadoAsistencia).toBe('NO_DISPONIBLE');
            expect(s.solicitudRevision).toBeNull();
            expect(s.reclamable).toBe(false);
        });

        it('solo acepta un estado de asistencia explicito y conocido; lo demas es NO_DISPONIBLE', () => {
            const estado = (valor: string | null | undefined) => StudentPortalMapper.toSesion({ ...dto, estadoAsistencia: valor }, ASIGNATURA, formato)!.estadoAsistencia;
            expect(estado('PRESENTE')).toBe('PRESENTE');
            expect(estado('AUSENTE')).toBe('AUSENTE');
            expect(estado('JUSTIFICADA')).toBe('JUSTIFICADA');
            expect(estado('RETARDO')).toBe('RETARDO');
            expect(estado('NO_DISPONIBLE')).toBe('NO_DISPONIBLE');
            expect(estado('ausente')).toBe('NO_DISPONIBLE');
            expect(estado('XYZ')).toBe('NO_DISPONIBLE');
            expect(estado(null)).toBe('NO_DISPONIBLE');
        });

        it('NO_DISPONIBLE no es AUSENTE aunque el backend marque reclamable', () => {
            const s = StudentPortalMapper.toSesion({ ...dto, estadoAsistencia: 'NO_DISPONIBLE', reclamable: true }, ASIGNATURA, formato)!;
            expect(s.estadoAsistencia).toBe('NO_DISPONIBLE');
            expect(s.reclamable).toBe(false);
        });

        it('reclamable exige la pista del backend, un estado AUSENTE/RETARDO/PARCIAL y ninguna solicitud previa', () => {
            const sesion = (parcial: Partial<SesionMateriaEstudianteApiDto>) => StudentPortalMapper.toSesion({ ...dto, ...parcial }, ASIGNATURA, formato)!;
            expect(sesion({ estadoAsistencia: 'AUSENTE', reclamable: true }).reclamable).toBe(true);
            expect(sesion({ estadoAsistencia: 'RETARDO', reclamable: true }).reclamable).toBe(true);
            // SUPUESTO-B-15 (CERT-CULM001): varias tomas con alguna ausente.
            expect(sesion({ estadoAsistencia: 'PARCIAL', reclamable: true }).estadoAsistencia).toBe('PARCIAL');
            expect(sesion({ estadoAsistencia: 'PARCIAL', reclamable: true }).reclamable).toBe(true);
            expect(sesion({ estadoAsistencia: 'PARCIAL', reclamable: false }).reclamable).toBe(false);
            expect(sesion({ estadoAsistencia: 'AUSENTE', reclamable: false }).reclamable).toBe(false);
            expect(sesion({ estadoAsistencia: 'AUSENTE' }).reclamable).toBe(false);
            expect(sesion({ estadoAsistencia: 'PRESENTE', reclamable: true }).reclamable).toBe(false);
            expect(sesion({ estadoAsistencia: 'JUSTIFICADA', reclamable: true }).reclamable).toBe(false);
            expect(sesion({ estadoAsistencia: 'AUSENTE', reclamable: true, estadoSolicitudRevision: 'pendiente' }).reclamable).toBe(false);
        });

        it('traduce el estado de solicitud del catalogo y no oculta uno desconocido', () => {
            const solicitud = (valor: string | null | undefined) => StudentPortalMapper.toSesion({ ...dto, estadoSolicitudRevision: valor }, ASIGNATURA, formato)!.solicitudRevision;
            expect(solicitud('pendiente')).toBe('PENDIENTE');
            expect(solicitud('Aceptada')).toBe('APROBADA');
            expect(solicitud('rechazada')).toBe('RECHAZADA');
            expect(solicitud('Retirada')).toBe('RETIRADA');
            expect(solicitud('DESCONOCIDO')).toBe('DESCONOCIDA');
            expect(solicitud(null)).toBeNull();
            expect(solicitud('   ')).toBeNull();
        });

        it('el aviso de filas descartadas no registra valores de las filas', () => {
            const warn = vi.spyOn(console, 'warn').mockReturnValue(undefined);
            StudentPortalMapper.toSesiones([{ ...dto, id: 'undefined', nombre: 'DATO PRIVADO' }, dto], ASIGNATURA, formato);
            expect(warn).toHaveBeenCalledTimes(1);
            const serializado = JSON.stringify(vi.mocked(warn).mock.lastCall);
            expect(serializado).toContain('1 de 2 sesiones');
            expect(serializado).toContain('nombre');
            expect(serializado).not.toContain('DATO PRIVADO');
        });

        it('descarta sesiones sin UUID valido', () => {
            expect(StudentPortalMapper.toSesiones([{ ...dto, id: 'undefined' }, dto], ASIGNATURA, formato)).toHaveLength(1);
        });
    });
});

describe('StudentPortalMapper: puntos de control (minutos y tomas)', () => {
    const formato = (utc: string) => ({ date: utc.slice(0, 10), time: utc.slice(11, 16) });
    const ASIG = 'a1a2a3a4-0000-4000-8000-000000000001';
    const TOMA_1 = 'b1b2b3b4-0000-4000-8000-000000000001';
    const TOMA_2 = 'b1b2b3b4-0000-4000-8000-000000000002';
    const dto: SesionMateriaEstudianteApiDto = {
        id: 'd1d2d3d4-0000-4000-8000-000000000001', nombre: 'Introducción', numero: 1, numeroSemana: 1,
        idGrupo: 'c1c2c3c4-0000-4000-8000-000000000001', codigoGrupo: 'G1', nombreGrupo: 'Grupo 001',
        fechaHoraInicio: '2026-10-19T13:00:00Z', fechaHoraFin: '2026-10-19T15:00:00Z',
        estadoAsistencia: 'PARCIAL', reclamable: true,
        minutosSesion: 120, minutosAsistidos: 40, minutosFalta: 80, minutosExcusa: 0, minutosSinRegistro: 0,
        tomas: [
            { idToma: TOMA_1, numero: 1, fechaPuntoControlUtc: '2026-10-19T13:00:00Z', estado: 'PRESENTE', reclamable: false,
                idSolicitudRevision: null, estadoSolicitudRevision: null, resultadoAprobacion: null },
            { idToma: TOMA_2, numero: 2, fechaPuntoControlUtc: '2026-10-19T13:40:00Z', estado: 'AUSENTE', reclamable: true,
                idSolicitudRevision: null, estadoSolicitudRevision: null, resultadoAprobacion: null },
        ],
    };

    it('mapea los minutos que entrega el backend y las tomas con su hora presentada', () => {
        const s = StudentPortalMapper.toSesion(dto, ASIG, formato)!;
        expect(s.minutosSesion).toBe(120);
        expect(s.minutosAsistidos).toBe(40);
        expect(s.minutosFalta).toBe(80);
        expect(s.tomas.map((t) => [t.numero, t.horaPuntoControl, t.estado, t.reclamable])).toEqual([
            [1, '13:00', 'PRESENTE', false],
            [2, '13:40', 'AUSENTE', true],
        ]);
        expect(s.reclamable).toBe(true);
    });

    it('sin tomas ni minutos (backend anterior o sesión cancelada) deja tomas vacías y minutos null', () => {
        const s = StudentPortalMapper.toSesion({ ...dto, minutosSesion: null, minutosAsistidos: undefined, tomas: undefined }, ASIG, formato)!;
        expect(s.tomas).toEqual([]);
        expect(s.minutosSesion).toBeNull();
        expect(s.minutosAsistidos).toBeNull();
    });

    it('con tomas, la sesión es reclamable solo si alguna toma lo es, aunque otra tenga solicitud', () => {
        const conSolicitud = { ...dto.tomas![1], reclamable: false, idSolicitudRevision: 'sol-1', estadoSolicitudRevision: 'PENDIENTE' };
        const s = StudentPortalMapper.toSesion({ ...dto, estadoSolicitudRevision: 'pendiente', tomas: [dto.tomas![0], conSolicitud] }, ASIG, formato)!;
        expect(s.reclamable).toBe(false);
        const otra = StudentPortalMapper.toSesion({ ...dto, estadoSolicitudRevision: 'pendiente' }, ASIG, formato)!;
        expect(otra.reclamable).toBe(true);
    });

    it('el estado y el resultado de la solicitud de una toma se normalizan; lo desconocido no se inventa', () => {
        const toma = (parcial: object) => StudentPortalMapper.toSesion({ ...dto, tomas: [{ ...dto.tomas![1], ...parcial }] }, ASIG, formato)!.tomas[0];
        const aprobada = toma({ reclamable: false, idSolicitudRevision: 'sol-1', estadoSolicitudRevision: 'APROBADA', resultadoAprobacion: 'PRESENTE' });
        expect(aprobada.estadoSolicitudRevision).toBe('APROBADA');
        expect(aprobada.resultadoAprobacion).toBe('PRESENTE');
        expect(aprobada.idSolicitudRevision).toBe('sol-1');
        expect(toma({ estadoSolicitudRevision: 'RARO' }).estadoSolicitudRevision).toBeNull();
        expect(toma({ resultadoAprobacion: 'OTRO' }).resultadoAprobacion).toBeNull();
        expect(toma({ estado: 'RARO' }).estado).toBe('SIN_REGISTRO');
    });

    it('una toma presente nunca es reclamable y una toma sin UUID válido se descarta', () => {
        const s = StudentPortalMapper.toSesion({ ...dto, tomas: [{ ...dto.tomas![0], reclamable: true }, { ...dto.tomas![1], idToma: 'no-uuid' }] }, ASIG, formato)!;
        expect(s.tomas).toHaveLength(1);
        expect(s.tomas[0].reclamable).toBe(false);
    });

    describe('resumen del tablero (CIERRE-W2B)', () => {
        it('conserva las cuatro cifras del backend sin recalcularlas', () => {
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: 3, materiasEnRiesgo: 1, totalHorasFalta: 4.5, totalCreditos: 9 }))
                .toEqual({ totalMaterias: 3, materiasEnRiesgo: 1, totalHorasFalta: 4.5, totalCreditos: 9 });
        });

        it('un riesgo nulo o invalido queda en null (sin umbrales: no es un cero)', () => {
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: 2, materiasEnRiesgo: null, totalHorasFalta: 0, totalCreditos: 6 })?.materiasEnRiesgo).toBeNull();
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: 2, materiasEnRiesgo: -1, totalHorasFalta: 0, totalCreditos: 6 })?.materiasEnRiesgo).toBeNull();
        });

        it('cero es un valor real y se conserva', () => {
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: 0, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 0 }))
                .toEqual({ totalMaterias: 0, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 0 });
        });

        it('un cuerpo ausente o con cifras que no son numeros validos devuelve null (nunca ceros inventados)', () => {
            expect(StudentPortalMapper.toResumenMaterias(null)).toBeNull();
            expect(StudentPortalMapper.toResumenMaterias(undefined)).toBeNull();
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: NaN, materiasEnRiesgo: 0, totalHorasFalta: 0, totalCreditos: 0 })).toBeNull();
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: 1, materiasEnRiesgo: 0, totalHorasFalta: -2, totalCreditos: 0 })).toBeNull();
            expect(StudentPortalMapper.toResumenMaterias({ totalMaterias: 1, materiasEnRiesgo: 0, totalHorasFalta: 0 } as never)).toBeNull();
        });
    });
});
