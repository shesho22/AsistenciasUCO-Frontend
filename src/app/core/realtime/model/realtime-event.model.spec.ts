import { AsistenciaQrRegistradaPayload, AsistenciaQrRotadoPayload, REALTIME_EVENT_TYPE, SesionCanceladaRealtimePayload, SesionManualCreadaRealtimePayload, SesionSolicitudRechazadaRealtimePayload, AlertaInasistenciaRealtimePayload, RevisionCancelacionCreadaRealtimePayload, RevisionCancelacionDecididaRealtimePayload, RevisionCancelacionResueltaRealtimePayload, RevisionCancelacionReasignadaRealtimePayload, ReclamoRadicadoRealtimePayload, ReclamoRetiradoRealtimePayload, ReclamoResueltoRealtimePayload, EstudianteRetiradoRealtimePayload, isValidRealtimeEvent, } from './realtime-event.model';

describe('REALTIME_EVENT_TYPE (CULM-001 B.1)', () => {
    it('B1-F-05 declara SESION_CANCELADA con su payload tipado sin motivo', () => {
        const payload: SesionCanceladaRealtimePayload = {
            grupo: 'grp-1',
            sesion: 'ses-1',
            tipo: 'DOCENTE',
            fechaHoraInicioUtc: '2026-11-10T13:00:00Z',
        };

        expect(REALTIME_EVENT_TYPE.SESION_CANCELADA).toBe('SESION_CANCELADA');
        expect(Object.keys(payload)).not.toContain('motivo');
    });
});

describe('REALTIME_EVENT_TYPE (CULM-001 / DEC-064)', () => {
    it('declara SESION_MANUAL_CREADA con su payload tipado y SESION_CANCELADA admite tipo COORDINADOR', () => {
        const manual: SesionManualCreadaRealtimePayload = {
            grupo: 'grp-1',
            sesion: 'ses-9',
            fechaHoraInicio: '2026-11-10T13:00:00Z',
            docente: 'Ana Pérez',
        };
        const cancelada: SesionCanceladaRealtimePayload = {
            grupo: 'grp-1',
            sesion: 'ses-9',
            tipo: 'COORDINADOR',
            fechaHoraInicioUtc: null,
        };

        expect(REALTIME_EVENT_TYPE.SESION_MANUAL_CREADA).toBe('SESION_MANUAL_CREADA');
        expect(Object.keys(manual).sort()).toEqual(['docente', 'fechaHoraInicio', 'grupo', 'sesion']);
        expect(cancelada.tipo).toBe('COORDINADOR');
    });
});

describe('REALTIME_EVENT_TYPE (CULM-001 B.2)', () => {
    it('B2-F-03 declara los eventos de tomas y QR con sus payloads tipados', () => {
        expect(REALTIME_EVENT_TYPE.TOMA_ABIERTA).toBe('TOMA_ABIERTA');
        expect(REALTIME_EVENT_TYPE.TOMA_CERRADA).toBe('TOMA_CERRADA');
        expect(REALTIME_EVENT_TYPE.ASISTENCIA_QR_ROTADO).toBe('ASISTENCIA_QR_ROTADO');
        expect(REALTIME_EVENT_TYPE.ASISTENCIA_QR_REGISTRADA).toBe('ASISTENCIA_QR_REGISTRADA');
        expect(REALTIME_EVENT_TYPE.ASISTENCIAS_TOMA_ACTUALIZADAS).toBe('ASISTENCIAS_TOMA_ACTUALIZADAS');

        const rotado: AsistenciaQrRotadoPayload = {
            grupo: 'g',
            sesion: 's',
            toma: 't',
            pin: '482913',
            urlAsistencia: 'https://x/app/asistencia/qr?t=a',
            qrPngBase64: 'iVBOR',
            fechaRotacionUtc: '2026-11-10T13:01:00Z',
            fechaExpiracionUtc: '2026-11-10T13:01:10Z',
            rotacionSegundos: 60,
        };
        const registrada: AsistenciaQrRegistradaPayload = { grupo: 'g', sesion: 's', toma: 't', estudiante: 'e', totalPresentes: 3 };
        expect(rotado.pin).toBe('482913');
        expect(registrada.totalPresentes).toBe(3);
    });
});

describe('REALTIME_EVENT_TYPE (ATA D10)', () => {
    it('declara FALTA_SESION_AVISADA', () => {
        expect(REALTIME_EVENT_TYPE.FALTA_SESION_AVISADA).toBe('FALTA_SESION_AVISADA');
    });
});

