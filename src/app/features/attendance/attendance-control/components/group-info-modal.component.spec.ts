import { ComponentFixture, TestBed } from '@angular/core/testing';
import { GroupInfoModalComponent } from './group-info-modal.component';

describe('GroupInfoModalComponent (IDENT-001 reenvio de verificacion)', () => {
    let fixture: ComponentFixture<GroupInfoModalComponent>;
    let component: GroupInfoModalComponent;

    const estudiantes = [
        { id: 'm-1', idEstudiante: 'est-1', nombreCompleto: 'Ada Lovelace', documento: '1001', correo: 'ada@uco.edu.co' },
        { id: 'm-2', idEstudiante: 'est-2', nombreCompleto: 'Grace Hopper', documento: '1002', correo: 'grace@uco.edu.co' },
        { id: 'm-3', nombreCompleto: 'Sin Id', documento: '1003' },
    ];

    const host = () => fixture.nativeElement as HTMLElement;
    const boton = (id: string) => host().querySelector<HTMLButtonElement>(`[data-testid="resend-verification-${id}"]`);

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [GroupInfoModalComponent] });
        fixture = TestBed.createComponent(GroupInfoModalComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('isOpen', true);
        fixture.componentRef.setInput('students', estudiantes);
        fixture.componentRef.setInput('totalStudents', estudiantes.length);
        fixture.detectChanges();
    });

    it('ofrece "Reenviar enlace" solo para filas con idEstudiante', () => {
        expect(boton('est-1')?.textContent).toContain('Reenviar enlace');
        expect(boton('est-2')).not.toBeNull();
        expect(host().querySelectorAll('[data-testid^="resend-verification-"]')).toHaveLength(2);
    });

    it('bloque E: el padron es una tabla con una fila por estudiante', () => {
        const filas = host().querySelectorAll('app-tabla-datos tbody tr[data-testid="grupo-info-estudiante"]');
        expect(filas).toHaveLength(3);
        expect(filas[0].textContent).toContain('Ada Lovelace');
        expect(filas[0].textContent).toContain('ada@uco.edu.co');
        expect(filas[0].querySelector('[data-testid="resend-verification-est-1"]')).not.toBeNull();
    });

    it('PAG-SERVIDOR lote 2: pinta la página que recibe, numera con la página del servidor y muestra el total real', () => {
        const pagina2 = Array.from({ length: 2 }, (_, i) => ({ id: `m-${i}`, nombreCompleto: `Estudiante ${i}`, documento: `${i}` }));
        fixture.componentRef.setInput('students', pagina2);
        fixture.componentRef.setInput('totalStudents', 17);
        fixture.componentRef.setInput('pagina', 2);
        fixture.detectChanges();
        const filas = host().querySelectorAll('tr[data-testid="grupo-info-estudiante"]');
        expect(filas).toHaveLength(2);
        expect(filas[0].querySelector('td')?.textContent?.trim()).toBe('16');
        expect(host().textContent).toContain('Estudiantes Matriculados (17)');
    });

    it('PAG-SERVIDOR lote 2: el cambio de página o de tamaño se emite al padre', () => {
        const paginas: number[] = [];
        const tamanos: number[] = [];
        component.paginaChange.subscribe((p) => paginas.push(p));
        component.tamanoPaginaChange.subscribe((t) => tamanos.push(t));
        fixture.componentRef.setInput('totalStudents', 40);
        fixture.detectChanges();

        const tabla = fixture.debugElement.query((d) => d.name === 'app-tabla-datos');
        tabla.triggerEventHandler('paginaChange', 3);
        tabla.triggerEventHandler('tamanoPaginaChange', 30);

        expect(paginas).toEqual([3]);
        expect(tamanos).toEqual([30]);
    });

    it('PAG-SERVIDOR lote 2: sin estudiantes en el grupo muestra el vacío', () => {
        fixture.componentRef.setInput('students', []);
        fixture.componentRef.setInput('totalStudents', 0);
        fixture.detectChanges();
        expect(host().textContent).toContain('No hay estudiantes matriculados en este grupo todavía.');
    });

    it('bloque E: mientras carga no pinta filas', () => {
        fixture.componentRef.setInput('isLoading', true);
        fixture.detectChanges();
        expect(host().querySelectorAll('tr[data-testid="grupo-info-estudiante"]')).toHaveLength(0);
        expect(host().querySelector('[data-testid="tabla-datos-esqueleto"]')).not.toBeNull();
    });

    it('emite el idEstudiante al pulsar el boton', () => {
        const emitidos: string[] = [];
        component.resendVerification.subscribe((id) => emitidos.push(id));

        boton('est-2')!.click();

        expect(emitidos).toEqual(['est-2']);
    });

    it('mientras reenvia deshabilita los botones y rotula el de la fila en curso', () => {
        fixture.componentRef.setInput('resendingStudentId', 'est-1');
        fixture.detectChanges();

        expect(boton('est-1')?.textContent).toContain('Enviando');
        expect(boton('est-1')?.disabled).toBe(true);
        expect(boton('est-2')?.textContent).toContain('Reenviar enlace');
        expect(boton('est-2')?.disabled).toBe(true);
    });
});
