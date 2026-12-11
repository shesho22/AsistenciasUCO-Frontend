import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { User, UserRole } from '../../core/models/user.model';

/** H-61: el coordinador sin programa asignado no ve los ítems de coordinación que solo redirigen al aviso. */
describe('DashboardLayoutComponent menú del coordinador sin programa (H-61)', () => {
    function crear(usuario: Partial<User> & {
        role: UserRole;
    }): DashboardLayoutComponent {
        const user = signal({ id: 'u', name: 'Usuario', email: 'u@uco.edu.co', ...usuario } as User);
        TestBed.configureTestingModule({
            imports: [DashboardLayoutComponent],
            providers: [
                provideRouter([]), provideHttpClient(), provideHttpClientTesting(),
                {
                    provide: AuthService,
                    useValue: {
                        logout: vi.fn().mockName("AuthService.logout"),
                        currentUser: user.asReadonly(),
                        cerrandoSesion: signal(false).asReadonly(),
                        isMockMode: signal(false).asReadonly()
                    },
                },
                {
                    provide: ToastService,
                    useValue: {
                        dismiss: vi.fn().mockName("ToastService.dismiss"),
                        currentToast: signal({ visible: false, message: '', type: 'info' as const }).asReadonly()
                    },
                },
            ],
        });
        const fixture = TestBed.createComponent(DashboardLayoutComponent);
        fixture.detectChanges();
        return fixture.componentInstance;
    }
    const rutas = (c: DashboardLayoutComponent): string[] => c.filteredNavItems().map((i) => i.route);

    it('con el perfil sin vínculo de coordinador solo queda el Panel Principal', () => {
        const c = crear({ role: 'COORDINADOR', vinculos: [] });
        expect(rutas(c)).toEqual(['/app/dashboard']);
    });

    it('con vínculo de coordinador conserva todos los ítems de coordinación', () => {
        const c = crear({ role: 'COORDINADOR', vinculos: [{ rol: 'COORDINADOR', nombreEntidad: 'Ingeniería de Sistemas' }] });
        expect(rutas(c)).toContain('/app/coordinador/programa');
        expect(rutas(c)).toContain('/app/coordinador/planes-estudio');
        expect(rutas(c)).toContain('/app/coordinador/estudiantes');
    });

    it('mientras el perfil no llega (sin vínculos informados) no se presume y el menú queda completo', () => {
        const c = crear({ role: 'COORDINADOR' });
        expect(rutas(c)).toContain('/app/coordinador/programa');
    });
});
