import type { MockedObject } from "vitest";
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { Observable, of, throwError } from 'rxjs';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { AlertaInasistenciaService } from '../../core/services/alerta-inasistencia.service';
import { RevisionCancelacionService } from '../../core/services/revision-cancelacion.service';
import { UserRole } from '../../core/models/user.model';
import { environment } from '../../../environments/environment';

describe('DashboardLayoutComponent - Cancelación por Inasistencia C.1 (C-F-58..C-F-59)', () => {
    let fixture: ComponentFixture<DashboardLayoutComponent>;
    let component: DashboardLayoutComponent;
    let authServiceSpy: MockedObject<AuthService>;
    let toastServiceSpy: MockedObject<ToastService>;
    let alertaServiceSpy: MockedObject<AlertaInasistenciaService>;
    let revisionServiceSpy: MockedObject<RevisionCancelacionService>;
    let mockUserSignal: ReturnType<typeof signal>;

    function setup(role: UserRole, cancelacionEnabled: boolean, conteo$: Observable<number> = of(5)): void {
        environment.features['cancelacionInasistenciaEnabled'] = cancelacionEnabled;

        mockUserSignal = signal({
            id: 'usr-test',
            name: 'Usuario Prueba',
            email: 'test@uco.edu.co',
            role,
        });

        authServiceSpy = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: mockUserSignal.asReadonly(),
            cerrandoSesion: signal(false).asReadonly(),
            isMockMode: signal(false).asReadonly()
        } as never;
        authServiceSpy.logout.mockResolvedValue();

        toastServiceSpy = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        } as never;

        alertaServiceSpy = {
            contarVigentes: vi.fn().mockName("AlertaInasistenciaService.contarVigentes"),
            contarNoLeidas: vi.fn().mockName("AlertaInasistenciaService.contarNoLeidas")
        } as unknown as MockedObject<AlertaInasistenciaService>;
        alertaServiceSpy.contarVigentes.mockReturnValue(of(3));
        alertaServiceSpy.contarNoLeidas.mockReturnValue(of(2));

        revisionServiceSpy = {
            contarPendientes: vi.fn().mockName("RevisionCancelacionService.contarPendientes")
        } as unknown as MockedObject<RevisionCancelacionService>;
        revisionServiceSpy.contarPendientes.mockReturnValue(conteo$);

        TestBed.resetTestingModule();
        TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: authServiceSpy },
                { provide: ToastService, useValue: toastServiceSpy },
                { provide: AlertaInasistenciaService, useValue: alertaServiceSpy },
                { provide: RevisionCancelacionService, useValue: revisionServiceSpy },
            ],
        });

        fixture = TestBed.createComponent(DashboardLayoutComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        fixture.detectChanges();
    }

    afterEach(() => {
        environment.features['cancelacionInasistenciaEnabled'] = true;
    });

    it('C-F-58: con cancelacionInasistenciaEnabled=true, muestra opciones correspondientes y consulta contadores', () => {
        // 1. Estudiante
        setup('ESTUDIANTE', true);
        let items = component.filteredNavItems();
        const alertaItem = items.find((i) => i.route === '/app/estudiante/alertas');
        expect(alertaItem).toBeDefined();
        expect(alertaItem?.label).toBe('Mis Alertas');
        expect(alertaServiceSpy.contarVigentes).toHaveBeenCalled();

        // 2. Coordinador
        setup('COORDINADOR', true);
        items = component.filteredNavItems();
        const coordItem = items.find((i) => i.route === '/app/coordinador/revisiones-cancelacion');
        expect(coordItem).toBeDefined();
        expect(coordItem?.label).toBe('Revisiones de Cancelación');
        expect(revisionServiceSpy.contarPendientes).toHaveBeenCalledWith('COORDINADOR');

        // 3. Decano
        setup('DECANO', true);
        items = component.filteredNavItems();
        const decanoItem = items.find((i) => i.route === '/app/decano/revisiones-cancelacion');
        expect(decanoItem).toBeDefined();
        expect(decanoItem?.label).toBe('Revisiones de Cancelación');
        // DEC-065: el decano solo consulta; su menú ya no lleva contador de pendientes.
        expect(revisionServiceSpy.contarPendientes).not.toHaveBeenCalled();
    });

    it('C-F-59: con cancelacionInasistenciaEnabled=false, no muestra opciones ni consulta contadores', () => {
        setup('ESTUDIANTE', false);
        let items = component.filteredNavItems();
        expect(items.find((i) => i.route === '/app/estudiante/alertas')).toBeUndefined();
        expect(alertaServiceSpy.contarVigentes).not.toHaveBeenCalled();

        setup('COORDINADOR', false);
        items = component.filteredNavItems();
        expect(items.find((i) => i.route === '/app/coordinador/revisiones-cancelacion')).toBeUndefined();
        expect(revisionServiceSpy.contarPendientes).not.toHaveBeenCalled();

        setup('DECANO', false);
        items = component.filteredNavItems();
        expect(items.find((i) => i.route === '/app/decano/revisiones-cancelacion')).toBeUndefined();
        expect(revisionServiceSpy.contarPendientes).not.toHaveBeenCalled();
    });

    it('DEC-065: el docente consulta sus pendientes y los muestra como contador junto a Mis Grupos', () => {
        setup('DOCENTE', true);
        expect(revisionServiceSpy.contarPendientes).toHaveBeenCalledWith('DOCENTE');
        const enlace = fixture.nativeElement.querySelector('a[href="/app/docente/grupos"]') as HTMLElement;
        expect(enlace.querySelector('[data-testid="menu-contador"]')?.textContent?.trim()).toBe('5');
        const otros = Array.from(fixture.nativeElement.querySelectorAll('a[href="/app/docente/reclamos"] [data-testid="menu-contador"]'));
        expect(otros).toHaveLength(0);
    });

    it('el contador del docente queda oculto si la consulta falla', () => {
        setup('DOCENTE', true, throwError(() => new Error('falla')));
        expect(component.revisionesPendientesCount()).toBe(0);
        expect(fixture.nativeElement.querySelector('[data-testid="menu-contador"]')).toBeNull();
    });

    it('el coordinador y el estudiante muestran su contador; el decano no muestra ninguno', () => {
        setup('COORDINADOR', true);
        expect(fixture.nativeElement.querySelector('a[href="/app/coordinador/revisiones-cancelacion"] [data-testid="menu-contador"]')?.textContent?.trim()).toBe('5');
        setup('ESTUDIANTE', true);
        expect(fixture.nativeElement.querySelector('a[href="/app/estudiante/alertas"] [data-testid="menu-contador"]')?.textContent?.trim()).toBe('3');
        setup('DECANO', true);
        expect(fixture.nativeElement.querySelector('[data-testid="menu-contador"]')).toBeNull();
    });

    it('un solo pendiente se anuncia en singular para lectores de pantalla', () => {
        setup('COORDINADOR', true);
        component.revisionesPendientesCount.set(1);
        fixture.detectChanges();
        expect(fixture.nativeElement.querySelector('[data-testid="menu-contador"]')?.getAttribute('aria-label')).toBe('1 pendiente');
    });
});
