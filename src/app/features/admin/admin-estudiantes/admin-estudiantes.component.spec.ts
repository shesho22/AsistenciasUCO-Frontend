import type { MockedObject } from "vitest";
import { StudentRegistrationConfigService } from '../../../core/services/student-registration-config.service';
import { of } from 'rxjs';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminEstudiantesComponent } from './admin-estudiantes.component';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { environment } from '../../../../environments/environment';
import { EscenarioListado, afirmarAutorizacionDenegadaSinReintento, afirmarFalloRecuperableConReintento, afirmarNoImplementadoSinReintento, } from '../../../shared/testing/listado-error.helper';
import { EstudianteInstitucionItem } from '../../../core/models/consultas-transversales.model';

const BASE = `${environment.apiUrl}/admin/estudiantes`;

const estudiante: EstudianteInstitucionItem = {
    idEstudiante: 'e-1', numeroIdentificacion: '1017000111', nombreCompleto: 'Ana Ruiz', correo: 'ana@uco.edu.co',
    activo: true, facultades: 'Ingeniería', programas: 'Sistemas', totalGrupos: 2,
};

describe('AdminEstudiantesComponent (HU157)', () => {
    let fixture: ComponentFixture<AdminEstudiantesComponent>;
    let component: AdminEstudiantesComponent;
    let http: HttpTestingController;
    let toastSpy: MockedObject<ToastService>;

    beforeEach(() => {
        toastSpy = {
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        TestBed.configureTestingModule({
            imports: [AdminEstudiantesComponent],
            providers: [provideHttpClient(withXhr()), { provide: StudentRegistrationConfigService, useValue: { getEmailDomain: () => of('@uco.edu.co') } }, provideHttpClientTesting(), { provide: ToastService, useValue: toastSpy }],
        });
        http = TestBed.inject(HttpTestingController);
        fixture = TestBed.createComponent(AdminEstudiantesComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: true, datos: [{ id: 'f-1', nombreFacultad: 'Ingeniería' }] });
        fixture.detectChanges();
    });

    afterEach(() => http.verify());

    it('CIERRE-W1B: la corrección de identidad usa los cuatro campos de nombre del backend y no parte el nombre completo', () => {
        const conNombres: EstudianteInstitucionItem = {
            ...estudiante, primerNombre: 'Ana', segundoNombre: 'María', primerApellido: 'Ruiz', segundoApellido: 'Gómez',
            nombres: 'Ana María', apellidos: 'Ruiz Gómez',
        };
        expect(component.identidadDe(conNombres)).toEqual({
            primerNombre: 'Ana', segundoNombre: 'María', primerApellido: 'Ruiz', segundoApellido: 'Gómez',
            numeroIdentificacion: '1017000111', codigoTipoIdentificacion: null, idTipoIdentificacion: null,
        });

        const sinNombres = component.identidadDe(estudiante);
        expect(sinNombres.primerNombre).toBe('');
        expect(sinNombres.primerApellido).toBe('');
        expect(sinNombres.segundoNombre).toBeNull();
        expect(sinNombres.segundoApellido).toBeNull();
    });

    it('lista los estudiantes de la institución con facultades y programas', () => {
        const texto = fixture.nativeElement.textContent as string;
        expect(texto).toContain('Ana Ruiz');
        expect(texto).toContain('Sistemas');
        expect(texto).toContain('1 Estudiantes');
        expect(component.facultades()).toEqual([{ id: 'f-1', nombre: 'Ingeniería' }]);
    });

    it('H-30: marca "Correo sin verificar" solo cuando el backend informa que el correo no está confirmado', () => {
        const filas = [
            { ...estudiante, idEstudiante: 'e-sin', nombreCompleto: 'Sin Verificar', correoConfirmado: false },
            { ...estudiante, idEstudiante: 'e-ok', nombreCompleto: 'Verificado', correoConfirmado: true },
            { ...estudiante, idEstudiante: 'e-nd', nombreCompleto: 'Sin Dato', correoConfirmado: null },
        ];
        component.listado.filas.set(filas as EstudianteInstitucionItem[]);
        fixture.detectChanges();
        const el = fixture.nativeElement as HTMLElement;
        const marca = (nombre: string) => Array.from(el.querySelectorAll('tbody tr')).find((tr) => tr.textContent?.includes(nombre))?.querySelector('[data-testid="correo-sin-verificar"]');

        expect(marca('Sin Verificar')?.textContent).toContain('Correo sin verificar');
        expect(marca('Verificado')).toBeNull();
        expect(marca('Sin Dato')).toBeNull();
    });

    it('H-30: el buscador anuncia que también busca por correo', () => {
        const entrada = fixture.nativeElement.querySelector('input[aria-label="Buscar estudiante"]') as HTMLInputElement;
        expect(entrada.placeholder).toContain('correo');
    });

    // El texto sr-only de la cabecera es position:absolute: sin un ancestro `relative` dentro del contenedor con scroll escapa
    // del recorte y ensancha la pagina en movil (804 px sobre 375). Las pruebas unitarias no compilan Tailwind: se verifica la estructura.
    it('UX densidad: busqueda y Buscar visibles; Facultad y Estado plegados tras "Filtros"', () => {
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('input[aria-label="Buscar estudiante"]')).not.toBeNull();
        expect(Array.from(el.querySelectorAll('button')).some((b) => b.textContent?.trim() === 'Buscar')).toBe(true);
        expect(el.querySelector('select[aria-label="Facultad"]')).toBeNull();
        expect(el.querySelector('select[aria-label="Estado"]')).toBeNull();
        (el.querySelector('[data-testid="filtros-toggle"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(el.querySelector('select[aria-label="Facultad"]')).not.toBeNull();
        expect(el.querySelector('select[aria-label="Estado"]')).not.toBeNull();
    });

    it('UX densidad: el boton Filtros cuenta los filtros aplicados (facultad y estado)', () => {
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[data-testid="filtros-activos"]')).toBeNull();
        component.onFacultad('f-1');
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [], total: 0 });
        component.onEstado('ACTIVO');
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [], total: 0 });
        fixture.detectChanges();
        expect(el.querySelector('[data-testid="filtros-activos"]')?.textContent?.trim()).toBe('2');
    });

    it('F3-ADM-05: la tabla va en un contenedor relative con tabla-scroll (overflow auto y encabezado fijo) para que no desborde la pagina en movil', () => {
        const contenedor = (fixture.nativeElement as HTMLElement).querySelector('table')!.parentElement!;
        expect(contenedor.classList).toContain('tabla-scroll');
        expect(contenedor.classList).toContain('relative');
        expect(contenedor.contains(contenedor.querySelector('.sr-only'))).toBe(true);
    });

    it('UX: facultades y programas se resumen (principal + N mas) con la lista completa en el tooltip', () => {
        component.listado.buscar();
        http.expectOne((r) => r.url === BASE).flush({
            exitoso: true,
            datos: [{ ...estudiante, programas: 'Sistemas, Derecho, Medicina', facultades: 'Ingeniería, Ciencias' }],
            total: 1,
        });
        fixture.detectChanges();
        const celda = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="celda-programas"]') as HTMLElement;
        expect(celda.getAttribute('title')).toBe('Sistemas, Derecho, Medicina');
        expect(celda.textContent).toContain('Sistemas');
        expect(celda.textContent).not.toContain('Medicina');
        expect(celda.querySelector('[data-testid="programas-mas"]')?.textContent?.trim()).toBe('+2 programas');
    });

    it('UX: la tabla tiene encabezado fijo (tabla-scroll) y sin chip cuando hay un solo programa y facultad', () => {
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('table')!.parentElement!.classList).toContain('tabla-scroll');
        expect(el.querySelector('[data-testid="programas-mas"]')).toBeNull();
    });

    it('la tabla antepone el tipo de documento al número solo cuando el backend lo entrega', () => {
        component.listado.buscar();
        http.expectOne((r) => r.url === BASE).flush({
            exitoso: true,
            datos: [
                { ...estudiante, tipoIdentificacion: 'TI' },
                { ...estudiante, idEstudiante: 'e-2', nombreCompleto: 'Luis Gómez', numeroIdentificacion: '1017000222' },
            ],
            total: 2,
        });
        fixture.detectChanges();

        const celdas = Array.from<HTMLElement>(fixture.nativeElement.querySelectorAll('td.font-mono')).map((c) => c.textContent?.trim());
        expect(celdas).toContain('TI 1017000111');
        expect(celdas).toContain('1017000222');
        expect(celdas).not.toContain('CC 1017000222');
    });

    it('la corrección de identidad parte del tipo de documento real del estudiante', () => {
        expect(component.identidadDe({ ...estudiante, tipoIdentificacion: 'TI' }).codigoTipoIdentificacion).toBe('TI');
        expect(component.identidadDe(estudiante).codigoTipoIdentificacion).toBeNull();
    });

    it('filtra por facultad, estado y texto', () => {
        component.onFacultad('f-1');
        expect(http.expectOne((r) => r.url === BASE).request.params.get('idFacultad')).toBe('f-1');
        component.onEstado('ACTIVO');
        expect(http.expectOne((r) => r.url === BASE).request.params.get('estaActivo')).toBe('true');
        component.busqueda.set('1017');
        component.listado.buscar();
        const req = http.expectOne((r) => r.url === BASE);
        expect(req.request.params.get('busqueda')).toBe('1017');
        req.flush({ exitoso: true, datos: [], total: 0 });
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('No hay estudiantes que coincidan con la búsqueda.');
    });

    it('abre la ficha unificada con el historial y la cierra', () => {
        component.verFicha(estudiante);
        http.expectOne(`${BASE}/e-1/historial`).flush({
            exitoso: true,
            datos: {
                idEstudiante: 'e-1', tipoIdentificacion: 'CC', numeroIdentificacion: '1017000111', nombreCompleto: 'Ana Ruiz',
                correo: null, activo: true,
                matriculas: [
                    {
                        idFacultad: 'f-1', nombreFacultad: 'Ingeniería', idPrograma: 'p-1', nombrePrograma: 'Sistemas', inpPlanEstudio: 20241,
                        idPeriodoAcademico: null, codigoPeriodo: null, nombrePeriodo: null, idGrupo: null, codigoGrupo: null,
                        idAsignatura: null, nombreAsignatura: null, codigoEstadoEstudiante: null, nombreEstadoEstudiante: null, resumen: null,
                    },
                ],
            },
        });
        fixture.detectChanges();
        const texto = fixture.nativeElement.textContent as string;
        expect(texto).toContain('Historial completo · 1 matrículas');
        expect(texto).toContain('Sin grupos');
        // La ficha se muestra como ventana flotante con su botón X, no como un panel debajo de la lista.
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[role="dialog"]')).not.toBeNull();
        expect(el.querySelector('[role="dialog"] button[aria-label="Cerrar ficha"]')).not.toBeNull();

        (el.querySelector('[role="dialog"] button[aria-label="Cerrar ficha"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(component.ficha()).toBeNull();
        expect(el.querySelector('[role="dialog"]')).toBeNull();
    });

    it('un error al abrir la ficha muestra el mensaje', () => {
        component.verFicha(estudiante);
        http.expectOne(`${BASE}/e-1/historial`).flush({ exitoso: false }, { status: 404, statusText: 'Not Found' });
        expect(component.ficha()).toBeNull();
        expect(toastSpy.error).toHaveBeenCalled();
    });

    it('si las facultades fallan, el selector queda vacío', () => {
        component.facultades.set([]);
        component.ngOnInit();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [], total: 0 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: false }, { status: 500, statusText: 'Server Error' });
        expect(component.facultades()).toEqual([]);
    });

    it('F-ADM-S15: al cargar no muestra "0 Estudiantes" ni tabla vacia; F-ADM-014: hay boton Buscar', () => {
        const fixture2 = TestBed.createComponent(AdminEstudiantesComponent);
        fixture2.detectChanges();
        const el = fixture2.nativeElement as HTMLElement;
        expect(el.textContent).toContain('Cargando estudiantes');
        expect(el.textContent).not.toContain('0 Estudiantes');
        expect(el.querySelector('table')).toBeNull();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: true, datos: [] });
        fixture2.detectChanges();
        expect(el.textContent).toContain('1 Estudiantes');
        const buscar = Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.trim() === 'Buscar') as HTMLButtonElement;
        expect(buscar).toBeTruthy();
        buscar.click();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [], total: 0 });
    });

    it('HU156: botón "Admitir estudiante" abre y cierra el modal de admisión', () => {
        expect(component.modalAdmisionAbierto()).toBe(false);
        const btnAdmitir = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
            .find((b) => b.textContent?.trim().includes('Admitir estudiante'));
        expect(btnAdmitir).toBeTruthy();

        btnAdmitir?.click();
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/tipos-identificacion`).flush({ exitoso: true, datos: [] });
        http.expectOne((r) => r.url === `${environment.apiUrl}/admin/programas`).flush({ exitoso: true, elementos: [] });

        expect(component.modalAdmisionAbierto()).toBe(true);
        expect((fixture.nativeElement as HTMLElement).querySelector('app-admision-estudiante-modal')).toBeTruthy();

        component.cerrarAdmision();
        fixture.detectChanges();
        expect(component.modalAdmisionAbierto()).toBe(false);
    });

    it('HU156: cuando el modal emite admitido, recarga el listado de estudiantes', () => {
        component.modalAdmisionAbierto.set(true);
        component.onEstudianteAdmitido({
            idEstudiante: 'e-nuevo',
            idUsuario: 'u-nuevo',
            esUsuarioNuevo: true,
            estadoCuenta: 'ACTIVA',
        });
        expect(component.modalAdmisionAbierto()).toBe(false);
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
    });

    it('HU156: botón "Corregir identidad" en la fila abre el modal con datos del estudiante y envía PUT al guardar', () => {
        const btnCorregir = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('button'))
            .find((b) => b.textContent?.trim().includes('Corregir identidad'));
        expect(btnCorregir).toBeTruthy();

        btnCorregir?.click();
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/configuracion/identidad`).flush({ exitoso: true, datos: { permitirCorregirDocumento: true } });
        http.expectOne(`${environment.apiUrl}/tipos-identificacion`).flush({ exitoso: true, datos: [] });

        expect(component.estudianteACorregir()).toEqual(estudiante);
        expect((fixture.nativeElement as HTMLElement).querySelector('app-correccion-identidad-modal')).toBeTruthy();

        component.corregirEstudiante(estudiante, {
            primerNombre: 'Ana',
            segundoNombre: '',
            primerApellido: 'Ruiz',
            segundoApellido: 'Gómez',
            motivo: 'Corrección de segundo apellido',
        });

        const putReq = http.expectOne(`${BASE}/e-1/identidad`);
        expect(putReq.request.method).toBe('PUT');
        expect(putReq.request.body.motivo).toBe('Corrección de segundo apellido');

        putReq.flush({
            exitoso: true,
            datos: {
                idRegistro: 'e-1',
                sincronizacionIdentidad: 'OK',
                mensajeUsuario: 'Identidad corregida',
            },
        });

        expect(toastSpy.success).toHaveBeenCalledWith('Los datos del estudiante fueron corregidos.');
        expect(component.estudianteACorregir()).toBeNull();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
    });

    it('HU156: si la sincronización queda PENDIENTE muestra toast warning', () => {
        component.estudianteACorregir.set(estudiante);
        component.corregirEstudiante(estudiante, {
            primerNombre: 'Ana',
            segundoNombre: '',
            primerApellido: 'Ruiz',
            segundoApellido: '',
            motivo: 'Ajuste',
        });

        const putReq = http.expectOne(`${BASE}/e-1/identidad`);
        putReq.flush({
            exitoso: true,
            datos: {
                idRegistro: 'e-1',
                sincronizacionIdentidad: 'PENDIENTE',
                mensajeUsuario: 'Pendiente de sincronizar',
            },
        });

        expect(toastSpy.warning).toHaveBeenCalled();
        expect(component.estudianteACorregir()).toBeNull();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [estudiante], total: 1 });
    });

    it('HU156: si la corrección falla por 409 o 400 deja el error y no cierra el modal', () => {
        component.estudianteACorregir.set(estudiante);
        component.corregirEstudiante(estudiante, {
            primerNombre: 'Ana',
            segundoNombre: '',
            primerApellido: 'Ruiz',
            segundoApellido: '',
            motivo: 'Duplicado',
        });

        http.expectOne(`${BASE}/e-1/identidad`).flush({ exitoso: false, mensajeUsuario: 'Conflicto de documento' }, { status: 409, statusText: 'Conflict' });

        expect(component.errorCorreccion()).toBeTruthy();
        expect(component.estudianteACorregir()).toEqual(estudiante);

        component.cerrarCorreccion();
        expect(component.estudianteACorregir()).toBeNull();
        expect(component.errorCorreccion()).toBeNull();
    });
});

