import type { MockedObject } from "vitest";
import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { SolicitudesSesionMenuService } from '../../core/services/solicitudes-sesion-menu.service';
import { UserRole } from '../../core/models/user.model';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { BehaviorSubject, NEVER, Subject, of } from 'rxjs';
import { RevisionCancelacionService } from '../../core/services/revision-cancelacion.service';
import { RealtimeEvent } from '../../core/realtime/model/realtime-event.model';
import { RealtimeConnectionState } from '../../core/realtime/model/realtime-connection-state.model';

describe('DashboardLayoutComponent', () => {
    let fixture: ComponentFixture<DashboardLayoutComponent>;
    let component: DashboardLayoutComponent;
    let authServiceSpy: MockedObject<AuthService>;
    let toastServiceSpy: MockedObject<ToastService>;

    beforeEach(async () => {
        const mockUserSignal = signal({
            id: 'usr-1',
            name: 'Dr. Roberto Gómez',
            email: 'rgomez@uco.edu.co',
            role: 'DOCENTE' as UserRole,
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

        await TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: authServiceSpy },
                { provide: ToastService, useValue: toastServiceSpy },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(DashboardLayoutComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('debe crearse correctamente', () => {
        expect(component).toBeTruthy();
    });

    it('el pie del menu muestra el nombre completo de la persona y su rol debajo, no el usuario tecnico', () => {
        const tarjeta = (fixture.nativeElement as HTMLElement).querySelector('a[href="/app/perfil"]') as HTMLElement;
        const nombre = tarjeta.querySelector('p') as HTMLElement;
        expect(nombre.textContent?.trim()).toBe('Dr. Roberto Gómez');
        expect(tarjeta.textContent).toContain('DOCENTE');
        expect(tarjeta.textContent).not.toMatch(/uco-/);
    });

    it('toggleMobileMenu alterna el estado del menú móvil', () => {
        expect(component.isMobileMenuOpen()).toBe(false);
        component.toggleMobileMenu();
        expect(component.isMobileMenuOpen()).toBe(true);
        component.toggleMobileMenu();
        expect(component.isMobileMenuOpen()).toBe(false);
    });

    it('logout llama al método de authService', () => {
        component.logout();
        expect(authServiceSpy.logout).toHaveBeenCalled();
    });

    it('getRoleBadgeVariant retorna variantes de color coherentes con el rol', () => {
        expect(component.getRoleBadgeVariant('ADMINISTRADOR')).toBe('danger');
        expect(component.getRoleBadgeVariant('DECANO')).toBe('warning');
        expect(component.getRoleBadgeVariant('COORDINADOR')).toBe('info');
        expect(component.getRoleBadgeVariant('DOCENTE')).toBe('success');
        expect(component.getRoleBadgeVariant('ESTUDIANTE')).toBe('neutral');
    });

    it('filteredNavItems incluye únicamente rutas permitidas para el rol activo', () => {
        const items = component.filteredNavItems();
        expect(items.length).toBeGreaterThan(0);
        // Para un docente, debe incluir grupos y reclamos
        expect(items.some((item) => item.label.includes('Grupos'))).toBe(true);
    });

    it('F-DOC-008: el menu del docente ofrece Tomar Asistencia y Justificaciones ademas de Mis Grupos y Mis Horarios', () => {
        const rutas = component.filteredNavItems().map((i) => i.route);
        expect(rutas).toContain('/app/asistencia');
        expect(rutas).toContain('/app/docente/reclamos');
        expect(rutas).toContain('/app/docente/grupos');
        expect(rutas).toContain('/app/docente/horarios');
    });
});

describe('DashboardLayoutComponent (ESTUDIANTE, CULM-001 A.1)', () => {
    it('F-RED-03 el menú del estudiante ya no ofrece Solicitudes de Ingreso y la oferta de grupos ya no existe (HU008 descartada)', async () => {
        const user = signal({ id: 'usr-2', name: 'Est Uno', email: 'est@uco.edu.co', role: 'ESTUDIANTE' as UserRole });
        const auth = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: user.asReadonly(),
            cerrandoSesion: signal(false).asReadonly(),
            isMockMode: signal(false).asReadonly()
        };
        const toast = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        };
        await TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: auth }, { provide: ToastService, useValue: toast }],
        }).compileComponents();
        const fixture = TestBed.createComponent(DashboardLayoutComponent);
        fixture.detectChanges();

        const items = fixture.componentInstance.filteredNavItems();
        expect(items.some((i) => i.route === '/app/estudiante/solicitudes')).toBe(false);
        expect(items.some((i) => i.label.includes('Solicitudes de Ingreso'))).toBe(false);
        // HU008 descartada: ya no hay oferta de grupos del estudiante.
        expect(items.some((i) => i.label === 'Oferta de Grupos')).toBe(false);
        expect(items.some((i) => i.route === '/app/estudiante/mis-materias')).toBe(true);
    });
});

