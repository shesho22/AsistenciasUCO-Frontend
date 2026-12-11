import type { MockedObject } from "vitest";
import { TestBed } from '@angular/core/testing';
import { ActivatedRoute, Router, convertToParamMap, provideRouter } from '@angular/router';
import { of } from 'rxjs';
import { signal } from '@angular/core';
import { AuthService } from '../../../core/services/auth.service';
import { MatriculaQrComponent } from './matricula-qr.component';
import { MatriculaQrService } from '../../../core/services/matricula-qr.service';
import { CursoMatriculaQr } from '../../../core/models/matricula-qr.model';

/**
 * DEUDA-001 P4a, TD-119 (hallazgo I-2 de la auditoría): la matrícula por QR no preselecciona el tipo de documento;
 * hasta que el usuario lo elige el envío queda bloqueado.
 */
describe('DEUDA-001 P4a I-2: MatriculaQrComponent sin tipo de documento preseleccionado', () => {
    const TOKEN = 'T'.repeat(43);
    const curso: CursoMatriculaQr = {
        idGrupo: 'g-1',
        nombreAsignatura: 'Cálculo',
        nombreGrupo: 'G1',
        nombreDocente: 'María Pérez',
        fechaExpiracionUtc: '2026-11-04T16:00:00Z',
        cupoDisponible: 7,
        tiposIdentificacion: [
            { id: 'cc-id', tipoIdentificacion: 'CC', nombre: 'Cédula de Ciudadanía' },
            { id: 'ti-id', tipoIdentificacion: 'TI', nombre: 'Tarjeta de Identidad' },
        ],
    };
    let servicio: MockedObject<MatriculaQrService>;
    let component: MatriculaQrComponent;
    let fixture: ReturnType<typeof TestBed.createComponent<MatriculaQrComponent>>;

    beforeEach(async () => {
        servicio = {
            validar: vi.fn().mockName("MatriculaQrService.validar"),
            registrar: vi.fn().mockName("MatriculaQrService.registrar"),
            matricularAutenticado: vi.fn().mockName("MatriculaQrService.matricularAutenticado")
        } as unknown as MockedObject<MatriculaQrService>;
        servicio.validar.mockReturnValue(of(curso));
        servicio.registrar.mockReturnValue(of({ idGrupo: 'g-1', usuario: '1017555444' }));
        await TestBed.configureTestingModule({
            imports: [MatriculaQrComponent],
            providers: [
                provideRouter([]),
                { provide: MatriculaQrService, useValue: servicio },
                { provide: AuthService, useValue: { isAuthenticated: signal(false) } },
                { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({ t: TOKEN }) } } },
            ],
        }).compileComponents();
        vi.spyOn(TestBed.inject(Router), 'navigate').mockResolvedValue(true);
        fixture = TestBed.createComponent(MatriculaQrComponent);
        component = fixture.componentInstance;
        fixture.detectChanges();
        component.mostrarRegistro();
        fixture.detectChanges();
    });

    function llenarSinTipo(): void {
        component.numero.set('1017555444');
        component.primerNombre.set('Ana');
        component.primerApellido.set('Gómez');
        component.correo.set('ana@uco.edu.co');
        component.password.set('Clave-segura-1');
        component.confirmarPassword.set('Clave-segura-1');
    }

    it('al validar el curso el tipo de documento queda vacío aunque el catálogo traiga opciones', () => {
        expect(component.tipoId()).toBe('');
    });

    it('el selector muestra la opción vacía elegida', () => {
        const select = (fixture.nativeElement as HTMLElement).querySelector('select[name="tipoIdentificacionId"]') as HTMLSelectElement;

        expect(select).not.toBeNull();
        expect(select.value).toBe('');
    });

    it('sin elegir tipo el formulario no está completo y registrar no envía', () => {
        llenarSinTipo();

        expect(component.formularioCompleto()).toBe(false);
        component.registrar();

        expect(servicio.registrar).not.toHaveBeenCalled();
    });

    it('al elegir el tipo explícitamente se habilita y envía el tipo elegido', () => {
        llenarSinTipo();
        component.alCambiarDato({ campo: 'tipoIdentificacionId', valor: 'ti-id' });

        expect(component.formularioCompleto()).toBe(true);
        component.registrar();

        expect(vi.mocked(servicio.registrar).mock.lastCall![0].idTipoIdentificacion).toBe('ti-id');
    });
});
