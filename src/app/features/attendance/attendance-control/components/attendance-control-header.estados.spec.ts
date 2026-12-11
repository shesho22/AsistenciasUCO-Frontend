import type { Mock } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ClassSession } from '../../../../core/models/attendance.model';
import { AttendanceControlHeaderComponent } from './attendance-control-header.component';
import { FormSelectComponent } from '../../../../shared/components/form-select/form-select.component';

describe('AttendanceControlHeaderComponent eventos de la cabecera', () => {
    let fixture: ComponentFixture<AttendanceControlHeaderComponent>;
    let component: AttendanceControlHeaderComponent;

    const session: ClassSession = {
        id: 'ses-1', courseId: 'g1', sessionNumber: 1, title: 'Sesión 1', date: '2026-09-14',
        startTime: '08:00', endTime: '10:00', records: [],
    };

    const el = () => fixture.nativeElement as HTMLElement;
    const boton = (texto: RegExp): HTMLButtonElement =>
        Array.from(el().querySelectorAll<HTMLButtonElement>('button')).find((b) => texto.test(b.textContent ?? ''))!;
    const selects = () => fixture.debugElement.queryAll((d) => d.componentInstance instanceof FormSelectComponent && d.name === 'app-form-select').map((d) => d.componentInstance as FormSelectComponent);

    function espiar(): Record<string, Mock<(v?: unknown) => void>> {
        const nombres = ['markAllPresent', 'markAllAbsent', 'openEnrollment', 'openNewSession', 'openProjection', 'exportExcel', 'courseChange', 'sessionChange', 'backToOverview', 'backToGroups'] as const;
        const espias: Record<string, Mock<(v?: unknown) => void>> = {};
        for (const n of nombres) {
            espias[n] = vi.fn<(v?: unknown) => void>();
            (component[n] as { subscribe(f: (v?: unknown) => void): unknown }).subscribe(espias[n]);
        }
        return espias;
    }

    beforeEach(async () => {
        await TestBed.configureTestingModule({ imports: [AttendanceControlHeaderComponent] }).compileComponents();
        fixture = TestBed.createComponent(AttendanceControlHeaderComponent);
        component = fixture.componentInstance;
        fixture.componentRef.setInput('selectedCourseId', 'g1');
        fixture.componentRef.setInput('selectedSessionId', 'ses-1');
        fixture.componentRef.setInput('sessions', [session]);
        fixture.componentRef.setInput('currentSession', session);
    });

    it('en la vista de grupo "Ver Todos los Grupos" emite backToGroups y exportar emite exportExcel', () => {
        fixture.detectChanges();
        const e = espiar();
        boton(/Ver Todos los Grupos/).click();
        expect(e['backToGroups']).toHaveBeenCalledTimes(1);
        boton(/Exportar asistencia/).click();
        expect(e['exportExcel']).toHaveBeenCalledTimes(1);
        expect(e['backToOverview']).not.toHaveBeenCalled();
    });

    it('en el detalle "Volver al Grupo" emite backToOverview y "Todos Presentes" emite markAllPresent', () => {
        fixture.componentRef.setInput('isDetailMode', true);
        fixture.componentRef.setInput('showBackButton', true);
        fixture.detectChanges();
        const e = espiar();
        boton(/Volver al Grupo/).click();
        expect(e['backToOverview']).toHaveBeenCalledTimes(1);
        boton(/Todos Presentes/).click();
        expect(e['markAllPresent']).toHaveBeenCalledTimes(1);
    });

    it('con tomas (sin acciones masivas) aparece "Proyectar QR" y emite openProjection', () => {
        fixture.componentRef.setInput('isDetailMode', true);
        fixture.componentRef.setInput('bulkActions', false);
        fixture.detectChanges();
        const e = espiar();
        expect(el().textContent).not.toContain('Todos Presentes');
        boton(/Proyectar QR/).click();
        expect(e['openProjection']).toHaveBeenCalledTimes(1);
    });

    it('los selectores de grupo y de sesion emiten el valor elegido', () => {
        fixture.componentRef.setInput('isDetailMode', true);
        fixture.detectChanges();
        const e = espiar();
        const [grupo, sesion] = selects();
        grupo.valueChange.emit('g2');
        expect(e['courseChange']).toHaveBeenCalledWith('g2');
        sesion.valueChange.emit('ses-9');
        expect(e['sessionChange']).toHaveBeenCalledWith('ses-9');
    });

    it('un grupo sin sesiones ofrece "Programar Primera Sesión" que emite openNewSession', () => {
        fixture.componentRef.setInput('isDetailMode', true);
        fixture.componentRef.setInput('sessions', []);
        fixture.detectChanges();
        const e = espiar();
        expect(el().textContent).toContain('No hay sesiones programadas para este grupo');
        boton(/Programar Primera Sesión/).click();
        expect(e['openNewSession']).toHaveBeenCalledTimes(1);
    });
});