describe('DashboardLayoutComponent (cierre de sesión sin rol fantasma)', () => {
    async function montar(rol: UserRole | null, cerrando: boolean) {
        const user = signal(rol ? { id: 'usr-3', name: 'Coord Uno', email: 'coord@uco.edu.co', role: rol } : null);
        const cerrandoSesion = signal(cerrando);
        const auth = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: user.asReadonly(),
            cerrandoSesion: cerrandoSesion.asReadonly(),
            isMockMode: signal(false).asReadonly()
        };
        const toast = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        };
        await TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [provideRouter([]), provideHttpClient(), provideHttpClientTesting(), { provide: AuthService, useValue: auth }, { provide: ToastService, useValue: toast }],
        }).compileComponents();
        const fixture = TestBed.createComponent(DashboardLayoutComponent);
        fixture.detectChanges();
        return { fixture, user, cerrandoSesion };
    }

    it('sin usuario no inventa el rol DOCENTE: sin rol, sin menú y sin insignias', async () => {
        const { fixture } = await montar(null, false);
        const html = fixture.nativeElement as HTMLElement;

        expect(fixture.componentInstance.currentRole()).toBeNull();
        expect(fixture.componentInstance.filteredNavItems()).toEqual([]);
        expect(html.textContent).not.toContain('DOCENTE');
        expect(html.textContent).not.toContain('Módulos para');
        expect(html.textContent).not.toContain('Sesión activa como');
    });

    it('al vaciarse el usuario durante el cierre de sesión no se pinta el menú de otro rol', async () => {
        const { fixture, user } = await montar('COORDINADOR', false);
        expect(fixture.componentInstance.filteredNavItems().length).toBeGreaterThan(0);

        user.set(null);
        fixture.detectChanges();

        const html = fixture.nativeElement as HTMLElement;
        expect(fixture.componentInstance.filteredNavItems()).toEqual([]);
        expect(html.textContent).not.toContain('DOCENTE');
        expect(html.querySelectorAll('nav a')).toHaveLength(0);
    });

    it('mientras se cierra la sesión muestra el overlay "Cerrando sesión…"', async () => {
        const { fixture, cerrandoSesion } = await montar('DOCENTE', false);
        const html = fixture.nativeElement as HTMLElement;
        expect(html.querySelector('[data-testid="overlay-cerrando-sesion"]')).toBeNull();

        cerrandoSesion.set(true);
        fixture.detectChanges();

        const overlay = html.querySelector('[data-testid="overlay-cerrando-sesion"]');
        expect(overlay).not.toBeNull();
        expect(overlay?.getAttribute('role')).toBe('status');
        expect(overlay?.textContent).toContain('Cerrando sesión');
    });
});

