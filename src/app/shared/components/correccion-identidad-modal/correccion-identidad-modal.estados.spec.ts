import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { CorreccionIdentidadModalComponent } from './correccion-identidad-modal.component';
import { ModalComponent } from '../modal/modal.component';
import { CatalogService } from '../../../core/services/catalog.service';
import { CorreccionIdentidadService } from '../../../core/services/correccion-identidad.service';
import { CorregirIdentidadPayload } from '../../../core/models/correccion-identidad.model';

describe('CorreccionIdentidadModalComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<CorreccionIdentidadModalComponent>;
    let component: CorreccionIdentidadModalComponent;

    beforeEach(() => {
        TestBed.configureTestingModule({
            imports: [CorreccionIdentidadModalComponent],
            providers: [
                { provide: CorreccionIdentidadService, useValue: { permiteCorregirDocumento: () => of(true) } },
                {
                    provide: CatalogService,
                    useValue: { getTiposIdentificacion: () => of({ exitoso: true, datos: [{ id: 't-cc', tipoIdentificacion: 'CC', nombre: 'Cédula' }] }) },
                },
            ],
        });
        fixture = TestBed.createComponent(CorreccionIdentidadModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('actual', {
            primerNombre: 'Ana',
            segundoNombre: null,
            primerApellido: 'Gomes',
            segundoApellido: null,
            numeroIdentificacion: 1001,
            codigoTipoIdentificacion: 'CC',
        });
        fixture.detectChanges();
        fixture.detectChanges();
    });

    function escribir(nombre: string, valor: string): void {
        const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>(`input[name="${nombre}"]`)!;
        input.value = valor;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    it('al escribir en cada campo se actualizan las señales de nombres y apellidos', () => {
        escribir('primerNombre', 'Luisa');
        escribir('segundoNombre', 'Maria');
        escribir('primerApellido', 'Perez');
        escribir('segundoApellido', 'Rojas');
        expect(component.primerNombre()).toBe('Luisa');
        expect(component.segundoNombre()).toBe('Maria');
        expect(component.primerApellido()).toBe('Perez');
        expect(component.segundoApellido()).toBe('Rojas');
    });

    it('el estado del componente de documento llega a la señal y habilita Guardar, que emite el payload', () => {
        const emitidos: CorregirIdentidadPayload[] = [];
        component.guardar.subscribe((p) => emitidos.push(p));
        const el = fixture.nativeElement as HTMLElement;
        const guardar = el.querySelector<HTMLButtonElement>('[data-accion="guardar"]')!;
        expect(guardar.disabled).toBe(true);

        const doc = fixture.debugElement.query(By.css('app-correccion-documento'));
        doc.triggerEventHandler('estadoCambio', { valido: true, documento: null, motivo: 'Tilde' });
        fixture.detectChanges();

        expect(component.documento().motivo).toBe('Tilde');
        expect(guardar.disabled).toBe(false);
        guardar.click();
        expect(emitidos).toHaveLength(1);
        expect(emitidos[0].motivo).toBe('Tilde');
    });

    it('Cancelar y el cierre del modal emiten cancelar', () => {
        let cancelados = 0;
        component.cancelar.subscribe(() => cancelados++);
        (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('[data-accion="cancelar"]')!.click();
        fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
        expect(cancelados).toBe(2);
    });
});
