import type { MockedObject } from "vitest";
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { signal } from '@angular/core';
import { Subject, of } from 'rxjs';
import { ProfileComponent } from './profile.component';
import { AuthService } from '../../core/services/auth.service';
import { ToastService } from '../../shared/components/toast/toast.component';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { User } from '../../core/models/user.model';
import { PerfilService } from '../../core/services/perfil.service';

describe('ProfileComponent', () => {
    let fixture: ComponentFixture<ProfileComponent>;
    let component: ProfileComponent;
    let authServiceSpy: MockedObject<AuthService>;
    let toastServiceSpy: MockedObject<ToastService>;
    let routerSpy: MockedObject<Router>;
    let locationSpy: MockedObject<Location>;

    const mockUser: User = {
        id: 'usr-1',
        name: 'Roberto Gómez',
        email: 'rgomez@uco.edu.co',
        role: 'DOCENTE',
        primerNombre: 'Roberto',
        segundoNombre: '',
        primerApellido: 'Gómez',
        segundoApellido: '',
        institutionName: 'Universidad Católica de Oriente',
        status: 'active',
    };

    beforeEach(async () => {
        authServiceSpy = {
            fetchProfileFromBackend: vi.fn().mockName("AuthService.fetchProfileFromBackend"),
            currentUser: signal(mockUser).asReadonly(),
            isMockMode: signal(true).asReadonly()
        } as never;
        authServiceSpy.fetchProfileFromBackend.mockResolvedValue(mockUser);

        toastServiceSpy = {
            show: vi.fn().mockName("ToastService.show"),
            success: vi.fn().mockName("ToastService.success"),
            error: vi.fn().mockName("ToastService.error"),
            info: vi.fn().mockName("ToastService.info"),
            warning: vi.fn().mockName("ToastService.warning")
        } as unknown as MockedObject<ToastService>;
        routerSpy = {
            navigate: vi.fn().mockName("Router.navigate")
        } as unknown as MockedObject<Router>;
        locationSpy = {
            back: vi.fn().mockName("Location.back")
        } as unknown as MockedObject<Location>;

        await TestBed.configureTestingModule({
            imports: [ProfileComponent],
            providers: [
                { provide: AuthService, useValue: authServiceSpy },
                { provide: ToastService, useValue: toastServiceSpy },
                { provide: Router, useValue: routerSpy },
                { provide: Location, useValue: locationSpy },
                { provide: PerfilService, useValue: { consultar: () => of({ exitoso: true, datos: null }) } },
            ],
        }).compileComponents();

        fixture = TestBed.createComponent(ProfileComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    });

    it('debe crearse e inicializar formulario con los datos del usuario', () => {
        expect(component).toBeTruthy();
        expect(component.formModel.primerNombre).toBe('Roberto');
        expect(component.formModel.primerApellido).toBe('Gómez');
    });

    it('computedFullName calcula el nombre completo correctamente', () => {
        expect(component.computedFullName()).toBe('Roberto Gómez');
    });

    it('A2-F-05 el perfil es solo consulta: no hay botones "Editar" ni formulario de edición', () => {
        const botones = Array.from(fixture.nativeElement.querySelectorAll('button')) as HTMLButtonElement[];
        expect(botones.some((b) => /Editar/.test(b.textContent ?? ''))).toBe(false);
        expect(fixture.nativeElement.querySelector('input[name="primerNombre"]')).toBeNull();
        expect(fixture.nativeElement.textContent).toContain('Modo Consulta');
        for (const miembro of ['enableEditing', 'cancelEditing', 'saveProfile', 'isEditing', 'canEditProfile']) {
            expect(miembro in component, miembro).toBe(false);
        }
    });

    it('goBack invoca location.back cuando window.history.length > 1', () => {
        vi.spyOn(window.history, 'length', 'get').mockReturnValue(3);
        component.goBack();
        expect(locationSpy.back).toHaveBeenCalled();
    });

    it('goBack invoca router.navigate cuando window.history.length <= 1', () => {
        vi.spyOn(window.history, 'length', 'get').mockReturnValue(1);
        component.goBack();
        expect(routerSpy.navigate).toHaveBeenCalledWith(['/app/dashboard']);
    });

    it('getRoleBadgeVariant retorna la variante visual esperada', () => {
        expect(component.getRoleBadgeVariant('DOCENTE')).toBe('info');
        expect(component.getRoleBadgeVariant('ESTUDIANTE')).toBe('success');
        expect(component.getRoleBadgeVariant('ADMINISTRADOR')).toBe('danger');
        expect(component.getRoleBadgeVariant('COORDINADOR')).toBe('warning');
        expect(component.getRoleBadgeVariant('DECANO')).toBe('info');
    });
});

describe('ProfileComponent H-76: nombre mientras carga el perfil', () => {
    function crear(nombre: string, consulta: Subject<unknown>): ProfileComponent {
        const marcador: User = {
            id: 'usr-2', name: nombre, email: 'adm@uco.edu.co', role: 'ADMINISTRADOR',
            primerNombre: nombre.split(' ')[0], primerApellido: nombre.split(' ')[1] ?? '',
            institutionName: 'Universidad Católica de Oriente', status: 'active',
        };
        const auth = {
            fetchProfileFromBackend: vi.fn().mockName("AuthService.fetchProfileFromBackend"),
            currentUser: signal(marcador).asReadonly(),
            isMockMode: signal(true).asReadonly()
        };
        auth.fetchProfileFromBackend.mockResolvedValue(marcador);
        TestBed.configureTestingModule({
            imports: [ProfileComponent],
            providers: [
                { provide: AuthService, useValue: auth },
                { provide: ToastService, useValue: {
                        show: vi.fn().mockName("ToastService.show"),
                        success: vi.fn().mockName("ToastService.success"),
                        error: vi.fn().mockName("ToastService.error"),
                        info: vi.fn().mockName("ToastService.info"),
                        warning: vi.fn().mockName("ToastService.warning")
                    } },
                { provide: Router, useValue: {
                        navigate: vi.fn().mockName("Router.navigate")
                    } },
                { provide: Location, useValue: {
                        back: vi.fn().mockName("Location.back")
                    } },
                { provide: PerfilService, useValue: { consultar: () => consulta.asObservable() } },
            ],
        });
        const fixture = TestBed.createComponent(ProfileComponent);
        fixture.detectChanges();
        return fixture.componentInstance;
    }

    it('con el marcador de sesión y el perfil en consulta muestra «Cargando…» y no «Usuario Institucional»', () => {
        const consulta = new Subject<unknown>();
        const c = crear('Usuario Institucional', consulta);
        expect(c.computedFullName()).toBe('Cargando…');
    });

    it('con un nombre real no lo reemplaza aunque el perfil siga en consulta', () => {
        const c = crear('Ana Torres', new Subject<unknown>());
        expect(c.computedFullName()).toBe('Ana Torres');
    });
});