describe('DashboardLayoutComponent (ATA D6: Solicitudes de sesión)', () => {
    async function montar(rol: UserRole, pendientes: number) {
        const user = signal({ id: 'usr-4', name: 'Persona Uno', email: 'p@uco.edu.co', role: rol });
        const auth = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: user.asReadonly(),
            cerrandoSesion: signal(false).asReadonly(),
            isMockMode: signal(false).asReadonly()
        };
        const toast = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        };
        const menu = { pendientes: signal(pendientes), iniciar: vi.fn().mockName('iniciar'), recargar: vi.fn().mockName('recargar') };
        await TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: auth },
                { provide: ToastService, useValue: toast },
                { provide: SolicitudesSesionMenuService, useValue: menu },
            ],
        }).compileComponents();
        const fixture = TestBed.createComponent(DashboardLayoutComponent);
        fixture.detectChanges();
        return { fixture, menu };
    }

    it('el coordinador ve «Solicitudes de sesión» con su contador y se inicia con su rol', async () => {
        const { fixture, menu } = await montar('COORDINADOR', 4);
        const item = fixture.componentInstance.filteredNavItems().find((i) => i.route === '/app/coordinador/solicitudes-sesion');
        expect(item?.label).toBe('Solicitudes de sesión');
        expect(fixture.componentInstance.contadorDe(item!)).toBe(4);
        expect(menu.iniciar).toHaveBeenCalledWith('COORDINADOR');
    });

    it('el docente ve «Solicitudes de sesión» con su contador y se inicia con su rol', async () => {
        const { fixture, menu } = await montar('DOCENTE', 2);
        const item = fixture.componentInstance.filteredNavItems().find((i) => i.route === '/app/docente/solicitudes-sesion');
        expect(item).toBeDefined();
        expect(fixture.componentInstance.contadorDe(item!)).toBe(2);
        expect(menu.iniciar).toHaveBeenCalledWith('DOCENTE');
    });

    it('el estudiante no ve la entrada de solicitudes', async () => {
        const { fixture } = await montar('ESTUDIANTE', 0);
        const rutas = fixture.componentInstance.filteredNavItems().map((i) => i.route);
        expect(rutas.some((r) => r.includes('solicitudes-sesion'))).toBe(false);
    });
});

