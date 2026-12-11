import type { MockedObject } from "vitest";
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { DeanCoordinadoresComponent } from './dean-coordinadores.component';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { paginaApi, porUrl } from '../../../core/testing/pagina-api';
import { environment } from '../../../../environments/environment';

/**
 * DEUDA-001 P4a, hallazgo I-1 de la auditoría: si el usuario elige un tipo y vuelve a la opción vacía,
 * el tipo queda limpio y el alta no se envía.
 */
describe('DEUDA-001 P4a I-1 (auditoría): volver a la opción vacía limpia el tipo en DeanCoordinadoresComponent sin tipo de documento inventado', () => {
    let fixture: ComponentFixture<DeanCoordinadoresComponent>;
    let component: DeanCoordinadoresComponent;
    let toast: MockedObject<ToastService>;
    let http: HttpTestingController;

    const sinTipo = {
        id: 'coord-1', idUsuario: 'usr-1', numeroIdentificacion: '1017001', nombres: 'Carlos', apellidos: 'Ramírez',
        correo: 'cramirez@uco.edu.co', programaAcademico: 'Ingeniería de Sistemas', estaActivoCoordinador: true,
    };

    beforeEach(() => {
        toast = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [DeanCoordinadoresComponent],
            providers: [
                { provide: ToastService, useValue: toast },
                provideHttpClient(withXhr()),
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                provideHttpClientTesting(),
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(DeanCoordinadoresComponent);
        component = fixture.componentInstance;

        fixture.detectChanges();
        http.expectOne(porUrl(`${environment.apiUrl}/decano/coordinadores`)).flush(paginaApi([sinTipo]));
        http.match(`${environment.apiUrl}/tipos-identificacion`).forEach((r) => r.flush([{ id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' }]));
        http.match((r) => r.url === `${environment.apiUrl}/decano/programas`).forEach((r) => r.flush({ exitoso: true, datos: [], total: 0 }));
        http.match(`${environment.apiUrl}/tipos-programa`).forEach((r) => r.flush([]));
        http.match(`${environment.apiUrl}/modalidades-programa`).forEach((r) => r.flush([]));
        http.match(`${environment.apiUrl}/jornadas-programa`).forEach((r) => r.flush([]));
        http.match(`${environment.apiUrl}/coordinador/planes-estudio`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        http.match(`${environment.apiUrl}/coordinador/periodos-academicos`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        http.match(`${environment.apiUrl}/docentes`).forEach((r) => r.flush([]));
        http.match(`${environment.apiUrl}/coordinador/docentes`).forEach((r) => r.flush({ exitoso: true, datos: [] }));
        fixture.detectChanges();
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

        component.guardarCoordinador();

        expect(toast.warning).toHaveBeenCalledWith(mensajeUi('UI_ADMIN_DECANOS_004'));
        http.expectNone((r) => r.method === 'POST');
    });
});
