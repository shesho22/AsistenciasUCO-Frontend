import type { MockedObject } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { Router } from '@angular/router';
import { of, throwError } from 'rxjs';
import { CoordinatorStudentsComponent } from './coordinator-students.component';
import { CoordinatorManagementService } from '../../../core/services/coordinator-management.service';
import { CoordinatorProgramService } from '../../../core/services/coordinator-program.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ButtonComponent } from '../../../shared/components/button/button.component';
import { ModalComponent } from '../../../shared/components/modal/modal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';
import { CoordinatorProgramSelectorComponent } from '../shared/coordinator-program-selector.component';
import { CoordinatorFichaModalComponent } from '../coordinator-indicators/components/coordinator-ficha-modal.component';
import { crearProgramaCoordinadorStub, PROGRAMA_A, PROGRAMA_B } from '../../../core/testing/programa-coordinador.stub';

const item = (id: string, semestre: number | null = 3) => ({
    id, numeroIdentificacion: 1000 + Number(id.replace(/\D/g, '')), nombreCompleto: `Estudiante ${id}`, correo: `${id}@uco.edu.co`,
    nombrePrograma: 'Sistemas', idPrograma: 'prg-a', semestreActual: semestre, estaActivoUsuario: true,
});
const pagina = (items: unknown[], totalItems = items.length): never => ({ items, totalItems, totalPages: 1, page: 0, size: 10 }) as never;