describe('DashboardLayoutComponent - canal en vivo del usuario (REDIS-001 TD-084)', () => {
    type Persona = {
        id: string;
        name: string;
        email: string;
        role: UserRole;
    };

    async function montarCanal(persona: Persona) {
        const usuario = signal<Persona | null>(persona);
        const token = signal<string | null>('token-1');
        const auth = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: usuario.asReadonly(),
            token,
            cerrandoSesion: signal(false).asReadonly(),
            isMockMode: signal(false).asReadonly()
        };
        const toast = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        };
        const estadoUsuario$ = new BehaviorSubject<RealtimeConnectionState>('DISCONNECTED');
        const realtime = {
            startForUser: vi.fn().mockName("RealtimeService.startForUser"),
            stopUser: vi.fn().mockName("RealtimeService.stopUser"),
            events: vi.fn().mockName("RealtimeService.events"),
            allEvents: vi.fn().mockName("RealtimeService.allEvents"),
            userEvents: vi.fn().mockName("RealtimeService.userEvents"),
            userConnectionState$: estadoUsuario$.asObservable()
        };
        realtime.events.mockReturnValue(NEVER);
        realtime.allEvents.mockReturnValue(NEVER);
        realtime.userEvents.mockReturnValue(NEVER);
        const solicitudes = {
            iniciar: vi.fn().mockName("SolicitudesSesionMenuService.iniciar"),
            recargar: vi.fn().mockName("SolicitudesSesionMenuService.recargar"),
            pendientes: signal(0)
        };
        await TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: auth },
                { provide: ToastService, useValue: toast },
                { provide: RealtimeService, useValue: realtime },
                { provide: SolicitudesSesionMenuService, useValue: solicitudes },
            ],
        }).compileComponents();
        const fixture = TestBed.createComponent(DashboardLayoutComponent);
        fixture.detectChanges();
        return { fixture, usuario, token, realtime, estadoUsuario$, solicitudes };
    }

    const docenteUno: Persona = { id: 'usr-9', name: 'Docente Uno', email: 'docente@uco.edu.co', role: 'DOCENTE' };

    it('abre el canal del usuario con sesión y lo cierra al salir del layout', async () => {
        const { fixture, realtime } = await montarCanal(docenteUno);

        expect(realtime.startForUser).toHaveBeenCalledTimes(1);
        expect(realtime.stopUser).not.toHaveBeenCalled();

        fixture.destroy();
        expect(realtime.stopUser).toHaveBeenCalledTimes(1);
    });

    it('reabre el canal si cambia la persona aunque conserve el rol', async () => {
        const { fixture, usuario, realtime } = await montarCanal(docenteUno);

        usuario.set({ id: 'usr-10', name: 'Docente Dos', email: 'docente2@uco.edu.co', role: 'DOCENTE' });
        fixture.detectChanges();

        expect(realtime.stopUser).toHaveBeenCalledTimes(1);
        expect(realtime.startForUser).toHaveBeenCalledTimes(2);
    });

    it('no reabre el canal si solo se renueva el usuario con la misma identidad', async () => {
        const { fixture, usuario, realtime } = await montarCanal(docenteUno);

        usuario.set({ ...docenteUno });
        fixture.detectChanges();

        expect(realtime.startForUser).toHaveBeenCalledTimes(1);
        expect(realtime.stopUser).not.toHaveBeenCalled();
    });

    it('recuenta los contadores del menú cuando el canal vuelve a conectar, no en la primera conexión', async () => {
        const { estadoUsuario$, solicitudes } = await montarCanal(docenteUno);

        estadoUsuario$.next('CONNECTING');
        estadoUsuario$.next('CONNECTED');
        expect(solicitudes.recargar).not.toHaveBeenCalled();

        estadoUsuario$.next('RECONNECTING');
        estadoUsuario$.next('CONNECTED');
        expect(solicitudes.recargar).toHaveBeenCalledTimes(1);
    });

    it('reabre el canal terminado cuando la sesión obtiene un token nuevo', async () => {
        const { fixture, token, realtime, estadoUsuario$ } = await montarCanal(docenteUno);
        expect(realtime.startForUser).toHaveBeenCalledTimes(1);

        estadoUsuario$.next('UNAUTHORIZED');
        token.set('token-2');
        fixture.detectChanges();

        expect(realtime.startForUser).toHaveBeenCalledTimes(2);
    });

    it('no reabre el canal por un token nuevo si sigue conectado', async () => {
        const { fixture, token, realtime, estadoUsuario$ } = await montarCanal(docenteUno);

        estadoUsuario$.next('CONNECTED');
        token.set('token-2');
        fixture.detectChanges();

        expect(realtime.startForUser).toHaveBeenCalledTimes(1);
    });
});

