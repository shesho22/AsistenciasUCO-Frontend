import type { MockedObject } from 'vitest';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminEstudiantesComponent } from './admin-estudiantes.component';
import { AdmisionEstudianteModalComponent } from './admision-estudiante-modal.component';
import { CorreccionIdentidadModalComponent } from '../../../shared/components/correccion-identidad-modal/correccion-identidad-modal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { EstudianteInstitucionItem } from '../../../core/models/consultas-transversales.model';

const BASE = `${environment.apiUrl}/admin/estudiantes`;

const estudiante: EstudianteInstitucionItem = {
    idEstudiante: 'e-1', numeroIdentificacion: '1017000111', nombreCompleto: 'Ana Ruiz', correo: 'ana@uco.edu.co',
    activo: true, facultades: 'Ingeniería', programas: 'Sistemas', totalGrupos: 2,
};

describe('AdminEstudiantesComponent interacciones de la vista', () => {
    let fixture: ComponentFixture<AdminEstudiantesComponent>;
    let component: AdminEstudiantesComponent;
    let http: HttpTestingController;
    let toastSpy: MockedObject<ToastService>;
    const el = (): HTMLElement => fixture.nativeElement as HTMLElement;

    beforeEach(() => {
        toastSpy = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [AdminEstudiantesComponent],
            providers: [
                provideHttpClient(withXhr()), provideHttpClientTesting(),
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                { provide: ToastService, useValue: toastSpy },
            ],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AdminEstudiantesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: true, datos: [{ id: 'f-1', nombreFacultad: 'Ingeniería' }] });
        fixture.detectChanges();
    });

    afterEach(() => http.match(() => true));

    function escribirBusqueda(texto: string): HTMLInputElement {
        const input = el().querySelector('input[aria-label="Buscar estudiante"]') as HTMLInputElement;
        input.value = texto;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
        return input;
    }

    it('escribir en el buscador actualiza la busqueda y Enter consulta al servidor con ese texto', () => {
        const input = escribirBusqueda('ruiz');
        expect(component.busqueda()).toBe('ruiz');
        input.dispatchEvent(new KeyboardEvent('keyup', { key: 'Enter' }));
        const req = http.expectOne((r) => r.url === BASE);
        expect(req.request.params.get('busqueda')).toBe('ruiz');
        req.flush({ exitoso: true, datos: [estudiante], total: 1 });
    });

    it('los selectores de facultad y estado filtran en el servidor', () => {
        (el().querySelector('[data-testid="filtros-toggle"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        const facultad = el().querySelector('select[aria-label="Facultad"]') as HTMLSelectElement;
        facultad.value = 'f-1';
        facultad.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(component.idFacultad()).toBe('f-1');
        expect(http.expectOne((r) => r.url === BASE).request.params.get('idFacultad')).toBe('f-1');
        const estado = el().querySelector('select[aria-label="Estado"]') as HTMLSelectElement;
        estado.value = 'INACTIVO';
        estado.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(component.estado()).toBe('INACTIVO');
        expect(http.expectOne((r) => r.url === BASE).request.params.get('estaActivo')).toBe('false');
    });

    it('la paginacion cambia de pagina y de tamano consultando al servidor', () => {
        const paginacion = fixture.debugElement.query((d) => d.componentInstance instanceof PaginationComponent).componentInstance as PaginationComponent;
        paginacion.pageChange.emit(2);
        const p = http.expectOne((r) => r.url === BASE);
        expect(p.request.params.get('pagina')).toBe('2');
        p.flush({ exitoso: true, datos: [estudiante], total: 40 });
        paginacion.pageSizeChange.emit(30);
        const t = http.expectOne((r) => r.url === BASE);
        expect(t.request.params.get('tamano')).toBe('30');
        t.flush({ exitoso: true, datos: [estudiante], total: 40 });
    });

    it('Corregir identidad abre el modal; cancelar lo cierra y guardar envia el PUT y avisa', () => {
        const boton = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Corregir identidad')) as HTMLButtonElement;
        boton.click();
        fixture.detectChanges();
        const modal = () => fixture.debugElement.query((d) => d.componentInstance instanceof CorreccionIdentidadModalComponent && d.name === 'app-correccion-identidad-modal')?.componentInstance as CorreccionIdentidadModalComponent;
        expect(modal()).toBeTruthy();
        modal().cancelar.emit();
        fixture.detectChanges();
        expect(component.estudianteACorregir()).toBeNull();
        expect(modal()).toBeFalsy();

        boton.click();
        fixture.detectChanges();
        modal().guardar.emit({ primerNombre: 'Ana', segundoNombre: '', primerApellido: 'Ruiz', segundoApellido: '', motivo: 'Corrección de digitación' });
        const put = http.expectOne(`${BASE}/e-1/identidad`);
        expect(put.request.method).toBe('PUT');
        put.flush({ exitoso: true, datos: { idRegistro: 'r-1', sincronizacionIdentidad: 'OK' } });
        expect(toastSpy.success).toHaveBeenCalled();
        expect(component.estudianteACorregir()).toBeNull();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
    });

    it('Admitir estudiante abre el modal; cerrar y admitido lo ocultan y admitido recarga la lista', () => {
        const boton = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Admitir estudiante')) as HTMLButtonElement;
        boton.click();
        fixture.detectChanges();
        const modal = () => fixture.debugElement.query((d) => d.componentInstance instanceof AdmisionEstudianteModalComponent && d.name === 'app-admision-estudiante-modal')?.componentInstance as AdmisionEstudianteModalComponent;
        modal().cerrar.emit();
        fixture.detectChanges();
        expect(component.modalAdmisionAbierto()).toBe(false);
        expect(modal()).toBeFalsy();

        boton.click();
        fixture.detectChanges();
        modal().admitido.emit({ idEstudiante: 'e-9', idUsuario: 'u-9', esUsuarioNuevo: true, estadoCuenta: 'PENDIENTE_CONFIRMACION' } as never);
        fixture.detectChanges();
        expect(component.modalAdmisionAbierto()).toBe(false);
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
    });

    it('Ver ficha pide el historial del estudiante y, si falla, avisa con el mensaje del backend', () => {
        const boton = Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Ver ficha')) as HTMLButtonElement;
        boton.click();
        http.expectOne(`${BASE}/e-1/historial`).flush({ message: 'Sin permiso sobre el historial' }, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();
        expect(component.ficha()).toBeNull();
        expect(toastSpy.error).toHaveBeenCalled();
    });
});
