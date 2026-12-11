import { HttpErrorResponse } from '@angular/common/http';
import { classifyLoadError } from './load-error.util';

describe('classifyLoadError', () => {
    const http = (status: number, body: unknown = null) => new HttpErrorResponse({ status, error: body });

    it('distingue la autorizacion denegada (401/403) de un fallo recuperable', () => {
        expect(classifyLoadError(http(401)).kind).toBe('AUTORIZACION');
        expect(classifyLoadError(http(403)).kind).toBe('AUTORIZACION');
    });

    it('distingue la funcionalidad no implementada (501) de un fallo de servidor recuperable', () => {
        const estado = classifyLoadError(http(501));
        expect(estado.kind).toBe('NO_IMPLEMENTADO');
        expect(estado.titulo).toBe('Funcionalidad no disponible');
        expect(classifyLoadError(http(500)).kind).toBe('SERVIDOR');
        expect(classifyLoadError(http(503)).kind).toBe('SERVIDOR');
    });

    it('clasifica red y validacion sin depender del texto', () => {
        expect(classifyLoadError(http(0)).kind).toBe('RED');
        expect(classifyLoadError(http(400)).kind).toBe('VALIDACION');
    });

    it('usa el status cuando el error no es una respuesta HTTP de Angular', () => {
        const casos = [
            { status: 0, kind: 'RED' },
            { status: 400, kind: 'VALIDACION' },
            { status: 401, kind: 'AUTORIZACION' },
            { status: 403, kind: 'AUTORIZACION' },
            { status: 501, kind: 'NO_IMPLEMENTADO' },
            { status: 418, kind: 'SERVIDOR' },
        ] as const;

        for (const caso of casos) {
            expect(classifyLoadError({ status: caso.status }).kind).toBe(caso.kind);
        }
    });

    const envelope = (code: string) => ({
        timestamp: '2026-11-16T07:00:00Z',
        status: 403,
        error: 'Forbidden',
        code,
        message: 'texto que no se analiza',
        path: '/api/v1/x',
        correlationId: null,
    });

    it('HU178: el rol sin ámbito (KPI_001, KPI_003, KPI_004) es un estado controlado, no un fallo de servidor', () => {
        const casos = [
            { code: 'KPI_001', rol: 'COORDINADOR' },
            { code: 'KPI_003', rol: 'DECANO' },
            { code: 'KPI_004', rol: 'ADMINISTRADOR' },
        ] as const;

        for (const caso of casos) {
            const estado = classifyLoadError(http(403, envelope(caso.code)));
            expect(estado.kind, caso.code).toBe('SIN_AMBITO');
            expect(estado.rolSinAmbito, caso.code).toBe(caso.rol);
        }
        expect(classifyLoadError(http(403, envelope('FORBIDDEN'))).kind).toBe('AUTORIZACION');
    });

    describe('H-58: un recurso inexistente (404) no es un fallo de servidor', () => {
        it('con envelope RESOURCE_NOT_FOUND muestra el mensaje del backend', () => {
            const cuerpo = { ...envelope('RESOURCE_NOT_FOUND'), status: 404, message: 'El recurso solicitado no existe.' };
            const estado = classifyLoadError(http(404, cuerpo));
            expect(estado.kind).toBe('NO_ENCONTRADO');
            expect(estado.titulo).toBe('No encontrado');
            expect(estado.mensaje).toBe('El recurso solicitado no existe.');
            expect(estado.mensaje).not.toContain('Inténtalo de nuevo');
        });

        it('sin envelope (solo status 404) también es NO_ENCONTRADO, con un texto que no invita a reintentar', () => {
            const estado = classifyLoadError(http(404));
            expect(estado.kind).toBe('NO_ENCONTRADO');
            expect(estado.mensaje).not.toContain('Inténtalo de nuevo en unos minutos');
            const sinHttp = classifyLoadError({ status: 404 });
            expect(sinHttp.kind).toBe('NO_ENCONTRADO');
            expect(sinHttp.mensaje).toBe('La información solicitada no existe o no pertenece a su ámbito.');
        });
    });
});