// H-01 (E2E 2026-11-30): el contador «Revisiones de Cancelación» del menú no cambiaba sin recargar. El backend publica las
// revisiones a sus destinatarios por el canal del usuario; el layout recuenta con esos eventos y al reconectar el canal.
describe('DashboardLayoutComponent - contador de revisiones de cancelación en vivo (H-01)', () => {
    type Persona = {
        id: string;
        name: string;
        email: string;
        role: UserRole;
    };

    async function montar(persona: Persona) {
        const auth = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: signal<Persona | null>(persona).asReadonly(),
            token: signal<string | null>('token-1'),
            cerrandoSesion: signal(false).asReadonly(),
            isMockMode: signal(false).asReadonly()
        };
        const toast = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        };
        const estadoUsuario$ = new BehaviorSubject<RealtimeConnectionState>('DISCONNECTED');
        const eventos$ = new Subject<RealtimeEvent>();
        const realtime = {
            startForUser: vi.fn().mockName("RealtimeService.startForUser"),
            stopUser: vi.fn().mockName("RealtimeService.stopUser"),
            events: vi.fn().mockName("RealtimeService.events"),
            allEvents: vi.fn().mockName("RealtimeService.allEvents"),
            userEvents: vi.fn().mockName("RealtimeService.userEvents"),
            userConnectionState$: estadoUsuario$.asObservable()
        };
        realtime.events.mockReturnValue(NEVER);
        realtime.allEvents.mockReturnValue(eventos$.asObservable());
        realtime.userEvents.mockReturnValue(NEVER);
        const solicitudes = {
            iniciar: vi.fn().mockName("SolicitudesSesionMenuService.iniciar"),
            recargar: vi.fn().mockName("SolicitudesSesionMenuService.recargar"),
            pendientes: signal(0)
        };
        const revisiones = {
            contarPendientes: vi.fn().mockName("RevisionCancelacionService.contarPendientes")
        };
        revisiones.contarPendientes.mockReturnValueOnce(of(0)).mockReturnValueOnce(of(1)).mockReturnValueOnce(of(2)).mockReturnValueOnce(of(3));
        await TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                { provide: AuthService, useValue: auth },
                { provide: ToastService, useValue: toast },
                { provide: RealtimeService, useValue: realtime },
                { provide: SolicitudesSesionMenuService, useValue: solicitudes },
                { provide: RevisionCancelacionService, useValue: revisiones },
            ],
        }).compileComponents();
        const fixture = TestBed.createComponent(DashboardLayoutComponent);
        fixture.detectChanges();
        return { fixture, eventos$, revisiones, estadoUsuario$ };
    }

    const evento = (type: string): RealtimeEvent => ({
        eventId: 'ev-' + type, type, occurredAt: '2026-12-01T10:00:00Z', correlationId: null, payload: { grupo: 'g1', revision: 'rev-1' },
    });
    const coordinador: Persona = { id: 'usr-c', name: 'Coordinadora', email: 'coord@uco.edu.co', role: 'COORDINADOR' };
    const docente: Persona = { id: 'usr-d', name: 'Docente', email: 'doc@uco.edu.co', role: 'DOCENTE' };

    it('el coordinador recuenta al llegar una propuesta del docente (REVISION_CANCELACION_DECIDIDA)', async () => {
        const { fixture, eventos$, revisiones } = await montar(coordinador);
        expect(revisiones.contarPendientes).toHaveBeenCalledTimes(1);
        expect(revisiones.contarPendientes).toHaveBeenCalledWith('COORDINADOR');
        expect(fixture.componentInstance.revisionesPendientesCount()).toBe(0);

        eventos$.next(evento('REVISION_CANCELACION_DECIDIDA'));

        expect(revisiones.contarPendientes).toHaveBeenCalledTimes(2);
        expect(fixture.componentInstance.revisionesPendientesCount()).toBe(1);
    });

    it('el docente recuenta al resolverse la revisión e ignora eventos ajenos', async () => {
        const { eventos$, revisiones } = await montar(docente);
        eventos$.next(evento('SESION_CANCELADA'));
        expect(revisiones.contarPendientes).toHaveBeenCalledTimes(1);

        eventos$.next(evento('REVISION_CANCELACION_RESUELTA'));
        expect(revisiones.contarPendientes).toHaveBeenCalledTimes(2);
        expect(vi.mocked(revisiones.contarPendientes).mock.lastCall).toEqual(['DOCENTE']);
    });

    it('recuenta las revisiones cuando el canal del usuario vuelve a conectar', async () => {
        const { estadoUsuario$, revisiones } = await montar(coordinador);
        estadoUsuario$.next('CONNECTED');
        estadoUsuario$.next('RECONNECTING');
        estadoUsuario$.next('CONNECTED');
        expect(revisiones.contarPendientes).toHaveBeenCalledTimes(2);
    });
});