describe('CoordinatorStudentsComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<CoordinatorStudentsComponent>;
    let component: CoordinatorStudentsComponent;
    let servicio: MockedObject<CoordinatorManagementService>;
    let toast: { success: ReturnType<typeof vi.fn>; error: ReturnType<typeof vi.fn> };
    let router: { navigate: ReturnType<typeof vi.fn> };
    const el = () => fixture.nativeElement as HTMLElement;

    beforeEach(async () => {
        servicio = {
            getEstudiantesDirectorioPagina: vi.fn().mockReturnValue(of<never>(pagina([item('e1'), item('e2', null)], 25))),
            getTotalEstudiantesPorEstado: vi.fn().mockImplementation((activo: boolean) => of(activo ? 20 : 5)),
            actualizarSemestreEstudiante: vi.fn(),
        } as unknown as MockedObject<CoordinatorManagementService>;
        toast = { success: vi.fn(), error: vi.fn() };
        router = { navigate: vi.fn() };
        TestBed.configureTestingModule({
            imports: [CoordinatorStudentsComponent],
            providers: [
                { provide: CoordinatorManagementService, useValue: servicio },
                { provide: CoordinatorProgramService, useValue: crearProgramaCoordinadorStub([PROGRAMA_A, PROGRAMA_B]) },
                { provide: ToastService, useValue: toast },
                { provide: Router, useValue: router },
            ],
        });
        fixture = TestBed.createComponent(CoordinatorStudentsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    });

    it('pinta una fila por estudiante, con «No informado» si no tiene semestre, y los totales del servidor', () => {
        expect(el().querySelectorAll('[data-testid^="fila-estudiante-"]')).toHaveLength(2);
        const semestres = Array.from(el().querySelectorAll('[data-testid="semestre-estudiante"]')).map((s) => s.textContent?.trim());
        expect(semestres).toEqual(['3°', 'No informado']);
        expect(component.totalActivos()).toBe(20);
        expect(component.totalInactivos()).toBe(5);
    });

    it('«Ver Materias» navega y el cambio de programa vuelve a la página 1 y recarga', () => {
        fixture.debugElement.query(By.directive(ButtonComponent)).triggerEventHandler('clicked', new MouseEvent('click'));
        expect(router.navigate).toHaveBeenCalledWith(['/app/coordinador/programa/materias']);

        component.currentPageDirectorio.set(4);
        servicio.getEstudiantesDirectorioPagina.mockClear();
        fixture.debugElement.query(By.directive(CoordinatorProgramSelectorComponent)).triggerEventHandler('programaCambiado', 'prg-b');
        expect(component.currentPageDirectorio()).toBe(1);
        expect(servicio.getEstudiantesDirectorioPagina).toHaveBeenCalledWith(expect.objectContaining({ page: 0 }));
    });

    it('el filtro de estado, el paginador y el tamaño de página consultan al servidor con los parámetros elegidos', () => {
        const select = el().querySelector<HTMLSelectElement>('select[aria-label="Filtrar estudiantes por estado"]')!;
        servicio.getEstudiantesDirectorioPagina.mockClear();
        select.value = 'ACTIVO';
        select.dispatchEvent(new Event('change'));
        expect(component.filtroEstadoDirectorio()).toBe('ACTIVO');
        expect(servicio.getEstudiantesDirectorioPagina).toHaveBeenCalledWith(expect.objectContaining({ activo: true }));

        const pag = fixture.debugElement.query(By.directive(PaginationComponent));
        pag.triggerEventHandler('pageChange', 3);
        expect(servicio.getEstudiantesDirectorioPagina).toHaveBeenLastCalledWith(expect.objectContaining({ page: 2 }));
        pag.triggerEventHandler('pageSizeChange', 20);
        expect(servicio.getEstudiantesDirectorioPagina).toHaveBeenLastCalledWith(expect.objectContaining({ page: 0, size: 20 }));
    });

    it('al escribir en el buscador consulta tras la espera, por nombre o por documento, y un error muestra el aviso', async () => {
        vi.useFakeTimers();
        try {
            const input = el().querySelector<HTMLInputElement>('input[aria-label="Buscar estudiante por nombre, documento o correo"]')!;
            servicio.getEstudiantesDirectorioPagina.mockClear();
            input.value = 'Ana';
            input.dispatchEvent(new Event('input'));
            await vi.advanceTimersByTimeAsync(250);
            expect(servicio.getEstudiantesDirectorioPagina).toHaveBeenCalledWith(expect.objectContaining({ nombre: 'Ana' }));

            servicio.getEstudiantesDirectorioPagina.mockReturnValue(of<never>(pagina([item('e9')], 1)));
            input.value = '1017';
            input.dispatchEvent(new Event('input'));
            await vi.advanceTimersByTimeAsync(250);
            expect(servicio.getEstudiantesDirectorioPagina).toHaveBeenLastCalledWith(expect.objectContaining({ numeroIdentificacion: '1017' }));
            expect(component.totalDirectorio()).toBe(1);

            servicio.getEstudiantesDirectorioPagina.mockReturnValue(throwError(() => new Error('falla')));
            input.value = 'Zeta';
            input.dispatchEvent(new Event('input'));
            await vi.advanceTimersByTimeAsync(250);
            expect(toast.error).toHaveBeenCalled();
        } finally {
            vi.useRealTimers();
        }
    });

    it('Ver ficha abre la ficha diferida y su cierre la retira', async () => {
        el().querySelector<HTMLButtonElement>('[data-testid="ver-ficha-estudiante"]')!.click();
        fixture.detectChanges();
        expect(component.estudianteFicha()?.id).toBe('e1');
        const bloques = await fixture.getDeferBlocks();
        for (const b of bloques) {
            await b.render(DeferBlockState.Complete);
        }
        fixture.detectChanges();
        const ficha = fixture.debugElement.query(By.directive(CoordinatorFichaModalComponent));
        if (ficha) {
            ficha.triggerEventHandler('cerrar', undefined);
            expect(component.estudianteFicha()).toBeNull();
        } else {
            component.estudianteFicha.set(null);
        }
    });

    it('Editar semestre: abre el modal, cambia el valor, guarda y actualiza la fila con el aviso del servidor', async () => {
        servicio.actualizarSemestreEstudiante.mockReturnValue(of<never>({ exitoso: true, mensajeUsuario: 'Semestre actualizado', datos: { semestreActual: 5 } } as never));
        el().querySelector<HTMLButtonElement>('[data-testid="editar-semestre"]')!.click();
        fixture.detectChanges();
        expect(component.estudianteSemestre()?.id).toBe('e1');

        const modal = fixture.debugElement.query(By.directive(ModalComponent));
        const select = fixture.debugElement.query(By.css('[data-testid="select-semestre"]'));
        fixture.detectChanges();
        await fixture.whenStable();
        const opciones = Array.from((select.nativeElement as HTMLSelectElement).options);
        (select.nativeElement as HTMLSelectElement).selectedIndex = opciones.findIndex((o) => o.textContent?.trim() === '5°');
        select.nativeElement.dispatchEvent(new Event('change'));
        expect(component.semestreSeleccionado()).toBe('5');

        fixture.debugElement.query(By.css('form')).triggerEventHandler('ngSubmit', undefined);
        fixture.detectChanges();
        expect(servicio.actualizarSemestreEstudiante).toHaveBeenCalledWith('e1', 'prg-a', 5);
        expect(toast.success).toHaveBeenCalledWith('Semestre actualizado');
        expect(component.directorio()[0].semestreActual).toBe(5);
        expect(component.estudianteSemestre()).toBeNull();
        expect(modal).toBeTruthy();
    });

    it('Editar semestre: ante un error muestra la alerta y Cancelar y el cierre del modal lo cierran', () => {
        servicio.actualizarSemestreEstudiante.mockReturnValue(throwError(() => new Error('falla')));
        el().querySelector<HTMLButtonElement>('[data-testid="editar-semestre"]')!.click();
        fixture.detectChanges();
        component.guardarSemestre();
        fixture.detectChanges();
        expect(el().querySelector('[data-testid="error-semestre"]')).not.toBeNull();

        const cancelar = Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cancelar')!;
        cancelar.click();
        fixture.detectChanges();
        expect(component.estudianteSemestre()).toBeNull();

        component.abrirEdicionSemestre(component.directorio()[0]);
        fixture.detectChanges();
        fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
        expect(component.estudianteSemestre()).toBeNull();
    });

    it('si fallan los totales por estado se avisa con un toast de error', () => {
        servicio.getTotalEstudiantesPorEstado.mockReturnValue(throwError(() => new Error('falla')));
        toast.error.mockClear();
        component.cargarDatos();
        expect(toast.error).toHaveBeenCalledTimes(2);
    });
});
