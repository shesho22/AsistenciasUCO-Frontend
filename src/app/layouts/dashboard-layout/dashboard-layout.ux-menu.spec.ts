import { provideHttpClient } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { TestBed } from '@angular/core/testing';
import { provideRouter } from '@angular/router';
import { signal } from '@angular/core';
import { DashboardLayoutComponent } from './dashboard-layout.component';
import { AuthService } from '../../core/services/auth.service';
import { ComponentesExternosService } from '../../core/services/componentes-externos.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { UserRole } from '../../core/models/user.model';

describe('DashboardLayoutComponent menu simplificado (CULM-001 UX)', () => {
    let original!: unknown;

    beforeEach(() => {
        original = (window as unknown as {
            env?: unknown;
        }).env;
    });

    afterEach(() => {
        (window as unknown as {
            env?: unknown;
        }).env = original;
    });

    function crear(role: UserRole, provider: 'baseline' | 'legacy' = 'legacy'): DashboardLayoutComponent {
        (window as unknown as {
            env: Record<string, string>;
        }).env = { SECURITY_PROVIDER: provider };
        const user = signal({ id: 'u', name: 'Usuario', email: 'u@uco.edu.co', role });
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

    const etiquetas = (c: DashboardLayoutComponent): string[] => c.filteredNavItems().map((i) => i.label);
    const rutas = (c: DashboardLayoutComponent): string[] => c.filteredNavItems().map((i) => i.route);

    it('administrador sin componentes externos: Personas, Organigrama, Configuracion, Auditoria, Cierre masivo e Indicadores', () => {
        const c = crear('ADMINISTRADOR', 'legacy');
        expect(rutas(c)).toEqual([
            '/app/dashboard',
            '/app/admin/personas',
            '/app/admin/estructura',
            '/app/admin/configuracion',
            '/app/admin/sistema/auditoria',
            '/app/admin/sistema/cierre-masivo',
            '/app/admin/indicadores',
        ]);
        expect(etiquetas(c)).toContain('Personas');
        expect(etiquetas(c)).toContain('Organigrama');
    });

    it('administrador con el proveedor baseline ve ademas Seguridad y Mensajes', () => {
        const c = crear('ADMINISTRADOR', 'baseline');
        expect(rutas(c)).toContain('/app/admin/seguridad');
        expect(rutas(c)).toContain('/app/admin/mensajes');
    });

    it('DEC-065 (5): con el proveedor baseline la entrada sigue en el menu aunque el componente externo este caido', () => {
        const c = crear('ADMINISTRADOR', 'baseline');
        const externos = TestBed.inject(ComponentesExternosService);
        externos.marcarNoDisponible('seguridad');
        externos.marcarNoDisponible('mensajes');
        expect(externos.disponible('seguridad')).toBe(false);
        expect(rutas(c)).toContain('/app/admin/seguridad');
        expect(rutas(c)).toContain('/app/admin/mensajes');
    });

    it('DEC-065 (5): con el proveedor legacy las entradas externas siguen ocultas', () => {
        const c = crear('ADMINISTRADOR', 'legacy');
        expect(rutas(c)).not.toContain('/app/admin/seguridad');
        expect(rutas(c)).not.toContain('/app/admin/mensajes');
    });

    it('las entradas antiguas del administrador ya no estan en el menu', () => {
        const r = rutas(crear('ADMINISTRADOR', 'baseline'));
        for (const antigua of [
            '/app/admin/facultades', '/app/admin/decanos', '/app/admin/docentes', '/app/admin/estudiantes',
            '/app/admin/asignaturas', '/app/admin/periodos',
        ]) {
            expect(r).not.toContain(antigua);
        }
    });

    it('estudiante: Mis materias unifica materias, horarios y plan de estudios; se mantienen alertas y reclamos', () => {
        const c = crear('ESTUDIANTE');
        const r = rutas(c);
        expect(r).toContain('/app/estudiante/mis-materias');
        expect(r).toContain('/app/estudiante/reclamos');
        expect(r).toContain('/app/estudiante/alertas');
        for (const antigua of ['/app/estudiante/materias', '/app/estudiante/horarios', '/app/estudiante/oferta']) {
            expect(r).not.toContain(antigua);
        }
        expect(etiquetas(c)).toContain('Mis Materias');
    });

    it('cosmeticos 2026-12-20: el estudiante tiene acceso directo a Registrar Asistencia; los demas roles no', () => {
        const c = crear('ESTUDIANTE');
        expect(rutas(c)).toContain('/app/asistencia/pin');
        expect(etiquetas(c)).toContain('Registrar Asistencia');
        for (const role of ['DOCENTE', 'COORDINADOR', 'DECANO', 'ADMINISTRADOR'] as UserRole[]) {
            TestBed.resetTestingModule();
            expect(rutas(crear(role))).not.toContain('/app/asistencia/pin');
        }
    });

    it('coordinador: Indicadores tiene su propia entrada de menu', () => {
        const c = crear('COORDINADOR');
        expect(rutas(c)).toContain('/app/coordinador/indicadores');
        expect(etiquetas(c)).toContain('Indicadores');
    });

    it('los demas roles no ven Seguridad ni Mensajes aunque el proveedor sea baseline', () => {
        for (const role of ['DOCENTE', 'ESTUDIANTE', 'COORDINADOR', 'DECANO'] as UserRole[]) {
            TestBed.resetTestingModule();
            const r = rutas(crear(role, 'baseline'));
            expect(r).not.toContain('/app/admin/seguridad');
            expect(r).not.toContain('/app/admin/mensajes');
        }
    });
});
