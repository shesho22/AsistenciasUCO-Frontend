import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { AdminIndicatorsComponent } from './admin-indicators.component';
import { environment } from '../../../../environments/environment';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { ComparativaFacultad, KpisInstitucion, PuntoTendencia } from '../../../core/models/admin-indicators.model';

describe('AdminIndicatorsComponent', () => {
    let fixture: ComponentFixture<AdminIndicatorsComponent>;
    let component: AdminIndicatorsComponent;
    let http: HttpTestingController;
    let toast: ToastService;
    const base = `${environment.apiUrl}/admin`;

    const kpis: KpisInstitucion = {
        idInstitucion: 'i-1', nombreInstitucion: 'Universidad', idPeriodoAcademico: 'per-1', nombrePeriodoAcademico: '2026-2',
        totalFacultades: 3, totalProgramas: 4, totalEstudiantes: 6, estudiantesRegulares: 2, estudiantesRiesgo: 1, estudiantesPerdida: 3, tasaRetencion: 50,
        sesionesEjecutadas: 35, faltasSinJustaCausa: 6, porcentajeAusentismo: 17.14, porcentajeAsistencia: 82.86,
        sesionesVencidas: 12, sesionesConRegistro: 11, porcentajeCumplimiento: 91.67,
        estudiantesConMatriculaActiva: 6, estudiantesRegistrados: 7, docentesConGrupoActivo: 1, docentesRegistrados: 2, umbralAdvertencia: 15, umbralPerdida: 20,
        facultadesActivas: 1, totalDecanos: 1, decanosActivos: 1,
    };
    const f1: ComparativaFacultad = {
        idFacultad: 'f-1', nombreFacultad: 'Ingenieria', estaActivaFacultad: true, totalProgramas: 3, totalEstudiantes: 6, estudiantesRiesgo: 1, estudiantesPerdida: 3,
        tasaRetencion: 50, sesionesEjecutadas: 35, faltasSinJustaCausa: 6, porcentajeAusentismo: 17.14,
        horasDictadas: 120, horasFalta: 18,
    };
    const f3: ComparativaFacultad = {
        idFacultad: 'f-3', nombreFacultad: 'Facultad Cerrada', estaActivaFacultad: false, totalProgramas: 0, totalEstudiantes: 0, estudiantesRiesgo: 0, estudiantesPerdida: 0,
        tasaRetencion: null, sesionesEjecutadas: 0, faltasSinJustaCausa: 0, porcentajeAusentismo: null,
        horasDictadas: 0, horasFalta: 0,
    };
    const puntos: PuntoTendencia[] = [
        { inicioIntervalo: '2026-03-02', finIntervalo: '2026-03-08', sesionesEjecutadas: 20, faltasSinJustaCausa: 3, porcentajeAusentismo: 15, horasDictadasEstudiante: 100, horasFalta: 15 },
        { inicioIntervalo: '2026-03-09', finIntervalo: '2026-03-15', sesionesEjecutadas: 0, faltasSinJustaCausa: 0, porcentajeAusentismo: null, horasDictadasEstudiante: 0, horasFalta: 0 },
        { inicioIntervalo: '2026-03-16', finIntervalo: '2026-03-22', sesionesEjecutadas: 4, faltasSinJustaCausa: 2, porcentajeAusentismo: 50, horasDictadasEstudiante: 8, horasFalta: 4 },
    ];

    const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';
    const tendenciaReq = () => http.expectOne((r) => r.url === `${base}/tendencia-ausentismo`);
    /** PAG-SERVIDOR lote 5: la tabla pide su página a `GET /admin/comparativa-facultades/paginada`. */
    const comparativaReq = () => http.expectOne((r) => r.url === `${base}/comparativa-facultades/paginada`);
    const paginaFacultades = (elementos: ComparativaFacultad[], total = elementos.length, numeroPagina = 1, tamanoPagina = 15) => ({
        exitoso: true, elementos, numeroPagina, tamanoPagina, totalElementos: total, totalPaginas: Math.max(1, Math.ceil(total / tamanoPagina)),
    });

    function cargarTodo(): void {
        http.expectOne((r) => r.url === `${base}/indicadores`).flush({ exitoso: true, datos: kpis });
        comparativaReq().flush(paginaFacultades([f1, f3]));
        tendenciaReq().flush({ exitoso: true, datos: puntos });
        fixture.detectChanges();
    }

    beforeEach(() => {
        TestBed.configureTestingModule({ imports: [AdminIndicatorsComponent], providers: [provideHttpClient(withXhr()), provideHttpClientTesting()] });
        http = TestBed.inject(HttpTestingController);
        toast = TestBed.inject(ToastService);
        fixture = TestBed.createComponent(AdminIndicatorsComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        cargarTodo();
    });

    afterEach(() => http.verify());

    it('D.8 rotula el ausentismo como calculado por horas y deja las horas del backend como detalle del porcentaje', () => {
        const t = texto();
        expect(t).toContain('Calculado por horas');
        // Las horas crudas ya no se muestran sueltas (confundían): quedan como detalle en el tooltip del porcentaje.
        expect(t).not.toContain('18 h de falta sobre 120 h dictadas');
        expect(t).toContain('de las horas dictadas, sin justa causa');
        const titulo = fixture.nativeElement.querySelector('[data-testid="ausentismo-facultad"]')?.getAttribute('title') ?? '';
        expect(titulo).toContain('18 h de falta sin justa causa sobre 120 h dictadas');
        expect(fixture.nativeElement.querySelectorAll('[data-testid="nota-horas"]')).toHaveLength(2);
    });

    it('T-FE-02 muestra exactamente las cifras recibidas (sin calcular nada en el cliente)', () => {
        const t = texto();
        expect(t).toContain('82.86%'); // asistencia global
        expect(t).toContain('17.14%'); // ausentismo
        expect(t).toContain('91.67%'); // cumplimiento
        expect(t).toContain('50%'); // retención
        expect(component.service.kpis()).toEqual(kpis);
    });

    it('T-FE-02 el censo destaca "con matrícula/grupo activo" y muestra "registrados" como dato secundario', () => {
        const t = texto();
        expect(t).toContain('Estudiantes con matrícula activa');
        expect(t).toContain('Docentes con grupo activo');
        expect(t).toContain('7 registrados');
        expect(t).toContain('2 registrados');
    });

    it('T-FE-02 un porcentaje nulo se muestra como "Sin datos", nunca como 0', () => {
        component.service.kpis.set({ ...kpis, tasaRetencion: null, porcentajeAusentismo: null, porcentajeAsistencia: null, porcentajeCumplimiento: null });
        fixture.detectChanges();
        expect(texto()).toContain('Sin datos');
        expect(component.formatoPorcentaje(null)).toBe('Sin datos');
        expect(component.formatoPorcentaje(33.33)).toBe('33.33%');
    });

    it('T-FE-03 la comparativa muestra una fila de tabla por facultad con la cifra recibida y señala la inactiva', () => {
        const tarjetas = (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="tarjeta-facultad"]');
        expect(tarjetas).toHaveLength(2);
        expect(Array.from(tarjetas).every((t) => t.tagName === 'TR' && t.closest('app-tabla-datos') !== null)).toBe(true);
        expect((fixture.nativeElement as HTMLElement).querySelector('article[data-testid="tarjeta-facultad"]')).toBeNull();
        expect(texto()).toContain('Ingenieria');
        expect(texto()).toContain('Facultad Cerrada');
        expect(texto()).toContain('Inactiva');
    });


    it('T-FE-03 PAG-SERVIDOR lote 5: la tabla de facultades pide cada página al servidor (15 por página)', () => {
        const facultad = (n: number) => ({ ...f1, idFacultad: `f-${n}`, nombreFacultad: `Facultad ${n}` });
        const filas = () => (fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="tarjeta-facultad"]');
        component.irAPaginaComparativa(1);
        const primera = comparativaReq();
        expect(primera.request.params.get('pagina')).toBe('1');
        expect(primera.request.params.get('tamano')).toBe('15');
        primera.flush(paginaFacultades(Array.from({ length: 15 }, (_, n) => facultad(n)), 17));
        fixture.detectChanges();
        expect(filas()).toHaveLength(15);
        expect(component.totalComparativa()).toBe(17);

        component.irAPaginaComparativa(2);
        comparativaReq().flush(paginaFacultades([facultad(15), facultad(16)], 17, 2));
        fixture.detectChanges();
        expect(filas()).toHaveLength(2);

        component.cambiarTamanoComparativa(30);
        const todas = comparativaReq();
        expect(todas.request.params.get('pagina')).toBe('1');
        expect(todas.request.params.get('tamano')).toBe('30');
        todas.flush(paginaFacultades(Array.from({ length: 17 }, (_, n) => facultad(n)), 17, 1, 30));
        fixture.detectChanges();
        expect(component.paginaComparativa()).toBe(1);
        expect(filas()).toHaveLength(17);
    });

    it('PAG-SERVIDOR lote 5: un error en la página de la comparativa la deja vacía y avisa', () => {
        vi.spyOn(toast, 'error').mockReturnValue(undefined);
        component.irAPaginaComparativa(2);
        comparativaReq().flush({ message: 'Falla' }, { status: 500, statusText: 'Server Error' });
        fixture.detectChanges();
        expect(component.comparativaPagina()).toEqual([]);
        expect(component.totalComparativa()).toBe(0);
        expect(toast.error).toHaveBeenCalled();
    });

    it('T-FE-04 la gráfica dibuja un punto por intervalo con dato, proporcional al valor recibido, y deja hueco donde es nulo', () => {
        const circulos = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="punto-tendencia"]')) as SVGElement[];
        expect(circulos).toHaveLength(2);
        expect(Number(circulos[0].getAttribute('cy'))).toBe(component.yPunto(15));
        expect(Number(circulos[1].getAttribute('cy'))).toBe(component.yPunto(50));
        expect(component.yPunto(50)).toBeLessThan(component.yPunto(15));
        expect(component.yPunto(0)).toBeGreaterThan(component.yPunto(100));
    });

    it('T-FE-04 sin puntos se muestra el estado vacío', () => {
        component.service.tendencia.set([]);
        fixture.detectChanges();
        expect(texto()).toContain('No hay sesiones ejecutadas');
    });

    it('T-FE-06 cambiar la granularidad reconsulta con exactamente SEMANA o MES', () => {
        component.cambiarGranularidad('MES');
        const mes = tendenciaReq();
        expect(mes.request.params.get('granularidad')).toBe('MES');
        mes.flush({ exitoso: true, datos: puntos });

        component.cambiarGranularidad('SEMANA');
        const semana = tendenciaReq();
        expect(semana.request.params.get('granularidad')).toBe('SEMANA');
        semana.flush({ exitoso: true, datos: puntos });
        expect(component.granularidad()).toBe('SEMANA');
    });

    it('T-FE-05 "Actualizar" vuelve a consultar los tres recursos y no hay sondeo automático', () => {
        const intervalo = vi.spyOn(window, 'setInterval');
        component.actualizar();
        cargarTodo();
        expect(intervalo).not.toHaveBeenCalled();
    });

    it('T-FE-07 un error al cargar muestra el mensaje del backend', () => {
        vi.spyOn(toast, 'error').mockReturnValue(undefined);
        component.cargar();
        const mensaje = { message: 'No tiene una institución a su cargo.' };
        http.expectOne((r) => r.url === `${base}/indicadores`).flush(mensaje, { status: 403, statusText: 'Forbidden' });
        comparativaReq().flush(mensaje, { status: 403, statusText: 'Forbidden' });
        tendenciaReq().flush(mensaje, { status: 403, statusText: 'Forbidden' });
        expect(toast.error).toHaveBeenCalledTimes(3);
    });

    it('HU178: KPI_004 (administrador sin institución) muestra el aviso informativo y no un toast de error', () => {
        vi.spyOn(toast, 'error').mockReturnValue(undefined);
        component.cargar();
        const sinInstitucion = { timestamp: '2026-11-16T07:00:00Z', status: 403, error: 'Forbidden', code: 'KPI_004', message: 'texto que no se analiza', path: '/api/v1/x', correlationId: null };
        http.expectOne((r) => r.url === `${base}/indicadores`).flush(sinInstitucion, { status: 403, statusText: 'Forbidden' });
        comparativaReq().flush(sinInstitucion, { status: 403, statusText: 'Forbidden' });
        tendenciaReq().flush(sinInstitucion, { status: 403, statusText: 'Forbidden' });
        fixture.detectChanges();

        expect(toast.error).not.toHaveBeenCalled();
        expect(component.sinAmbito()).toBe('ADMINISTRADOR');
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="administrador-sin-institucion"]')).not.toBeNull();
    });

    it('sin facultades se muestra el estado vacío', () => {
        component.comparativaPagina.set([]);
        component.totalComparativa.set(0);
        fixture.detectChanges();
        expect(texto()).toContain('No hay facultades');
    });

    it('F-ADM-015: la grafica tiene ejes, valores por punto y el titulo usa la tipografia del sistema', () => {
        const el = fixture.nativeElement as HTMLElement;
        expect(Array.from(el.querySelectorAll('[data-testid="marca-eje-y"]')).map((t) => t.textContent?.trim())).toEqual(['0%', '50%', '100%']);
        expect(Array.from(el.querySelectorAll('[data-testid="valor-punto"]')).map((t) => t.textContent?.trim())).toEqual(['15%', '50%']);
        expect(Array.from(el.querySelectorAll('[data-testid="marca-eje-x"]')).map((t) => t.textContent?.trim())).toEqual(['2026-03-02', '2026-03-16']);
        expect(el.querySelector('h1')?.className).toContain('font-serif');
        expect(el.innerHTML).not.toContain('gray-');
    });

    it('F-ADM-015: muestra un indicador de carga hasta que responden las consultas', () => {
        component.actualizar();
        fixture.detectChanges();
        expect(component.cargando()).toBe(true);
        expect(texto()).toContain('Cargando indicadores');
        cargarTodo();
        expect(component.cargando()).toBe(false);
        expect(texto()).not.toContain('Cargando indicadores');
    });

    it('A2: la tarjeta Facultades cuenta las activas y muestra el total registrado como base', () => {
        const tarjetas = Array.from((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="kpi-card"]'));
        const facultades = tarjetas.find((t) => t.querySelector('[data-testid="kpi-etiqueta"]')?.textContent?.trim() === 'Facultades activas');
        expect(facultades).toBeDefined();
        expect(facultades!.querySelector('[data-testid="kpi-valor"]')?.textContent?.trim()).toBe('1');
        expect(facultades!.textContent).toContain('de 3 registradas');
    });

    it('A2: la variacion del ausentismo dice que compara con el intervalo anterior, no con el periodo anterior', () => {
        const variacion = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="kpi-variacion"]');
        expect(variacion!.textContent).toContain('vs intervalo anterior');
        expect(variacion!.textContent).not.toContain('período anterior');
    });

    it('KPI de ausentismo global muestra la variacion por horas frente al intervalo anterior', () => {
        const variacion = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="kpi-variacion"]');
        expect(variacion).not.toBeNull();
        expect(variacion!.getAttribute('data-tono')).toBe('empeora');
        expect(variacion!.textContent).toContain('35');
    });

    it('sin intervalo previo con dato se oculta la variacion', () => {
        component.service.tendencia.set([puntos[0]]);
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="kpi-variacion"]')).toBeNull();
    });
});
