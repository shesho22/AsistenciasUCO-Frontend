import type { MockedObject } from 'vitest';
import { ComponentFixture, TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of, throwError } from 'rxjs';
import { signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { MatriculaQrComponent } from './matricula-qr.component';
import { MatriculaQrService } from '../../../core/services/matricula-qr.service';
import { CursoMatriculaQr } from '../../../core/models/matricula-qr.model';
import { DatosPersonaComponent } from '../../../shared/components/datos-persona/datos-persona.component';
import { apiHttpError } from '../../../core/testing/api-error.fixture';

describe('MatriculaQrComponent interacciones de la vista', () => {
    let fixture: ComponentFixture<MatriculaQrComponent>;
    let component: MatriculaQrComponent;
    let servicio: MockedObject<MatriculaQrService>;
    let router: Router;

    const TOKEN = 'T'.repeat(43);
    const curso: CursoMatriculaQr = {
        idGrupo: 'g-1', nombreAsignatura: 'Cálculo', nombreGrupo: 'G1', nombreDocente: 'María Pérez',
        fechaExpiracionUtc: '2026-11-04T16:00:00Z', cupoDisponible: 7,
        tiposIdentificacion: [{ id: 'cc-id', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' }],
    };
    const compartido = {
        ...curso,
        programasElegibles: [{ idPrograma: 'p-1', nombre: 'Sistemas' }, { idPrograma: 'p-2', nombre: 'Derecho' }],
    } as CursoMatriculaQr;

    async function crear(query: Record<string, string> = {}, conSesion = false, cursoValido: CursoMatriculaQr = curso): Promise<void> {
        servicio = {
            validar: vi.fn().mockReturnValue(of(cursoValido)),
            registrar: vi.fn().mockReturnValue(of({ idGrupo: 'g-1', usuario: '1017555444' })),
            matricularAutenticado: vi.fn().mockReturnValue(of({ idGrupo: 'g-1' })),
        } as unknown as MockedObject<MatriculaQrService>;
        await TestBed.configureTestingModule({
            imports: [MatriculaQrComponent],
            providers: [
                provideRouter([]),
                { provide: MatriculaQrService, useValue: servicio },
                { provide: AuthService, useValue: { isAuthenticated: signal(conSesion) } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap(query) } } },
            ],
        }).compileComponents();
        router = TestBed.inject(Router);
        vi.spyOn(router, 'navigate').mockResolvedValue(true);
        vi.spyOn(router, 'navigateByUrl').mockResolvedValue(true);
        fixture = TestBed.createComponent(MatriculaQrComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
    }

    const html = () => fixture.nativeElement as HTMLElement;
    const q = (testid: string) => html().querySelector(`[data-testid="${testid}"]`) as HTMLElement | null;

    function escribir(selector: string, valor: string): void {
        const input = html().querySelector(selector) as HTMLInputElement;
        input.value = valor;
        input.dispatchEvent(new Event('input'));
        fixture.detectChanges();
    }

    function cambioPersona(campo: string, valor: string): void {
        const dp = fixture.debugElement.query((d) => d.componentInstance instanceof DatosPersonaComponent).componentInstance as DatosPersonaComponent;
        dp.cambio.emit({ campo, valor } as never);
        fixture.detectChanges();
    }

    it('el PIN escrito en el campo habilita Continuar y el envio del formulario valida el codigo', async () => {
        await crear();
        const continuar = html().querySelector('button[type="submit"]') as HTMLButtonElement;
        expect(continuar.disabled).toBe(true);
        escribir('#pin', '482913');
        expect(component.pin()).toBe('482913');
        expect(continuar.disabled).toBe(false);
        (q('matricula-pin-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
        fixture.detectChanges();
        expect(servicio.validar).toHaveBeenCalledWith({ pin: '482913' });
        expect(component.estado()).toBe('CURSO');
    });

    it('un grupo compartido exige elegir programa para crear la cuenta y "Ya tengo cuenta" lo lleva al login', async () => {
        await crear({ t: TOKEN }, false, compartido);
        const crearCuenta = q('matricula-crear') as HTMLButtonElement;
        expect(crearCuenta.disabled).toBe(true);
        const select = q('matricula-programa') as HTMLSelectElement;
        select.value = 'p-2';
        select.dispatchEvent(new Event('change'));
        fixture.detectChanges();
        expect(component.programaId()).toBe('p-2');
        expect(crearCuenta.disabled).toBe(false);
        (q('matricula-ya-tengo-cuenta') as HTMLButtonElement).click();
        expect(router.navigate).toHaveBeenCalledWith(['/login'], {
            queryParams: { returnUrl: `/app/estudiante/materias?t=${TOKEN}&programa=p-2` },
        });
    });

    it('con sesion abierta el boton matricula con la credencial y muestra el exito', async () => {
        await crear({ t: TOKEN }, true);
        (q('matricula-con-sesion') as HTMLButtonElement).click();
        fixture.detectChanges();
        expect(servicio.matricularAutenticado).toHaveBeenCalledWith({ token: TOKEN });
        expect(q('matricula-exito-sesion')).not.toBeNull();
    });

    it('el registro completo captura los datos, valida contraseñas y crea la cuenta', async () => {
        await crear({ t: TOKEN });
        (q('matricula-crear') as HTMLButtonElement).click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        expect(component.estado()).toBe('REGISTRO');
        cambioPersona('tipoIdentificacionId', 'cc-id');
        cambioPersona('numeroIdentificacion', '1017555444');
        cambioPersona('primerNombre', 'Ana');
        cambioPersona('primerApellido', 'Gómez');
        cambioPersona('correo', 'ana@uco.edu.co');
        escribir('input[name="password"]', 'corta');
        expect(q('matricula-password-corta')).not.toBeNull();
        escribir('input[name="password"]', 'Clave-segura-1');
        escribir('input[name="confirmarPassword"]', 'otra');
        expect(q('matricula-password-no-coincide')).not.toBeNull();
        expect((q('matricula-enviar') as HTMLButtonElement).disabled).toBe(true);
        escribir('input[name="confirmarPassword"]', 'Clave-segura-1');
        expect(component.primerNombre()).toBe('Ana');
        expect(component.tipoId()).toBe('cc-id');
        (q('matricula-registro-form') as HTMLFormElement).dispatchEvent(new Event('submit'));
        fixture.detectChanges();
        expect(servicio.registrar).toHaveBeenCalledWith(expect.objectContaining({ token: TOKEN, primerNombre: 'Ana', numeroIdentificacion: '1017555444' }));
        expect(q('matricula-exito')?.textContent).toContain('1017555444');
    });

    it('si el registro es rechazado muestra el mensaje y permite ir al login con "Ya tengo cuenta"', async () => {
        await crear({ t: TOKEN });
        servicio.registrar.mockReturnValue(throwError(() => apiHttpError(409, 'El documento ya existe.')));
        (q('matricula-crear') as HTMLButtonElement).click();
        fixture.detectChanges();
        await fixture.whenStable();
        fixture.detectChanges();
        cambioPersona('tipoIdentificacionId', 'cc-id');
        cambioPersona('numeroIdentificacion', '1017555444');
        cambioPersona('primerNombre', 'Ana');
        cambioPersona('primerApellido', 'Gómez');
        cambioPersona('correo', 'ana@uco.edu.co');
        escribir('input[name="password"]', 'Clave-segura-1');
        escribir('input[name="confirmarPassword"]', 'Clave-segura-1');
        component.registrar();
        fixture.detectChanges();
        expect(component.estado()).toBe('REGISTRO');
        expect(q('matricula-mensaje')?.textContent).toContain('El documento ya existe.');
        const ya = Array.from(html().querySelectorAll('button')).find((b) => b.textContent?.includes('Ya tengo cuenta')) as HTMLButtonElement;
        ya.click();
        expect(router.navigate).toHaveBeenCalledWith(['/login'], { queryParams: { returnUrl: `/app/estudiante/materias?t=${TOKEN}` } });
    });

    it('el enlace "Escribir el PIN" del error reinicia el flujo', async () => {
        await crear({ t: TOKEN });
        servicio.validar.mockReturnValue(throwError(() => apiHttpError(404, 'Código vencido.')));
        component.reiniciar();
        component.estado.set('ERROR');
        component.mensaje.set('Código vencido.');
        fixture.detectChanges();
        const enlace = html().querySelector('[data-testid="matricula-error"] a') as HTMLAnchorElement;
        enlace.dispatchEvent(new MouseEvent('click', { bubbles: true, cancelable: true }));
        fixture.detectChanges();
        expect(component.estado()).toBe('PIN');
        expect(component.mensaje()).toBe('');
    });
});
