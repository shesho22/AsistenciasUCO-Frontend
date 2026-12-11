import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { AdminFacultadesComponent } from './admin-facultades.component';
import { AdminManagementService } from '../../../core/services/admin-management.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { DecanoItem, FacultadItem } from '../../../core/models/role-management.model';

describe('AdminFacultadesComponent (flujos de la pantalla desde el DOM)', () => {
  let fixture: ComponentFixture<AdminFacultadesComponent>;
  let component: AdminFacultadesComponent;
  let admin: Record<string, ReturnType<typeof vi.fn>>;
  let toast: MockedObject<ToastService>;
  const el = () => fixture.nativeElement as HTMLElement;

  const fac = (id: string, estado: 'ACTIVO' | 'INACTIVO' = 'ACTIVO'): FacultadItem => ({
    id, codigo: '', nombre: `Facultad ${id}`, decanoId: 'dec-1', decanoNombre: 'Dr. Gómez', estado, totalProgramas: 3, totalEstudiantes: 100,
    idInstitucion: 'inst-1',
  } as FacultadItem);
  const decanos = [
    { id: 'dec-1', numeroIdentificacion: '123', nombres: 'Roberto', apellidos: 'Gómez', nombreCompleto: 'Roberto Gómez', correo: 'r@uco.edu.co', tipoIdentificacion: 'CC' },
    { id: 'dec-2', numeroIdentificacion: '456', nombres: 'María', apellidos: 'Pérez', correo: '', estado: 'ACTIVO' },
  ] as unknown as DecanoItem[];
  const pagina = (elementos: FacultadItem[], total = elementos.length) => ({
    exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 15, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / 15)),
  });

  function poner(selector: string, valor: string, evento = 'input'): void {
    const c = el().querySelector(selector) as HTMLInputElement | HTMLSelectElement;
    c.value = valor;
    c.dispatchEvent(new Event(evento));
  }
  const botonTexto = (t: string) => Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.includes(t)) as HTMLButtonElement;
  async function estable(): Promise<void> {
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  }
  async function elegirAccion(testid: string): Promise<void> {
    (el().querySelector('[data-testid="action-menu-trigger"]') as HTMLButtonElement).click();
    fixture.detectChanges();
    (el().querySelector(`[data-testid="${testid}"]`) as HTMLButtonElement).click();
    await estable();
  }

  beforeEach(async () => {
    admin = {
      getFacultadesPagina: vi.fn().mockReturnValue(of(pagina([fac('f1'), fac('f2', 'INACTIVO')], 40))),
      getIndicadoresFacultades: vi.fn().mockReturnValue(of({ total: 2, activas: 1, inactivas: 1, conDecano: 2 })),
      getDecanos: vi.fn().mockReturnValue(of({ exitoso: true, datos: decanos })),
      getInstituciones: vi.fn().mockReturnValue(of({ exitoso: true, datos: [] })),
      crearFacultad: vi.fn().mockReturnValue(of({ exitoso: true })),
      actualizarFacultad: vi.fn().mockReturnValue(of({ exitoso: true })),
      cambiarEstadoFacultad: vi.fn().mockReturnValue(of({ exitoso: true })),
      getProgramasInstitucion: vi.fn().mockReturnValue(of({ elementos: [{ id: 'p1', nombre: 'Sistemas', codigo: 'SIS' }] })),
    };
    toast = { success: vi.fn(), error: vi.fn() } as unknown as MockedObject<ToastService>;
    TestBed.configureTestingModule({
      imports: [AdminFacultadesComponent],
      providers: [
        { provide: AdminManagementService, useValue: { ...admin, decanos: signal(decanos).asReadonly(), instituciones: signal([{ id: 'inst-1', nombre: 'UCO' }]).asReadonly() } },
        { provide: ToastService, useValue: toast },
      ],
    });
    fixture = TestBed.createComponent(AdminFacultadesComponent);
    component = fixture.componentInstance;
    await estable();
  });

  it('el buscador (con retardo) y el filtro de estado piden al servidor la lista filtrada', async () => {
    vi.useFakeTimers();
    try {
      admin['getFacultadesPagina'].mockClear();
      poner('input[aria-label="Buscar facultad por nombre"]', ' ingeniería ');
      await vi.advanceTimersByTimeAsync(400);
      expect(admin['getFacultadesPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ busqueda: 'ingeniería' }));

      poner('select[aria-label="Filtrar facultades por estado"]', 'INACTIVO', 'change');
      expect(admin['getFacultadesPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ estaActiva: false }));
    } finally {
      vi.useRealTimers();
    }
  });

  it('la paginación de la tabla pide la página siguiente y el nuevo tamaño', async () => {
    admin['getFacultadesPagina'].mockClear();
    (el().querySelector('button[aria-label="Página siguiente"]') as HTMLButtonElement).click();
    expect(admin['getFacultadesPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
    await estable();
    const tamano = el().querySelector('select[aria-label="Resultados por página"]') as HTMLSelectElement;
    const otro = Array.from(tamano.options).find((o) => o.value !== tamano.value)!;
    tamano.value = otro.value;
    tamano.dispatchEvent(new Event('change'));
    expect(admin['getFacultadesPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ tamano: Number(otro.value) }));
  });

  it('el botón Reintentar de la alerta vuelve a pedir la página', async () => {
    admin['getFacultadesPagina'].mockReturnValue(throwError(() => new Error('caída')));
    component.listado.buscar();
    await estable();
    expect(el().querySelector('[data-testid="error-carga"]')).not.toBeNull();
    admin['getFacultadesPagina'].mockReturnValue(of(pagina([fac('f1')])));
    botonTexto('Reintentar').click();
    await estable();
    expect(el().querySelector('[data-testid="error-carga"]')).toBeNull();
    expect(el().textContent).toContain('Facultad f1');
  });

  it('Nueva Facultad: llena institución, nombre y decano, guarda y vuelve al listado; Volver y Cancelar regresan sin guardar', async () => {
    botonTexto('Nueva Facultad').click();
    await estable();
    expect(el().textContent).toContain('Registrar Nueva Facultad');
    botonTexto('← Volver').click();
    await estable();
    expect(component.vista()).toBe('LISTA');

    botonTexto('Nueva Facultad').click();
    await estable();
    botonTexto('Cancelar').click();
    await estable();
    expect(component.vista()).toBe('LISTA');
    expect(admin['crearFacultad']).not.toHaveBeenCalled();

    botonTexto('Nueva Facultad').click();
    await estable();
    poner('[id="fac-institucion"]', 'inst-1', 'change');
    poner('[id="fac-nombre"]', 'Facultad de Artes');
    poner('[id="fac-decano"]', 'dec-2', 'change');
    botonTexto('Guardar Facultad').click();
    await estable();
    expect(admin['crearFacultad']).toHaveBeenCalledWith({ nombre: 'Facultad de Artes', idDecano: 'dec-2', idInstitucion: 'inst-1' });
    expect(toast.success).toHaveBeenCalledTimes(1);
    expect(component.vista()).toBe('LISTA');
  });

  it('el menú de la fila: Editar abre el formulario con la facultad y Actualizar envía el cambio', async () => {
    await elegirAccion('facultad-editar');
    expect(el().textContent).toContain('Editar Facultad');
    poner('[id="fac-nombre"]', 'Facultad Renombrada');
    botonTexto('Actualizar Facultad').click();
    await estable();
    expect(admin['actualizarFacultad']).toHaveBeenCalledWith('f1', { nombre: 'Facultad Renombrada', idDecano: 'dec-1' });
  });

  it('el menú de la fila: Cambiar decano abre el modal, muestra la vista previa y Asignar actualiza la facultad', async () => {
    await elegirAccion('facultad-cambiar-decano');
    poner('[id="fac-decano-directorio"]', 'dec-2', 'change');
    await estable();
    expect(el().textContent).toContain('María Pérez');
    botonTexto('Asignar a Facultad').click();
    await estable();
    expect(admin['actualizarFacultad']).toHaveBeenCalledWith('f1', { idDecano: 'dec-2' });
    expect(component.facultadParaDecano()).toBeNull();
  });

  it('el modal de decano se cierra con Cancelar y con la X', async () => {
    await elegirAccion('facultad-cambiar-decano');
    botonTexto('Cancelar').click();
    await estable();
    expect(component.facultadParaDecano()).toBeNull();
    await elegirAccion('facultad-cambiar-decano');
    (el().querySelector('[data-modal-cerrar]') as HTMLButtonElement).click();
    await estable();
    expect(component.facultadParaDecano()).toBeNull();
  });

  it('el menú de la fila: Desactivar facultad cambia el estado en el servidor', async () => {
    await elegirAccion('facultad-estado');
    expect(admin['cambiarEstadoFacultad']).toHaveBeenCalledWith('f1', false);
    expect(toast.success).toHaveBeenCalledTimes(1);
  });

  it('Ver Programas muestra los programas de la facultad y el modal se cierra con Cerrar y con la X', async () => {
    botonTexto('Ver Programas').click();
    await estable();
    expect(admin['getProgramasInstitucion']).toHaveBeenCalledWith({ idFacultad: 'f1', pagina: 1, tamano: 100 });
    expect(el().querySelector('[data-testid="programas-facultad"]')?.textContent).toContain('Sistemas');
    Array.from(el().querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Cerrar')!.click();
    await estable();
    expect(component.facultadSeleccionada()).toBeNull();

    botonTexto('Ver Programas').click();
    await estable();
    (el().querySelector('[data-modal-cerrar]') as HTMLButtonElement).click();
    await estable();
    expect(component.facultadSeleccionada()).toBeNull();
  });
});
