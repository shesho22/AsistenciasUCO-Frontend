import type { Mock } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, provideRouter } from '@angular/router';
import { HttpErrorResponse } from '@angular/common/http';
import { Observable, Subject, map, of, throwError } from 'rxjs';
import { VerifyEmailComponent } from './verify-email.component';
import { EmailVerificationResultDto, EmailVerificationService } from '../../../core/services/email-verification.service';
import { mensajeUi } from '../../../core/messages/mensajes-ui';

describe('VerifyEmailComponent (IDENT-001)', () => {
    let fixture: ComponentFixture<VerifyEmailComponent>;
    let verifyEmail: Mock;
    let navigate: Mock;

    let enlaceVigente: Mock;

    function crear(fragment: string | null, respuesta: Observable<string | EmailVerificationResultDto>, data: Record<string, unknown> = {}, estadoEnlace: Observable<boolean> = of(true)): void {
        verifyEmail = vi.fn().mockName('verifyEmail').mockReturnValue(respuesta.pipe(map((r) => (typeof r === 'string' ? { mensaje: r } : r))));
        enlaceVigente = vi.fn().mockName('enlaceVigente').mockReturnValue(estadoEnlace);
        TestBed.configureTestingModule({
            imports: [VerifyEmailComponent],
            providers: [
                provideRouter([]),
                { provide: EmailVerificationService, useValue: { verifyEmail, enlaceVigente } },
                { provide: ActivatedRoute, useValue: { snapshot: { fragment, data } } },
            ],
        });
        navigate = vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(VerifyEmailComponent);
        fixture.detectChanges();
    }

    const texto = () => (fixture.nativeElement as HTMLElement).textContent ?? '';

    it('lee el token del fragmento, lo borra de la URL y lo envia al backend', () => {
        crear(`token=${'A'.repeat(43)}`, of('Su correo fue verificado. Ya puede iniciar sesión.'));

        expect(verifyEmail).toHaveBeenCalledTimes(1);

        expect(verifyEmail).toHaveBeenCalledWith('A'.repeat(43), undefined);
        expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ fragment: undefined, replaceUrl: true }));
    });

    it('muestra el mensaje de exito del backend y el acceso al inicio de sesion', () => {
        crear(`token=${'A'.repeat(43)}`, of('Su correo fue verificado. Ya puede iniciar sesión.'));

        expect(fixture.componentInstance.state()).toBe('EXITO');
        expect(texto()).toContain('Su correo fue verificado. Ya puede iniciar sesión.');
        expect(fixture.nativeElement.querySelector('[data-testid="verify-success"] a')?.getAttribute('href')).toBe('/login');
    });

    it('muestra el mensaje del backend ante un token invalido, vencido o usado', () => {
        const error = new HttpErrorResponse({
            status: 400,
            error: {
                timestamp: '2026-10-31T12:00:00-05:00',
                status: 400,
                error: 'Bad Request',
                code: 'VCE_002',
                message: 'El enlace de verificación no es válido o ya venció.',
                path: '/api/v1/public/verificar-correo',
                correlationId: null,
            },
        });
        crear(`token=${'B'.repeat(43)}`, throwError(() => error));

        expect(fixture.componentInstance.state()).toBe('ERROR');
        expect(texto()).toContain('El enlace de verificación no es válido o ya venció.');
    });

    it('sin fragmento consulta igual al backend con un token vacio (respuesta uniforme)', () => {
        crear(null, throwError(() => new HttpErrorResponse({ status: 400 })));

        expect(verifyEmail).toHaveBeenCalledTimes(1);

        expect(verifyEmail).toHaveBeenCalledWith('', undefined);
        expect(fixture.componentInstance.state()).toBe('ERROR');
    });

    it('un fragmento sin token envia un token vacio', () => {
        crear('otro=valor', throwError(() => new HttpErrorResponse({ status: 400 })));

        expect(verifyEmail).toHaveBeenCalledTimes(1);

        expect(verifyEmail).toHaveBeenCalledWith('', undefined);
    });

    it('mientras espera la respuesta muestra el estado de carga', () => {
        crear(`token=${'C'.repeat(43)}`, new Subject<string>());

        expect(fixture.componentInstance.state()).toBe('VERIFICANDO');
        expect(fixture.nativeElement.querySelector('[data-testid="verify-loading"]')).not.toBeNull();
    });

    it('no guarda el token en ningun almacenamiento del navegador', () => {
        const setItem = vi.spyOn(Storage.prototype, 'setItem');
        crear(`token=${'D'.repeat(43)}`, of('ok'));

        expect(setItem).not.toHaveBeenCalled();
    });

    describe('IDENT-002 activación de cuenta', () => {
        const errorApi = (code: string, message: string) => new HttpErrorResponse({
            status: 400,
            error: { timestamp: '2026-11-15T12:00:00-05:00', status: 400, error: 'Bad Request', code, message,
                path: '/api/v1/public/verificar-correo', correlationId: null },
        });
        const host = () => fixture.nativeElement as HTMLElement;

        it('en /activar-cuenta pide la contraseña antes de llamar al backend y borra el token de la URL', () => {
            crear(`token=${'E'.repeat(43)}`, of('Su cuenta quedó activa.'), { modo: 'ACTIVACION' });

            expect(verifyEmail).not.toHaveBeenCalled();
            expect(navigate).toHaveBeenCalledWith([], expect.objectContaining({ fragment: undefined, replaceUrl: true }));
            expect(fixture.componentInstance.state()).toBe('DEFINIR_CONTRASENA');
            expect(host().querySelector('[data-testid="verify-password-form"]')).not.toBeNull();
            expect(host().textContent).toContain('Activación de cuenta');
        });

        it('H-27: un enlace de activación ya usado o vencido no muestra el formulario: avisa y no envía nada', () => {
            crear(`token=${'E'.repeat(43)}`, of('no se usa'), { modo: 'ACTIVACION' }, of(false));

            expect(enlaceVigente).toHaveBeenCalledTimes(1);

            expect(enlaceVigente).toHaveBeenCalledWith('E'.repeat(43));
            expect(verifyEmail).not.toHaveBeenCalled();
            expect(fixture.componentInstance.state()).toBe('ERROR');
            expect(host().querySelector('[data-testid="verify-password-form"]')).toBeNull();
            expect(host().querySelector('[data-testid="verify-error"]')?.textContent).toContain(mensajeUi('UI_VERIFY_EMAIL_001'));
        });

        it('H-27: mientras consulta el estado del enlace muestra la carga y no el formulario', () => {
            crear(`token=${'E'.repeat(43)}`, of('no se usa'), { modo: 'ACTIVACION' }, new Subject<boolean>());

            expect(fixture.componentInstance.state()).toBe('VERIFICANDO');
            expect(host().querySelector('[data-testid="verify-password-form"]')).toBeNull();
        });

        it('H-27: si la consulta del estado falla, abre el formulario y deja que la activación real decida', () => {
            crear(`token=${'E'.repeat(43)}`, of('no se usa'), { modo: 'ACTIVACION' }, throwError(() => new HttpErrorResponse({ status: 500 })));

            expect(fixture.componentInstance.state()).toBe('DEFINIR_CONTRASENA');
            expect(host().querySelector('[data-testid="verify-password-form"]')).not.toBeNull();
        });

        it('H-27: el enlace de verificación de correo (no de activación) no consulta el estado: verifica directamente', () => {
            crear(`token=${'G'.repeat(43)}`, of('Su correo fue verificado.'));

            expect(enlaceVigente).not.toHaveBeenCalled();
            expect(verifyEmail).toHaveBeenCalledTimes(1);
            expect(verifyEmail).toHaveBeenCalledWith('G'.repeat(43), undefined);
        });

        it('valida política y confirmación en el cliente sin enviar', () => {
            crear(`token=${'E'.repeat(43)}`, of('ok'), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;

            componente.password.set('corta');
            componente.activar();
            expect(componente.formError()).toContain('Contraseña');

            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('OtraClave2026!');
            componente.activar();
            expect(componente.formError()).toBe('Las contraseñas no coinciden.');
            expect(verifyEmail).not.toHaveBeenCalled();
        });

        it('con la contraseña válida activa la cuenta y muestra el mensaje del backend', () => {
            crear(`token=${'E'.repeat(43)}`, of('Su cuenta quedó activa. Ya puede iniciar sesión.'), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;
            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('MiClaveSegura2026!');

            componente.activar();
            fixture.detectChanges();

            expect(verifyEmail).toHaveBeenCalledTimes(1);

            expect(verifyEmail).toHaveBeenCalledWith('E'.repeat(43), 'MiClaveSegura2026!');
            expect(componente.state()).toBe('EXITO');
            expect(componente.password()).toBe('');
            expect(host().textContent).toContain('Su cuenta quedó activa. Ya puede iniciar sesión.');
        });

        it('H-55: con correoAcceso en la respuesta muestra "Inicia sesión con tu correo" y el correo como texto', () => {
            crear(`token=${'E'.repeat(43)}`, of({ mensaje: 'Su cuenta quedó activa.', correoAcceso: '<b>ana@uco.edu.co</b>' }), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;
            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('MiClaveSegura2026!');

            componente.activar();
            fixture.detectChanges();

            const aviso = host().querySelector('[data-testid="verify-correo-acceso"]') as HTMLElement;
            expect(aviso.textContent).toContain('Inicia sesión con tu correo <b>ana@uco.edu.co</b>');
            expect(aviso.querySelector('b')).toBeNull();
        });

        it('H-55: sin correoAcceso la página queda como antes, sin el aviso', () => {
            crear(`token=${'E'.repeat(43)}`, of({ mensaje: 'Su cuenta quedó activa.' }), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;
            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('MiClaveSegura2026!');

            componente.activar();
            fixture.detectChanges();

            expect(componente.state()).toBe('EXITO');
            expect(host().querySelector('[data-testid="verify-correo-acceso"]')).toBeNull();
            expect(host().textContent).not.toContain('Inicia sesión con tu correo');
        });

        it('un error de política del backend deja el formulario abierto con su mensaje', () => {
            crear(`token=${'E'.repeat(43)}`, throwError(() => errorApi('ERR_PASSWORD_POLITICA_INVALIDA', 'La contraseña no cumple la política.')), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;
            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('MiClaveSegura2026!');

            componente.activar();

            expect(componente.state()).toBe('DEFINIR_CONTRASENA');
            expect(componente.formError()).toBe('La contraseña no cumple la política.');
        });

        it('un enlace vencido muestra el error del backend y limpia la contraseña', () => {
            crear(`token=${'E'.repeat(43)}`, throwError(() => errorApi('VCE_002', 'El enlace no es válido o ya venció.')), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;
            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('MiClaveSegura2026!');

            componente.activar();
            fixture.detectChanges();

            expect(componente.state()).toBe('ERROR');
            expect(componente.password()).toBe('');
            expect(host().textContent).toContain('El enlace no es válido o ya venció.');
        });

        it('un enlace de verificación de una cuenta sin contraseña (VCE_009) abre el formulario sin mostrar error', () => {
            crear(`token=${'F'.repeat(43)}`, throwError(() => errorApi('VCE_009', 'Defina su contraseña.')));

            expect(verifyEmail).toHaveBeenCalledTimes(1);

            expect(verifyEmail).toHaveBeenCalledWith('F'.repeat(43), undefined);
            expect(fixture.componentInstance.state()).toBe('DEFINIR_CONTRASENA');
            expect(fixture.componentInstance.activacion()).toBe(true);
            expect(fixture.componentInstance.formError()).toBe('');
        });

        it('/activar-cuenta sin token consulta al backend para obtener la respuesta uniforme', () => {
            crear(null, throwError(() => errorApi('VCE_002', 'El enlace no es válido.')), { modo: 'ACTIVACION' });

            expect(verifyEmail).toHaveBeenCalledTimes(1);

            expect(verifyEmail).toHaveBeenCalledWith('', undefined);
            expect(fixture.componentInstance.state()).toBe('ERROR');
        });

        it('no reenvía mientras hay un envío en curso', () => {
            crear(`token=${'E'.repeat(43)}`, new Subject<string>(), { modo: 'ACTIVACION' });
            const componente = fixture.componentInstance;
            componente.password.set('MiClaveSegura2026!');
            componente.confirmPassword.set('MiClaveSegura2026!');

            componente.activar();
            componente.activar();

            expect(verifyEmail).toHaveBeenCalledTimes(1);
        });
    });
});
