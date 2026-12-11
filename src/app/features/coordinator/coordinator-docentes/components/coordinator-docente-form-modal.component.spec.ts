import { of } from 'rxjs';
import { StudentRegistrationConfigService } from '../../../../core/services/student-registration-config.service';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { CoordinatorDocenteFormModalComponent } from './coordinator-docente-form-modal.component';
import { DocenteCandidato, VincularDocenteExistentePayload, VincularDocenteNuevoPayload } from '../../../../core/models/docente-programa.model';

describe('CoordinatorDocenteFormModalComponent', () => {
    let fixture: ComponentFixture<CoordinatorDocenteFormModalComponent>;
    let component: CoordinatorDocenteFormModalComponent;

    const tiposId = [
        { id: 'tipo-1', tipoIdentificacion: 'CC', nombre: 'Cédula' },
        { id: 'tipo-2', tipoIdentificacion: 'CE', nombre: 'Extranjería' },
    ];
    const candidato: DocenteCandidato = {
    idDocente: 'doc-9', idUsuario: 'u-9', codigoTipoIdentificacion: 'CC', numeroIdentificacion: '123', nombreCompleto: 'Maria Rostagno',
    };

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [CoordinatorDocenteFormModalComponent], providers: [{ provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } }] });
        fixture = TestBed.createComponent(CoordinatorDocenteFormModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('tiposIdentificacion', tiposId);
        fixture.componentRef.setInput('candidatos', []);
        fixture.detectChanges();
    });

    function llenarNuevo(): void {
        // DEUDA-001 P4a TD-119: el tipo de documento ya no se preselecciona; quien da de alta lo elige.
        component.form.tipoIdentificacionId = 'tipo-1';
        component.form.numeroIdentificacion = '1017555444';
        component.form.primerNombre = 'Jorge';
        component.form.segundoNombre = '';
        component.form.primerApellido = 'Henao';
        component.form.segundoApellido = '';
        component.form.correo = 'jorge.henao@uco.edu.co';
    }

    it('T-FE-03: no preselecciona ningún tipo del catálogo y no lleva GUID quemado', () => {
        expect(component.form.tipoIdentificacionId).toBe('');
        const fuente = CoordinatorDocenteFormModalComponent.toString();
        expect(fuente).not.toContain('A1B2C3D4');
    });

    it('IDENT-002 / MEJORAS-SERGIO-2026-11-18: el formulario NO pide contraseña, tipo de vinculación, especialidad ni departamento', () => {
        const html: string = fixture.nativeElement.innerHTML;
        expect(html).not.toContain('name="password"');
        expect(html).toContain('activar la cuenta');
        expect(html).not.toContain('name="idTipoVinculacion"');
        expect(html).not.toContain('Tipo de vinculación');
        expect(html).not.toContain('especialidad');
        expect(html).not.toContain('departamento');
    });

    it('T-FE-03: enviarNuevo emite el payload tipado con el tipo de documento del catálogo', () => {
        let emitido: VincularDocenteNuevoPayload | undefined;
        component.guardarNuevo.subscribe((p) => (emitido = p));
        llenarNuevo();

        component.enviarNuevo();

        expect(emitido).toEqual({
            idTipoIdentificacion: 'tipo-1',
            numeroIdentificacion: '1017555444',
            primerNombre: 'Jorge',
            primerApellido: 'Henao',
            correo: 'jorge.henao@uco.edu.co',
        });
    });

    it('incluye nombres y apellidos opcionales cuando se digitan', () => {
        let emitido: VincularDocenteNuevoPayload | undefined;
        component.guardarNuevo.subscribe((p) => (emitido = p));
        llenarNuevo();
        component.form.segundoNombre = ' Luis ';
        component.form.segundoApellido = 'Perez';

        component.enviarNuevo();

        expect(emitido?.segundoNombre).toBe('Luis');
        expect(emitido?.segundoApellido).toBe('Perez');
    });

    // DEC-073: formato de nombres, documento numérico y correo institucional.
  it('DEC-073: no emite con nombres con números, documento inválido o correo no institucional', () => {
        const emisiones: VincularDocenteNuevoPayload[] = [];
        component.guardarNuevo.subscribe((p) => emisiones.push(p));

        llenarNuevo();
        component.form.primerNombre = 'J0rge';
        component.enviarNuevo();
        expect(component.error()).toBe('El campo Primer Nombre solo admite letras, espacios, apóstrofo y guion (sin números ni otros signos).');

        llenarNuevo();
    component.form.numeroIdentificacion = '12 3';
        component.enviarNuevo();
    expect(component.error()).toBe('El número de identificación debe tener entre 4 y 20 caracteres, solo letras y números, sin espacios.');

        llenarNuevo();
        component.form.correo = 'jorge.henao@gmail.com';
        component.enviarNuevo();
        expect(component.error()).toBe('El correo debe ser institucional y terminar en @uco.edu.co.');

        expect(emisiones).toEqual([]);
    });

    it('no emite si faltan campos obligatorios y deja el motivo en pantalla', () => {
        const emisiones: VincularDocenteNuevoPayload[] = [];
        component.guardarNuevo.subscribe((p) => emisiones.push(p));

        component.enviarNuevo();
        expect(emisiones).toHaveLength(0);
        expect(component.error()).toBeTruthy();

        llenarNuevo();
        component.form.correo = '';
        component.enviarNuevo();
        expect(emisiones).toHaveLength(0);
    });

  it('los datos personales se editan con el bloque compartido (el documento solo admite letras y números, en mayúsculas)', () => {
        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelector('app-datos-persona')).not.toBeNull();
        const documento = host.querySelector('input[name="numeroIdentificacion"]') as HTMLInputElement;
        documento.value = '12ab-34';
        documento.dispatchEvent(new Event('input'));
        const nombre = host.querySelector('input[name="primerNombre"]') as HTMLInputElement;
        nombre.value = 'Jorge';
        nombre.dispatchEvent(new Event('input'));

    expect(component.form.numeroIdentificacion).toBe('12AB34');
        expect(component.form.primerNombre).toBe('Jorge');
    });

    it('T-FE-04: el modo existente busca candidatos, selecciona uno y emite solo idDocente', () => {
        const busquedas: string[] = [];
        let emitido: VincularDocenteExistentePayload | undefined;
        component.buscarCandidatos.subscribe((t) => busquedas.push(t));
        component.guardarExistente.subscribe((p) => (emitido = p));

        component.cambiarModo('EXISTENTE');
        component.onBusquedaCandidato('ros');
        expect(busquedas).toEqual(['ros']);

        fixture.componentRef.setInput('candidatos', [candidato]);
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Maria Rostagno');
        expect(fixture.nativeElement.textContent).not.toContain('@'); // sin correo (D4)

        component.seleccionarCandidato(candidato);
        component.enviarExistente();

        expect(emitido).toEqual({ idDocente: 'doc-9' });
    });

    it('el modo existente exige seleccionar un candidato', () => {
        const emisiones: VincularDocenteExistentePayload[] = [];
        component.guardarExistente.subscribe((p) => emisiones.push(p));
        component.cambiarModo('EXISTENTE');

        component.enviarExistente();
        expect(emisiones).toHaveLength(0);
        expect(component.error()).toBeTruthy();
    });

    it('cambiar de modo limpia el error y la selección', () => {
        component.cambiarModo('EXISTENTE');
        component.enviarExistente();
        expect(component.error()).toBeTruthy();
        component.seleccionarCandidato(candidato);
        component.error.set('pendiente');

        component.cambiarModo('NUEVO');

        expect(component.error()).toBeNull();
        expect(component.candidatoSeleccionado()).toBeNull();
    });

    it('cerrar emite el evento', () => {
        let cerrado = false;
        component.cerrar.subscribe(() => (cerrado = true));
        component.solicitarCierre();
        expect(cerrado).toBe(true);
    });
});
