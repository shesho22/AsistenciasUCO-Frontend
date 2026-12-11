import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeanProgramaFormModalComponent } from './dean-programa-form-modal.component';
import { CatalogoPrograma, CoordinadorConProgramaPayload, ProgramaAcademico, ProgramaPayload } from '../../../../core/models/programa-academico.model';

describe('DeanProgramaFormModalComponent', () => {
    let fixture: ComponentFixture<DeanProgramaFormModalComponent>;
    let component: DeanProgramaFormModalComponent;

    const tipos: CatalogoPrograma[] = [{ id: 't-1', codigo: 'PRE', nombre: 'pregrado' }];
    const modalidades: CatalogoPrograma[] = [{ id: 'm-1', codigo: 'PRE', nombre: 'Presencial' }];
    const jornadas: CatalogoPrograma[] = [{ id: 'j-1', codigo: 'DIU', nombre: 'Diurna' }];
    const disponibles = [{ id: 'c-2', nombre: 'Luis Gómez' }];
    const existente: ProgramaAcademico = {
        id: 'p-1', nombre: 'Sistemas', idTipoPrograma: 't-1', nombreTipoPrograma: 'pregrado',
        idModalidad: 'm-1', nombreModalidad: 'Presencial', idJornada: null, nombreJornada: null,
        idCoordinador: 'c-1', nombreCoordinador: 'Ana Pérez', idFacultad: 'f-1', nombreFacultad: 'Ingeniería', estaActivo: true,
    };

    function crear(programa: ProgramaAcademico | null, coordinadores = disponibles): void {
        fixture = TestBed.createComponent(DeanProgramaFormModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('programa', programa);
        fixture.componentRef.setInput('coordinadoresDisponibles', coordinadores);
        fixture.componentRef.setInput('tiposIdentificacion', [{ id: 'ti-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }]);
        fixture.componentRef.setInput('dominioCorreo', '@uco.edu.co');
        fixture.componentRef.setInput('tiposPrograma', tipos);
        fixture.componentRef.setInput('modalidades', modalidades);
        fixture.componentRef.setInput('jornadas', jornadas);
        fixture.detectChanges();
    }

    beforeEach(() => TestBed.configureTestingModule({ imports: [DeanProgramaFormModalComponent] }));

    it('alta: solo ofrece los coordinadores disponibles y bloquea el envío con campos obligatorios vacíos', () => {
        crear(null);
        expect(component.opcionesCoordinador()).toEqual(disponibles);
        expect(component.esEdicion()).toBe(false);
        expect(component.valido()).toBe(false);

        const emitido: ProgramaPayload[] = [];
        component.guardar.subscribe((p) => emitido.push(p));
        component.enviar();
        expect(emitido).toHaveLength(0);
    });

    it('alta: emite el payload tipado con modalidad y jornada opcionales como null', () => {
        crear(null);
        const emitido: ProgramaPayload[] = [];
        component.guardar.subscribe((p) => emitido.push(p));

        component.nombre.set('  Industrial  ');
        component.idTipoPrograma.set('t-1');
        component.idCoordinador.set('c-2');
        expect(component.valido()).toBe(true);
        component.enviar();

        expect(emitido).toEqual([{ nombre: 'Industrial', idTipoPrograma: 't-1', idCoordinador: 'c-2', idModalidad: null, idJornada: null }]);
    });

    it('el nombre de más de 50 caracteres o solo espacios no es válido', () => {
        crear(null);
        component.idTipoPrograma.set('t-1');
        component.idCoordinador.set('c-2');
        component.nombre.set('   ');
        expect(component.valido()).toBe(false);
        component.nombre.set('X'.repeat(51));
        expect(component.valido()).toBe(false);
        component.nombre.set('X'.repeat(50));
        expect(component.valido()).toBe(true);
    });

    it('edición: precarga los valores y el selector incluye al coordinador actual además de los disponibles', () => {
        crear(existente);
        expect(component.esEdicion()).toBe(true);
        expect(component.nombre()).toBe('Sistemas');
        expect(component.idModalidad()).toBe('m-1');
        expect(component.idJornada()).toBe('');
        expect(component.opcionesCoordinador().map((o) => o.id)).toEqual(['c-2', 'c-1']);

        const emitido: ProgramaPayload[] = [];
        component.guardar.subscribe((p) => emitido.push(p));
        component.enviar();
        expect(emitido[0]).toEqual({ nombre: 'Sistemas', idTipoPrograma: 't-1', idCoordinador: 'c-1', idModalidad: 'm-1', idJornada: null });
    });

    it('cancelar emite cerrar', () => {
        crear(null);
        let cerrado = false;
        component.cerrar.subscribe(() => (cerrado = true));
        component.cancelar();
        expect(cerrado).toBe(true);
    });

    it('muestra el mensaje de error recibido tal cual lo devolvió el backend', () => {
        crear(null);
        fixture.componentRef.setInput('error', 'Ya existe un programa académico con ese nombre en la facultad.');
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('Ya existe un programa académico con ese nombre en la facultad.');
    });

    it('F-DEC-S03: un envio vacio muestra bajo cada campo obligatorio su mensaje y el boton no esta deshabilitado', () => {
        crear(null);
        const el = fixture.nativeElement as HTMLElement;
        const enviar = el.querySelector('button[type="submit"]') as HTMLButtonElement;
        expect(enviar.disabled).toBe(false);
        expect(el.querySelectorAll('p[role="alert"]')).toHaveLength(0);
        component.enviar();
        fixture.detectChanges();
        const textos = Array.from(el.querySelectorAll('p[role="alert"]')).map((p) => p.textContent);
        expect(textos.some((t) => t?.includes('nombre del programa es obligatorio'))).toBe(true);
        expect(textos.some((t) => t?.includes('tipo de programa'))).toBe(true);
        expect(textos.some((t) => t?.includes('coordinador'))).toBe(true);
    });

    describe('H-63: facultad sin coordinadores libres', () => {
        const el = () => fixture.nativeElement as HTMLElement;

        function llenarPersona(): void {
            component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'ti-1' });
            component.alCambiarDato({ campo: 'numeroIdentificacion', valor: '1017000001' });
            component.alCambiarDato({ campo: 'primerNombre', valor: 'Paula' });
            component.alCambiarDato({ campo: 'segundoNombre', valor: '' });
            component.alCambiarDato({ campo: 'primerApellido', valor: 'Zuluaga' });
            component.alCambiarDato({ campo: 'segundoApellido', valor: '' });
            component.alCambiarDato({ campo: 'correo', valor: 'paula.nueva@uco.edu.co' });
        }

        it('con la lista vacía ofrece crear el coordinador ahí mismo y oculta el selector', () => {
            crear(null, []);
            expect(component.sinCoordinadoresLibres()).toBe(true);
            expect(el().querySelector('[data-testid="coordinador-nuevo"]')).not.toBeNull();
            expect(el().querySelector('select[name="coordinador"]')).toBeNull();
        });

        it('con coordinadores libres mantiene el selector y no ofrece el alta', () => {
            crear(null);
            expect(component.sinCoordinadoresLibres()).toBe(false);
            expect(el().querySelector('[data-testid="coordinador-nuevo"]')).toBeNull();
            expect(el().querySelector('select[name="coordinador"]')).not.toBeNull();
        });

        it('en edición nunca ofrece el alta, aunque no haya coordinadores libres', () => {
            crear(existente, []);
            expect(component.sinCoordinadoresLibres()).toBe(false);
        });

        it('un envío vacío no emite nada y muestra los errores de la persona', () => {
            crear(null, []);
            const programas: ProgramaPayload[] = [];
            const combinados: CoordinadorConProgramaPayload[] = [];
            component.guardar.subscribe((p) => programas.push(p));
            component.guardarConCoordinador.subscribe((p) => combinados.push(p));
            component.nombre.set('Enfermería');
            component.idTipoPrograma.set('t-1');
            component.enviar();
            fixture.detectChanges();

            expect(programas).toHaveLength(0);
            expect(combinados).toHaveLength(0);
            expect(component.valido()).toBe(false);
            expect(component.errorPersona('primerNombre')).toContain('obligatorio');
            expect(component.errorPersona('correo')).not.toBe('');
        });

        it('con los datos completos emite la misma carga del flujo combinado (persona + programaNuevo) y no el alta simple', () => {
            crear(null, []);
            const programas: ProgramaPayload[] = [];
            const combinados: CoordinadorConProgramaPayload[] = [];
            component.guardar.subscribe((p) => programas.push(p));
            component.guardarConCoordinador.subscribe((p) => combinados.push(p));
            component.nombre.set('  Enfermería ');
            component.idTipoPrograma.set('t-1');
            component.idModalidad.set('m-1');
            llenarPersona();
            expect(component.valido()).toBe(true);
            component.enviar();

            expect(programas).toHaveLength(0);
            expect(combinados).toEqual([{
                    tipoIdentificacionId: 'ti-1',
                    numeroIdentificacion: '1017000001',
                    primerNombre: 'Paula',
                    segundoNombre: '',
                    primerApellido: 'Zuluaga',
                    segundoApellido: '',
                    correo: 'paula.nueva@uco.edu.co',
                    idPrograma: null,
                    programaNuevo: { nombre: 'Enfermería', idTipoPrograma: 't-1', idModalidad: 'm-1' },
                }]);
        });

        it('el correo de otro dominio o un documento inválido bloquean el envío', () => {
            crear(null, []);
            component.nombre.set('Enfermería');
            component.idTipoPrograma.set('t-1');
            llenarPersona();
            component.alCambiarDato({ campo: 'correo', valor: 'paula@gmail.com' });
            expect(component.valido()).toBe(false);
            component.alCambiarDato({ campo: 'correo', valor: 'paula.nueva@uco.edu.co' });
            component.alCambiarDato({ campo: 'numeroIdentificacion', valor: 'abc' });
            expect(component.valido()).toBe(false);
        });
    });
});
