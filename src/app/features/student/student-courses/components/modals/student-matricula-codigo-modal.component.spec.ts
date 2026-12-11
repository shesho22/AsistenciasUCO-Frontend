import { ComponentFixture, TestBed } from '@angular/core/testing';
import { EnvioMatriculaCodigo, StudentMatriculaCodigoModalComponent } from './student-matricula-codigo-modal.component';

describe('StudentMatriculaCodigoModalComponent (HU176B)', () => {
    let fixture: ComponentFixture<StudentMatriculaCodigoModalComponent>;
    let component: StudentMatriculaCodigoModalComponent;

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [StudentMatriculaCodigoModalComponent] }).compileComponents();
        fixture = TestBed.createComponent(StudentMatriculaCodigoModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('isOpen', true);
        fixture.detectChanges();
    });

    const confirmar = () => Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Confirmar Matrícula')) as HTMLButtonElement;

    it('T-FE-08: el botón de confirmar está deshabilitado con 5 dígitos o con letras', () => {
        for (const valor of ['', '12345', '12ab56', 'GRP-101', '1234567']) {
            component.codigo.set(valor);
            fixture.detectChanges();
            expect(component.pinValido(), valor).toBe(false);
            expect(confirmar().disabled, valor).toBe(true);
        }
    });

    it('con un PIN de 6 dígitos habilita el botón y emite el PIN al confirmar', () => {
        const emitidos: EnvioMatriculaCodigo[] = [];
        component.submitted.subscribe((v) => emitidos.push(v));
        component.codigo.set(' 482913 ');
        fixture.detectChanges();

        expect(confirmar().disabled).toBe(false);
        confirmar().click();

        expect(emitidos).toEqual(['482913']);
    });

    it('el botón se deshabilita mientras se procesa la matrícula', () => {
        component.codigo.set('482913');
        fixture.componentRef.setInput('processing', true);
        fixture.detectChanges();

        expect(Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).some((b) => b.disabled)).toBe(true);
    });

    it('precarga el PIN que trae el login', () => {
        fixture.componentRef.setInput('codigoInicial', '482913');
        fixture.detectChanges();

        expect(component.codigo()).toBe('482913');
        expect(component.pinValido()).toBe(true);
    });

    it('DEC-078: en un grupo compartido exige elegir el programa y lo envía con el PIN', () => {
        const emitidos: EnvioMatriculaCodigo[] = [];
        component.submitted.subscribe((v) => emitidos.push(v));
        fixture.componentRef.setInput('programas', [
            { idPrograma: 'prg-a', nombre: 'Administración' },
            { idPrograma: 'prg-b', nombre: 'Sistemas' },
        ]);
        component.codigo.set('482913');
        fixture.detectChanges();

        const select = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="matricula-programa"]') as HTMLSelectElement;
        expect(Array.from(select.options).map((o) => o.textContent?.trim())).toEqual(['Seleccione...', 'Administración', 'Sistemas']);
        expect(confirmar().disabled).toBe(true);

        component.programaId.set('prg-b');
        fixture.detectChanges();
        expect(confirmar().disabled).toBe(false);
        confirmar().click();

        expect(emitidos).toEqual([{ pin: '482913', idPrograma: 'prg-b' }]);
    });

    it('F-EST-012: con tokenInicial el botón confirmar está habilitado y emite el token', () => {
        let emitido!: EnvioMatriculaCodigo;
        component.submitted.subscribe((v) => (emitido = v));
        fixture.componentRef.setInput('tokenInicial', 'TOKEN_ABC_123');
        fixture.detectChanges();

        expect(component.pinValido()).toBe(true);
        expect(confirmar().disabled).toBe(false);
        confirmar().click();

        expect(emitido).toEqual({ token: 'TOKEN_ABC_123' });
    });

    it('Cancelar emite closed', () => {
        let cerrado = false;
        component.closed.subscribe(() => (cerrado = true));
        const cancelar = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button')).find((b) => b.textContent?.includes('Cancelar')) as HTMLButtonElement;

        cancelar.click();

        expect(cerrado).toBe(true);
    });

    describe('accesibilidad (F-EST-010)', () => {
        const el = () => fixture.nativeElement as HTMLElement;

        it('es un dialogo modal con titulo asociado', () => {
            const dialogo = el().querySelector('[role="dialog"]') as HTMLElement;
            expect(dialogo).not.toBeNull();
            expect(dialogo.getAttribute('aria-modal')).toBe('true');
            expect(dialogo.getAttribute('aria-labelledby')).toBeTruthy();
        });

        it('el campo PIN tiene etiqueta visible, inputmode numerico y patron', () => {
            const input = el().querySelector('input') as HTMLInputElement;
            expect(input.getAttribute('inputmode')).toBe('numeric');
            expect(input.getAttribute('pattern')).toBe('[0-9]*');
            const label = el().querySelector(`label[for="${input.id}"]`);
            expect(input.id).toBeTruthy();
            expect(label?.textContent).toContain('PIN');
        });

        it('descarta letras y simbolos al escribir el PIN', () => {
            const input = el().querySelector('input') as HTMLInputElement;
            input.value = '12ab-34';
            input.dispatchEvent(new Event('input'));
            fixture.detectChanges();
            expect(component.codigo()).toBe('1234');
        });

        it('Escape cierra el modal', () => {
            let cerrado = false;
            component.closed.subscribe(() => (cerrado = true));
            document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape' }));
            expect(cerrado).toBe(true);
        });

        it('el boton de cierre tiene nombre accesible', () => {
            expect(el().querySelector('button[aria-label="Cerrar modal"]')).not.toBeNull();
        });
    });

    it('DEC-078: preselecciona el programa conservado del login solo si es uno de los elegibles', () => {
        fixture.componentRef.setInput('programas', [
            { idPrograma: 'prg-a', nombre: 'A' },
            { idPrograma: 'prg-b', nombre: 'B' },
        ]);
        fixture.componentRef.setInput('programaInicial', 'prg-b');
        fixture.detectChanges();
        expect(component.programaId()).toBe('prg-b');

        component.programaId.set('');
        fixture.componentRef.setInput('programaInicial', 'prg-x');
        fixture.detectChanges();
        expect(component.programaId()).toBe('');
    });
});
