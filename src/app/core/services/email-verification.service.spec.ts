import { TestBed } from '@angular/core/testing';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { HttpTestingController, provideHttpClientTesting } from '@angular/common/http/testing';
import { EmailVerificationService } from './email-verification.service';
import { environment } from '../../../environments/environment';

describe('EmailVerificationService (IDENT-001)', () => {
    let service: EmailVerificationService;
    let http: HttpTestingController;

    beforeEach(() => {
        localStorage.setItem('USE_MOCKS', 'false');
        TestBed.configureTestingModule({
            providers: [EmailVerificationService, provideHttpClient(withXhr()), provideHttpClientTesting()],
        });
        service = TestBed.inject(EmailVerificationService);
        http = TestBed.inject(HttpTestingController);
    });

    afterEach(() => {
        http.verify();
        localStorage.removeItem('USE_MOCKS');
    });

    it('verifica el correo enviando el token solo en el cuerpo y devuelve el mensaje del backend', () => {
        let mensaje = '';

        service.verifyEmail('T'.repeat(43)).subscribe((r) => (mensaje = r.mensaje));

        const req = http.expectOne(`${environment.apiUrl}/public/verificar-correo`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ token: 'T'.repeat(43) });
        expect(req.request.urlWithParams).not.toContain('T'.repeat(10));
        req.flush({ exitoso: true, datos: { mensaje: 'Su correo fue verificado.' } });
        expect(mensaje).toBe('Su correo fue verificado.');
    });

    it('H-55: devuelve el correo de acceso cuando el backend lo envía y lo deja indefinido cuando no', () => {
        let con: {
            mensaje: string;
            correoAcceso?: string;
        } | undefined;
        let sin: {
            mensaje: string;
            correoAcceso?: string;
        } | undefined;

        service.verifyEmail('T'.repeat(43), 'MiClaveSegura2026!').subscribe((r) => (con = r));
        http.expectOne(`${environment.apiUrl}/public/verificar-correo`).flush({
            exitoso: true, datos: { mensaje: 'Su cuenta quedó activa.', correoAcceso: 'ana@uco.edu.co' },
        });
        service.verifyEmail('U'.repeat(43)).subscribe((r) => (sin = r));
        http.expectOne(`${environment.apiUrl}/public/verificar-correo`).flush({ exitoso: true, datos: { mensaje: 'Verificado.' } });

        expect(con).toEqual({ mensaje: 'Su cuenta quedó activa.', correoAcceso: 'ana@uco.edu.co' });
        expect(sin?.correoAcceso).toBeUndefined();
    });

    it('IDENT-002: al activar una cuenta envía token y contraseña en el cuerpo', () => {
        service.verifyEmail('T'.repeat(43), 'MiClaveSegura2026!').subscribe();

        const req = http.expectOne(`${environment.apiUrl}/public/verificar-correo`);
        expect(req.request.body).toEqual({ token: 'T'.repeat(43), password: 'MiClaveSegura2026!' });
        expect(req.request.urlWithParams).not.toContain('MiClave');
        req.flush({ exitoso: true, datos: { mensaje: 'Su cuenta quedó activa.' } });
    });

    it('H-27: consulta si el enlace sigue vigente con el token solo en el cuerpo y devuelve el booleano del backend', () => {
        let vigente: boolean | undefined;

        service.enlaceVigente('T'.repeat(43)).subscribe((v) => (vigente = v));

        const req = http.expectOne(`${environment.apiUrl}/public/verificar-correo/estado`);
        expect(req.request.method).toBe('POST');
        expect(req.request.body).toEqual({ token: 'T'.repeat(43) });
        expect(req.request.urlWithParams).not.toContain('T'.repeat(10));
        req.flush({ exitoso: true, datos: { vigente: false } });
        expect(vigente).toBe(false);
    });

    it('propaga el error del backend cuando el token no es valido', () => {
        let error: unknown;

        service.verifyEmail('x').subscribe({ error: (e) => (error = e) });
        http.expectOne(`${environment.apiUrl}/public/verificar-correo`).flush({ status: 400, code: 'VCE_002', message: 'El enlace de verificación no es válido o ya venció.' }, { status: 400, statusText: 'Bad Request' });

        expect(error).toBeTruthy();
    });

    it('reenvia el enlace con la ruta del grupo y del estudiante', () => {
        let exitoso = false;

        service.resendVerification('g-1', 'e-2').subscribe((r) => (exitoso = r.exitoso));

        const req = http.expectOne(`${environment.apiUrl}/grupos/g-1/estudiantes/e-2/reenviar-verificacion`);
        expect(req.request.method).toBe('POST');
        req.flush({ exitoso: true, datos: null });
        expect(exitoso).toBe(true);
    });

    it('con mocks no llama al backend', async () => {
        vi.useFakeTimers();
        const prevEnv = (window as never)['env'];
        window.env = { USE_MOCKS: 'true' };
        let mensaje = '';
        let reenvio = false;

        service.verifyEmail('t').subscribe((r) => (mensaje = r.mensaje));
        service.resendVerification('g', 'e').subscribe((r) => (reenvio = r.exitoso));
        let correoActivacion: string | undefined;
        service.verifyEmail('t', 'MiClaveSegura2026!').subscribe((r) => (correoActivacion = r.correoAcceso));
        await vi.advanceTimersByTimeAsync(400);
        expect(correoActivacion).toContain('@');

        http.expectNone(`${environment.apiUrl}/public/verificar-correo`);
        expect(mensaje).toContain('verificado');
        expect(reenvio).toBe(true);
        window.env = prevEnv;
    });
});
