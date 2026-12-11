import { rotuloSesionNoCancelada, CancelacionSesion, EstadoSesion, detalleCancelacion, estaCancelada, estaPendienteAprobacion, estaRechazada, marcarSesionAprobada, marcarSesionCancelada, SolicitudSesionInfo, } from './sesion-estado.model';

interface Fila {
    id: string;
    estado?: EstadoSesion;
    cancelacion?: CancelacionSesion | null;
}

describe('sesion-estado.model (CULM-001 B.1)', () => {
    const docente: CancelacionSesion = {
        tipo: 'DOCENTE',
        motivo: 'Incapacidad médica del docente',
        nombreFestivo: null,
        fechaCancelacionUtc: '2026-11-10T14:00:00Z',
    };
    const festivo: CancelacionSesion = {
        tipo: 'FESTIVO',
        motivo: null,
        nombreFestivo: 'San José',
        fechaCancelacionUtc: null,
    };

    it('B1-F-06 estaCancelada solo es verdadero con estado CANCELADA', () => {
        expect(estaCancelada({ estado: 'CANCELADA' })).toBe(true);
        expect(estaCancelada({ estado: 'PROGRAMADA' })).toBe(false);
        expect(estaCancelada({})).toBe(false);
        expect(estaCancelada(null)).toBe(false);
        expect(estaCancelada(undefined)).toBe(false);
    });

    it('B1-F-06 detalleCancelacion muestra el motivo del docente o "Día festivo: <nombre>"', () => {
        expect(detalleCancelacion(docente)).toBe('Incapacidad médica del docente');
        expect(detalleCancelacion(festivo)).toBe('Día festivo: San José');
        expect(detalleCancelacion({ ...festivo, nombreFestivo: null })).toBe('Día festivo');
        expect(detalleCancelacion({ ...docente, motivo: null })).toBe('');
        expect(detalleCancelacion(null)).toBe('');
        expect(detalleCancelacion(undefined)).toBe('');
    });

    it('DEC-081 detalleCancelacion muestra el motivo del receso tal como lo entrega el backend (sin tratar «festivo»)', () => {
        const receso: CancelacionSesion = { tipo: 'RECESO', motivo: 'Receso académico: Semana Santa', nombreFestivo: null, fechaCancelacionUtc: null };
        expect(detalleCancelacion(receso)).toBe('Receso académico: Semana Santa');
        expect(detalleCancelacion({ ...receso, motivo: null })).toBe('');
    });

    it('B1-F-07 marcarSesionCancelada actualiza solo la sesión indicada y no muta la lista original', () => {
        const lista: Fila[] = [
            { id: 'a', estado: 'PROGRAMADA', cancelacion: null },
            { id: 'b', estado: 'PROGRAMADA', cancelacion: null },
        ];

        const resultado = marcarSesionCancelada(lista, 'b', docente);

        expect(resultado[0]).toBe(lista[0]);
        expect(resultado[1]).toEqual({ id: 'b', estado: 'CANCELADA', cancelacion: docente });
        expect(lista[1].estado).toBe('PROGRAMADA');
    });

    it('B1-F-07 una sesión ya cancelada conserva su cancelación (el SSE no trae el motivo)', () => {
        const lista: Fila[] = [{ id: 'b', estado: 'CANCELADA', cancelacion: docente }];

        const resultado = marcarSesionCancelada(lista, 'b', { ...docente, motivo: null });

        expect(resultado).toBe(lista);
    });

    it('B1-F-07 un identificador desconocido deja la lista intacta', () => {
        const lista: Fila[] = [{ id: 'a', estado: 'PROGRAMADA', cancelacion: null }];

        expect(marcarSesionCancelada(lista, 'zzz', docente)).toBe(lista);
    });
});

describe('solicitud de sesión extraordinaria (DEC-065 (2))', () => {
    type Fila = {
        id: string;
    } & SolicitudSesionInfo;

    it('estaPendienteAprobacion reconoce el indicador, el estado PENDIENTE y rechaza el resto', () => {
        expect(estaPendienteAprobacion({ pendienteAprobacion: true })).toBe(true);
        expect(estaPendienteAprobacion({ estadoSolicitud: 'PENDIENTE' })).toBe(true);
        expect(estaPendienteAprobacion({ estadoSolicitud: 'APROBADA', pendienteAprobacion: false })).toBe(false);
        expect(estaPendienteAprobacion({ estadoSolicitud: null })).toBe(false);
        expect(estaPendienteAprobacion(null)).toBe(false);
        expect(estaPendienteAprobacion(undefined)).toBe(false);
    });

    it('estaRechazada solo es verdadera para RECHAZADA', () => {
        expect(estaRechazada({ estadoSolicitud: 'RECHAZADA' })).toBe(true);
        expect(estaRechazada({ estadoSolicitud: 'PENDIENTE' })).toBe(false);
        expect(estaRechazada(null)).toBe(false);
    });

    it('marcarSesionAprobada cambia solo la sesión pendiente y no muta la lista', () => {
        const lista: Fila[] = [{ id: 'a', estadoSolicitud: 'PENDIENTE', pendienteAprobacion: true }, { id: 'b' }];

        const nueva = marcarSesionAprobada(lista, 'a');

        expect(nueva[0]).toEqual({ id: 'a', estadoSolicitud: 'APROBADA', pendienteAprobacion: false });
        expect(nueva[1]).toBe(lista[1]);
        expect(lista[0].estadoSolicitud).toBe('PENDIENTE');
    });

    it('marcarSesionAprobada devuelve la misma lista si la sesión no existe o no está pendiente', () => {
        const lista: Fila[] = [{ id: 'a', estadoSolicitud: 'APROBADA' }];

        expect(marcarSesionAprobada(lista, 'zzz')).toBe(lista);
        expect(marcarSesionAprobada(lista, 'a')).toBe(lista);
    });
});

describe('rotuloSesionNoCancelada (FE-7)', () => {
    it('Dictada si la hora de fin ya pasó; Programada si es futura, falta o es inválida', () => {
        const ahora = Date.parse('2026-11-22T12:00:00');
        expect(rotuloSesionNoCancelada('2026-11-22T10:00:00', ahora)).toBe('Dictada');
        expect(rotuloSesionNoCancelada('2026-11-22T14:00:00', ahora)).toBe('Programada');
        expect(rotuloSesionNoCancelada(null, ahora)).toBe('Programada');
        expect(rotuloSesionNoCancelada('no es fecha', ahora)).toBe('Programada');
    });
});
