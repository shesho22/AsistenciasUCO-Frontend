import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActionMenuComponent, ActionMenuItem } from './action-menu.component';

describe('ActionMenuComponent (CULM-001, patron "Mas acciones")', () => {
    let fixture: ComponentFixture<ActionMenuComponent>;
    const items: ActionMenuItem[] = [
        { id: 'a', label: 'Copiar PIN', testid: 'it-a' },
        { id: 'b', label: 'Regenerar', testid: 'it-b', disabled: true },
        { id: 'c', label: 'Cerrar toma', testid: 'it-c', danger: true },
    ];
    const root = (): HTMLElement => fixture.nativeElement as HTMLElement;
    const q = (s: string): HTMLElement | null => root().querySelector(s);
    const trigger = (): HTMLButtonElement => q('[data-testid="action-menu-trigger"]') as HTMLButtonElement;
    const opciones = (): HTMLElement[] => Array.from(root().querySelectorAll('[role="menuitem"]'));

    function crear(inputs: Record<string, unknown> = {}): void {
        fixture = TestBed.createComponent(ActionMenuComponent);
        fixture.componentRef.setInput('items', items);
        for (const [k, v] of Object.entries(inputs))
            fixture.componentRef.setInput(k, v);
        fixture.detectChanges();
    }
    function abrir(): void {
        trigger().click();
        fixture.detectChanges();
    }
    async function abrirYEnfocar(): Promise<void> {
        abrir();
        await new Promise<void>((r) => setTimeout(r, 0));
    }
    const tecla = (el: Element, key: string): void => {
        el.dispatchEvent(new KeyboardEvent('keydown', { key, bubbles: true }));
    };

    beforeEach(() => TestBed.configureTestingModule({ imports: [ActionMenuComponent] }));

    it('alinea el panel al borde derecho por defecto y al izquierdo con alineacion="start"', () => {
        crear();
        abrir();
        expect(q('[role="menu"]')!.className).toContain('right-0');
        expect(q('[role="menu"]')!.className).not.toContain('left-0');

        crear({ alineacion: 'start' });
        abrir();
        expect(q('[role="menu"]')!.className).toContain('left-0');
        expect(q('[role="menu"]')!.className).not.toContain('right-0');
    });

    it('declara OnPush', () => {
        const meta = (ActionMenuComponent as unknown as {
            ɵcmp: {
                onPush: boolean;
            };
        }).ɵcmp;
        expect(meta.onPush).toBe(true);
    });

    it('inicia cerrado con aria-haspopup, aria-expanded=false y aria-label', () => {
        crear();
        expect(q('[role="menu"]')).toBeNull();
        expect(trigger().getAttribute('aria-haspopup')).toBe('menu');
        expect(trigger().getAttribute('aria-expanded')).toBe('false');
        expect(trigger().getAttribute('aria-label')).toBe('Más acciones');
    });

    it('usa un aria-label personalizado', () => {
        crear({ label: 'Acciones del grupo' });
        expect(trigger().getAttribute('aria-label')).toBe('Acciones del grupo');
    });

    it('al abrir muestra role=menu con un menuitem por accion y marca expandido', () => {
        crear();
        abrir();
        expect(q('[role="menu"]')).not.toBeNull();
        expect(opciones()).toHaveLength(3);
        expect(trigger().getAttribute('aria-expanded')).toBe('true');
        expect(q('[data-testid="it-c"]')?.textContent).toContain('Cerrar toma');
    });

    it('emite el id al elegir una accion y cierra el menu', () => {
        crear();
        const ids: string[] = [];
        fixture.componentInstance.selected.subscribe((id) => ids.push(id));
        abrir();
        (q('[data-testid="it-a"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(ids).toEqual(['a']);
        expect(q('[role="menu"]')).toBeNull();
    });

    it('no emite una accion deshabilitada', () => {
        crear();
        const ids: string[] = [];
        fixture.componentInstance.selected.subscribe((id) => ids.push(id));
        abrir();
        expect((q('[data-testid="it-b"]') as HTMLButtonElement).disabled).toBe(true);
        (q('[data-testid="it-b"]') as HTMLButtonElement).click();
        expect(ids).toEqual([]);
    });

    it('resalta la accion peligrosa', () => {
        crear();
        abrir();
        expect(q('[data-testid="it-c"]')?.className).toContain('text-danger');
    });

    it('Escape cierra, devuelve el foco al boton y no se propaga', () => {
        crear();
        abrir();
        const propagado = vi.fn().mockName('propagado');
        document.addEventListener('keydown', propagado);
        tecla(opciones()[0], 'Escape');
        document.removeEventListener('keydown', propagado);
        fixture.detectChanges();
        expect(q('[role="menu"]')).toBeNull();
        expect(propagado).not.toHaveBeenCalled();
        expect(document.activeElement).toBe(trigger());
    });

    it('Escape con el menu cerrado se propaga (no lo consume)', () => {
        crear();
        const propagado = vi.fn().mockName('propagado');
        document.addEventListener('keydown', propagado);
        tecla(trigger(), 'Escape');
        document.removeEventListener('keydown', propagado);
        expect(propagado).toHaveBeenCalled();
    });

    it('Escape sobre el boton con el menu abierto lo cierra sin propagar', () => {
        crear();
        abrir();
        const propagado = vi.fn().mockName('propagado');
        document.addEventListener('keydown', propagado);
        tecla(trigger(), 'Escape');
        document.removeEventListener('keydown', propagado);
        fixture.detectChanges();
        expect(q('[role="menu"]')).toBeNull();
        expect(propagado).not.toHaveBeenCalled();
    });

    it('abrir enfoca la primera accion habilitada y las flechas navegan entre las habilitadas', async () => {
        crear();
        document.body.appendChild(root());
        await abrirYEnfocar();
        const [a, , c] = opciones();
        expect(document.activeElement).toBe(a);
        tecla(a, 'ArrowDown');
        expect(document.activeElement).toBe(c);
        tecla(c, 'ArrowDown');
        expect(document.activeElement).toBe(a);
        tecla(a, 'ArrowUp');
        expect(document.activeElement).toBe(c);
        tecla(c, 'Home');
        expect(document.activeElement).toBe(a);
        tecla(a, 'End');
        expect(document.activeElement).toBe(c);
        root().remove();
    });

    it('ArrowDown sobre el boton cerrado abre el menu', () => {
        crear();
        tecla(trigger(), 'ArrowDown');
        fixture.detectChanges();
        expect(q('[role="menu"]')).not.toBeNull();
    });

    it('ArrowDown sobre el boton con el menu abierto lo mantiene abierto', () => {
        crear();
        abrir();
        tecla(trigger(), 'ArrowDown');
        fixture.detectChanges();
        expect(q('[role="menu"]')).not.toBeNull();
    });

    it('un clic dentro del host no cierra; uno fuera si', () => {
        crear();
        abrir();
        root().click();
        fixture.detectChanges();
        expect(q('[role="menu"]')).not.toBeNull();
        document.body.click();
        fixture.detectChanges();
        expect(q('[role="menu"]')).toBeNull();
    });

    it('un clic fuera con el menu cerrado no hace nada', () => {
        crear();
        document.body.click();
        fixture.detectChanges();
        expect(q('[role="menu"]')).toBeNull();
    });

    it('el segundo clic sobre el boton cierra el menu', () => {
        crear();
        abrir();
        abrir();
        expect(q('[role="menu"]')).toBeNull();
    });

    it('Tab cierra el menu', () => {
        crear();
        abrir();
        tecla(opciones()[0], 'Tab');
        fixture.detectChanges();
        expect(q('[role="menu"]')).toBeNull();
    });

    it('una tecla cualquiera no cierra el menu', () => {
        crear();
        abrir();
        tecla(opciones()[0], 'x');
        fixture.detectChanges();
        expect(q('[role="menu"]')).not.toBeNull();
    });

    it('placement top abre hacia arriba y tone dark ajusta el boton', () => {
        crear({ placement: 'top', tone: 'dark' });
        abrir();
        expect(q('[role="menu"]')?.className).toContain('bottom-full');
        expect(trigger().className).toContain('text-white');
    });

    it('placement bottom abre hacia abajo', () => {
        crear();
        // Fija la posicion del boton: si no, el resultado depende del alto de la ventana del navegador de pruebas.
        vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 10, 80, 44));
        abrir();
        expect(q('[role="menu"]')?.className).toContain('top-full');
    });

    it('MEJORAS-SERGIO 7: sin espacio debajo del boton abre hacia arriba para no recortar opciones', () => {
        crear();
        vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, window.innerHeight - 50, 80, 44));
        abrir();
        expect(q('[role="menu"]')?.className).toContain('bottom-full');
        expect(opciones().length).toBe(3);
    });

    it('MEJORAS-SERGIO 7: con espacio debajo sigue abriendo hacia abajo', () => {
        crear();
        vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(new DOMRect(0, 10, 80, 44));
        abrir();
        expect(q('[role="menu"]')?.className).toContain('top-full');
    });

    it('sin acciones no renderiza el boton', () => {
        crear({ items: [] });
        expect(trigger()).toBeNull();
    });

    describe('flotante (menu dentro de una tabla con desplazamiento)', () => {
        function rect(top: number, bottom: number, right: number): DOMRect {
            return { top, bottom, right, left: right - 100, width: 100, height: bottom - top, x: right - 100, y: top, toJSON: () => ({}) } as DOMRect;
        }

        it('sin flotante el panel sigue anclado al boton (absolute)', () => {
            crear();
            abrir();
            const panel = q('[role="menu"]') as HTMLElement;
            expect(panel.className).toContain('absolute');
            expect(panel.style.top).toBe('');
        });

        it('con espacio debajo, el panel fijo se abre bajo el boton y alineado a su borde derecho', () => {
            crear({ flotante: true });
            vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(rect(100, 144, window.innerWidth - 40));
            abrir();
            const panel = q('[role="menu"]') as HTMLElement;
            expect(panel.className).toContain('fixed');
            expect(panel.style.top).toBe('152px');
            expect(panel.style.bottom).toBe('');
            expect(panel.style.right).toBe('40px');
        });

        it('sin espacio debajo, el panel fijo se abre hacia arriba', () => {
            crear({ flotante: true });
            const h = window.innerHeight;
            vi.spyOn(trigger(), 'getBoundingClientRect').mockReturnValue(rect(h - 50, h - 6, window.innerWidth - 40));
            abrir();
            const panel = q('[role="menu"]') as HTMLElement;
            expect(panel.style.top).toBe('');
            expect(panel.style.bottom).toBe('58px');
        });

        it('desplazar cualquier contenedor o cambiar el tamaño de la ventana cierra el panel flotante', () => {
            crear({ flotante: true });
            abrir();
            document.body.dispatchEvent(new Event('scroll'));
            fixture.detectChanges();
            expect(q('[role="menu"]')).toBeNull();

            abrir();
            window.dispatchEvent(new Event('resize'));
            fixture.detectChanges();
            expect(q('[role="menu"]')).toBeNull();
        });

        it('el menu no flotante no se cierra al desplazar', () => {
            crear();
            abrir();
            document.body.dispatchEvent(new Event('scroll'));
            fixture.detectChanges();
            expect(q('[role="menu"]')).not.toBeNull();
        });
    });
});