describe('REALTIME_EVENT_TYPE (CULM-001 C.1)', () => {
    it('C-F-16 declara los eventos de alertas y revisiones de cancelación', () => {
        expect(REALTIME_EVENT_TYPE.ALERTA_INASISTENCIA).toBe('ALERTA_INASISTENCIA');
        expect(REALTIME_EVENT_TYPE.REVISION_CANCELACION_CREADA).toBe('REVISION_CANCELACION_CREADA');
        expect(REALTIME_EVENT_TYPE.REVISION_CANCELACION_DECIDIDA).toBe('REVISION_CANCELACION_DECIDIDA');
        expect(REALTIME_EVENT_TYPE.REVISION_CANCELACION_RESUELTA).toBe('REVISION_CANCELACION_RESUELTA');
        expect(REALTIME_EVENT_TYPE.REVISION_CANCELACION_REASIGNADA).toBe('REVISION_CANCELACION_REASIGNADA');

        const alertaPayload: AlertaInasistenciaRealtimePayload = {
            grupo: 'grp-1',
            alerta: 'alt-1',
            estudianteGrupo: 'eg-1',
            tipo: 'ADVERTENCIA',
            porcentajeInasistencia: 16,
            umbral: 15,
        };
        expect(alertaPayload.grupo).toBe('grp-1');

        const revisionCreada: RevisionCancelacionCreadaRealtimePayload = {
            grupo: 'grp-1',
            revision: 'rev-1',
            estudianteGrupo: 'eg-1',
            estado: 'PENDIENTE_DOCENTE',
        };
        expect(revisionCreada.estado).toBe('PENDIENTE_DOCENTE');

        const revisionDecidida: RevisionCancelacionDecididaRealtimePayload = {
            grupo: 'grp-1',
            revision: 'rev-1',
            estudianteGrupo: 'eg-1',
            decision: 'PROPONER',
            estado: 'PROPUESTA',
            perfilResolutor: 'COORDINADOR',
        };
        expect(revisionDecidida.perfilResolutor).toBe('COORDINADOR');

        const revisionResuelta: RevisionCancelacionResueltaRealtimePayload = {
            grupo: 'grp-1',
            revision: 'rev-1',
            estudianteGrupo: 'eg-1',
            decision: 'APROBAR',
            estado: 'APROBADA',
            cambioMatricula: true,
        };
        expect(revisionResuelta.cambioMatricula).toBe(true);

        const revisionReasignada: RevisionCancelacionReasignadaRealtimePayload = {
            grupo: 'grp-1',
            revision: 'rev-1',
            estudianteGrupo: 'eg-1',
            perfilResolutor: 'DECANO',
        };
        expect(revisionReasignada.perfilResolutor).toBe('DECANO');
    });

    it('C-F-17 isValidRealtimeEvent valida la estructura del evento', () => {
        expect(isValidRealtimeEvent(null)).toBe(false);
        expect(isValidRealtimeEvent({})).toBe(false);
        expect(isValidRealtimeEvent({
            eventId: 'evt-1',
            type: 'ALERTA_INASISTENCIA',
            occurredAt: '2026-11-08T10:00:00Z',
            correlationId: null,
            payload: { grupo: 'grp-1' },
        })).toBe(true);
    });
});

describe('REALTIME_EVENT_TYPE (ATA D6)', () => {
    it('declara SESION_SOLICITUD_RECHAZADA con el mismo payload que SESION_SOLICITUD_CREADA', () => {
        const payload: SesionSolicitudRechazadaRealtimePayload = {
            grupo: 'grp-1',
            sesion: 'ses-3',
            fechaHoraInicio: '2026-11-20T13:00:00Z',
            docente: 'Ana Pérez',
        };

        expect(REALTIME_EVENT_TYPE.SESION_SOLICITUD_RECHAZADA).toBe('SESION_SOLICITUD_RECHAZADA');
        expect(Object.keys(payload).sort()).toEqual(['docente', 'fechaHoraInicio', 'grupo', 'sesion']);
    });
});

describe('REALTIME_EVENT_TYPE (H-39, contrato de eventos 1.1.0)', () => {
    it('declara los eventos de reclamo y de retiro de matrícula con sus payloads tipados (solo ids)', () => {
        const radicado: ReclamoRadicadoRealtimePayload = { grupo: 'grp-1', sesion: 'ses-1' };
        const retirado: ReclamoRetiradoRealtimePayload = { grupo: 'grp-1', reclamo: 'rec-1' };
        const resuelto: ReclamoResueltoRealtimePayload = { grupo: 'grp-1', reclamo: 'rec-1', decision: 'APROBADA' };
        const retiro: EstudianteRetiradoRealtimePayload = { grupo: 'grp-1', estudiante: 'est-1' };

        expect(REALTIME_EVENT_TYPE.RECLAMO_ASISTENCIA_RADICADO).toBe('RECLAMO_ASISTENCIA_RADICADO');
        expect(REALTIME_EVENT_TYPE.RECLAMO_ASISTENCIA_RETIRADO).toBe('RECLAMO_ASISTENCIA_RETIRADO');
        expect(REALTIME_EVENT_TYPE.RECLAMO_ASISTENCIA_RESUELTO).toBe('RECLAMO_ASISTENCIA_RESUELTO');
        expect(REALTIME_EVENT_TYPE.ESTUDIANTE_RETIRADO).toBe('ESTUDIANTE_RETIRADO');
        expect(Object.keys(radicado)).toEqual(['grupo', 'sesion']);
        expect(Object.keys(retirado)).toEqual(['grupo', 'reclamo']);
        expect(Object.keys(resuelto)).toEqual(['grupo', 'reclamo', 'decision']);
        expect(Object.keys(retiro)).toEqual(['grupo', 'estudiante']);
    });
});
