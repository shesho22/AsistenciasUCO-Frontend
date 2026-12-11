import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { of, throwError } from 'rxjs';
import { environment } from '../../../../../environments/environment';
import { AttendanceEnrollmentModalComponent, MatriculaEstudianteSolicitud } from './attendance-enrollment-modal.component';
import { StudentService } from '../../../../core/services/student.service';
import { EstudianteBusquedaApiDto } from '../../../../core/api/models/estudiante-busqueda-api-dto.model';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { FormSelectComponent } from '../../../../shared/components/form-select/form-select.component';
import { DatosPersonaComponent } from '../../../../shared/components/datos-persona/datos-persona.component';

describe('AttendanceEnrollmentModalComponent: estados de la plantilla', () => {
  let fixture: ComponentFixture<AttendanceEnrollmentModalComponent>;
  let component: AttendanceEnrollmentModalComponent;
  let servicio: MockedObject<StudentService>;
  let http: HttpTestingController;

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

  beforeEach(async () => {
    servicio = { searchStudentByIdentification: vi.fn() } as unknown as MockedObject<StudentService>;
    await TestBed.configureTestingModule({
      imports: [AttendanceEnrollmentModalComponent],
      providers: [{ provide: StudentService, useValue: servicio }, provideHttpClient(withXhr()), provideHttpClientTesting()],
    }).compileComponents();
    http = TestBed.inject(HttpTestingController);
    fixture = TestBed.createComponent(AttendanceEnrollmentModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('isOpen', true);
    fixture.componentRef.setInput('grupoId', 'grupo-7');
    fixture.componentRef.setInput('docTypeOptions', [{ value: 'tipo-cc', label: 'CC' }]);
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/grupos/grupo-7/programas`).flush({ exitoso: true, datos: [] });
    fixture.detectChanges();
  });

  const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
  const botonApp = (t: string) => fixture.debugElement.queryAll(By.css('app-button')).find((b) => (b.nativeElement as HTMLElement).textContent?.includes(t));
  const campoDocumento = () => fixture.debugElement.query(By.css('input[name="studentCode"]'));

  function escribirDocumento(tipo = 'tipo-cc', doc = '1017123456') {
    fixture.debugElement.query(By.directive(FormSelectComponent)).triggerEventHandler('valueChange', tipo);
    campoDocumento().triggerEventHandler('ngModelChange', doc);
    fixture.detectChanges();
  }

  it('elegir tipo y escribir el documento habilita Consultar y los eventos del campo buscan', () => {
    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: encontrado() }));
    escribirDocumento();
    expect(component.docType()).toBe('tipo-cc');
    expect(component.code()).toBe('1017123456');

    campoDocumento().triggerEventHandler('blur', {});
    fixture.detectChanges();
    expect(component.isExistingStudent()).toBe(true);
    expect(texto()).toContain('Estudiante Institucional Detectado');
    expect(texto()).toContain('a***@uco.edu.co');
    expect(texto()).toContain('Se vinculará directamente');
  });

  it('Enter en el documento previene el envío y consulta; con el botón Buscar también', () => {
    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: null }));
    escribirDocumento();
    const evento = { preventDefault: vi.fn() };
    campoDocumento().triggerEventHandler('keydown.enter', evento);
    expect(evento.preventDefault).toHaveBeenCalled();
    fixture.detectChanges();
    expect(component.showRegistrationForm()).toBe(true);
    expect(servicio.searchStudentByIdentification).toHaveBeenCalledTimes(1);

    component.onCodeChange('1017123457');
    fixture.detectChanges();
    expect(component.showRegistrationForm()).toBe(false);
    const buscar = fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.includes('Buscar'));
    buscar?.nativeElement.click();
    expect(servicio.searchStudentByIdentification).toHaveBeenCalledTimes(2);
  });

  it('si la búsqueda falla muestra el mensaje y no abre el alta', () => {
    servicio.searchStudentByIdentification.mockReturnValue(throwError(() => ({ status: 500, error: { message: 'Servicio caído' } })));
    escribirDocumento();
    component.buscarEstudiante();
    fixture.detectChanges();
    const alerta = fixture.debugElement.query(By.css('[data-testid="busqueda-error"]'));
    expect(alerta).not.toBeNull();
    expect(component.showRegistrationForm()).toBe(false);
  });

  it('un estudiante ya matriculado muestra el aviso y bloquea el envío; uno retirado avisa la reactivación', () => {
    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: encontrado({ codigoEstadoMatriculaGrupo: 'A' }) }));
    escribirDocumento();
    component.buscarEstudiante();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('[data-testid="aviso-ya-matriculado"]'))).not.toBeNull();
    const emitidos: MatriculaEstudianteSolicitud[] = [];
    component.submitted.subscribe((s) => emitidos.push(s));
    fixture.debugElement.query(By.css('form')).triggerEventHandler('submit', { preventDefault: vi.fn() });
    expect(emitidos).toHaveLength(0);

    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: encontrado({ codigoEstadoMatriculaGrupo: 'I' }) }));
    component.buscarEstudiante();
    fixture.detectChanges();
    expect(fixture.debugElement.query(By.css('[data-testid="aviso-reactivacion"]'))).not.toBeNull();
  });

  it('el estudiante existente se vincula al enviar el formulario sin correo', () => {
    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: encontrado() }));
    escribirDocumento();
    component.buscarEstudiante();
    fixture.detectChanges();
    const emitidos: MatriculaEstudianteSolicitud[] = [];
    component.submitted.subscribe((s) => emitidos.push(s));
    const evento = { preventDefault: vi.fn() };
    fixture.debugElement.query(By.css('form')).triggerEventHandler('submit', evento);
    expect(evento.preventDefault).toHaveBeenCalled();
    expect(emitidos[0]).toMatchObject({ estudianteExistente: true, esNuevoEstudiante: false, correo: '', numeroIdentificacion: '1017123456' });
  });

  it('el alumno nuevo despliega el formulario, edita sus datos y se registra', () => {
    escribirDocumento();
    fixture.debugElement.queryAll(By.css('button')).find((b) => b.nativeElement.textContent.includes('Registrar datos de nuevo alumno'))?.nativeElement.click();
    fixture.detectChanges();
    expect(component.showRegistrationForm()).toBe(true);
    expect(botonApp('Registrar y Matricular en Grupo')).toBeDefined();

    const persona = fixture.debugElement.query(By.directive(DatosPersonaComponent));
    const limpiados: string[] = [];
    component.clearFieldError.subscribe((c) => limpiados.push(c));
    persona.triggerEventHandler('cambio', { campo: 'primerNombre', valor: 'Luis' });
    persona.triggerEventHandler('cambio', { campo: 'correo', valor: 'luis@uco.edu.co' });
    persona.triggerEventHandler('cambio', { campo: 'tipoIdentificacionId', valor: 'otro' });
    expect(component.firstName()).toBe('Luis');
    expect(component.email()).toBe('luis@uco.edu.co');
    expect(limpiados).toEqual(['primerNombre', 'correo']);

    const emitidos: MatriculaEstudianteSolicitud[] = [];
    component.submitted.subscribe((s) => emitidos.push(s));
    fixture.debugElement.query(By.css('form')).triggerEventHandler('submit', { preventDefault: vi.fn() });
    expect(emitidos[0]).toMatchObject({ esNuevoEstudiante: true, primerNombre: 'Luis', correo: 'luis@uco.edu.co' });
  });

  it('Consultar y Matricular busca y Cancelar limpia el formulario y cierra', () => {
    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: encontrado() }));
    escribirDocumento();
    botonApp('Consultar y Matricular')?.triggerEventHandler('clicked', undefined);
    fixture.detectChanges();
    expect(component.isExistingStudent()).toBe(true);

    let cerrado = 0;
    component.closed.subscribe(() => cerrado++);
    botonApp('Cancelar')?.triggerEventHandler('clicked', undefined);
    expect(cerrado).toBe(1);
    expect(component.code()).toBe('');
    expect(component.isExistingStudent()).toBe(false);

    fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
    expect(cerrado).toBe(2);
  });

  it('con varios programas exige elegir uno y lo envía con la solicitud', () => {
    fixture.componentRef.setInput('grupoId', 'grupo-8');
    fixture.detectChanges();
    http.expectOne(`${environment.apiUrl}/grupos/grupo-8/programas`).flush({
      exitoso: true,
      datos: [
        { idPrograma: 'p-1', nombrePrograma: 'Sistemas' },
        { idPrograma: 'p-2', nombrePrograma: 'Industrial' },
      ],
    });
    fixture.detectChanges();
    expect(texto()).toContain('Programa del estudiante');
    expect(component.faltaPrograma()).toBe(true);

    const selectores = fixture.debugElement.queryAll(By.directive(FormSelectComponent));
    selectores[selectores.length - 1].triggerEventHandler('valueChange', 'p-2');
    expect(component.idPrograma()).toBe('p-2');
    expect(component.faltaPrograma()).toBe(false);

    servicio.searchStudentByIdentification.mockReturnValue(of({ exitoso: true, datos: encontrado() }));
    escribirDocumento();
    component.buscarEstudiante();
    const emitidos: MatriculaEstudianteSolicitud[] = [];
    component.submitted.subscribe((s) => emitidos.push(s));
    fixture.debugElement.query(By.css('form')).triggerEventHandler('submit', { preventDefault: vi.fn() });
    expect(emitidos[0].idPrograma).toBe('p-2');
  });
});
