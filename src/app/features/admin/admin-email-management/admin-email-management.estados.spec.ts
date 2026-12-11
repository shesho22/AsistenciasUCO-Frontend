import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { AdminEmailManagementComponent } from './admin-email-management.component';
import { AdminEmailNotificationService, TipoPlantillaAdminDto } from '../../../core/services/admin-email-notification.service';
import { AuthService } from '../../../core/services/auth.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { AdminEmailPlantillaEditorComponent } from './admin-email-plantilla-editor.component';
import { AdminEmailColaTablaComponent } from './admin-email-cola-tabla.component';
import { AdminEmailCanalComponent } from './admin-email-canal.component';
import { PaginationComponent } from '../../../shared/components/pagination/pagination.component';

describe('AdminEmailManagementComponent: interacciones de la plantilla', () => {
  let fixture: ComponentFixture<AdminEmailManagementComponent>;
  let component: AdminEmailManagementComponent;
  let servicio: MockedObject<AdminEmailNotificationService>;
  let toast: MockedObject<ToastService>;

  const plantilla = (tipo: string, version = 1): TipoPlantillaAdminDto => ({
    tipo,
    idioma: 'es',
    versionActiva: version,
    asuntoActivo: `Asunto {nombre} ${tipo}`,
    cuerpoActivo: 'Hola {nombre}',
    actualizadoEn: '2026-11-01T10:00:00Z',
    marcadores: [{ marcador: 'nombre', descripcion: 'Nombre', ejemplo: 'Ana', obligatorio: true }],
    versiones: [
      { id: `${tipo}-1`, tipo, idioma: 'es', version: 1, asunto: 'a {nombre}', cuerpo: 'b {nombre}', activa: version === 1, creadoEn: '2026-11-01T10:00:00Z' },
      { id: `${tipo}-2`, tipo, idioma: 'es', version: 2, asunto: 'c {nombre}', cuerpo: 'd {nombre}', activa: version === 2, creadoEn: '2026-11-02T10:00:00Z' },
    ],
  });
  const plantillas = [plantilla('TIPO_A'), plantilla('TIPO_B')];

  const cola = {
    elementos: [
      {
        id: 'n-1',
        tipo: 'TIPO_A',
        asunto: 'Asunto',
        codigoEstado: 'FALLIDA_DEFINITIVA',
        nombreEstado: 'FALLIDA_DEFINITIVA',
        esTerminal: true,
        cantidadDestinatarios: 1,
        intentos: 5,
        creadoEn: '2026-11-05T14:00:00Z',
        idCorrelacion: 'c-1',
      },
    ],
    numeroPagina: 1,
    tamanoPagina: 10,
    totalElementos: 30,
    totalPaginas: 3,
    resumen: { pendientes: 0, reservadas: 0, entregadas: 1, fallidasReintentables: 0, fallidasDefinitivas: 1 },
  };

  beforeEach(async () => {
    servicio = {
      obtenerEstadoCanal: vi.fn().mockReturnValue(of({ canalActivo: true, ultimoEnvioUtc: null, ultimoError: null })),
      listarPlantillas: vi.fn().mockReturnValue(of(plantillas)),
      guardarVersionPlantilla: vi.fn().mockReturnValue(of({ version: 3 })),
      activarVersionPlantilla: vi.fn().mockReturnValue(of({})),
      generarVistaPrevia: vi.fn().mockReturnValue(of({ asunto: 'Vista asunto', cuerpo: 'Vista cuerpo' })),
      consultarCola: vi.fn().mockReturnValue(of(cola)),
      reintentarNotificacion: vi.fn().mockReturnValue(of({})),
      enviarCorreoPrueba: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Enviado' })),
    } as unknown as MockedObject<AdminEmailNotificationService>;
    toast = { success: vi.fn(), error: vi.fn(), info: vi.fn(), warning: vi.fn() } as unknown as MockedObject<ToastService>;

    await TestBed.configureTestingModule({
      imports: [AdminEmailManagementComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        provideRouter([]),
        { provide: AdminEmailNotificationService, useValue: servicio },
        { provide: AuthService, useValue: { currentUser: signal({ id: 'a', name: 'Admin', email: 'admin@uco.edu.co', role: 'ADMINISTRADOR' }).asReadonly() } },
        { provide: ToastService, useValue: toast },
      ],
    }).compileComponents();
    fixture = TestBed.createComponent(AdminEmailManagementComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
  });

  const botonPorTexto = (texto: string) =>
    fixture.debugElement.queryAll(By.css('button')).find((b) => (b.nativeElement as HTMLElement).textContent?.includes(texto));

  it('Actualizar recarga plantillas, cola y estado del canal', () => {
    servicio.listarPlantillas.mockClear();
    servicio.consultarCola.mockClear();
    servicio.obtenerEstadoCanal.mockClear();
    botonPorTexto('Actualizar')?.nativeElement.click();
    expect(servicio.listarPlantillas).toHaveBeenCalledTimes(1);
    expect(servicio.consultarCola).toHaveBeenCalledTimes(1);
    expect(servicio.obtenerEstadoCanal).toHaveBeenCalledTimes(1);
  });

  it('el buscador filtra el catálogo y elegir una fila cambia la plantilla seleccionada', () => {
    fixture.debugElement.query(By.css('input[aria-label="Buscar plantilla de correo"]')).triggerEventHandler('ngModelChange', 'tipo_b');
    fixture.detectChanges();
    const filas = fixture.debugElement.queryAll(By.css('[data-testid="plantillas-tabla"] tbody button'));
    expect(filas).toHaveLength(1);
    filas[0].nativeElement.click();
    fixture.detectChanges();
    expect(component.selectedTipo()).toBe('TIPO_B');
  });

  describe('editor de plantillas', () => {
    const editor = () => fixture.debugElement.query(By.directive(AdminEmailPlantillaEditorComponent));

    it('propaga edición de asunto y cuerpo e inserta marcadores', () => {
      editor().triggerEventHandler('asuntoChange', 'Nuevo asunto');
      editor().triggerEventHandler('cuerpoChange', 'Nuevo cuerpo');
      expect(component.asuntoEditado()).toBe('Nuevo asunto');
      expect(component.cuerpoEditado()).toBe('Nuevo cuerpo');

      editor().triggerEventHandler('marcadorInsertado', { marcador: 'nombre', destino: 'asunto' });
      expect(component.asuntoEditado()).toBe('Nuevo asunto {nombre}');
      editor().triggerEventHandler('marcadorInsertado', { marcador: 'nombre', destino: 'cuerpo' });
      expect(component.cuerpoEditado()).toBe('Nuevo cuerpo {nombre}');
    });

    it('solicita la vista previa y la muestra', () => {
      editor().triggerEventHandler('vistaPreviaSolicitada', undefined);
      expect(servicio.generarVistaPrevia).toHaveBeenCalledWith('TIPO_A', expect.objectContaining({ asunto: component.asuntoEditado() }));
      expect(component.vistaPrevia()?.asunto).toBe('Vista asunto');
    });

    it('restaurar devuelve el texto activo y avisa', () => {
      editor().triggerEventHandler('asuntoChange', 'Cambiado');
      editor().triggerEventHandler('restaurarSolicitado', undefined);
      expect(component.asuntoEditado()).toBe('Asunto {nombre} TIPO_A');
      expect(toast.info).toHaveBeenCalled();
    });

    it('guardar crea la versión, la activa y recarga el catálogo', () => {
      servicio.listarPlantillas.mockClear();
      editor().triggerEventHandler('guardarSolicitado', undefined);
      expect(servicio.guardarVersionPlantilla).toHaveBeenCalledWith('TIPO_A', expect.objectContaining({ idioma: 'es' }));
      expect(servicio.activarVersionPlantilla).toHaveBeenCalledWith('TIPO_A', 3, 'es');
      expect(toast.success).toHaveBeenCalled();
      expect(servicio.listarPlantillas).toHaveBeenCalled();
    });

    it('activar una versión existente confirma y sincroniza el editor', () => {
      editor().triggerEventHandler('versionActivada', { tipo: 'TIPO_A', version: 2 });
      expect(servicio.activarVersionPlantilla).toHaveBeenCalledWith('TIPO_A', 2);
      expect(toast.success).toHaveBeenCalled();
    });
  });

  describe('cola de envíos', () => {
    beforeEach(() => {
      botonPorTexto('Cola de Envíos')?.nativeElement.click();
      fixture.detectChanges();
    });

    it('los filtros consultan la cola reiniciando la página', () => {
      servicio.consultarCola.mockClear();
      fixture.debugElement.query(By.css('#cola-filtro-estado')).triggerEventHandler('ngModelChange', 'ENTREGADA');
      expect(servicio.consultarCola).toHaveBeenLastCalledWith(expect.objectContaining({ estado: 'ENTREGADA', pagina: 1 }));
      fixture.debugElement.query(By.css('#cola-filtro-tipo')).triggerEventHandler('ngModelChange', 'TIPO_B');
      expect(servicio.consultarCola).toHaveBeenLastCalledWith(expect.objectContaining({ tipo: 'TIPO_B', pagina: 1 }));
    });

    it('Actualizar Bandeja vuelve a consultar y la paginación cambia de página', () => {
      servicio.consultarCola.mockClear();
      botonPorTexto('Actualizar Bandeja')?.nativeElement.click();
      expect(servicio.consultarCola).toHaveBeenCalledTimes(1);

      fixture.debugElement.query(By.directive(PaginationComponent)).triggerEventHandler('pageChange', 2);
      expect(component.paginaActual()).toBe(2);
      expect(servicio.consultarCola).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
    });

    it('volver a la pestaña de plantillas muestra de nuevo el catálogo', () => {
      botonPorTexto('Plantillas y Mensajes')?.nativeElement.click();
      fixture.detectChanges();
      expect(component.tabActiva()).toBe('PLANTILLAS');
      expect(fixture.nativeElement.querySelector('[data-testid="plantillas-tabla"]')).not.toBeNull();
    });

    it('reintentar un envío fallido lo reenvía y recarga la cola', () => {
      fixture.debugElement.query(By.directive(AdminEmailColaTablaComponent)).triggerEventHandler('reintentar', 'n-1');
      expect(servicio.reintentarNotificacion).toHaveBeenCalledWith('n-1');
      expect(toast.success).toHaveBeenCalled();
      expect(component.reintentandoId()).toBeNull();
    });
  });

  it('la pestaña de canal envía un correo de prueba con el tipo y destino elegidos', () => {
    botonPorTexto('Cola de Envíos')?.nativeElement.click();
    fixture.detectChanges();
    const tabCanal = fixture.debugElement.queryAll(By.css('button')).filter((b) => b.nativeElement.classList.contains('cursor-pointer'))[2];
    tabCanal.nativeElement.click();
    fixture.detectChanges();
    const canal = fixture.debugElement.query(By.directive(AdminEmailCanalComponent));
    canal.triggerEventHandler('pruebaTipoChange', 'TIPO_B');
    canal.triggerEventHandler('pruebaCorreoDestinoChange', 'otro@uco.edu.co');
    canal.triggerEventHandler('enviar', undefined);
    expect(servicio.enviarCorreoPrueba).toHaveBeenCalledWith({ tipo: 'TIPO_B', correoDestino: 'otro@uco.edu.co' });
    expect(component.resultadoPrueba()?.mensaje).toBe('Enviado');
  });
});
