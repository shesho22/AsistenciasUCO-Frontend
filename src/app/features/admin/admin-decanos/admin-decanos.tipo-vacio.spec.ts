import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminDecanosComponent } from './admin-decanos.component';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { environment } from '../../../../environments/environment';

/**
 * DEUDA-001 P4a, hallazgo I-1 de la auditoría: si el usuario elige un tipo y vuelve a la opción vacía,
 * el tipo queda limpio y el alta no se envía.
 */
describe('DEUDA-001 P4a I-1 (auditoría): volver a la opción vacía limpia el tipo en AdminDecanosComponent sin tipo de documento preseleccionado', () => {
    let fixture: ComponentFixture<AdminDecanosComponent>;
    let component: AdminDecanosComponent;
    let toast: MockedObject<ToastService>;
    let http: HttpTestingController;

    const tipos = [
        { id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía', codigo: 'CC', estado: 'ACTIVO' as const },
        { id: 'tipo-2', tipoIdentificacion: 'CE', nombre: 'Cédula de Extranjería', codigo: 'CE', estado: 'ACTIVO' as const },
    ];

    beforeEach(() => {
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [AdminDecanosComponent],
            providers: [
                provideHttpClient(withXhr()),
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                provideHttpClientTesting(),
                { provide: ToastService, useValue: toast },
                { provide: CoordinatorManagementService, useValue: { getDocentes: () => of({ exitoso: true, datos: [] }) } },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AdminDecanosComponent);
        component = fixture.componentInstance;

        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/tipos-identificacion`).flush(tipos);
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: true, datos: [] });
        http.expectOne(`${environment.apiUrl}/admin/instituciones`).flush({ exitoso: true, datos: [] });
        http.expectOne((r) => r.url === `${environment.apiUrl}/admin/decanos/paginados`).flush({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 10, totalElementos: 0, totalPaginas: 1 });
    });

    afterEach(() => http.verify());

    it('elegir un tipo y volver a la opción vacía deja el tipo limpio', () => {
        component.abrirFormularioRegistro();
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'tipo-1' });
        expect(component.formData.tipoIdentificacionId).toBe('tipo-1');

        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: '' });

        expect(component.formData.tipoIdentificacionId).toBe('');
        expect(component.formData.tipoIdentificacion).toBe('');
    });

    it('tras elegir y volver a vacío, guardar avisa y no envía el alta', () => {
        component.abrirFormularioRegistro();
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'tipo-1' });
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: '' });
        Object.assign(component.formData, {
            numeroIdentificacion: '1017555444', primerNombre: 'Jorge', primerApellido: 'Henao', correo: 'jorge.henao@uco.edu.co',
        });

        component.guardarDecano();

        expect(toast.warning).toHaveBeenCalledWith(mensajeUi('UI_ADMIN_DECANOS_004'));
        http.expectNone((r) => r.method === 'POST');
    });
});
