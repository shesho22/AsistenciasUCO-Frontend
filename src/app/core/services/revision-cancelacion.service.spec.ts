import { TestBed } from '@angular/core/testing';
import { HttpClientTestingModule, HttpTestingController } from '@angular/common/http/testing';
import { RevisionCancelacionService } from './revision-cancelacion.service';
import { environment } from '../../../environments/environment';
import { RevisionCancelacion, ResumenRevisionesPendientes } from '../models/revision-cancelacion.model';
import { ApiPageResponse } from '../api/models/api-page-response.model';
import { ApiDataResponse } from '../api/models/api-data-response.model';

describe('RevisionCancelacionService (CULM-001 C.1)', () => {
    let service: RevisionCancelacionService;
    let httpMock: HttpTestingController;

    const mockRevision: RevisionCancelacion = {
        id: 'rev-1',
        estado: 'PROPUESTA',
        nombreEstado: 'Propuesta de cancelación',
        requiereAccionDocente: false,
        requiereAccionResolutor: true,
        esResolutorActual: true,
        accionesPermitidas: ['APROBAR', 'RECHAZAR'],
        perfilResolutorActual: 'COORDINADOR',
        fechaEscalamientoUtc: null,
        estudiante: { id: 'est-1', nombreCompleto: 'Estudiante Ejemplo' },
        estadoMatricula: 'A',
        grupo: { id: 'grp-1', codigo: 1, nombre: 'G01' },
        asignatura: { id: 'asig-1', nombre: 'Bases de datos' },
        docente: { id: 'doc-1', nombreCompleto: 'Docente Titular' },
        programa: { id: 'prg-1', nombre: 'Ingeniería de Sistemas' },
        porcentajeCreacion: 21.43,
        porcentajeActual: 22.5,
        umbralPerdida: 20,
        horasFalta: 9,
        horasDictadas: 40,
        fechaCreacionUtc: '2026-11-08T10:00:00Z',
        decisionDocente: 'PROPONER',
        motivoDocente: 'Inasistencias reiteradas sin justificación',
        fechaDecisionDocenteUtc: '2026-11-08T10:05:00Z',
        decisionResolucion: null,
        motivoResolucion: null,
        resolutor: null,
        fechaResolucionUtc: null,
    };

    const mockPage: ApiPageResponse<RevisionCancelacion> = {
        exitoso: true,
        elementos: [mockRevision],
        numeroPagina: 1,
        tamanoPagina: 20,
        totalElementos: 1,
        totalPaginas: 1,
    };

    const mockData: ApiDataResponse<RevisionCancelacion> = {
        exitoso: true,
        datos: mockRevision,
        mensajeUsuario: 'Decisión registrada',
    };

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [HttpClientTestingModule],
            providers: [RevisionCancelacionService],
        });
        service = TestBed.inject(RevisionCancelacionService);
        httpMock = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        httpMock.verify();
    });

    it('C-F-05 decidir() hace PATCH /api/v1/docente/revisiones-cancelacion/{id}', () => {
        service.decidir('rev-1', { decision: 'PROPONER', motivo: 'Superó el 20%' }).subscribe((res) => {
            expect(res.datos.id).toBe('rev-1');
        });

        const req = httpMock.expectOne(`${environment.apiUrl}/docente/revisiones-cancelacion/rev-1`);
        expect(req.request.method).toBe('PATCH');
        expect(req.request.body).toEqual({ decision: 'PROPONER', motivo: 'Superó el 20%' });
        req.flush(mockData);
    });

    it('C-F-06 consultarCoordinador() hace GET /api/v1/coordinador/revisiones-cancelacion con filtros', () => {
        service.consultarCoordinador({ soloPendientes: true, programaId: 'prg-1', pagina: 1, tamano: 20 }).subscribe((res) => {
            expect(res.elementos).toHaveLength(1);
        });

        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/coordinador/revisiones-cancelacion`);
        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('soloPendientes')).toBe('true');
        expect(req.request.params.get('programaId')).toBe('prg-1');
        req.flush(mockPage);
    });

    it('C-F-07 resolverCoordinador() hace PATCH /api/v1/coordinador/revisiones-cancelacion/{id}', () => {
        service.resolverCoordinador('rev-1', { decision: 'APROBAR', motivo: 'Confirmado por coordinación' }).subscribe((res) => {
            expect(res.exitoso).toBe(true);
        });

        const req = httpMock.expectOne(`${environment.apiUrl}/coordinador/revisiones-cancelacion/rev-1`);
        expect(req.request.method).toBe('PATCH');
        expect(req.request.body).toEqual({ decision: 'APROBAR', motivo: 'Confirmado por coordinación' });
        req.flush(mockData);
    });

    it('C-F-08 consultarDecano() hace GET /api/v1/decano/revisiones-cancelacion con filtros', () => {
        service.consultarDecano({ soloPendientes: true, pagina: 1, tamano: 10 }).subscribe((res) => {
            expect(res.elementos).toHaveLength(1);
        });

        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/decano/revisiones-cancelacion`);
        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('soloPendientes')).toBe('true');
        req.flush(mockPage);
    });

    // DEC-065: el decano ya no resuelve; solo consulta (el backend responde 403 al PATCH).
    it('C-F-09 (DEC-065) el servicio ya no expone resolverDecano', () => {
        expect((service as unknown as Record<string, unknown>)['resolverDecano']).toBeUndefined();
    });

    it('C-F-10 contarPendientes("COORDINADOR") consulta el endpoint del coordinador con soloPendientes y tamano=1', () => {
        service.contarPendientes('COORDINADOR').subscribe((total) => {
            expect(total).toBe(1);
        });
        const reqCoord = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/coordinador/revisiones-cancelacion`);
        expect(reqCoord.request.params.get('soloPendientes')).toBe('true');
        expect(reqCoord.request.params.get('tamano')).toBe('1');
        reqCoord.flush(mockPage);
    });

    it('C-F-08b consultarDecano() sin filtros no envía parámetros de estado', () => {
        service.consultarDecano({ estado: 'APROBADA', pagina: 2, tamano: 10 }).subscribe();
        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/decano/revisiones-cancelacion`);
        expect(req.request.params.get('estado')).toBe('APROBADA');
        expect(req.request.params.get('soloPendientes')).toBeNull();
        req.flush(mockPage);
    });

    it('consultarDocente() hace GET /docente/revisiones-cancelacion con grupo y paginación', () => {
        service.consultarDocente({ soloPendientes: true, grupoId: 'grp-1', pagina: 1, tamano: 20 }).subscribe((res) => {
            expect(res.elementos).toHaveLength(1);
        });
        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`);
        expect(req.request.method).toBe('GET');
        expect(req.request.params.get('soloPendientes')).toBe('true');
        expect(req.request.params.get('grupoId')).toBe('grp-1');
        expect(req.request.params.get('pagina')).toBe('1');
        expect(req.request.params.get('tamano')).toBe('20');
        req.flush(mockPage);
    });

    it('contarPendientes("DOCENTE") usa soloPendientes y tamano=1 y devuelve totalElementos', () => {
        let total = -1;
        service.contarPendientes('DOCENTE').subscribe((t) => (total = t));
        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`);
        expect(req.request.params.get('soloPendientes')).toBe('true');
        expect(req.request.params.get('tamano')).toBe('1');
        req.flush({ ...mockPage, totalElementos: 4 });
        expect(total).toBe(4);
    });

    it('contarPendientes("DOCENTE") devuelve 0 si el total no viene informado', () => {
        let total = -1;
        service.contarPendientes('DOCENTE').subscribe((t) => (total = t));
        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`);
        req.flush({ ...mockPage, totalElementos: undefined });
        expect(total).toBe(0);
    });

    it('TD-117 resumenPendientes("DOCENTE") devuelve el grupo cuando hay exactamente una revisión pendiente', () => {
        let resumen: ResumenRevisionesPendientes | undefined;
        service.resumenPendientes('DOCENTE').subscribe((r) => (resumen = r));
        const req = httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`);
        req.flush({ ...mockPage, totalElementos: 1, elementos: [{ ...mockPage.elementos[0], grupo: { id: 'g-9', codigo: 9, nombre: 'G9' } }] });
        expect(resumen).toEqual({ total: 1, grupoUnicoId: 'g-9' });
    });

    it('TD-117 resumenPendientes no fija grupo con varias revisiones, ni si la fila no trae grupo', () => {
        const resumenes: ResumenRevisionesPendientes[] = [];
        service.resumenPendientes('DOCENTE').subscribe((r) => resumenes.push(r));
        httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`).flush({ ...mockPage, totalElementos: 3 });
        service.resumenPendientes('DOCENTE').subscribe((r) => resumenes.push(r));
        httpMock
            .expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`)
            .flush({ ...mockPage, totalElementos: 1, elementos: [{ ...mockPage.elementos[0], grupo: undefined }] });
        service.resumenPendientes('DOCENTE').subscribe((r) => resumenes.push(r));
        httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`).flush({ ...mockPage, totalElementos: 1, elementos: undefined });
        expect(resumenes).toEqual([
            { total: 3, grupoUnicoId: null },
            { total: 1, grupoUnicoId: null },
            { total: 1, grupoUnicoId: null },
        ]);
    });

    it('TD-117 el menú y el KPI comparten una sola petición en vuelo', () => {
        let total = -1;
        let resumen: ResumenRevisionesPendientes | undefined;
        service.contarPendientes('DOCENTE').subscribe((t) => (total = t));
        service.resumenPendientes('DOCENTE').subscribe((r) => (resumen = r));
        httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`).flush({ ...mockPage, totalElementos: 2 });
        expect(total).toBe(2);
        expect(resumen?.total).toBe(2);
    });

    it('C-F-11 propaga errores 409 con el mensaje del backend', () => {
        let errorCapturado: unknown;
        service.resolverCoordinador('rev-1', { decision: 'APROBAR', motivo: 'Aprobado' }).subscribe({
            next: () => expect.fail('no debió responder éxito'),
            error: (err) => {
                errorCapturado = err;
            },
        });

        const req = httpMock.expectOne(`${environment.apiUrl}/coordinador/revisiones-cancelacion/rev-1`);
        req.flush({ code: 'RCN_006', message: 'El estudiante ya no supera el límite de inasistencia.' }, { status: 409, statusText: 'Conflict' });
        expect(errorCapturado).toBeTruthy();
    });

    it('CIERRE-W2B: la bandeja del docente conserva accionesPermitidas como lista (la vacia tambien) sin transformarla', () => {
        let filas: RevisionCancelacion[] = [];
        service.consultarDocente({ soloPendientes: true }).subscribe((res) => (filas = res.elementos));

        httpMock.expectOne((r) => r.url === `${environment.apiUrl}/docente/revisiones-cancelacion`).flush({
            exitoso: true,
            elementos: [
                { ...mockRevision, id: 'r-1', accionesPermitidas: ['MANTENER', 'PROPONER'] },
                { ...mockRevision, id: 'r-2', accionesPermitidas: [] },
            ],
            numeroPagina: 1,
            tamanoPagina: 20,
            totalElementos: 2,
            totalPaginas: 1,
        });

        expect(Array.isArray(filas[0].accionesPermitidas)).toBe(true);
        expect(filas[0].accionesPermitidas).toEqual(['MANTENER', 'PROPONER']);
        expect(filas[1].accionesPermitidas).toEqual([]);
    });
});
