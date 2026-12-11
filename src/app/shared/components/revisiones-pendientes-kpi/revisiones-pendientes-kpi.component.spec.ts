import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { of, Subject, throwError } from 'rxjs';
import { RevisionesPendientesKpiComponent } from './revisiones-pendientes-kpi.component';
import { RevisionCancelacionService } from '../../../core/services/revision-cancelacion.service';
import { ResumenRevisionesPendientes } from '../../../core/models/revision-cancelacion.model';
import { environment } from '../../../../environments/environment';
import { apiHttpError } from '../../../core/testing/api-error.fixture';

describe('RevisionesPendientesKpiComponent', () => {
    let servicio: MockedObject<RevisionCancelacionService>;

    function crear(rol: 'DOCENTE' | 'COORDINADOR') {
        TestBed.configureTestingModule({
            imports: [RevisionesPendientesKpiComponent],
            providers: [provideRouter([]), { provide: RevisionCancelacionService, useValue: servicio }],
        });
        const fixture = TestBed.createComponent(RevisionesPendientesKpiComponent);
        fixture.componentRef.setInput('rol', rol);
        fixture.detectChanges();
        return fixture;
    }

    beforeEach(() => {
        servicio = {
            resumenPendientes: vi.fn().mockName("RevisionCancelacionService.resumenPendientes")
        } as unknown as MockedObject<RevisionCancelacionService>;
    });

    afterEach(() => {
        (environment.features as {
            cancelacionInasistenciaEnabled: boolean;
        }).cancelacionInasistenciaEnabled = true;
    });

    it('docente: muestra el conteo global y enlaza a sus grupos', () => {
        servicio.resumenPendientes.mockReturnValue(of({ total: 3, grupoUnicoId: null }));
        const fixture = crear('DOCENTE');
        const el = fixture.nativeElement as HTMLElement;
        expect(servicio.resumenPendientes).toHaveBeenCalledWith('DOCENTE');
        expect(el.querySelector('[data-testid="kpi-etiqueta"]')?.textContent).toContain('Revisiones pendientes de decisión');
        expect(el.querySelector('[data-testid="kpi-valor"]')?.textContent).toContain('3');
        expect(el.querySelector('[data-testid="revisiones-pendientes-enlace"]')?.getAttribute('href')).toBe('/app/docente/grupos');
    });

    it('TD-117 docente con una sola decisión pendiente: el enlace abre ese grupo', () => {
        servicio.resumenPendientes.mockReturnValue(of({ total: 1, grupoUnicoId: 'g-7' }));
        const fixture = crear('DOCENTE');
        const enlace = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="revisiones-pendientes-enlace"]');
        expect(enlace?.getAttribute('href')).toBe('/app/docente/grupos?grupo=g-7');
        expect(enlace?.textContent).toContain('Decidir en el grupo');
    });

    it('TD-117 el coordinador nunca recibe enlace a un grupo aunque el resumen lo traiga', () => {
        servicio.resumenPendientes.mockReturnValue(of({ total: 1, grupoUnicoId: 'g-7' }));
        const fixture = crear('COORDINADOR');
        const enlace = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="revisiones-pendientes-enlace"]');
        expect(enlace?.getAttribute('href')).toBe('/app/coordinador/revisiones-cancelacion');
        expect(enlace?.textContent).toContain('Resolver revisiones');
    });

    it('coordinador: etiqueta "Revisiones por resolver" y enlace a sus revisiones', () => {
        servicio.resumenPendientes.mockReturnValue(of({ total: 0, grupoUnicoId: null }));
        const fixture = crear('COORDINADOR');
        const el = fixture.nativeElement as HTMLElement;
        expect(servicio.resumenPendientes).toHaveBeenCalledWith('COORDINADOR');
        expect(el.querySelector('[data-testid="kpi-etiqueta"]')?.textContent).toContain('Revisiones por resolver');
        expect(el.querySelector('[data-testid="kpi-valor"]')?.textContent).toContain('0');
        expect(el.querySelector('[data-testid="revisiones-pendientes-enlace"]')?.getAttribute('href')).toBe('/app/coordinador/revisiones-cancelacion');
    });

    it('H-76: mientras el conteo no responde muestra "Cargando…", no "Sin datos"', () => {
        servicio.resumenPendientes.mockReturnValue(new Subject<ResumenRevisionesPendientes>());
        const fixture = crear('DOCENTE');
        const valor = (fixture.nativeElement as HTMLElement).querySelector('[data-testid="kpi-valor"]')?.textContent ?? '';
        expect(valor).toContain('Cargando…');
        expect(valor).not.toContain('Sin datos');
    });

    it('si el conteo falla (500) muestra "Sin datos" y conserva el enlace', () => {
        servicio.resumenPendientes.mockReturnValue(throwError(() => apiHttpError(500, 'Error')));
        const fixture = crear('DOCENTE');
        const el = fixture.nativeElement as HTMLElement;
        expect(el.querySelector('[data-testid="kpi-valor"]')?.textContent).toContain('Sin datos');
        expect(el.querySelector('[data-testid="revisiones-pendientes-enlace"]')).toBeTruthy();
    });

    it('con la funcionalidad apagada no consulta ni pinta nada', () => {
        (environment.features as {
            cancelacionInasistenciaEnabled: boolean;
        }).cancelacionInasistenciaEnabled = false;
        const fixture = crear('DOCENTE');
        expect(servicio.resumenPendientes).not.toHaveBeenCalled();
        expect((fixture.nativeElement as HTMLElement).querySelector('[data-testid="revisiones-pendientes-kpi"]')).toBeNull();
    });
});
