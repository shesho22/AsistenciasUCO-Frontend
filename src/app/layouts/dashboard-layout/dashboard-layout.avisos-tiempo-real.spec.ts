import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { signal } from '@angular/core';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { NEVER, Subject } from 'rxjs';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { SolicitudesSesionMenuService } from '../../core/services/solicitudes-sesion-menu.service';
import { RealtimeService } from '../../core/realtime/realtime.service';
import { RealtimeEvent } from '../../core/realtime/model/realtime-event.model';
import { UserRole } from '../../core/models/user.model';
import { reiniciarCatalogoMensajesUi } from '../../core/messages/catalogo-mensajes-ui';
import { CODIGOS_AVISO, EVENTO_RETIRADO, RUTAS_AVISO, textoUi, } from '../../core/realtime/avisos-tiempo-real.testing';

/**
 * DEUDA-001 P4b, TD-083: el aviso global vive una sola vez en el layout principal (cualquier pantalla del panel lo
 * muestra) y el layout no lo duplica.
 */
describe('DEUDA-001 P4b TD-083: aviso de eventos en el layout principal', () => {
    const eventos$ = new Subject<RealtimeEvent>();

    async function montar(rol: UserRole): Promise<ComponentFixture<DashboardLayoutComponent>> {
        const usuario = signal({ id: 'u1', name: 'Persona', email: 'p@uco.edu.co', role: rol });
        const auth = {
            logout: vi.fn().mockName("AuthService.logout"),
            currentUser: usuario.asReadonly(),
            cerrandoSesion: signal(false).asReadonly(),
            isMockMode: signal(false).asReadonly()
        };
        const toast = {
            dismiss: vi.fn().mockName("ToastService.dismiss"),
            currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
        };
        const realtime = {
            startForUser: vi.fn().mockName("RealtimeService.startForUser"),
            stopUser: vi.fn().mockName("RealtimeService.stopUser"),
            events: vi.fn().mockName("RealtimeService.events"),
            allEvents: vi.fn().mockName("RealtimeService.allEvents"),
            userEvents: vi.fn().mockName("RealtimeService.userEvents"),
            userConnectionState$: NEVER
        };
        realtime.events.mockReturnValue(NEVER);
        realtime.allEvents.mockReturnValue(NEVER);
        realtime.userEvents.mockImplementation(() => eventos$.asObservable());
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
        return fixture;
    }

    afterEach(() => reiniciarCatalogoMensajesUi());

    it('el layout monta exactamente un <app-avisos-tiempo-real>', async () => {
        const fixture = await montar('ESTUDIANTE');
        const host = fixture.nativeElement as HTMLElement;
        expect(host.querySelectorAll('app-avisos-tiempo-real').length).toBe(1);
        fixture.detectChanges();
        expect(host.querySelectorAll('app-avisos-tiempo-real').length).toBe(1);
    });

    it('un evento SSE del estudiante pinta un solo aviso con enlace, aunque se repinte el layout', async () => {
        const fixture = await montar('ESTUDIANTE');
        const host = fixture.nativeElement as HTMLElement;
        eventos$.next(EVENTO_RETIRADO());
        fixture.detectChanges();
        fixture.detectChanges();
        const avisos = host.querySelectorAll('[data-testid="aviso-tiempo-real"]');
        expect(avisos.length).toBe(1);
        expect(avisos[0].textContent).toContain(textoUi(CODIGOS_AVISO.ESTUDIANTE_RETIRADO));
        expect(avisos[0].querySelector('a')?.getAttribute('href')).toBe(RUTAS_AVISO.ESTUDIANTE_RETIRADO);
    });

    it('el docente no recibe el aviso por el mismo evento', async () => {
        const fixture = await montar('DOCENTE');
        eventos$.next(EVENTO_RETIRADO());
        fixture.detectChanges();
        expect((fixture.nativeElement as HTMLElement).querySelectorAll('[data-testid="aviso-tiempo-real"]').length).toBe(0);
    });
});
