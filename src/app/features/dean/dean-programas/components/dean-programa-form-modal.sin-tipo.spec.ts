import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeanProgramaFormModalComponent } from './dean-programa-form-modal.component';
import { CoordinadorConProgramaPayload } from '../../../../core/models/programa-academico.model';

/**
 * DEUDA-001 P4a, TD-119: en el alta del programa con coordinador nuevo no se preselecciona el primer tipo de documento
 * y no se puede enviar sin elegirlo.
 */
describe('DEUDA-001 P4a TD-119: DeanProgramaFormModalComponent sin tipo de documento preseleccionado', () => {
    let fixture: ComponentFixture<DeanProgramaFormModalComponent>;
    let component: DeanProgramaFormModalComponent;

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [DeanProgramaFormModalComponent] });
        fixture = TestBed.createComponent(DeanProgramaFormModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('programa', null);
        fixture.componentRef.setInput('coordinadoresDisponibles', []);
        fixture.componentRef.setInput('tiposIdentificacion', [
            { id: 'ti-1', tipoIdentificacion: 'CC', nombre: 'Cédula' },
            { id: 'ti-2', tipoIdentificacion: 'CE', nombre: 'Extranjería' },
        ]);
        fixture.componentRef.setInput('dominioCorreo', '@uco.edu.co');
        fixture.componentRef.setInput('tiposPrograma', [{ id: 't-1', codigo: 'PRE', nombre: 'pregrado' }]);
        fixture.componentRef.setInput('modalidades', []);
        fixture.componentRef.setInput('jornadas', []);
        fixture.detectChanges();
    });

    function llenarSinTipo(): void {
        component.nombre.set('Industrial');
        component.idTipoPrograma.set('t-1');
        component.alCambiarDato({ campo: 'numeroIdentificacion', valor: '1017555444' });
        component.alCambiarDato({ campo: 'primerNombre', valor: 'Jorge' });
        component.alCambiarDato({ campo: 'primerApellido', valor: 'Henao' });
        component.alCambiarDato({ campo: 'correo', valor: 'jorge.henao@uco.edu.co' });
    }

    it('el selector de tipo de documento del coordinador nuevo arranca vacío', () => {
        const select = (fixture.nativeElement as HTMLElement).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;

        expect(component.persona().tipoIdentificacionId).toBe('');
        expect(select.value).toBe('');
    });

    it('sin elegir el tipo de documento el formulario no es válido y no emite el alta', () => {
        const emitidos: CoordinadorConProgramaPayload[] = [];
        component.guardarConCoordinador.subscribe((p) => emitidos.push(p));
        llenarSinTipo();

        expect(component.valido()).toBe(false);
        component.enviar();

        expect(emitidos).toEqual([]);
    });

    it('al elegir el tipo emite el alta con ese tipo', () => {
        const emitidos: CoordinadorConProgramaPayload[] = [];
        component.guardarConCoordinador.subscribe((p) => emitidos.push(p));
        llenarSinTipo();
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'ti-2' });

        component.enviar();

        expect(emitidos.length).toBe(1);
        expect(emitidos[0].tipoIdentificacionId).toBe('ti-2');
    });
});
