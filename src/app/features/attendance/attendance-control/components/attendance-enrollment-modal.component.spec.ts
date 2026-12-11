import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { environment } from '../../../../../environments/environment';
import { of, throwError } from 'rxjs';
import { AttendanceEnrollmentModalComponent, MatriculaEstudianteSolicitud } from './attendance-enrollment-modal.component';
import { StudentService } from '../../../../core/services/student.service';
import { EstudianteBusquedaApiDto } from '../../../../core/api/models/estudiante-busqueda-api-dto.model';
import { apiHttpError } from '../../../../core/testing/api-error.fixture';

describe('AttendanceEnrollmentModalComponent', () => {
    let fixture: ComponentFixture<AttendanceEnrollmentModalComponent>;
    let component: AttendanceEnrollmentModalComponent;
    let studentServiceSpy: MockedObject<StudentService>;

    beforeEach(async () => {
        studentServiceSpy = {
            searchStudentByIdentification: vi.fn().mockName("StudentService.searchStudentByIdentification")
        } as unknown as MockedObject<StudentService>;

        await TestBed.configureTestingModule({
            imports: [AttendanceEnrollmentModalComponent],
            providers: [
                { provide: StudentService, useValue: studentServiceSpy },
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(AttendanceEnrollmentModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('isOpen', true);
        fixture.componentRef.setInput('grupoId', 'grupo-7');
        fixture.detectChanges();
    });

    it('debe crearse correctamente', () => {
        expect(component).toBeTruthy();
    });

    it('onDocTypeChange actualiza el tipo de documento y emite clearFieldError', () => {
        let clearedField = '';
        component.clearFieldError.subscribe((f) => (clearedField = f));

        component.onDocTypeChange('tipo-cc-uuid');
        expect(component.docType()).toBe('tipo-cc-uuid');
        expect(clearedField).toBe('tipoIdentificacionId');
    });

    it('onCodeChange actualiza el código y limpia el error', () => {
        let clearedField = '';
        component.clearFieldError.subscribe((f) => (clearedField = f));

        component.onCodeChange('1017123456');
        expect(component.code()).toBe('1017123456');
        expect(clearedField).toBe('numeroIdentificacion');
    });

    const encontrado = (extra: Partial<EstudianteBusquedaApiDto> = {}): EstudianteBusquedaApiDto => ({
        idEstudiante: 'est-1',
        primerNombre: 'Ana',
        segundoNombre: 'María',
        primerApellido: 'Gómez',
        segundoApellido: 'Restrepo',
        nombreCompleto: 'Ana María Gómez Restrepo',
    numeroIdentificacion: '1017123456',
        correoEnmascarado: 'a***@uco.edu.co',
        codigoEstadoMatriculaGrupo: null,
        ...extra,
    });

    function buscar(datos: EstudianteBusquedaApiDto | null): void {
        studentServiceSpy.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos }));
        component.docType.set('tipo-cc');
        component.code.set('1017123456');
        component.buscarEstudiante();
        fixture.detectChanges();
    }

    it('A2-F-06 la búsqueda usa el grupo, el tipo y el documento exactos', () => {
        buscar(encontrado());
        expect(studentServiceSpy.searchStudentByIdentification).toHaveBeenCalledTimes(1);
        expect(studentServiceSpy.searchStudentByIdentification).toHaveBeenCalledWith('grupo-7', 'tipo-cc', '1017123456');
    });

    it('A2-F-06 con resultado rellena los nombres y muestra el correo enmascarado de solo lectura', () => {
        buscar(encontrado());

        expect(component.isExistingStudent()).toBe(true);
        expect(component.firstName()).toBe('Ana');
        expect(component.secondName()).toBe('María');
        expect(component.lastName()).toBe('Gómez');
        expect(component.secondLastName()).toBe('Restrepo');
        expect(component.searchStatus()).toBe('FOUND');
        const host = fixture.nativeElement as HTMLElement;
        expect(host.textContent).toContain('a***@uco.edu.co');
        expect(host.querySelector('input[name="correo"]')).toBeNull();
        expect(host.querySelector('input[type="password"]')).toBeNull();
    });

    it('A2-F-06 matricular a un existente no envía correo ni password', () => {
        buscar(encontrado());
        let payload: MatriculaEstudianteSolicitud | undefined;
        component.submitted.subscribe((p) => (payload = p));

        component.onSubmit(new Event('submit'));

        expect(payload?.correo).toBe('');
        expect('password' in (payload ?? {})).toBe(false);
        expect(payload?.esNuevoEstudiante).toBe(false);
    });

    it('A2-F-06 con matrícula activa (A) avisa "Ya está matriculado" y bloquea el envío', () => {
        buscar(encontrado({ codigoEstadoMatriculaGrupo: 'A' }));
        let emitido = false;
        component.submitted.subscribe(() => (emitido = true));

        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ya está matriculado en este grupo');
        component.onSubmit(new Event('submit'));

        expect(emitido).toBe(false);
    });

    it('A2-F-06 con matrícula retirada (I) avisa que se reactivará y permite enviar', () => {
        buscar(encontrado({ codigoEstadoMatriculaGrupo: 'I' }));
        let emitido = false;
        component.submitted.subscribe(() => (emitido = true));

        expect((fixture.nativeElement as HTMLElement).textContent).toContain('se reactivará');
        component.onSubmit(new Event('submit'));

        expect(emitido).toBe(true);
    });

    it('A2-F-06 sin resultado abre el alta de estudiante nuevo con el formulario limpio', () => {
        buscar(null);

        expect(component.isExistingStudent()).toBe(false);
        expect(component.showRegistrationForm()).toBe(true);
        expect(component.searchStatus()).toBe('NOT_FOUND');
        expect(component.firstName()).toBe('');
        expect(component.email()).toBe('');
    });

    it('A2-F-06 un 403 muestra el message del backend y no abre el alta', () => {
        studentServiceSpy.searchStudentByIdentification.mockReturnValue(throwError(() => apiHttpError(403, 'No tiene permiso sobre este grupo.', 'ACCESS_DENIED')));
        component.docType.set('tipo-cc');
        component.code.set('1017999999');
        component.buscarEstudiante();
        fixture.detectChanges();

        expect(component.showRegistrationForm()).toBe(false);
        expect(component.isExistingStudent()).toBe(false);
        expect(component.searchError()).toBe('No tiene permiso sobre este grupo.');
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('No tiene permiso sobre este grupo.');
    });

    it('A2-F-06 un 400 muestra el message del backend y no abre el alta', () => {
        studentServiceSpy.searchStudentByIdentification.mockReturnValue(throwError(() => apiHttpError(400, 'El número de documento no es válido.', 'FIELD_INVALID_DOCUMENTO')));
        component.docType.set('tipo-cc');
        component.code.set('1017999999');
        component.buscarEstudiante();

        expect(component.showRegistrationForm()).toBe(false);
        expect(component.searchError()).toBe('El número de documento no es válido.');
    });

    it('onSubmit emite submitted con los datos del alta de un estudiante nuevo', () => {
        let payloadEmitido = null as MatriculaEstudianteSolicitud | null;
        component.submitted.subscribe((p) => (payloadEmitido = p));

        component.docType.set('tipo-cc');
        component.code.set('1017123456');
        component.showRegistrationForm.set(true);
        component.firstName.set('Carlos');
        component.lastName.set('Ramírez');
        component.email.set('carlos.ramirez@uco.edu.co');

        component.onSubmit(new Event('submit'));

        expect(payloadEmitido).toBeTruthy();
        expect(payloadEmitido?.primerNombre).toBe('Carlos');
        expect(payloadEmitido?.correo).toBe('carlos.ramirez@uco.edu.co');
        expect(payloadEmitido?.esNuevoEstudiante).toBe(true);
    });

    it('onFieldInput actualiza el valor y pide limpiar el error del campo', () => {
        let campoLimpio = '';
        component.clearFieldError.subscribe((f) => (campoLimpio = f));

        component.onFieldInput('correo', 'nuevo@uco.edu.co', component.email);

        expect(component.email()).toBe('nuevo@uco.edu.co');
        expect(campoLimpio).toBe('correo');
    });

    it('desplegarFormularioNuevoEstudiante limpia formulario y muestra campos', () => {
        component.firstName.set('Previo');
        component.desplegarFormularioNuevoEstudiante();

        expect(component.isExistingStudent()).toBe(false);
        expect(component.firstName()).toBe('');
        expect(component.showRegistrationForm()).toBe(true);
        expect(component.searchStatus()).toBe('NOT_FOUND');
    });

    it('onCodeBlur y onCodeEnter invocan buscarEstudiante si no es estudiante existente ni nuevo registro', () => {
        vi.spyOn(component, 'buscarEstudiante').mockReturnValue(undefined);

        component.onCodeBlur();
        expect(component.buscarEstudiante).toHaveBeenCalledTimes(1);

        const event = new KeyboardEvent('keydown', { key: 'Enter' });
        component.onCodeEnter(event);
        expect(component.buscarEstudiante).toHaveBeenCalledTimes(2);
    });

  it('buscarEstudiante no ejecuta búsqueda si falta tipo o el código no es un número de identificación válido (menos de 4 caracteres o con símbolos)', () => {
        component.docType.set('');
        component.code.set('123');
        component.buscarEstudiante();
        expect(studentServiceSpy.searchStudentByIdentification).not.toHaveBeenCalled();

        component.docType.set('tipo-cc');
    component.code.set('12-45');
        component.buscarEstudiante();
        expect(studentServiceSpy.searchStudentByIdentification).not.toHaveBeenCalled();
    });

    it('IDENT-002: el alta nueva no muestra campos de contraseña y emite sin ella', () => {
        let payloadEmitido = null as MatriculaEstudianteSolicitud | null;
        component.submitted.subscribe((p) => (payloadEmitido = p));

        component.showRegistrationForm.set(true);
        component.docType.set('tipo-cc');
        component.code.set('1017123456');
        component.firstName.set('Nuevo');
        component.lastName.set('Alumno');
        component.email.set('nuevo@uco.edu.co');
        fixture.detectChanges();

        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('input[type="password"]')).toBeNull();
        expect(host.querySelector('[data-testid="aviso-activacion-cuenta"]')?.textContent).toContain('activar la cuenta');

        component.onSubmit(new Event('submit'));

        expect(payloadEmitido?.correo).toBe('nuevo@uco.edu.co');
        expect(payloadEmitido?.esNuevoEstudiante).toBe(true);
        expect('password' in (payloadEmitido ?? {})).toBe(false);
    });

    it('IDENT-001: el payload distingue al estudiante nuevo del existente', () => {
        let payloadEmitido = null as MatriculaEstudianteSolicitud | null;
        component.submitted.subscribe((p) => (payloadEmitido = p));
        const event = new Event('submit');

        component.showRegistrationForm.set(true);
        component.onSubmit(event);
        expect(payloadEmitido?.esNuevoEstudiante).toBe(true);

        component.showRegistrationForm.set(false);
        component.onSubmit(event);
        expect(payloadEmitido?.esNuevoEstudiante).toBe(false);
    });

    it('IDENT-001: muestra el dominio exigido y lo usa en el ejemplo del campo correo', () => {
        component.showRegistrationForm.set(true);
        fixture.componentRef.setInput('emailDomain', '@otra.edu');
        fixture.detectChanges();

        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('[data-testid="datos-persona"]')?.textContent).toContain('Debe terminar en @otra.edu.');
        expect(host.querySelector<HTMLInputElement>('input[name="correo"]')?.placeholder).toBe('juan.perez@otra.edu');
    });

    it('IDENT-001: sin dominio conocido no muestra la ayuda y conserva el ejemplo institucional', () => {
        component.showRegistrationForm.set(true);
        fixture.detectChanges();

        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('[data-testid="datos-persona"]')?.textContent).not.toContain('Debe terminar en');
        expect(host.querySelector<HTMLInputElement>('input[name="correo"]')?.placeholder).toBe('juan.perez@uco.edu.co');
    });

    describe('F-DOC-006: discriminación de errores en buscarEstudiante', () => {
        it('un error 404 abre el formulario de nuevo registro', () => {
            studentServiceSpy.searchStudentByIdentification.mockReturnValue(throwError(() => apiHttpError(404, 'Estudiante no encontrado.', 'RESOURCE_NOT_FOUND')));
            component.docType.set('tipo-cc');
            component.code.set('1017123456');
            component.buscarEstudiante();
            fixture.detectChanges();

            expect(component.showRegistrationForm()).toBe(true);
            expect(component.searchStatus()).toBe('NOT_FOUND');
            expect(component.isExistingStudent()).toBe(false);
        });

        it('un error 403 no abre el formulario de registro y muestra el mensaje', () => {
            studentServiceSpy.searchStudentByIdentification.mockReturnValue(throwError(() => apiHttpError(403, 'No tiene permisos para buscar estudiantes.', 'FORBIDDEN')));
            component.docType.set('tipo-cc');
            component.code.set('1017123456');
            component.buscarEstudiante();
            fixture.detectChanges();

            expect(component.showRegistrationForm()).toBe(false);
            expect(component.searchStatus()).toBe('IDLE');
            expect(component.searchError()).toContain('No tiene permisos');
        });

        it('un error 500 o fallo de red no abre el formulario de registro', () => {
            studentServiceSpy.searchStudentByIdentification.mockReturnValue(throwError(() => apiHttpError(500, 'Error interno del servidor.', 'INTERNAL_ERROR')));
            component.docType.set('tipo-cc');
            component.code.set('1017123456');
            component.buscarEstudiante();
            fixture.detectChanges();

            expect(component.showRegistrationForm()).toBe(false);
            expect(component.searchStatus()).toBe('IDLE');
            expect(component.searchError()).toBeTruthy();
        });
    });

    it('onClose resetea el formulario y emite evento closed', () => {
        let cerrado = false;
        component.closed.subscribe(() => (cerrado = true));

        component.docType.set('tipo-cc');
        component.code.set('1017123456');
        component.firstName.set('Nombre');

        component.onClose();

        expect(component.docType()).toBe('');
        expect(component.code()).toBe('');
        expect(component.firstName()).toBe('');
        expect(cerrado).toBe(true);
    });

    // CULM-001 B2NM: el docente elige el programa del estudiante solo cuando el grupo tiene más de uno.
    describe('programa del estudiante en grupos mixtos', () => {
        let http: HttpTestingController;
        const url = `${environment.apiUrl}/grupos/grupo-7/programas`;

        beforeEach(() => {
            http = TestBed.inject(HttpTestingController);
        });

        it('consulta los programas del grupo al abrir y, con uno solo, no muestra el selector ni envía idPrograma', () => {
            http.expectOne(url).flush({ exitoso: true, total: 1, datos: [{ idPrograma: 'prg-a', nombrePrograma: 'Sistemas' }] });
            fixture.detectChanges();
            let emitido: {
                idPrograma?: string;
            } | null = null;
            component.submitted.subscribe((p) => (emitido = p));

            expect(component.programas()).toHaveLength(1);
            expect(component.idPrograma()).toBe('prg-a');
            expect(fixture.nativeElement.textContent).not.toContain('Programa del estudiante');
            component.docType.set('tipo-cc');
            component.code.set('1017123456');
            component.onSubmit(new Event('submit'));
            expect(emitido!.idPrograma).toBeUndefined();
        });

        it('con varios programas muestra el selector, exige elegir uno y envía idPrograma', () => {
            http.expectOne(url).flush({
                exitoso: true, total: 2,
                datos: [{ idPrograma: 'prg-a', nombrePrograma: 'Sistemas' }, { idPrograma: 'prg-b', nombrePrograma: 'Software' }],
            });
            fixture.detectChanges();
            const emitidos: {
                idPrograma?: string;
            }[] = [];
            component.submitted.subscribe((p) => emitidos.push(p));

            const host = fixture.nativeElement as HTMLElement;
            expect(host.textContent).toContain('Programa del estudiante');
            expect(component.opcionesPrograma().map((o) => o.label)).toEqual(['Sistemas', 'Software']);
            expect(component.faltaPrograma()).toBe(true);

            component.docType.set('tipo-cc');
            component.code.set('1017123456');
            component.onSubmit(new Event('submit'));
            expect(emitidos).toHaveLength(0);

            component.idPrograma.set('prg-b');
            expect(component.faltaPrograma()).toBe(false);
            component.onSubmit(new Event('submit'));
            expect(emitidos[0].idPrograma).toBe('prg-b');
        });

        it('si la consulta de programas falla no muestra selector (el backend responde EST_005 si hace falta)', () => {
            http.expectOne(url).flush({ message: 'Error' }, { status: 500, statusText: 'Error' });
            expect(component.programas()).toEqual([]);
            expect(component.faltaPrograma()).toBe(false);
        });

        it('cerrado no consulta y al cambiar de grupo reinicia la selección', () => {
            http.expectOne(url).flush({ exitoso: true, total: 0, datos: [] });
            fixture.componentRef.setInput('isOpen', false);
            fixture.detectChanges();
            http.expectNone(`${environment.apiUrl}/grupos/grupo-7/programas`);
            expect(component.programas()).toEqual([]);
            expect(component.idPrograma()).toBe('');
        });
    });
});