describe('AdminEstudiantesComponent estados de error de carga', () => {
    function escenario(): EscenarioListado {
        TestBed.configureTestingModule({
            imports: [AdminEstudiantesComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: ToastService, useValue: {
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        info: vi.fn().mockName("ToastService.info"),
                        warning: vi.fn().mockName("ToastService.warning")
                    } },
            ],
        });
        const http = TestBed.inject(HttpTestingController);
        const fixture = TestBed.createComponent(AdminEstudiantesComponent);
        fixture.detectChanges();
        http.expectOne((r) => r.url === BASE).flush({ exitoso: true, datos: [], total: 0 });
        http.expectOne(`${environment.apiUrl}/admin/facultades`).flush({ exitoso: true, datos: [] });
        fixture.detectChanges();
        return {
            fixture, http,
            textoVacio: 'No hay estudiantes que coincidan con la búsqueda.',
            recargar: () => fixture.componentInstance.listado.irAPagina(2),
            coincide: (r) => r.url === BASE,
            responderExito: (req) => req.flush({ exitoso: true, datos: [], total: 0 }),
        };
    }

    afterEach(() => TestBed.inject(HttpTestingController).verify());

    it('un fallo recuperable muestra alerta con Reintentar y no el vacío', () => afirmarFalloRecuperableConReintento(escenario()));
    it('403 se anuncia como sin autorización, sin Reintentar', () => afirmarAutorizacionDenegadaSinReintento(escenario()));
    it('501 se anuncia como no disponible, sin Reintentar', () => afirmarNoImplementadoSinReintento(escenario()));
});
