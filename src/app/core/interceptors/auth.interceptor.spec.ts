import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { HttpClient, provideHttpClient, withInterceptors, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting, } from '@angular/common/http/testing';
import { authInterceptor } from './auth.interceptor';
import { errorInterceptor } from './error.interceptor';
import { AuthService } from '../services/auth.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { environment } from '../../../environments/environment';

describe('authInterceptor 401 recovery', () => {
    let client: HttpClient;
    let http: HttpTestingController;
    let authService: MockedObject<AuthService>;
    let tokenValue: string | null;
    let authenticated: boolean;
    let mockMode: boolean;

    beforeEach(() => {
        tokenValue = 'old-token';
        authenticated = true;
        mockMode = false;
        authService = {
            getValidAccessToken: vi.fn().mockName("AuthService.getValidAccessToken"),
            refreshAccessToken: vi.fn().mockName("AuthService.refreshAccessToken"),
            notifySessionExpired: vi.fn().mockName("AuthService.notifySessionExpired"),
            clearSession: vi.fn().mockName("AuthService.clearSession"),
            tokenVencidoConRenovacionEnCurso: vi.fn().mockName("AuthService.tokenVencidoConRenovacionEnCurso")
        } as unknown as MockedObject<AuthService>;
        Object.defineProperties(authService, {
            isMockMode: { configurable: true, value: () => mockMode },
            isAuthenticated: { configurable: true, value: () => authenticated },
            token: { configurable: true, value: () => tokenValue },
        });
        authService.getValidAccessToken.mockResolvedValue('old-token');

        const toastService = {
            error: vi.fn().mockName("ToastService.error")
        };

        TestBed.configureTestingModule({
            providers: [
                provideHttpClient(withXhr(), withInterceptors([authInterceptor, errorInterceptor])),
                provideHttpClientTesting(),
                { provide: AuthService, useValue: authService },
                { provide: ToastService, useValue: toastService },
            ],
        });

        client = TestBed.inject(HttpClient);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => http.verify());

    it('401 con refresh exitoso reintenta y conserva la sesión', async () => {
        vi.useFakeTimers();
        authService.refreshAccessToken.mockImplementation(async () => {
            tokenValue = 'new-token';
            return true;
        });
        let result!: object;

        client
            .get(`${environment.apiUrl}/probe`)
            .subscribe((response) => (result = response));
        await vi.advanceTimersByTimeAsync(0);

        const first = http.expectOne(`${environment.apiUrl}/probe`);
        expect(first.request.headers.get('Authorization')).toBe('Bearer old-token');
        expect(first.request.withCredentials).toBe(false);
        first.flush({}, { status: 401, statusText: 'Unauthorized' });
        await vi.advanceTimersByTimeAsync(0);

        const retry = http.expectOne(`${environment.apiUrl}/probe`);
        expect(retry.request.headers.get('Authorization')).toBe('Bearer new-token');
        expect(retry.request.withCredentials).toBe(false);
        retry.flush({ ok: true });
        await vi.advanceTimersByTimeAsync(0);

        expect(result).toEqual({ ok: true });
        expect(authService.refreshAccessToken).toHaveBeenCalledTimes(1);
        expect(authService.notifySessionExpired).not.toHaveBeenCalled();
    });

    describe('política Bearer-only (sin cookies ni withCredentials)', () => {
        it('petición autenticada adjunta solo Authorization: Bearer y no usa withCredentials', async () => {
            vi.useFakeTimers();
            client.post(`${environment.apiUrl}/probe`, {}).subscribe();
            await vi.advanceTimersByTimeAsync(0);

            const pending = http.expectOne(`${environment.apiUrl}/probe`);
            expect(pending.request.headers.get('Authorization')).toBe('Bearer old-token');
            expect(pending.request.withCredentials).toBe(false);
            pending.flush({});
        });

        it('petición sin sesión no envía Authorization ni fuerza credenciales', async () => {
            vi.useFakeTimers();
            authenticated = false;

            client.get(`${environment.apiUrl}/probe`).subscribe();
            await vi.advanceTimersByTimeAsync(0);

            const pending = http.expectOne(`${environment.apiUrl}/probe`);
            expect(pending.request.headers.has('Authorization')).toBe(false);
            expect(pending.request.withCredentials).toBe(false);
            expect(authService.getValidAccessToken).not.toHaveBeenCalled();
            pending.flush({});
        });

        it('sesión sin token disponible continúa sin Authorization ni credenciales', async () => {
            vi.useFakeTimers();
            tokenValue = null;
            authService.getValidAccessToken.mockResolvedValue(null);

            client.get(`${environment.apiUrl}/probe`).subscribe();
            await vi.advanceTimersByTimeAsync(0);

            const pending = http.expectOne(`${environment.apiUrl}/probe`);
            expect(pending.request.headers.has('Authorization')).toBe(false);
            expect(pending.request.withCredentials).toBe(false);
            pending.flush({});
        });

        it('modo mock con token adjunta Bearer sin withCredentials', async () => {
            vi.useFakeTimers();
            mockMode = true;
            tokenValue = 'mock-token';

            client.get(`${environment.apiUrl}/probe`).subscribe();
            await vi.advanceTimersByTimeAsync(0);

            const pending = http.expectOne(`${environment.apiUrl}/probe`);
            expect(pending.request.headers.get('Authorization')).toBe('Bearer mock-token');
            expect(pending.request.withCredentials).toBe(false);
            pending.flush({});
        });

        it('modo mock sin token no adjunta Authorization ni withCredentials', async () => {
            vi.useFakeTimers();
            mockMode = true;
            tokenValue = null;

            client.get(`${environment.apiUrl}/probe`).subscribe();
            await vi.advanceTimersByTimeAsync(0);

            const pending = http.expectOne(`${environment.apiUrl}/probe`);
            expect(pending.request.headers.has('Authorization')).toBe(false);
            expect(pending.request.withCredentials).toBe(false);
            pending.flush({});
        });
    });

    describe('H-72: renovación silenciosa de página completa con el access token vencido', () => {
        it('no envía la petición con un token vencido mientras el navegador va al IdP (evita el 401 en consola)', async () => {
            vi.useFakeTimers();
            authService.getValidAccessToken.mockResolvedValue(null);
            authService.tokenVencidoConRenovacionEnCurso.mockReturnValue(true);
            let completada = false;

            client.get(`${environment.apiUrl}/probe`).subscribe({ complete: () => (completada = true) });
            await vi.advanceTimersByTimeAsync(0);

            http.expectNone(`${environment.apiUrl}/probe`);
            expect(authService.notifySessionExpired).not.toHaveBeenCalled();
            expect(completada).toBe(false);
        });

        it('si el token aún no vence (renovación anticipada) la petición sale con él', async () => {
            vi.useFakeTimers();
            authService.getValidAccessToken.mockResolvedValue(null);
            authService.tokenVencidoConRenovacionEnCurso.mockReturnValue(false);

            client.get(`${environment.apiUrl}/probe`).subscribe();
            await vi.advanceTimersByTimeAsync(0);

            const pending = http.expectOne(`${environment.apiUrl}/probe`);
            expect(pending.request.headers.get('Authorization')).toBe('Bearer old-token');
            pending.flush({});
        });
    });

    it('401 con refresh fallido expira la sesión exactamente una vez', async () => {
        vi.useFakeTimers();
        authService.refreshAccessToken.mockResolvedValue(false);
        let receivedError: unknown;

        client.get(`${environment.apiUrl}/probe`).subscribe({
            error: (error) => (receivedError = error),
        });
        await vi.advanceTimersByTimeAsync(0);

        http
            .expectOne(`${environment.apiUrl}/probe`)
            .flush({}, { status: 401, statusText: 'Unauthorized' });
        await vi.advanceTimersByTimeAsync(0);

        expect(receivedError).toBeTruthy();
        expect(authService.refreshAccessToken).toHaveBeenCalledTimes(1);
        expect(authService.notifySessionExpired).toHaveBeenCalledTimes(1);
    });

    it('403 no intenta refresh', async () => {
        vi.useFakeTimers();
        let receivedError: unknown;
        client.get(`${environment.apiUrl}/probe`).subscribe({
            error: (error) => (receivedError = error),
        });
        await vi.advanceTimersByTimeAsync(0);

        http
            .expectOne(`${environment.apiUrl}/probe`)
            .flush({}, { status: 403, statusText: 'Forbidden' });
        await vi.advanceTimersByTimeAsync(0);

        expect(receivedError).toBeTruthy();
        expect(authService.refreshAccessToken).not.toHaveBeenCalled();
        expect(authService.notifySessionExpired).not.toHaveBeenCalled();
    });

    it('peticiones concurrentes comparten un solo refresh', async () => {
        vi.useFakeTimers();
        let resolveRefresh!: (value: boolean) => void;
        authService.refreshAccessToken.mockReturnValue(new Promise<boolean>((resolve) => (resolveRefresh = resolve)));
        const results: unknown[] = [];

        client.get(`${environment.apiUrl}/first`).subscribe((value) => results.push(value));
        client.get(`${environment.apiUrl}/second`).subscribe((value) => results.push(value));
        await vi.advanceTimersByTimeAsync(0);

        http
            .expectOne(`${environment.apiUrl}/first`)
            .flush({}, { status: 401, statusText: 'Unauthorized' });
        http
            .expectOne(`${environment.apiUrl}/second`)
            .flush({}, { status: 401, statusText: 'Unauthorized' });
        await vi.advanceTimersByTimeAsync(0);

        expect(authService.refreshAccessToken).toHaveBeenCalledTimes(1);
        tokenValue = 'new-token';
        resolveRefresh(true);
        await vi.advanceTimersByTimeAsync(0);

        const firstRetry = http.expectOne(`${environment.apiUrl}/first`);
        const secondRetry = http.expectOne(`${environment.apiUrl}/second`);
        expect(firstRetry.request.headers.get('Authorization')).toBe('Bearer new-token');
        expect(secondRetry.request.headers.get('Authorization')).toBe('Bearer new-token');
        expect(firstRetry.request.withCredentials).toBe(false);
        expect(secondRetry.request.withCredentials).toBe(false);
        firstRetry.flush({ id: 1 });
        secondRetry.flush({ id: 2 });
        await vi.advanceTimersByTimeAsync(0);

        expect(results).toHaveLength(2);
        expect(authService.notifySessionExpired).not.toHaveBeenCalled();
    });
});
