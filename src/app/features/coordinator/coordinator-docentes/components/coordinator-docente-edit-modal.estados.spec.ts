import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { CatalogService } from '../../../../core/services/catalog.service';
import { CorreccionIdentidadService } from '../../../../core/services/correccion-identidad.service';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { CoordinatorDocenteEditModalComponent } from './coordinator-docente-edit-modal.component';
import { ActualizarDocentePayload, DocentePrograma } from '../../../../core/models/docente-programa.model';

describe('CoordinatorDocenteEditModalComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<CoordinatorDocenteEditModalComponent>;
    let component: CoordinatorDocenteEditModalComponent;

    const docente: DocentePrograma = {
        idDocentePrograma: 'dp-1', idDocente: 'doc-1', idUsuario: 'u-1', codigoTipoIdentificacion: 'CC', numeroIdentificacion: '1017555444',
        primerNombre: 'Jorge', segundoNombre: 'Luis', primerApellido: 'Henao', segundoApellido: null, nombreCompleto: 'Jorge Luis Henao',
        correo: 'jorge@uco.edu.co',
        fechaVinculacionUtc: '2026-10-22T10:00:00Z', totalGruposPrograma: 1, estaActivo: true,
    };

    beforeEach(async () => {
        TestBed.configureTestingModule({
            imports: [CoordinatorDocenteEditModalComponent],
            providers: [
                { provide: CorreccionIdentidadService, useValue: { permiteCorregirDocumento: () => of(false) } },
                { provide: CatalogService, useValue: { getTiposIdentificacion: () => of({ exitoso: true, datos: [] }) } },
            ],
        });
        fixture = TestBed.createComponent(CoordinatorDocenteEditModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('docente', docente);
        fixture.detectChanges();
        await fixture.whenStable();
    });

    function escribir(nombre: string, valor: string): void {
        const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`input[name="${nombre}"]`)!;
        input.value = valor;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    it('al escribir en los cuatro campos se actualiza el formulario y al enviar el formulario se emiten solo los cambios', () => {
        const emitidos: ActualizarDocentePayload[] = [];
        component.guardar.subscribe((p) => emitidos.push(p));
        escribir('primerNombre', 'Mario');
        escribir('segundoNombre', 'Andres');
        escribir('primerApellido', 'Gil');
        escribir('segundoApellido', 'Soto');
        expect(component.form).toEqual({ primerNombre: 'Mario', segundoNombre: 'Andres', primerApellido: 'Gil', segundoApellido: 'Soto' });

        fixture.debugElement.query(By.css('form')).triggerEventHandler('ngSubmit', undefined);

        expect(emitidos).toEqual([{ primerNombre: 'Mario', segundoNombre: 'Andres', primerApellido: 'Gil', segundoApellido: 'Soto' }]);
    });

    it('el botón Cancelar y el cierre del modal emiten cerrar', () => {
        let cierres = 0;
        component.cerrar.subscribe(() => cierres++);
        const cancelar = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Cancelar'))!;
        cancelar.click();
        fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
        expect(cierres).toBe(2);
    });

    it('el estado del bloque de documento llega a la señal y los nombres inválidos muestran el error en pantalla', () => {
        fixture.debugElement.query(By.css('app-correccion-documento')).triggerEventHandler('estadoCambio', { valido: false, documento: null, motivo: '' });
        expect(component.documento().valido).toBe(false);

        component.documento.set({ valido: true, documento: null, motivo: '' });
        escribir('primerNombre', 'Mar1o');
        fixture.debugElement.query(By.css('form')).triggerEventHandler('ngSubmit', undefined);
        fixture.detectChanges();
        const alerta = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
        expect(alerta?.textContent).toContain('letras');
    });
});
