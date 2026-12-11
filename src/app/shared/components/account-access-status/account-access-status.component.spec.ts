import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { of, throwError } from 'rxjs';
import { AccountAccessStatusComponent } from './account-access-status.component';
import { AccountAccessService } from '../../../core/services/account-access.service';
import { AccountAccess, AccountAccessState } from '../../../core/models/account-access.model';

function acceso(estado: AccountAccessState, detalle = ''): AccountAccess {
    return { usuario: 'u-1', estado, detalle, roles: [] };
}

describe('AccountAccessStatusComponent', () => {
    let service: MockedObject<AccountAccessService>;

    function crear(correo: string | null) {
        const fixture = TestBed.createComponent(AccountAccessStatusComponent);
        fixture.componentRef.setInput('correo', correo);
        fixture.detectChanges();
        fixture.detectChanges(); // el efecto de la entrada corre tras la primera pasada
        return fixture;
    }

    beforeEach(() => {
        service = {
            consult: vi.fn().mockName("AccountAccessService.consult"),
            reconcile: vi.fn().mockName("AccountAccessService.reconcile"),
            resendActivation: vi.fn().mockName("AccountAccessService.resendActivation")
        } as unknown as MockedObject<AccountAccessService>;
        TestBed.configureTestingModule({ providers: [{ provide: AccountAccessService, useValue: service }] });
    });

    it('no muestra nada ni consulta mientras no haya una cuenta registrada', () => {
        const fixture = crear(null);

        expect(fixture.nativeElement.querySelector('[data-testid="account-access-status"]')).toBeNull();
        expect(service.consult).not.toHaveBeenCalled();
    });

    it('una cuenta alineada se muestra ACTIVA y no ofrece reconciliar', () => {
        service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('ACTIVA') }));

        const fixture = crear('persona@uco.edu.co');
        const text = fixture.nativeElement.textContent as string;

        expect(text).toContain('persona@uco.edu.co');
        expect(text).toContain('ACTIVA');
        expect(fixture.nativeElement.querySelector('button')).toBeNull();
    });

    it('una cuenta pendiente se muestra PENDIENTE DE SINCRONIZACIÓN con su detalle y permite reconciliar', () => {
        service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('PENDIENTE_SINCRONIZACION', 'DOCENTE: perfil por asignar') }));
        service.reconcile.mockReturnValue(of({ exitoso: true, datos: acceso('ACTIVA') }));

        const fixture = crear('persona@uco.edu.co');
        expect(fixture.nativeElement.textContent).toContain('PENDIENTE DE SINCRONIZACIÓN');
        expect(fixture.nativeElement.textContent).toContain('DOCENTE: perfil por asignar');

        (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(service.reconcile).toHaveBeenCalledTimes(1);

        expect(service.reconcile).toHaveBeenCalledWith('persona@uco.edu.co');
        expect(fixture.nativeElement.textContent).toContain('ACTIVA');
        expect(fixture.nativeElement.querySelector('button')).toBeNull();
    });

    it('un problema controlado se informa y también permite reintentar la reconciliación', () => {
        service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('PROBLEMA', 'DOCENTE: conflicto') }));

        const fixture = crear('persona@uco.edu.co');

        expect(fixture.nativeElement.textContent).toContain('PROBLEMA CONTROLADO');
        expect(fixture.nativeElement.querySelector('button')).not.toBeNull();
    });

    it('una cuenta sin roles activos se muestra INACTIVA', () => {
        service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('INACTIVA') }));

        const fixture = crear('persona@uco.edu.co');

        expect(fixture.nativeElement.textContent).toContain('INACTIVA');
    });

    it('si la verificación falla no declara la cuenta activa y ofrece reintentar', () => {
        service.consult.mockReturnValue(throwError(() => new Error('sin conexión')));

        const fixture = crear('persona@uco.edu.co');
        const text = fixture.nativeElement.textContent as string;

        expect(text).toContain('No se pudo verificar');
        expect(text).not.toContain('ACTIVA');
        expect(text).toContain('Reintentar verificación');
    });

    it('un fallo al reconciliar conserva el estado previo y muestra el error', () => {
        service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('PENDIENTE_SINCRONIZACION') }));
        service.reconcile.mockReturnValue(throwError(() => new Error('PDP caído')));

        const fixture = crear('persona@uco.edu.co');
        (fixture.nativeElement.querySelector('button') as HTMLButtonElement).click();
        fixture.detectChanges();

        expect(fixture.nativeElement.textContent).toContain('PENDIENTE DE SINCRONIZACIÓN');
        expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
    });

    it('al cambiar la cuenta registrada se vuelve a verificar', () => {
        service.consult.mockReturnValueOnce(of({ exitoso: true, datos: acceso('ACTIVA') })).mockReturnValueOnce(of({ exitoso: true, datos: acceso('PENDIENTE_SINCRONIZACION') }));

        const fixture = crear('a@uco.edu.co');
        fixture.componentRef.setInput('correo', 'b@uco.edu.co');
        fixture.detectChanges();

        expect(vi.mocked(service.consult).mock.calls).toEqual([['a@uco.edu.co'], ['b@uco.edu.co']]);
        expect(fixture.nativeElement.textContent).toContain('PENDIENTE DE SINCRONIZACIÓN');
    });

    it('F-ADM-S07: el detalle tecnico va plegado y el boton y la ayuda no usan jerga interna', () => {
        service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('PENDIENTE_SINCRONIZACION', 'la credencial de servicio del PDP no esta configurada') }));
        const fixture = crear('persona@uco.edu.co');
        const el = fixture.nativeElement as HTMLElement;
        const detalle = el.querySelector('details') as HTMLDetailsElement;
        expect(detalle).toBeTruthy();
        expect(detalle.open).toBe(false);
        expect(detalle.textContent).toContain('credencial de servicio del PDP');
        expect(el.textContent).not.toContain('Reconciliar');
        expect(el.textContent).not.toContain('idempotente');
        expect(el.querySelector('button')?.textContent).toContain('Reintentar activación');
    });

    describe('IDENT-002 reenvío del enlace de activación', () => {
        const botonReenvio = (el: HTMLElement) => Array.from(el.querySelectorAll('button')).find((b) => b.textContent?.includes('Reenviar enlace de activación'));

        it('una cuenta activa no ofrece reenviar el enlace', () => {
            service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('ACTIVA') }));

            expect(botonReenvio(crear('persona@uco.edu.co').nativeElement)).toBeUndefined();
        });

        it('una cuenta inactiva reenvía el enlace con su correo y muestra el mensaje del backend', () => {
            service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('INACTIVA') }));
            service.resendActivation.mockReturnValue(of({ exitoso: true, datos: { mensaje: 'Se envió de nuevo el enlace de activación.' } }));
            const fixture = crear('persona@uco.edu.co');

            botonReenvio(fixture.nativeElement)!.click();
            fixture.detectChanges();

            expect(service.resendActivation).toHaveBeenCalledTimes(1);

            expect(service.resendActivation).toHaveBeenCalledWith('persona@uco.edu.co');
            expect(fixture.nativeElement.querySelector('[data-testid="account-activation-resent"]')?.textContent)
                .toContain('Se envió de nuevo el enlace de activación.');
        });

        it('sin datos usa el mensaje de usuario y un error del backend se muestra como alerta', () => {
            service.consult.mockReturnValue(of({ exitoso: true, datos: acceso('PENDIENTE_SINCRONIZACION') }));
            service.resendActivation.mockReturnValueOnce(of({ exitoso: true, datos: null as never, mensajeUsuario: 'Enlace reenviado.' })).mockReturnValueOnce(throwError(() => new Error('espera minima')));
            const fixture = crear('persona@uco.edu.co');
            const componente = fixture.componentInstance;

            componente.resendActivation();
            expect(componente.resendMessage()).toBe('Enlace reenviado.');

            componente.resendActivation();
            fixture.detectChanges();
            expect(componente.resendMessage()).toBeNull();
            expect(fixture.nativeElement.querySelector('[role="alert"]')).not.toBeNull();
        });

        it('sin correo no reenvía nada', () => {
            const fixture = crear(null);

            fixture.componentInstance.resendActivation();

            expect(service.resendActivation).not.toHaveBeenCalled();
        });
    });
});
