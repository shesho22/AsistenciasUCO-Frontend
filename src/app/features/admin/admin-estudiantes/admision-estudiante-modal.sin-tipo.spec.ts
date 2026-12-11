import { of } from 'rxjs';
import { TestBed } from '@angular/core/testing';
import { AdmisionEstudianteModalComponent } from './admision-estudiante-modal.component';
import { CatalogService } from '../../../core/services/catalog.service';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';

/**
 * DEUDA-001 P4a, TD-119: la admisión de estudiante empieza sin tipo de documento elegido y no se puede enviar sin elegirlo.
 */
describe('DEUDA-001 P4a TD-119: AdmisionEstudianteModalComponent sin tipo de documento preseleccionado', () => {
    function crear() {
        const catalogo = {
            getTiposIdentificacion: vi.fn().mockName("CatalogService.getTiposIdentificacion")
        };
        catalogo.getTiposIdentificacion.mockReturnValue(of({
            exitoso: true,
            datos: [
                { id: 't-cc', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' },
                { id: 't-ti', tipoIdentificacion: 'TI', nombre: 'Tarjeta de Identidad' },
            ],
        }) as never);
        const admin = {
            getProgramasInstitucion: vi.fn().mockName("AdminManagementService.getProgramasInstitucion"),
            admitirEstudiante: vi.fn().mockName("AdminManagementService.admitirEstudiante")
        };
        admin.getProgramasInstitucion.mockReturnValue(of({ exitoso: true, elementos: [{ id: 'prog-1', codigo: 'SIS', nombre: 'Sistemas', idFacultad: 'f', nombreFacultad: 'Ing' }], numeroPagina: 1, tamanoPagina: 20, totalElementos: 1, totalPaginas: 1 }) as never);
        TestBed.configureTestingModule({
            imports: [AdmisionEstudianteModalComponent],
            providers: [
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                { provide: CatalogService, useValue: catalogo },
                { provide: AdminManagementService, useValue: admin },
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        warning: vi.fn().mockName("ToastService.warning"),
                        error: vi.fn().mockName("ToastService.error"),
                        info: vi.fn().mockName("ToastService.info")
                    } },
            ],
        });
        const fixture = TestBed.createComponent(AdmisionEstudianteModalComponent);
        fixture.detectChanges();
        return { fixture, component: fixture.componentInstance, admin };
    }

    it('al cargar el catálogo de tipos no queda elegido el primero', () => {
        const { component } = crear();

        expect(component.tipos().length).toBe(2);
        expect(component.tipoIdentificacionId()).toBe('');
    });

    it('el selector de tipo de documento arranca vacío', () => {
        const { fixture } = crear();
        const select = (fixture.nativeElement as HTMLElement).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;

        expect(select.value).toBe('');
    });

    it('con todo lleno menos el tipo, el formulario no es válido y no envía la admisión', () => {
        const { component, admin } = crear();
        component.numeroIdentificacion.set('1017555444');
        component.primerNombre.set('Jorge');
        component.primerApellido.set('Henao');
        component.correo.set('jorge.henao@uco.edu.co');
        component.idPrograma.set('prog-1');

        expect(component.esValido()).toBe(false);
        component.tipoIdentificacionId.set('t-ti');
        expect(component.esValido()).toBe(true);
        expect(admin.admitirEstudiante).not.toHaveBeenCalled();
    });
});
