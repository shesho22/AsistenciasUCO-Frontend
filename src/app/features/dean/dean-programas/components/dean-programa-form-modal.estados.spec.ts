import { ComponentFixture, TestBed } from '@angular/core/testing';
import { DeanProgramaFormModalComponent } from './dean-programa-form-modal.component';
import { CatalogoPrograma, CoordinadorConProgramaPayload, ProgramaPayload } from '../../../../core/models/programa-academico.model';

describe('DeanProgramaFormModalComponent (captura por el DOM)', () => {
  let fixture: ComponentFixture<DeanProgramaFormModalComponent>;
  let component: DeanProgramaFormModalComponent;
  const el = () => fixture.nativeElement as HTMLElement;

  const tipos: CatalogoPrograma[] = [{ id: 't-1', codigo: 'PRE', nombre: 'pregrado' }];
  const modalidades: CatalogoPrograma[] = [{ id: 'm-1', codigo: 'PRE', nombre: 'Presencial' }];
  const jornadas: CatalogoPrograma[] = [{ id: 'j-1', codigo: 'DIU', nombre: 'Diurna' }];

  async function crear(coordinadores: { id: string; nombre: string }[]): Promise<void> {
    fixture = TestBed.createComponent(DeanProgramaFormModalComponent);
    component = fixture.componentInstance;
    fixture.componentRef.setInput('coordinadoresDisponibles', coordinadores);
    fixture.componentRef.setInput('tiposIdentificacion', [{ id: 'ti-1', tipoIdentificacion: 'CC', nombre: 'Cédula' }]);
    fixture.componentRef.setInput('dominioCorreo', '@uco.edu.co');
    fixture.componentRef.setInput('tiposPrograma', tipos);
    fixture.componentRef.setInput('modalidades', modalidades);
    fixture.componentRef.setInput('jornadas', jornadas);
    fixture.detectChanges();
    await fixture.whenStable();
  }

  function escribir(selector: string, valor: string, evento = 'input'): void {
    const control = el().querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    control.value = valor;
    control.dispatchEvent(new Event(evento));
  }

  beforeEach(() => TestBed.configureTestingModule({ imports: [DeanProgramaFormModalComponent] }));

  it('con coordinadores libres, llenar nombre, tipo, coordinador, modalidad y jornada y enviar emite el programa', async () => {
    await crear([{ id: 'c-2', nombre: 'Luis Gómez' }]);
    const emitido: ProgramaPayload[] = [];
    component.guardar.subscribe((p) => emitido.push(p));

    escribir('input[name="nombre"]', 'Industrial');
    escribir('select[name="tipo"]', 't-1', 'change');
    escribir('select[name="coordinador"]', 'c-2', 'change');
    escribir('select[name="modalidad"]', 'm-1', 'change');
    escribir('select[name="jornada"]', 'j-1', 'change');
    fixture.detectChanges();

    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();
    expect(emitido).toEqual([{ nombre: 'Industrial', idTipoPrograma: 't-1', idCoordinador: 'c-2', idModalidad: 'm-1', idJornada: 'j-1' }]);
  });

  it('el botón Cancelar y la X del modal emiten cerrar', async () => {
    await crear([{ id: 'c-2', nombre: 'Luis' }]);
    const cerrar = vi.fn();
    component.cerrar.subscribe(cerrar);
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes('Cancelar'))!.click();
    (el().querySelector('[data-modal-cerrar]') as HTMLButtonElement).click();
    expect(cerrar).toHaveBeenCalledTimes(2);
  });

  it('sin coordinadores libres, capturar la persona en el bloque de datos emite el alta combinada', async () => {
    await crear([]);
    expect(el().querySelector('[data-testid="coordinador-nuevo"]')).not.toBeNull();
    const emitido: CoordinadorConProgramaPayload[] = [];
    component.guardarConCoordinador.subscribe((p) => emitido.push(p));

    escribir('input[name="nombre"]', 'Mecatrónica');
    escribir('select[name="tipo"]', 't-1', 'change');
    escribir('select[name="tipoIdentificacionId"]', 'ti-1', 'change');
    escribir('input[name="numeroIdentificacion"]', '1017.555.444');
    escribir('input[name="primerNombre"]', 'Laura');
    escribir('input[name="segundoNombre"]', 'María');
    escribir('input[name="primerApellido"]', 'Gómez');
    escribir('input[name="segundoApellido"]', 'Ríos');
    escribir('input[name="correo"]', 'laura.gomez@uco.edu.co');
    fixture.detectChanges();

    expect(component.persona().numeroIdentificacion).toBe('1017555444');
    (el().querySelector('button[type="submit"]') as HTMLButtonElement).click();
    expect(emitido).toHaveLength(1);
    expect(emitido[0]).toMatchObject({
      tipoIdentificacionId: 'ti-1', numeroIdentificacion: '1017555444', primerNombre: 'Laura', primerApellido: 'Gómez',
      correo: 'laura.gomez@uco.edu.co', programaNuevo: { nombre: 'Mecatrónica', idTipoPrograma: 't-1' },
    });
  });
});
