import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminFacultadesComponent } from './admin-facultades.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';

/**
 * DEUDA-001 P4a, TD-119: en el modal de cambio de decano no se muestra «CC» cuando el servidor no entrega el tipo.
 */
describe('DEUDA-001 P4a TD-119: AdminFacultadesComponent sin «CC» inventado en el selector de decano', () => {
    let fixture: ComponentFixture<AdminFacultadesComponent>;
    let component: AdminFacultadesComponent;
    let http: HttpTestingController;

    const facultad = { id: 'fac-1', nombreFacultad: 'Facultad de Ingeniería', idDecano: 'dec-1', nombreCompletoDecano: 'Roberto Gómez', estaActivaFacultad: true };
    const decanos = [
        { id: 'dec-1', numeroIdentificacion: '12345678', nombres: 'Roberto', apellidos: 'Gómez', correo: 'rgomez@uco.edu.co', estado: 'ACTIVO' },
        { id: 'dec-2', tipoIdentificacion: 'CE', numeroIdentificacion: '87654321', nombres: 'María', apellidos: 'Pérez', correo: 'mperez@uco.edu.co', estado: 'ACTIVO' },
    ];

    /** E2E P3 F5: los indicadores que entrega `GET /admin/facultades/indicadores` para un conjunto de facultades de prueba. */
    const indicadoresDe = (facultades: {
        estaActivaFacultad?: boolean;
        idDecano?: string;
        nombreCompletoDecano?: string;
    }[]) => ({
        total: facultades.length,
        activas: facultades.filter((f) => f.estaActivaFacultad ?? true).length,
        inactivas: facultades.filter((f) => !(f.estaActivaFacultad ?? true)).length,
        conDecano: facultades.filter((f) => !!f.idDecano || !!f.nombreCompletoDecano).length,
    });

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [AdminFacultadesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        info: vi.fn().mockName("ToastService.info"),
                        warning: vi.fn().mockName("ToastService.warning")
                    } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AdminFacultadesComponent);
        component = fixture.componentInstance;

        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/admin/facultades/indicadores`).flush({ exitoso: true, datos: indicadoresDe([facultad]) });
        http.expectOne(`${environment.apiUrl}/admin/decanos`).flush({ exitoso: true, datos: decanos });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        // PAG-SERVIDOR lote 3: la tabla pide su página aparte del listado completo.
        http
            .expectOne((r) => r.url === `${environment.apiUrl}/admin/facultades/paginadas`)
            .flush({ exitoso: true, elementos: [facultad], numeroPagina: 1, tamanoPagina: 15, totalElementos: 1, totalPaginas: 1 });
        component.abrirModalVincularDecano(component.listado.filas()[0]);
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    const opcion = (texto: string) => Array.from<HTMLOptionElement>(document.querySelectorAll('[id="fac-decano-directorio"] option')).find((o) => o.textContent?.includes(texto));

    it('la opción del decano sin tipo muestra solo el número, sin «CC»', () => {
        const sinTipo = opcion('12345678');

        expect(sinTipo, 'opción del decano sin tipo').toBeDefined();
        expect(sinTipo?.textContent).not.toContain('CC');
    });

    it('la opción del decano con tipo del servidor lo conserva', () => {
        expect(opcion('87654321')?.textContent).toContain('CE 87654321');
    });

    it('la vista previa del decano seleccionado sin tipo muestra solo el número, sin «CC»', () => {
        component.decanoSeleccionadoId.set('dec-1');
        fixture.detectChanges();
        const vista = Array.from(document.querySelectorAll('p')).find((p) => p.textContent?.includes('Documento:'));

        expect(vista, 'vista previa del documento').toBeDefined();
        expect(vista?.textContent).toContain('12345678');
        expect(vista?.textContent).not.toContain('CC');
    });
});
