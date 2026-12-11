import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { of, throwError } from 'rxjs';
import { UserPickerModalComponent, UserPickerItem } from './user-picker-modal.component';
import { ConsultasTransversalesService } from '../../../core/services/consultas-transversales.service';
import { DocenteFacultadItem } from '../../../core/models/consultas-transversales.model';
import { ApiPageResponse } from '../../../core/api/models/api-page-response.model';
import { ToastService } from '../toast/toast.component';
import { ModalComponent } from '../modal/modal.component';
import { ButtonComponent } from '../button/button.component';
import { PaginationComponent } from '../pagination/pagination.component';
import { ErrorCargaComponent } from '../error-carga/error-carga.component';

function pagina(filas: DocenteFacultadItem[], total = filas.length): ApiPageResponse<DocenteFacultadItem> {
    return { exitoso: true, elementos: filas, numeroPagina: 1, tamanoPagina: 10, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / 10)) };
}

const ROBERTO: DocenteFacultadItem = {
    idDocente: 'doc-1', numeroIdentificacion: '1017001', nombreCompleto: 'Roberto Carlos Gómez Pérez', correo: 'rgomez@uco.edu.co',
    activo: true, programas: 'Ingeniería de Sistemas', totalProgramas: 1, totalGrupos: 2, primerNombre: 'Roberto', segundoNombre: 'Carlos',
    primerApellido: 'Gómez', segundoApellido: 'Pérez', nombres: 'Roberto Carlos', apellidos: 'Gómez Pérez', idTipoIdentificacion: 'tid-cc',
    codigoTipoIdentificacion: 'CC',
};

describe('UserPickerModalComponent: interacción con la plantilla', () => {
    let fixture: ComponentFixture<UserPickerModalComponent>;
    let component: UserPickerModalComponent;
    let consultas: MockedObject<ConsultasTransversalesService>;

    beforeEach(async () => {
        consultas = {
            getDocentesFacultad: vi.fn(),
            getDocentesInstitucion: vi.fn().mockReturnValue(of(pagina([ROBERTO], 23))),
        } as unknown as MockedObject<ConsultasTransversalesService>;
        await TestBed.configureTestingModule({
            imports: [UserPickerModalComponent],
            providers: [
                { provide: ConsultasTransversalesService, useValue: consultas },
                { provide: ToastService, useValue: { error: vi.fn(), info: vi.fn(), success: vi.fn(), warning: vi.fn() } },
            ],
        }).compileComponents();
        fixture = TestBed.createComponent(UserPickerModalComponent);
        component = fixture.componentInstance;
    });

    function abrir(): void {
        fixture.componentRef.setInput('isOpen', true);
        fixture.detectChanges();
        fixture.detectChanges();
    }

    function botones(): { texto: string; accionar: () => void }[] {
        return fixture.debugElement.queryAll(By.directive(ButtonComponent)).map((d) => ({
            texto: (d.nativeElement as HTMLElement).textContent?.trim() ?? '',
            accionar: () => d.triggerEventHandler('clicked', new MouseEvent('click')),
        }));
    }

    it('Vincular emite el usuario elegido; el texto escrito y Enter consultan al servidor', () => {
        abrir();
        const elegidos: UserPickerItem[] = [];
        component.userSelected.subscribe((u) => elegidos.push(u));
        botones().find((b) => b.texto.startsWith('Vincular'))!.accionar();
        expect(elegidos[0].id).toBe('doc-1');
        expect(elegidos[0].nombreCompleto).toBe('Roberto Carlos Gómez Pérez');

        const input = (fixture.nativeElement as HTMLElement).querySelector<HTMLInputElement>('input[aria-label="Buscar persona"]');
        const entrada = input ?? document.querySelector<HTMLInputElement>('input[aria-label="Buscar persona"]')!;
        entrada.value = 'Gomez';
        entrada.dispatchEvent(new Event('input'));
        expect(component.searchQuery()).toBe('Gomez');
        consultas.getDocentesInstitucion.mockClear();
        fixture.debugElement.query(By.css('input[aria-label="Buscar persona"]')).triggerEventHandler('keyup.enter', new KeyboardEvent('keyup'));
        expect(consultas.getDocentesInstitucion).toHaveBeenCalledWith(expect.objectContaining({ busqueda: 'Gomez', pagina: 1 }));
    });

    it('la paginación pide la página y el tamaño elegidos', () => {
        abrir();
        const pag = fixture.debugElement.query(By.directive(PaginationComponent));
        consultas.getDocentesInstitucion.mockClear();
        pag.triggerEventHandler('pageChange', 2);
        expect(consultas.getDocentesInstitucion).toHaveBeenCalledWith(expect.objectContaining({ pagina: 2 }));
        consultas.getDocentesInstitucion.mockClear();
        pag.triggerEventHandler('pageSizeChange', 20);
        expect(consultas.getDocentesInstitucion).toHaveBeenCalledWith(expect.objectContaining({ tamano: 20, pagina: 1 }));
    });

    it('sin resultados ofrece registrar nuevo (botón central y del pie) y el cierre del modal emite cancelled', () => {
        consultas.getDocentesInstitucion.mockReturnValue(of(pagina([], 0)));
        abrir();
        expect((fixture.nativeElement as HTMLElement).textContent).toContain('No se encontraron resultados');
        let nuevos = 0;
        let cancelados = 0;
        component.requestNew.subscribe(() => nuevos++);
        component.cancelled.subscribe(() => cancelados++);

        botones().find((b) => b.texto.includes('Registrar como nuevo'))!.accionar();
        const pie = Array.from(fixture.nativeElement.querySelectorAll('button') as NodeListOf<HTMLButtonElement>).find((b) => b.textContent?.includes('Registrar nuevo'))
            ?? Array.from(document.querySelectorAll('button')).find((b) => b.textContent?.includes('Registrar nuevo'))!;
        pie.click();
        expect(nuevos).toBe(2);

        botones().find((b) => b.texto === 'Cerrar')!.accionar();
        fixture.debugElement.query(By.directive(ModalComponent)).triggerEventHandler('closed', undefined);
        expect(cancelados).toBe(2);
    });

    it('ante un error de carga muestra el bloque de error y Reintentar vuelve a consultar', () => {
        consultas.getDocentesInstitucion.mockReturnValue(throwError(() => new Error('falla')));
        abrir();
        const err = fixture.debugElement.query(By.directive(ErrorCargaComponent));
        expect(err).toBeTruthy();
        consultas.getDocentesInstitucion.mockClear();
        consultas.getDocentesInstitucion.mockReturnValue(of(pagina([ROBERTO], 1)));
        err.triggerEventHandler('reintentar', undefined);
        fixture.detectChanges();
        expect(consultas.getDocentesInstitucion).toHaveBeenCalled();
        expect(fixture.debugElement.query(By.directive(ErrorCargaComponent))).toBeNull();
    });

    it('iniciales: usa nombre y apellido, o la inicial del nombre completo, o «U» si no hay datos', () => {
        const base = { id: 'x', numeroIdentificacion: '1', nombres: '', apellidos: '', nombreCompleto: '' } as UserPickerItem;
        expect(component.iniciales({ ...base, primerNombre: 'ana', primerApellido: 'ruiz', nombreCompleto: 'Ana Ruiz' })).toBe('AR');
        expect(component.iniciales({ ...base, nombreCompleto: 'Luis Mora' })).toBe('L');
        expect(component.iniciales(base)).toBe('U');
    });
});
