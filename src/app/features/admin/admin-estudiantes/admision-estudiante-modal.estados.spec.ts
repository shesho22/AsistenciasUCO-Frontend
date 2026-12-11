import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of } from 'rxjs';
import { AdmisionEstudianteModalComponent } from './admision-estudiante-modal.component';
import { CatalogService } from '../../../core/services/catalog.service';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { DatosPersonaComponent } from '../../../shared/components/datos-persona/datos-persona.component';
import { ProgramaInstitucionDto } from '../../../core/models/role-management.model';

const programas: ProgramaInstitucionDto[] = [
    { id: 'prog-1', codigo: 'SIS', nombre: 'Ingeniería de Sistemas', idFacultad: 'fac-1', nombreFacultad: 'Ingeniería' },
    { id: 'prog-2', codigo: 'IND', nombre: 'Ingeniería Industrial', idFacultad: 'fac-1', nombreFacultad: 'Ingeniería' },
];

describe('AdmisionEstudianteModalComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<AdmisionEstudianteModalComponent>;
    let component: AdmisionEstudianteModalComponent;
    let admin: MockedObject<AdminManagementService>;

    beforeEach(async () => {
        admin = {
            getProgramasInstitucion: vi.fn().mockReturnValue(of({ exitoso: true, elementos: programas, numeroPagina: 1, tamanoPagina: 20, totalElementos: 2, totalPaginas: 1 })),
            admitirEstudiante: vi.fn().mockReturnValue(of({ exitoso: true, datos: { estadoCuenta: 'ACTIVA' } })),
        } as unknown as MockedObject<AdminManagementService>;
        TestBed.configureTestingModule({
            imports: [AdmisionEstudianteModalComponent],
            providers: [
                { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } },
                { provide: CatalogService, useValue: { getTiposIdentificacion: () => of({ exitoso: true, datos: [{ id: 't-cc', tipoIdentificacion: 'CC', nombre: 'Cédula' }] }) } },
                { provide: AdminManagementService, useValue: admin },
                { provide: ToastService, useValue: { success: vi.fn(), warning: vi.fn(), error: vi.fn(), info: vi.fn() } },
            ],
        });
        fixture = TestBed.createComponent(AdmisionEstudianteModalComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    });

    const combobox = () => document.querySelector<HTMLInputElement>('input[role="combobox"]')!;
    const opciones = () => Array.from(document.querySelectorAll<HTMLLIElement>('li[role="option"]'));

    it('enfocar el campo abre la lista y salir de él la cierra', () => {
        combobox().dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        expect(component.listaAbierta()).toBe(true);
        expect(opciones()).toHaveLength(2);
        combobox().dispatchEvent(new Event('blur'));
        fixture.detectChanges();
        expect(component.listaAbierta()).toBe(false);
        expect(opciones()).toHaveLength(0);
    });

    it('el botón de la flecha alterna la lista sin quitar el foco al campo', () => {
        const flecha = document.querySelector<HTMLButtonElement>('button[aria-label="Mostrar programas"]')!;
        const mousedown = new MouseEvent('mousedown', { cancelable: true, bubbles: true });
        flecha.dispatchEvent(mousedown);
        expect(mousedown.defaultPrevented).toBe(true);
        flecha.click();
        fixture.detectChanges();
        expect(component.listaAbierta()).toBe(true);
        flecha.click();
        fixture.detectChanges();
        expect(component.listaAbierta()).toBe(false);
    });

    it('al hacer clic o pulsar Enter sobre una opción se elige el programa y se muestra su etiqueta', () => {
        combobox().dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        const md = new MouseEvent('mousedown', { cancelable: true, bubbles: true });
        opciones()[0].dispatchEvent(md);
        expect(md.defaultPrevented).toBe(true);
        opciones()[0].click();
        fixture.detectChanges();
        expect(component.idPrograma()).toBe('prog-1');
        expect(component.busquedaPrograma()).toContain('Ingeniería de Sistemas');

        combobox().dispatchEvent(new Event('focus'));
        fixture.detectChanges();
        opciones()[1].dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
        fixture.detectChanges();
        expect(component.idPrograma()).toBe('prog-2');
    });

    it('escribir descarta la selección previa, y las flechas y Enter eligen con el teclado', () => {
        vi.useFakeTimers();
        try {
            component.idPrograma.set('prog-1');
            const campo = combobox();
            campo.value = 'Indus';
            campo.dispatchEvent(new Event('input'));
            fixture.detectChanges();
            expect(component.idPrograma()).toBe('');
            expect(component.listaAbierta()).toBe(true);
            vi.advanceTimersByTime(300);
            expect(admin.getProgramasInstitucion).toHaveBeenLastCalledWith({ texto: 'Indus', pagina: 1, tamano: 20 });

            campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowDown', bubbles: true }));
            campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'ArrowUp', bubbles: true }));
            expect(component.indiceActivo()).toBe(0);
            campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Enter', bubbles: true }));
            expect(component.idPrograma()).toBe('prog-1');
            campo.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }));
            expect(component.listaAbierta()).toBe(false);
        } finally {
            vi.useRealTimers();
        }
    });

    it('sin programas que coincidan la lista lo dice', () => {
        admin.getProgramasInstitucion.mockReturnValue(of({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 20, totalElementos: 0, totalPaginas: 1 }));
        component.buscarProgramas('zzz');
        component.abrirLista();
        fixture.detectChanges();
        expect(document.body.textContent).toContain('Sin programas que coincidan.');
    });

    it('al cambiar un dato personal en el bloque compartido se actualiza el formulario', () => {
        const bloque = fixture.debugElement.query(By.directive(DatosPersonaComponent));
        bloque.triggerEventHandler('cambio', { campo: 'primerNombre', valor: 'Carlos' });
        bloque.triggerEventHandler('cambio', { campo: 'numeroIdentificacion', valor: '1017000222' });
        expect(component.primerNombre()).toBe('Carlos');
        expect(component.numeroIdentificacion()).toBe('1017000222');
    });

    it('Admitir estudiante guarda con los datos escritos; Cancelar y el cierre del modal emiten cerrar', () => {
        component.tipoIdentificacionId.set('t-cc');
        component.numeroIdentificacion.set('1017000222');
        component.primerNombre.set('Carlos');
        component.primerApellido.set('Pérez');
        component.correo.set('carlos.perez@uco.edu.co');
        component.idPrograma.set('prog-1');
        fixture.detectChanges();
        const botones = Array.from(document.querySelectorAll('button'));
        const admitir = botones.find((b) => b.textContent?.includes('Admitir estudiante'))!;
        expect(admitir.disabled).toBe(false);
        admitir.click();
        expect(admin.admitirEstudiante).toHaveBeenCalledWith(expect.objectContaining({ numeroIdentificacion: '1017000222', idPrograma: 'prog-1' }));

        let cierres = 0;
        component.cerrar.subscribe(() => cierres++);
        botones.find((b) => b.textContent?.trim() === 'Cancelar')!.click();
        fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
        expect(cierres).toBe(2);
    });

    it('al redimensionar la ventana con la lista abierta se reposiciona', () => {
        component.abrirLista();
        fixture.detectChanges();
        window.dispatchEvent(new Event('resize'));
        expect(component.estiloLista()['left']).toBeDefined();
    });
});
