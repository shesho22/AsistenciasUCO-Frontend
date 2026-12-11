import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { Router, ActivatedRouteSnapshot, RouterStateSnapshot } from '@angular/router';
import { authGuard } from './auth.guard';
import { AuthService } from '../services/auth.service';
import { QR_RETORNO_STORAGE_KEY } from '../utils/qr-return-url.util';

describe('authGuard', () => {
    let router: MockedObject<Router>;
    let authServiceSpy: MockedObject<AuthService>;

    beforeEach(() => {
        router = {
            createUrlTree: vi.fn().mockName("Router.createUrlTree")
        } as unknown as MockedObject<Router>;
        router.createUrlTree.mockImplementation((commands, extras) => ({ commands, extras } as never));

        authServiceSpy = {
            isAuthenticated: vi.fn().mockName("AuthService.isAuthenticated"),
            initializeSessionOnce: vi.fn().mockName("AuthService.initializeSessionOnce"),
            hasPendingAuthenticationRedirect: vi.fn().mockName("AuthService.hasPendingAuthenticationRedirect")
        } as never;
        authServiceSpy.initializeSessionOnce.mockResolvedValue(false);
        authServiceSpy.hasPendingAuthenticationRedirect.mockReturnValue(false);

        TestBed.configureTestingModule({
            providers: [
                { provide: Router, useValue: router },
                { provide: AuthService, useValue: authServiceSpy },
            ],
        });
    });

    it('permite el acceso si el usuario está autenticado', async () => {
        authServiceSpy.isAuthenticated.mockReturnValue(true);
        const route = {} as ActivatedRouteSnapshot;
        const state = { url: '/app/dashboard' } as RouterStateSnapshot;

        const result = await TestBed.runInInjectionContext(() => authGuard(route, state));
        expect(result).toBe(true);
        expect(authServiceSpy.initializeSessionOnce).not.toHaveBeenCalled();
    });

    it('espera la restauración y redirige a /login con returnUrl si no hay sesión', async () => {
        authServiceSpy.isAuthenticated.mockReturnValue(false);
        const route = {} as ActivatedRouteSnapshot;
        const state = { url: '/app/estudiante/horarios' } as RouterStateSnapshot;

        await TestBed.runInInjectionContext(() => authGuard(route, state));
        expect(authServiceSpy.initializeSessionOnce).toHaveBeenCalledTimes(1);
        expect(authServiceSpy.initializeSessionOnce).toHaveBeenCalledWith();
        expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], {
            queryParams: { returnUrl: '/app/estudiante/horarios' },
        });
    });

    it('no decide redirigir antes de que termine la restauración de sesión', async () => {
        authServiceSpy.isAuthenticated.mockReturnValue(false);
        let terminarRestauracion!: (restaurada: boolean) => void;
        authServiceSpy.initializeSessionOnce.mockReturnValue(new Promise<boolean>((resolve) => {
            terminarRestauracion = resolve;
        }));

        const navegacion = TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url: '/app/docente/grupos' } as RouterStateSnapshot));
        await Promise.resolve();
        expect(router.createUrlTree).not.toHaveBeenCalled();

        terminarRestauracion(true);
        await navegacion;
        expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], {
            queryParams: { returnUrl: '/app/docente/grupos' },
        });
    });

    it('cancela la navegación protegida mientras inicia la redirección OIDC silenciosa', async () => {
        authServiceSpy.isAuthenticated.mockReturnValue(false);
        authServiceSpy.hasPendingAuthenticationRedirect.mockReturnValue(true);

        const result = await TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url: '/app/docente/grupos' } as RouterStateSnapshot));

        expect(result).toBe(false);
        expect(router.createUrlTree).not.toHaveBeenCalled();
    });

    describe('NB-8: asistencia por QR (CULM-001 B.2)', () => {
        beforeEach(() => sessionStorage.removeItem(QR_RETORNO_STORAGE_KEY));
        afterEach(() => sessionStorage.removeItem(QR_RETORNO_STORAGE_KEY));

        it('B2-F-22 sin sesion en /app/asistencia/qr?t=... guarda la URL en sessionStorage y va a /login sin returnUrl', async () => {
            authServiceSpy.isAuthenticated.mockReturnValue(false);
            const state = { url: '/app/asistencia/qr?t=SECRETO' } as RouterStateSnapshot;

            await TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, state));

            expect(router.createUrlTree).toHaveBeenCalledTimes(1);

            expect(router.createUrlTree).toHaveBeenCalledWith(['/login']);
            expect(JSON.stringify(vi.mocked(router.createUrlTree).mock.calls)).not.toContain('SECRETO');
            expect(sessionStorage.getItem(QR_RETORNO_STORAGE_KEY)).toContain('/app/asistencia/qr?t=SECRETO');
        });

        it('B2-F-22 con sesion deja pasar sin tocar el almacenamiento', async () => {
            authServiceSpy.isAuthenticated.mockReturnValue(true);
            const result = await TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url: '/app/asistencia/qr?t=X' } as RouterStateSnapshot));
            expect(result).toBe(true);
            expect(sessionStorage.getItem(QR_RETORNO_STORAGE_KEY)).toBeNull();
        });

        it('B2-F-22 las demas rutas conservan el returnUrl de siempre', async () => {
            authServiceSpy.isAuthenticated.mockReturnValue(false);
            await TestBed.runInInjectionContext(() => authGuard({} as ActivatedRouteSnapshot, { url: '/app/asistencia' } as RouterStateSnapshot));
            expect(router.createUrlTree).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: '/app/asistencia' } });
            expect(sessionStorage.getItem(QR_RETORNO_STORAGE_KEY)).toBeNull();
        });
    });
});
