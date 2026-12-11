import type { Mock } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { MessageAdminHandle, MessageAdminOptions } from 'minifront-mensajes';
import { AuthService } from '../../../core/services/auth.service';
import { User } from '../../../core/models/user.model';
import { ComponentesExternosService } from '../../../core/services/componentes-externos.service';
import { mensajeUi } from '../../../core/messages/mensajes-ui';
import { MESSAGE_ADMIN_MOUNT, MessageAdministrationComponent } from './message-administration.component';

describe('MessageAdministrationComponent', () => {
    let fixture: ComponentFixture<MessageAdministrationComponent>;
    let component: MessageAdministrationComponent;
    let authService: {
        isBaselineMode: Mock;
        currentUser: ReturnType<typeof signal<User | null>>;
        startBaselineLogin: Mock;
    };
    let mountSpy: Mock;
    let unmountSpy: Mock;
    let originalRuntimeEnv!: unknown;

    const adminUser: User = {
        id: 'admin-1',
        name: 'Administrador',
        email: 'admin@uco.edu.co',
        role: 'ADMINISTRADOR',
        institutionName: 'Universidad Católica de Oriente',
        status: 'active',
    };

    function lastOptions(): MessageAdminOptions {
        return vi.mocked(mountSpy).mock.lastCall![1] as MessageAdminOptions;
    }

    async function createComponent(): Promise<void> {
        fixture = TestBed.createComponent(MessageAdministrationComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
    }

    beforeEach(async () => {
        originalRuntimeEnv = (window as unknown as {
            env?: unknown;
        }).env;
        (window as unknown as {
            env: Record<string, string>;
        }).env = {
            SECURITY_PROVIDER: 'baseline',
            MESSAGEUCOLAB_API_BASE_URL: '/mensajes-api/',
            MESSAGEUCOLAB_APPLICATION_NAME: 'Asistencias Test',
            MESSAGEUCOLAB_ENVIRONMENT_NAME: 'Testing',
        };

        authService = {
            isBaselineMode: vi.fn().mockName('isBaselineMode').mockReturnValue(true),
            currentUser: signal<User | null>(adminUser),
            startBaselineLogin: vi.fn().mockName('startBaselineLogin'),
        };
        unmountSpy = vi.fn().mockName('unmount');
        mountSpy = vi.fn().mockName('mount').mockReturnValue({ unmount: unmountSpy } as unknown as MessageAdminHandle);

        await TestBed.configureTestingModule({
            imports: [MessageAdministrationComponent],
            providers: [
                { provide: AuthService, useValue: authService },
                { provide: MESSAGE_ADMIN_MOUNT, useValue: mountSpy },
            ],
        }).compileComponents();
    });

    afterEach(() => {
        (window as unknown as {
            env?: unknown;
        }).env = originalRuntimeEnv;
    });

    it('monta la administración de MessageUcoLab con la configuración de runtime', async () => {
        await createComponent();

        expect(mountSpy).toHaveBeenCalledTimes(1);
        expect(lastOptions().apiBaseUrl).toBe('/mensajes-api');
        expect(lastOptions().applicationName).toBe('Asistencias Test');
        expect(lastOptions().environmentName).toBe('Testing');
        expect(lastOptions().lockContext).toBe(true);
        expect(lastOptions().allowApplicationCreation).toBe(false);
        expect(lastOptions().loginUrl).toBe(`${window.location.origin}/login`);
        expect(component.state()).toBe('ready');
    });

    it('usa los valores por defecto cuando env.js no define MessageUcoLab', async () => {
        (window as unknown as {
            env: Record<string, string>;
        }).env = { SECURITY_PROVIDER: 'baseline' };

        await createComponent();

        expect(lastOptions().apiBaseUrl).toBe('/messageucolab');
        expect(lastOptions().applicationName).toBe('Asistencias UCO');
        expect(lastOptions().environmentName).toBe('Develop');
    });

    it('no monta nada en modo legacy y lo informa', async () => {
        authService.isBaselineMode.mockReturnValue(false);

        await createComponent();

        expect(mountSpy).not.toHaveBeenCalled();
        expect(component.state()).toBe('forbidden');
        expect(fixture.nativeElement.textContent).toContain('SECURITY_PROVIDER=baseline');
    });

    it('no monta nada si el usuario no es administrador', async () => {
        authService.currentUser.set({ ...adminUser, role: 'DOCENTE' });

        await createComponent();

        expect(mountSpy).not.toHaveBeenCalled();
        expect(component.state()).toBe('forbidden');
        expect(fixture.nativeElement.textContent).toContain('reservada a ADMINISTRADOR');
    });

    it('no monta nada si no hay usuario autenticado', async () => {
        authService.currentUser.set(null);

        await createComponent();

        expect(mountSpy).not.toHaveBeenCalled();
        expect(component.state()).toBe('forbidden');
    });

    it('VAL SEG-14: rechaza el alias retirado ADMIN (no equivale a ADMINISTRADOR)', async () => {
        authService.currentUser.set({ ...adminUser, role: 'ADMIN' as User['role'] });

        await createComponent();

        expect(mountSpy).not.toHaveBeenCalled();
        expect(component.state()).toBe('forbidden');
    });

    it('muestra el error y permite reintentar cuando el montaje falla', async () => {
        mountSpy.mockImplementation(() => {
            throw new Error('boom');
        });

        await createComponent();

        expect(component.state()).toBe('error');
        expect(fixture.nativeElement.textContent).toContain('No se pudo cargar la administración de mensajes');

        mountSpy.mockReturnValue({ unmount: unmountSpy });
        component.load();
        fixture.detectChanges();

        expect(component.state()).toBe('ready');
    });

    it('ofrece iniciar sesión cuando el componente responde 401 y vuelve a esta ruta', async () => {
        await createComponent();

        lastOptions().onUnauthorized?.(new Error('401'));
        fixture.detectChanges();

        expect(component.state()).toBe('unauthorized');
        const signIn = (fixture.nativeElement as HTMLElement).querySelector<HTMLButtonElement>('button');
        expect(signIn?.textContent).toContain('Iniciar sesión institucional');

        signIn?.click();

        expect(authService.startBaselineLogin).toHaveBeenCalledWith('/app/admin/mensajes');
    });

    it('desmonta el micro frontend al recargar y al destruir el componente', async () => {
        await createComponent();

        component.load();
        expect(unmountSpy).toHaveBeenCalledTimes(1);

        fixture.destroy();

        expect(unmountSpy).toHaveBeenCalledTimes(2);
    });

    describe('F3-ADM-07: estado explicativo sin exponer rutas internas y aviso al menu', () => {
        it('si el montaje falla, el texto no menciona el proxy interno y el estado queda registrado para la pantalla', async () => {
            mountSpy.mockImplementation(() => {
                throw new Error('boom');
            });

            await createComponent();

            const texto = (fixture.nativeElement as HTMLElement).textContent ?? '';
            expect(texto).not.toContain('/messageucolab');
            expect(texto).not.toContain('localhost');
            expect(TestBed.inject(ComponentesExternosService).disponible('mensajes')).toBe(false);
        });

        it('DEC-065 (5): el estado error se presenta con empty-state, causa, detalle y reintento que recupera', async () => {
            mountSpy.mockImplementation(() => {
                throw new Error('boom');
            });
            await createComponent();
            const el = fixture.nativeElement as HTMLElement;
            expect(el.querySelector('app-empty-state')).not.toBeNull();
            expect(el.querySelector('[data-testid="empty-causa"]')?.textContent).toContain('El componente de mensajes no respondió');
            expect(el.textContent).toContain('No se pudo cargar la administración de mensajes');

            mountSpy.mockReturnValue({ unmount: unmountSpy });
            el.querySelector<HTMLButtonElement>('[data-testid="empty-accion"]')?.click();
            fixture.detectChanges();
            expect(component.state()).toBe('ready');
            expect(el.querySelector('app-empty-state')).toBeNull();
            expect(TestBed.inject(ComponentesExternosService).disponible('mensajes')).toBe(true);
        });

        describe('H-68: componente de mensajes caído tras el montaje (el proxy responde 502/503/504 o no hay red)', () => {
            function emitirError(status: number | undefined, code = ''): void {
                lastOptions().onEvent?.('error', { message: 'Bad Gateway', status, code, where: 'start' });
                fixture.detectChanges();
            }

            for (const status of [502, 503, 504, 0]) {
                it(`HTTP ${status}: reemplaza al widget por el estado de error institucional en español`, async () => {
                    await createComponent();
                    expect(component.state()).toBe('ready');

                    emitirError(status, status === 0 ? 'NETWORK' : '');

                    const el = fixture.nativeElement as HTMLElement;
                    expect(component.state()).toBe('error');
                    expect(unmountSpy).toHaveBeenCalledTimes(1);
                    expect(el.textContent).toContain(mensajeUi('UI_MESSAGE_ADMINISTRATION_001'));
                    expect(el.textContent).not.toContain('Bad Gateway');
                    expect(TestBed.inject(ComponentesExternosService).disponible('mensajes')).toBe(false);
                });
            }

            it('un error con otro código (p. ej. 409 de una edición) no reemplaza al widget', async () => {
                await createComponent();

                emitirError(409);

                expect(component.state()).toBe('ready');
                expect(unmountSpy).not.toHaveBeenCalled();
            });

            it('eventos que no son de error (contexto, importación) se ignoran', async () => {
                await createComponent();

                lastOptions().onEvent?.('context', { applicationId: 'a' });
                lastOptions().onEvent?.('error', undefined);

                expect(component.state()).toBe('ready');
            });
        });

        it('al montar correctamente el componente queda disponible para el menu', async () => {
            const externos = TestBed.inject(ComponentesExternosService);
            externos.marcarNoDisponible('mensajes');

            await createComponent();

            expect(component.state()).toBe('ready');
            expect(externos.disponible('mensajes')).toBe(true);
        });
    });
});
