import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { ActivatedRoute, Router, convertToParamMap } from '@angular/router';
import { DeanGrupoDetalleComponent } from './dean-grupo-detalle.component';
import { environment } from '../../../../environments/environment';
import { HorarioDocenteApiDto } from '../../../core/api/models/horario-docente-api-dto.model';
import { SesionFacultadItem } from '../../../core/models/facultad-decano.model';
import { ToastService } from '../../../shared/components/toast/toast.component';

describe('DeanGrupoDetalleComponent', () => {
    let fixture: ComponentFixture<DeanGrupoDetalleComponent>;
    let component: DeanGrupoDetalleComponent;
    let http: HttpTestingController;
    let routerSpy: MockedObject<Router>;
    let toastSpy: MockedObject<ToastService>;

    const mockCourseApi: HorarioDocenteApiDto = {
        id: 'crs-1',
        idDocente: 'doc-1',
        idGrupo: 'crs-1',
        codigoMateria: 'MAT-301',
        nombreMateria: 'Matemática Avanzada III',
        seccion: 'Sección A',
        dia: 'Lunes',
        horaInicio: '08:00',
        horaFin: '10:00',
        totalEstudiantes: 28,
    };

    const sesion = (id: string, idGrupo: string, numeroSemana = 38): SesionFacultadItem => ({
        id,
        nombre: `Sesión ${id}`,
        codigo: 'MAT-301',
        numeroSemana,
        fechaHoraInicio: '2026-09-14T13:00:00Z',
        fechaHoraFin: '2026-09-14T15:00:00Z',
        idGrupo,
        codigoGrupo: 1,
        nombreGrupo: 'Sección A',
        idAsignatura: 'asig-1',
        nombreAsignatura: 'Matemática Avanzada III',
    });

    const url = `${environment.apiUrl}/decano/sesiones`;
    const peticionSesiones = (req: {
        url: string;
        params: {
            get(k: string): string | null;
        };
    }) => req.url === url && req.params.get('idGrupo') === 'crs-1';

    function crear(extra: Record<string, unknown> = {}): void {
        fixture = TestBed.createComponent(DeanGrupoDetalleComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/decano/grupos/crs-1`).flush({
            exitoso: true,
            datos: {
                id: mockCourseApi.idGrupo,
                codigo: mockCourseApi.codigoMateria,
                nombre: mockCourseApi.seccion,
                idAsignatura: 'asig-1',
                nombreAsignatura: mockCourseApi.nombreMateria,
                idDocente: mockCourseApi.idDocente,
                capacidadMaximaPermitida: 35,
                estudiantesActivos: mockCourseApi.totalEstudiantes,
                cuposDisponibles: 35 - (mockCourseApi.totalEstudiantes ?? 0),
                grupoHabilitado: true,
                fechaInicioPeriodoAcademico: '2026-01-15',
                fechaFinPeriodoAcademico: '2026-06-15',
                ...extra,
            },
        });
    }

    beforeEach(() => {
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        toastSpy = {
            error: vi.fn().mockName("ToastService.error"),
            success: vi.fn().mockName("ToastService.success"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;

        TestBed.configureTestingModule({
            imports: [DeanGrupoDetalleComponent],
            providers: [
                provideHttpClient(withXhr()),
                provideHttpClientTesting(),
                { provide: Router, useValue: routerSpy },
                { provide: ToastService, useValue: toastSpy },
                {
                    provide: ActivatedRoute,
                    useValue: { snapshot: { paramMap: convertToParamMap({ grupoId: 'crs-1' }) } },
                },
            ],
        });
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        http.verify();
    });

    // AUTH-02 (DECANO 403): GET /api/v2/sesiones/grupo/{id} es del DOCENTE titular. El decano lee las sesiones de su
    // facultad por GET /decano/sesiones?idGrupo={id} (ámbito forzado en backend).
    it('carga las sesiones del grupo desde /decano/sesiones?idGrupo=crs-1 y nunca llama a la ruta del docente', () => {
        crear();
        http.expectOne(peticionSesiones).flush({
            exitoso: true,
            totalElementos: 2,
            numeroPagina: 1,
            tamanoPagina: 50,
            totalPaginas: 1,
            elementos: [sesion('s1', 'crs-1'), sesion('s3', 'crs-1', 39)],
        });
        http.expectNone(`${environment.apiV2Url}/sesiones/grupo/crs-1`);
        fixture.detectChanges();

        expect(component.selectedCourse()?.code).toBe('MAT-301');
        expect(component.sessions().map((s) => s.id)).toEqual(['s1', 's3']);
        expect(component.errorSesiones()).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('2 sesiones');
    });

    it('N-07: el horario regular del grupo se arma con las franjas que entrega el backend', () => {
        crear({ franjas: [{ codigoDia: 'JU', nombreDia: 'Jueves', horaInicio: '09:00', horaFin: '11:00' }] });
        http.match(peticionSesiones).forEach((r) => r.flush({ exitoso: true, elementos: [], numeroPagina: 1, tamanoPagina: 20, totalElementos: 0, totalPaginas: 0 }));
        fixture.detectChanges();
        expect(fixture.nativeElement.textContent).toContain('Jueves 09:00-11:00');
    });

    it('H-78: la etiqueta del cupo queda encima del número y dice que es matriculados sobre cupo máximo', () => {
        crear();
        http.expectOne(peticionSesiones).flush({ exitoso: true, totalElementos: 0, numeroPagina: 1, tamanoPagina: 50, totalPaginas: 1, elementos: [] });
        fixture.detectChanges();

        const el = fixture.nativeElement as HTMLElement;
        const etiqueta = el.querySelector('[data-testid="aforo-etiqueta"]');
        expect(etiqueta?.textContent?.trim()).toBe('Matriculados / cupo máximo');
        expect(etiqueta?.nextElementSibling?.textContent).toContain('/ 35');
        expect(el.textContent).not.toContain('Cupo Ofertado Facultad');
        expect(el.textContent).not.toContain('Sin cupo definido');
    });

    it('F3-DEC-01: pinta las 13 sesiones aunque el backend entregue fecha-hora sin zona (LocalDateTime)', () => {
        crear();
        const trece = Array.from({ length: 13 }, (_, i): SesionFacultadItem => ({
            ...sesion(`s${i + 1}`, 'crs-1', i + 1),
            fechaHoraInicio: `2026-09-${String(10 + i).padStart(2, '0')}T08:00:00`,
            fechaHoraFin: `2026-09-${String(10 + i).padStart(2, '0')}T10:00:00`,
        }));
        http.expectOne(peticionSesiones).flush({
            exitoso: true,
            totalElementos: 13,
            numeroPagina: 1,
            tamanoPagina: 50,
            totalPaginas: 1,
            elementos: trece,
        });
        fixture.detectChanges();

        const texto = fixture.nativeElement.textContent as string;
        expect(texto).toContain('13 sesiones');
        expect(fixture.nativeElement.querySelectorAll('[data-testid^="sesion-fila-"]')).toHaveLength(13);
        expect(texto).toContain('08:00 - 10:00');
    });

    describe('PAG-SERVIDOR lote 5: la tabla de sesiones pide su página al servidor', () => {
        const fila = (i: number): SesionFacultadItem => ({
            ...sesion(`p${i}`, 'crs-1', i),
            fechaHoraInicio: '2026-09-01T08:00:00',
            fechaHoraFin: '2026-09-01T10:00:00',
        });
        const paginaDe = (desde: number, cantidad: number, total: number, numeroPagina = 1, tamanoPagina = 20) => ({
            exitoso: true, totalElementos: total, numeroPagina, tamanoPagina, totalPaginas: Math.ceil(total / tamanoPagina),
            elementos: Array.from({ length: cantidad }, (_, i) => fila(desde + i)),
        });
        const paginador = () => (fixture.nativeElement as HTMLElement).querySelector('[data-testid="paginador-sesiones"]');
        const pedida = (pagina: string, tamano: string) => http.expectOne((r) => peticionSesiones(r) && r.params.get('pagina') === pagina && r.params.get('tamano') === tamano);

        it('pide la primera página de 20 y muestra el total del servidor en una tabla densa', () => {
            crear();
            pedida('1', '20').flush(paginaDe(1, 20, 39));
            fixture.detectChanges();

            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('[data-testid="tabla-sesiones-grupo"]')).not.toBeNull();
            expect(el.querySelectorAll('[data-testid^="sesion-fila-"]')).toHaveLength(20);
            expect(el.textContent).toContain('39 sesiones');
            expect(paginador()).not.toBeNull();
        });

        it('al cambiar de página pide esa página al servidor', () => {
            crear();
            pedida('1', '20').flush(paginaDe(1, 20, 39));
            component.irAPaginaSesiones(2);
            pedida('2', '20').flush(paginaDe(21, 19, 39, 2));
            fixture.detectChanges();

            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelectorAll('[data-testid^="sesion-fila-"]')).toHaveLength(19);
            expect(el.querySelector('[data-testid="sesion-fila-p21"]')).not.toBeNull();
        });

        it('con 50 por página vuelve a la página 1 y el paginador sigue visible para volver a un tamaño menor', () => {
            crear();
            pedida('1', '20').flush(paginaDe(1, 20, 39));
            component.irAPaginaSesiones(2);
            pedida('2', '20').flush(paginaDe(21, 19, 39, 2));
            component.cambiarTamanoSesiones(50);
            pedida('1', '50').flush(paginaDe(1, 39, 39, 1, 50));
            fixture.detectChanges();

            expect(component.paginaSesiones()).toBe(1);
            expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid^="sesion-fila-"]')).toHaveLength(39);
            expect(paginador()).not.toBeNull();
            const opciones = Array.from(paginador()!.querySelectorAll('option')).map((o) => o.textContent?.trim());
            expect(opciones.some((o) => o?.startsWith('10'))).toBe(true);
        });

        it('con menos sesiones que el tamaño más pequeño (10) no muestra paginador', () => {
            crear();
            pedida('1', '20').flush(paginaDe(1, 4, 4));
            fixture.detectChanges();
            expect(paginador()).toBeNull();
        });

        it('si una recarga deja la página fuera de rango, pide la última página con datos', () => {
            crear();
            pedida('1', '20').flush(paginaDe(1, 20, 41));
            component.irAPaginaSesiones(3);
            pedida('3', '20').flush(paginaDe(41, 0, 39, 3));
            pedida('2', '20').flush(paginaDe(21, 19, 39, 2));
            fixture.detectChanges();

            expect(component.paginaSesiones()).toBe(2);
            expect(component.sessions()).toHaveLength(19);
            expect(component.cargandoSesiones()).toBe(false);
        });
    });

    it('un 200 sin sesiones del grupo se muestra como vacío legítimo, no como error', () => {
        crear();
        http.expectOne(peticionSesiones).flush({ exitoso: true, totalElementos: 0, totalPaginas: 0, numeroPagina: 1, tamanoPagina: 50, elementos: [] });
        fixture.detectChanges();

        expect(component.sessions()).toEqual([]);
        expect(component.errorSesiones()).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('No hay sesiones registradas para este grupo.');
    });

    // UX-09: un 403/500 no puede presentarse como "no hay sesiones".
    it('un error HTTP se informa y no se muestra como lista vacía', () => {
        crear();
        http.expectOne(peticionSesiones).flush({ exitoso: false, codigo: 'FORBIDDEN', mensajeUsuario: 'No tiene permiso para esta consulta.' }, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();

        expect(component.sessions()).toEqual([]);
        expect(component.errorSesiones()).toBeTruthy();
        expect(toastSpy.error).toHaveBeenCalled();
        const texto = fixture.nativeElement.textContent as string;
        expect(texto).not.toContain('No hay sesiones registradas para este grupo.');
        expect(texto).toContain('No fue posible cargar las sesiones');
    });

    it('regresa a la lista de grupos de la facultad', () => {
        crear();
        http.expectOne(peticionSesiones).flush({ exitoso: true, totalElementos: 0, totalPaginas: 0, numeroPagina: 1, tamanoPagina: 50, elementos: [] });
        component.volverAGrupos();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/decano/directorio/grupos']);
    });

    it('B1-F-28 HU145: las sesiones canceladas del grupo muestran la etiqueta Cancelada', () => {
        crear();
        http.expectOne(peticionSesiones).flush({
            exitoso: true,
            totalElementos: 2,
            numeroPagina: 1,
            tamanoPagina: 50,
            totalPaginas: 1,
            elementos: [
                sesion('s1', 'crs-1'),
                {
                    ...sesion('s2', 'crs-1', 39),
                    estado: 'CANCELADA',
                    cancelacion: { tipo: 'DOCENTE', motivo: 'Incapacidad', nombreFestivo: null, fechaCancelacionUtc: null },
                },
            ],
        });
        fixture.detectChanges();

        const filas = fixture.nativeElement.querySelectorAll('[data-testid^="sesion-fila-"]') as NodeListOf<HTMLElement>;
        expect(filas).toHaveLength(2);
        expect(filas[0].textContent).not.toContain('Cancelada');
        expect(filas[1].textContent).toContain('Cancelada');
        expect(filas[1].textContent).toContain('Incapacidad');
    });

    it('un 403/500 al cargar la ficha del grupo muestra el mensaje del backend (F-DEC-006)', () => {
        fixture = TestBed.createComponent(DeanGrupoDetalleComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        http.expectOne(`${environment.apiUrl}/decano/grupos/crs-1`).flush({ code: 'ERR_INTERNAL', message: 'Servicio no disponible por mantenimiento.', correlationId: 'c1' }, { status: 500, statusText: 'Server Error' });
        http.expectOne(peticionSesiones).flush({ exitoso: true, totalElementos: 0, totalPaginas: 0, numeroPagina: 1, tamanoPagina: 50, elementos: [] });
        fixture.detectChanges();
        const alerta = (fixture.nativeElement as HTMLElement).querySelector('[role="alert"]');
        expect(alerta?.textContent).toContain('Servicio no disponible por mantenimiento.');
    });
});
