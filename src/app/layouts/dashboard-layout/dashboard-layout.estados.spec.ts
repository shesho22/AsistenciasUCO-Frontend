import type { MockedObject } from 'vitest';
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { Router, provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { of, throwError } from 'rxjs';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastComponent, ToastService } from '../../shared/components/toast/toast.component';
import { AlertaInasistenciaService } from '../../core/services/alerta-inasistencia.service';
import { RevisionCancelacionService } from '../../core/services/revision-cancelacion.service';
import { UserRole } from '../../core/models/user.model';
import { environment } from '../../../environments/environment';

describe('DashboardLayoutComponent interacciones del menu y avisos', () => {
    let fixture: ComponentFixture<DashboardLayoutComponent>;
    let component: DashboardLayoutComponent;
    let auth: { logout: ReturnType<typeof vi.fn>; currentUser: ReturnType<typeof signal>; cerrandoSesion: ReturnType<typeof signal>; isMockMode: ReturnType<typeof signal> };
    let toast: { dismiss: ReturnType<typeof vi.fn>; currentToast: ReturnType<typeof signal> };
    let alertas: MockedObject<AlertaInasistenciaService>;
    const original = environment.features['cancelacionInasistenciaEnabled'];

    function montar(role: UserRole | null, opciones: { cancelacion?: boolean; alertasFalla?: boolean } = {}): void {
        environment.features['cancelacionInasistenciaEnabled'] = opciones.cancelacion ?? false;
        auth = {
            logout: vi.fn().mockResolvedValue(undefined),
            currentUser: signal(role ? { id: 'u-1', name: 'Usuario Prueba', email: 'u@uco.edu.co', role } : null),
            cerrandoSesion: signal(false),
            isMockMode: signal(false),
        };
        toast = { dismiss: vi.fn(), currentToast: signal({ visible: true, message: 'Aviso', type: 'info' as const }) };
        alertas = {
            contarVigentes: vi.fn().mockReturnValue(opciones.alertasFalla ? throwError(() => ({ status: 500 })) : of(3)),
            contarNoLeidas: vi.fn().mockReturnValue(of(0)),
        } as unknown as MockedObject<AlertaInasistenciaService>;
        TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: auth },
                { provide: ToastService, useValue: toast },
                { provide: AlertaInasistenciaService, useValue: alertas },
                { provide: RevisionCancelacionService, useValue: { contarPendientes: vi.fn().mockReturnValue(of(0)) } },
            ],
        });
        vi.spyOn(TestBed.inject(Router), 'navigateByUrl').mockResolvedValue(true);
        fixture = TestBed.createComponent(DashboardLayoutComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        fixture.detectChanges();
    }

    afterEach(() => {
        environment.features['cancelacionInasistenciaEnabled'] = original;
    });

    const el = () => fixture.nativeElement as HTMLElement;

    it('el aviso global se descarta con su salida y llama al servicio de avisos', () => {
        montar('DOCENTE');
        const aviso = fixture.debugElement.query((d) => d.componentInstance instanceof ToastComponent).componentInstance as ToastComponent;
        aviso.dismissed.emit();
        expect(toast.dismiss).toHaveBeenCalledTimes(1);
    });

    it('el menu movil se cierra con el fondo y al elegir una opcion del menu', () => {
        montar('DOCENTE');
        component.isMobileMenuOpen.set(true);
        fixture.detectChanges();
        const fondo = el().querySelector('button[aria-label="Cerrar menú de navegación"]') as HTMLButtonElement;
        fondo.click();
        fixture.detectChanges();
        expect(component.isMobileMenuOpen()).toBe(false);
        expect(el().querySelector('button[aria-label="Cerrar menú de navegación"]')).toBeNull();

        component.isMobileMenuOpen.set(true);
        fixture.detectChanges();
        (el().querySelector('a.menu-uco-item') as HTMLAnchorElement).click();
        expect(component.isMobileMenuOpen()).toBe(false);
    });

    it('el boton de colapsar alterna el menu y oculta el lema y el boton de cerrar sesion', () => {
        montar('DOCENTE');
        expect(el().querySelector('[data-testid="lema-uco"]')).not.toBeNull();
        const alternar = el().querySelector('button[title="Colapsar menú"]') as HTMLButtonElement;
        alternar.click();
        fixture.detectChanges();
        expect(component.isCollapsed()).toBe(true);
        expect(el().querySelector('[data-testid="lema-uco"]')).toBeNull();
        expect(el().querySelector('button[aria-label="Cerrar sesión"]')).toBeNull();
        (el().querySelector('button[title="Expandir menú"]') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(component.isCollapsed()).toBe(false);
    });

    it('el boton Cerrar sesión llama al cierre de sesión del servicio de autenticación', () => {
        montar('ESTUDIANTE');
        (el().querySelector('button[aria-label="Cerrar sesión"]') as HTMLButtonElement).click();
        expect(auth.logout).toHaveBeenCalledTimes(1);
    });

    it('si falla el conteo de alertas vigentes del estudiante el contador queda en cero', () => {
        montar('ESTUDIANTE', { cancelacion: true, alertasFalla: true });
        expect(alertas.contarVigentes).toHaveBeenCalled();
        expect(component.alertasVigentesCount()).toBe(0);
    });

    it('sin usuario en sesión no hay rol ni menú de módulos', () => {
        montar(null);
        expect(component.currentRole()).toBeNull();
        expect(el().textContent).not.toContain('Sesión activa como:');
        auth.currentUser.set({ id: 'u-2', name: 'Otra', email: 'o@uco.edu.co', role: 'DECANO' });
        fixture.detectChanges();
        expect(component.currentRole()).toBe('DECANO');
        expect(el().textContent).toContain('Sesión activa como:');
    });

    it('la hamburguesa abre el menu movil y Escape lo cierra devolviendole el foco', () => {
        montar('DOCENTE');
        const hamburguesa = el().querySelector('button[aria-label="Menú principal"]') as HTMLButtonElement;
        hamburguesa.click();
        fixture.detectChanges();
        expect(component.isMobileMenuOpen()).toBe(true);
        expect(hamburguesa.getAttribute('aria-expanded')).toBe('true');
        component.cerrarMenuConEscape();
        fixture.detectChanges();
        expect(component.isMobileMenuOpen()).toBe(false);
        expect(document.activeElement).toBe(hamburguesa);
    });
});
