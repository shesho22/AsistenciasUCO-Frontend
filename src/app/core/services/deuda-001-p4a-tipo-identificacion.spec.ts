import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeanManagementService } from './dean-management.service';
import { environment } from '../../../environments/environment';
import { paginaApi } from '../testing/pagina-api';

/**
 * DEUDA-001 P4a, TD-119 (punto del servicio): si el servidor no entrega `tipoIdentificacion`, el cliente no inventa «CC».
 */
describe('DEUDA-001 P4a TD-119: DeanManagementService no inventa el tipo de identificación', () => {
    let service: DeanManagementService;
    let http: HttpTestingController;

    beforeEach(() => {
        TestBed.configureTestingModule({
            providers: [DeanManagementService, provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        service = TestBed.inject(DeanManagementService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('getCoordinadores deja vacío el tipo cuando el servidor no lo entrega', () => {
        let tipo: string | undefined = 'sin-respuesta';
        service.getCoordinadores().subscribe((res) => (tipo = res.elementos[0].tipoIdentificacion));
        http.expectOne((r) => r.url === `${environment.apiUrl}/decano/coordinadores`).flush(paginaApi([{ id: 'c-1', idUsuario: 'u-1', numeroIdentificacion: '1017555444', nombres: 'Jorge', apellidos: 'Henao' }]));

        expect(tipo).not.toBe('CC');
        expect(tipo ?? '').toBe('');
    });

    it('getCoordinadores conserva el tipo que sí entrega el servidor', () => {
        let tipo: string | undefined;
        service.getCoordinadores().subscribe((res) => (tipo = res.elementos[0].tipoIdentificacion));
        http.expectOne((r) => r.url === `${environment.apiUrl}/decano/coordinadores`).flush(paginaApi([{ id: 'c-1', idUsuario: 'u-1', tipoIdentificacion: 'CE', numeroIdentificacion: '99', nombres: 'Ana', apellidos: 'Ruiz' }]));

        expect(tipo).toBe('CE');
    });
});
