import { catchError, firstValueFrom, of } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { HttpErrorResponse, provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, } from '@angular/common/http/testing';
import { GroupService } from './group.service';
import { environment } from '../../../environments/environment';

describe('GroupService', () => {
    let service: GroupService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [GroupService, provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        service = TestBed.inject(GroupService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('B2NM consulta los programas del grupo para el selector de matrícula', () => {
        let programas: {
            idPrograma: string;
        }[] = [];
        service.getProgramasGrupo('grupo 1').subscribe((r) => (programas = r.datos));

        const req = http.expectOne(`${environment.apiUrl}/grupos/grupo%201/programas`);
        expect(req.request.method).toBe('GET');
        req.flush({
            exitoso: true, total: 2,
            datos: [
                { idPrograma: 'prg-a', nombrePrograma: 'Sistemas', idPlanEstudio: 'pl-a', inpPlanEstudio: '2024' },
                { idPrograma: 'prg-b', nombrePrograma: 'Software', idPlanEstudio: 'pl-b', inpPlanEstudio: '2023' },
            ],
        });
        expect(programas.map((p) => p.idPrograma)).toEqual(['prg-a', 'prg-b']);
    });

    it('consulta todos los grupos con getAllGroups', () => {
        service.getAllGroups().subscribe();

        const req = http.expectOne(`${environment.apiUrl}/grupos`);
        expect(req.request.method).toBe('GET');
        req.flush({ exitoso: true, datos: [] });
    });

    it('descarga la planilla de excel en blob', () => {
        service.descargarPlanillaExcel('grupo-1').subscribe();

        const req = http.expectOne(`${environment.apiUrl}/grupos/grupo-1/reportes/asistencia-excel`);
        expect(req.request.method).toBe('GET');
        expect(req.request.responseType).toBe('blob');
        req.flush(new Blob(['excel'], { type: 'application/vnd.ms-excel' }));
    });

    it('descargarPlanillaExcel conserva el mensaje del backend cuando el error llega como blob', async () => {
        const resultado = firstValueFrom(service.descargarPlanillaExcel('grupo-1').pipe(catchError((err: HttpErrorResponse) => of(err))));
        http
            .expectOne(`${environment.apiUrl}/grupos/grupo-1/reportes/asistencia-excel`)
            .flush(new Blob([JSON.stringify({ message: 'Sin permiso sobre el grupo.' })]), { status: 403, statusText: 'Forbidden' });
        const err = (await resultado) as HttpErrorResponse;
        expect(err).toBeInstanceOf(HttpErrorResponse);
        expect(err.status).toBe(403);
        expect((err.error as {
            message: string;
        }).message).toBe('Sin permiso sobre el grupo.');
    });

    it('descargarPlanillaExcel relanza el error si el blob no es JSON', async () => {
        const resultado = firstValueFrom(service.descargarPlanillaExcel('grupo-1').pipe(catchError((err: HttpErrorResponse) => of(err))));
        http
            .expectOne(`${environment.apiUrl}/grupos/grupo-1/reportes/asistencia-excel`)
            .flush(new Blob(['no json']), { status: 500, statusText: 'Server Error' });
        const err = (await resultado) as HttpErrorResponse;
        expect(err).toBeInstanceOf(HttpErrorResponse);
        expect(err.status).toBe(500);
        expect(err.error).toBeNull();
    });

    it('HU051 RT-08 retira al estudiante con POST y el motivo en el cuerpo', () => {
        service.retirarEstudiante('grupo-1', 'est-1', 'Inasistencia reiterada').subscribe((res) => expect(res.exitoso).toBe(true));

        const req = http.expectOne(`${environment.apiUrl}/docente/grupos/grupo-1/estudiantes/est-1/retiro`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ motivo: 'Inasistencia reiterada' });
        req.flush({ exitoso: true, datos: null });
    });
});

