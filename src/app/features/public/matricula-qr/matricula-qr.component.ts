import { ChangeDetectionStrategy, Component, OnInit, computed, inject, signal, DestroyRef } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';

import { FormsModule } from '@angular/forms';
import { ActivatedRoute, Router, RouterLink } from '@angular/router';
import { AuthService } from '../../../core/services/auth.service';
import { MatriculaQrService } from '../../../core/services/matricula-qr.service';
import { getApiErrorMessage, getApiSuccessMessage } from '../../../core/api/errors/api-error.util';
import {
  CredencialMatricula,
  CursoMatriculaQr,
  RegistroMatriculaQrPayload,
} from '../../../core/models/matricula-qr.model';
import { getPersonNameError } from '../../../core/validation/form-fields.util';
import { getPasswordValidationError, normalizarNumeroIdentificacion, parseIdentificationNumber } from '../../../core/validation/request-form-validation.util';
import {
  CambioDatoPersona,
  CampoPersona,
  DatosPersonaComponent,
} from '../../../shared/components/datos-persona/datos-persona.component';
import { FormFieldComponent } from '../../../shared/components/form-field/form-field.component';

export type MatriculaQrEstado = 'PIN' | 'VALIDANDO' | 'CURSO' | 'REGISTRO' | 'ENVIANDO' | 'EXITO' | 'EXITO_SESION' | 'ERROR';

const PIN_SEIS_DIGITOS = /^\d{6}$/;

/**
 * HU176B: pagina PUBLICA de matricula por QR/PIN. El estudiante llega desde el QR (`/matricula/qr?t=<token>`) o escribe el
 * PIN en `/matricula/pin`. El token se lee una sola vez, se borra de la URL (no queda en el historial) y vive solo en
 * memoria; se descarta al terminar. Todo texto de error proviene del backend (catalogo de mensajes), incluido el rechazo
 * por red fuera del campus y el codigo vencido. Con cuenta existente se inicia sesion y se matricula con el PIN.
 */
@Component({
    selector: 'app-matricula-qr',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, RouterLink, DatosPersonaComponent, FormFieldComponent],
    template: `
    <section class="superficie w-full max-w-md mx-auto p-6 space-y-5">
      <h1 class="text-lg font-bold text-warm-900 text-center">Matrícula en el grupo</h1>

      @switch (estado()) {
        @case ('PIN') {
          <form class="space-y-3" (ngSubmit)="validarPin()" data-testid="matricula-pin-form">
            <label for="pin" class="block text-xs font-bold uppercase tracking-wider text-warm-700">PIN que proyecta tu docente</label>
            <input
              id="pin"
              name="pin"
              inputmode="numeric"
              maxlength="6"
              autocomplete="off"
              [ngModel]="pin()"
              (ngModelChange)="pin.set($event)"
              class="w-full text-center font-mono font-bold text-2xl tracking-widest py-3 bg-warm-50 border-2 border-warm-300 rounded-2xl focus:outline-none focus:border-primary-600"
            />
            @if (mensaje()) {
              <p class="text-sm text-danger-800 bg-danger-50 border border-danger-200 rounded-xl p-3" role="alert" data-testid="matricula-mensaje">{{ mensaje() }}</p>
            }
            <button type="submit" [disabled]="!pinValido()" class="w-full py-2.5 text-sm font-bold text-white bg-primary-700 hover:bg-primary-800 disabled:opacity-50 rounded-xl">
              Continuar
            </button>
          </form>
        }
        @case ('VALIDANDO') {
          <p role="status" class="text-sm text-warm-600 text-center" data-testid="matricula-validando">Validando el código…</p>
        }
        @case ('CURSO') {
          @if (curso(); as c) {
            <div class="space-y-4" data-testid="matricula-curso">
              <div data-testid="matricula-curso-tarjeta" class="rounded-2xl bg-success-50 border-2 border-success-300 shadow-warm-sm p-5 text-sm text-success-950 space-y-1">
                <p class="font-bold">{{ c.nombreAsignatura }} — {{ c.nombreGrupo }}</p>
                <p>Docente: {{ c.nombreDocente }}</p>
                <p>Cupos disponibles: {{ c.cupoDisponible }}</p>
              </div>
              <!-- DEC-078: grupo compartido por varios programas: el estudiante elige el suyo (no el docente). -->
              @if (programasElegibles().length > 0) {
                <app-form-field label="Programa al que perteneces" [required]="true"
                  helperText="Este grupo lo comparten varios programas. Si ya estás en uno de ellos, se usa el tuyo.">
                  <select name="programa" data-testid="matricula-programa" [ngModel]="programaId()" (ngModelChange)="programaId.set($event)"
                    class="w-full px-3.5 py-2.5 bg-warm-50 border border-warm-200 rounded-xl text-sm text-warm-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20">
                    <option value="">Seleccione...</option>
                    @for (p of programasElegibles(); track p.idPrograma) {
                      <option [value]="p.idPrograma">{{ p.nombre }}</option>
                    }
                  </select>
                </app-form-field>
              }
              @if (mensaje()) {
                <p class="text-sm text-danger-800 bg-danger-50 border border-danger-200 rounded-xl p-3" role="alert" data-testid="matricula-mensaje">{{ mensaje() }}</p>
              }
              @if (sesionAbierta()) {
                <button type="button" data-testid="matricula-con-sesion" (click)="matricularConSesion()" class="w-full min-h-[44px] py-2.5 text-sm font-bold text-white bg-primary-700 hover:bg-primary-800 rounded-xl">
                  Matricularme con mi sesión
                </button>
              } @else {
                <button type="button" data-testid="matricula-crear" [disabled]="!programaListo()" (click)="mostrarRegistro()" class="w-full disabled:opacity-50 min-h-[44px] py-2.5 text-sm font-bold text-white bg-primary-700 hover:bg-primary-800 rounded-xl">
                  Crear cuenta y matricularme
                </button>
                <button type="button" data-testid="matricula-ya-tengo-cuenta" (click)="yaTengoCuenta()" class="w-full min-h-[44px] py-2.5 text-sm font-semibold text-primary-700 border border-primary-300 hover:bg-primary-50 rounded-xl">
                  Ya tengo cuenta
                </button>
              }
            </div>
          }
        }
        @case ('REGISTRO') {
          <form class="space-y-3" (ngSubmit)="registrar()" data-testid="matricula-registro-form">
            <p class="text-xs text-warm-600">Usa tu correo institucional. Elige una contraseña: no hay una contraseña por defecto.</p>
            <app-datos-persona
              [datos]="{
                tipoIdentificacionId: tipoId(),
                numeroIdentificacion: numero(),
                primerNombre: primerNombre(),
                segundoNombre: segundoNombre(),
                primerApellido: primerApellido(),
                segundoApellido: segundoApellido(),
                correo: correo()
              }"
              [tiposIdentificacion]="curso()?.tiposIdentificacion ?? []"
              [errores]="erroresPersona()"
              placeholderCorreo="nombre.apellido@uco.edu.co"
              (cambio)="alCambiarDato($event)"
            />
            <app-form-field label="Contraseña" [required]="true" helperText="Mínimo 8 caracteres, con mayúscula, minúscula, número y un carácter especial (!@#$%^&*()_+-=%).">
              <input name="password" type="password" maxlength="255" autocomplete="new-password" [ngModel]="password()" (ngModelChange)="password.set($event)" class="w-full px-3.5 py-2.5 bg-warm-50 border border-warm-200 rounded-xl text-sm text-warm-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
            </app-form-field>
            @if (password() !== '' && !passwordLongitudValida()) {
              <p class="text-xs text-danger-700" role="alert" data-testid="matricula-password-corta">La contraseña debe tener al menos 8 caracteres.</p>
            }
            @if (passwordLongitudValida() && passwordPoliticaError(); as politica) {
              <p class="text-xs text-danger-700" role="alert" data-testid="matricula-password-politica">{{ politica }}</p>
            }
            <app-form-field label="Confirmar contraseña" [required]="true">
              <input name="confirmarPassword" type="password" autocomplete="new-password" [ngModel]="confirmarPassword()" (ngModelChange)="confirmarPassword.set($event)" class="w-full px-3.5 py-2.5 bg-warm-50 border border-warm-200 rounded-xl text-sm text-warm-900 focus:outline-none focus:ring-2 focus:ring-primary-500/20" />
            </app-form-field>
            @if (confirmarPassword() !== '' && !passwordsCoinciden()) {
              <p class="text-xs text-danger-700" role="alert" data-testid="matricula-password-no-coincide">Las contraseñas no coinciden.</p>
            }
            @if (mensaje()) {
              <p class="text-sm text-danger-800 bg-danger-50 border border-danger-200 rounded-xl p-3" role="alert" data-testid="matricula-mensaje">{{ mensaje() }}</p>
              <button type="button" (click)="yaTengoCuenta()" class="text-xs font-semibold text-primary-700 hover:underline">Ya tengo cuenta</button>
            }
            <button type="submit" [disabled]="!formularioCompleto()" data-testid="matricula-enviar" class="w-full py-2.5 text-sm font-bold text-white bg-primary-700 hover:bg-primary-800 disabled:opacity-50 rounded-xl">
              Crear cuenta y matricularme
            </button>
          </form>
        }
        @case ('ENVIANDO') {
          <p role="status" class="text-sm text-warm-600 text-center">Creando tu cuenta y tu matrícula…</p>
        }
        @case ('EXITO') {
          <div class="space-y-3 text-center" data-testid="matricula-exito">
            <p class="text-sm text-success-800 bg-success-50 border border-success-200 rounded-xl p-3">
              Quedaste matriculado en el grupo. Inicia sesión con tu número de documento <strong>{{ usuario() }}</strong>.
            </p>
            <div role="status" data-testid="matricula-verificar-correo" class="text-left text-sm text-warning-900 bg-warning-50 border border-warning-300 rounded-xl p-3 space-y-1">
              <p class="font-bold">Verifica tu correo para activar tu cuenta</p>
              <p>
                Te enviamos un enlace de verificación a <strong>{{ correoRegistrado() }}</strong>. Debes abrirlo antes de iniciar sesión: mientras no verifiques tu correo no podrás ingresar.
              </p>
              <p class="text-xs">Si no lo ves en unos minutos, revisa la carpeta de correo no deseado o pide a tu docente que te reenvíe el enlace.</p>
            </div>
            <a routerLink="/login" class="inline-block text-sm font-semibold text-primary-600 hover:underline">Ir a iniciar sesión</a>
          </div>
        }
        @case ('EXITO_SESION') {
          <div class="space-y-3 text-center" data-testid="matricula-exito-sesion">
            <p class="text-sm text-success-900 bg-success-50 border-2 border-success-300 rounded-2xl p-4 shadow-warm-sm">{{ mensajeExito() }}</p>
            <a routerLink="/app/estudiante/materias" class="inline-block text-sm font-semibold text-primary-600 hover:underline">Ir a mis materias</a>
          </div>
        }
        @case ('ERROR') {
          <div class="space-y-3 text-center" role="alert" data-testid="matricula-error">
            <p class="text-sm text-danger-800 bg-danger-50 border border-danger-200 rounded-xl p-3">{{ mensaje() }}</p>
            <a routerLink="/matricula/pin" (click)="reiniciar()" class="inline-block text-sm font-semibold text-primary-600 hover:underline">Escribir el PIN</a>
          </div>
        }
      }
    </section>
  `
})
export class MatriculaQrComponent implements OnInit {
  private readonly destroyRef = inject(DestroyRef);
  private readonly route = inject(ActivatedRoute);
  private readonly router = inject(Router);
  private readonly matriculaQr = inject(MatriculaQrService);
  private readonly auth = inject(AuthService);

  /** Con sesion abierta se matricula con un toque; sin sesion se ofrece crear cuenta o iniciar sesion. */
  readonly sesionAbierta = this.auth.isAuthenticated;
  readonly mensajeExito = signal<string>('');

  readonly estado = signal<MatriculaQrEstado>('PIN');
  readonly mensaje = signal<string>('');
  readonly curso = signal<CursoMatriculaQr | null>(null);
  /** DEC-078: programas del grupo compartido entre los que elige el estudiante (vacío si no aplica) y el elegido. */
  readonly programasElegibles = computed(() => this.curso()?.programasElegibles ?? []);
  readonly programaId = signal<string>('');
  readonly usuario = signal<string>('');
  /** Correo con el que se registro la cuenta nueva: solo para indicar donde llego el enlace de verificacion. */
  readonly correoRegistrado = signal<string>('');

  readonly pin = signal<string>('');
  readonly tipoId = signal<string>('');
  readonly numero = signal<string>('');
  readonly primerNombre = signal<string>('');
  readonly segundoNombre = signal<string>('');
  readonly primerApellido = signal<string>('');
  readonly segundoApellido = signal<string>('');
  readonly correo = signal<string>('');
  readonly password = signal<string>('');
  readonly confirmarPassword = signal<string>('');

  /** Credencial en memoria; se descarta al terminar. Nunca se guarda en storage ni se vuelve a poner en la URL. */
  private credencial: CredencialMatricula | null = null;

  ngOnInit(): void {
    const token = this.route.snapshot.queryParamMap.get('t');
    if (token) {
      // El token ya se capturo: se borra de la URL visible y del historial.
      void this.router.navigate([], { relativeTo: this.route, queryParams: { t: null }, queryParamsHandling: 'merge', replaceUrl: true });
      this.validar({ token });
    }
  }

  pinValido(): boolean {
    return PIN_SEIS_DIGITOS.test(this.pin().trim());
  }

  validarPin(): void {
    if (this.pinValido()) {
      this.validar({ pin: this.pin().trim() });
    }
  }

  mostrarRegistro(): void {
    this.mensaje.set('');
    this.estado.set('REGISTRO');
  }

  passwordLongitudValida(): boolean {
    return this.password().length >= 8;
  }

  /**
   * E2E V2B-211: la misma política que el servidor aplica a una contraseña explícita (mayúscula, minúscula, número y carácter
   * especial; no igual al documento). `null` si cumple o si aún no hay contraseña.
   */
  passwordPoliticaError(): string | null {
    return this.password() === '' ? null : getPasswordValidationError(this.password(), this.numero()) ?? null;
  }

  passwordsCoinciden(): boolean {
    return this.password() === this.confirmarPassword();
  }

  /** Errores de cada dato personal para el bloque compartido (DEC-073). */
  erroresPersona(): Partial<Record<CampoPersona, string>> {
    return {
      numeroIdentificacion: this.numero().trim() !== '' ? this.errorDocumento() ?? '' : '',
      primerNombre: getPersonNameError(this.primerNombre(), 'Primer Nombre') ?? '',
      segundoNombre: getPersonNameError(this.segundoNombre(), 'Segundo Nombre') ?? '',
      primerApellido: getPersonNameError(this.primerApellido(), 'Primer Apellido') ?? '',
      segundoApellido: getPersonNameError(this.segundoApellido(), 'Segundo Apellido') ?? '',
    };
  }

  alCambiarDato(cambio: CambioDatoPersona): void {
    const destinos = {
      tipoIdentificacionId: this.tipoId,
      numeroIdentificacion: this.numero,
      primerNombre: this.primerNombre,
      segundoNombre: this.segundoNombre,
      primerApellido: this.primerApellido,
      segundoApellido: this.segundoApellido,
      correo: this.correo,
    };
    destinos[cambio.campo].set(cambio.valor);
  }

  /** DEC-073: formato de nombres y apellidos (sin números ni signos); null si todos son válidos o están vacíos. */
  errorNombres(): string | null {
    return (
      getPersonNameError(this.primerNombre(), 'Primer Nombre') ??
      getPersonNameError(this.segundoNombre(), 'Segundo Nombre') ??
      getPersonNameError(this.primerApellido(), 'Primer Apellido') ??
      getPersonNameError(this.segundoApellido(), 'Segundo Apellido')
    );
  }

  /** TD-006: el documento es texto de 4 a 20 caracteres (letras A-Z y dígitos); viaja normalizado (recortado y en mayúsculas). */
  errorDocumento(): string | null {
    const r = parseIdentificationNumber(this.numero());
    return r.valid ? null : r.error;
  }

  /** DEC-078: en un grupo compartido la cuenta nueva necesita el programa del estudiante. */
  programaListo(): boolean {
    return this.programasElegibles().length === 0 || this.programaId() !== '';
  }

  formularioCompleto(): boolean {
    return (
      this.programaListo() &&
      this.tipoId() !== '' &&
      this.errorDocumento() === null &&
      this.errorNombres() === null &&
      this.primerNombre().trim() !== '' &&
      this.primerApellido().trim() !== '' &&
      this.correo().trim() !== '' &&
      this.passwordLongitudValida() &&
      this.passwordPoliticaError() === null &&
      this.passwordsCoinciden()
    );
  }

  registrar(): void {
    if (!this.credencial || !this.formularioCompleto()) {
      return;
    }
    const payload: RegistroMatriculaQrPayload = {
      ...this.credencial,
      idTipoIdentificacion: this.tipoId(),
      numeroIdentificacion: normalizarNumeroIdentificacion(this.numero()),
      primerNombre: this.primerNombre().trim(),
      segundoNombre: this.segundoNombre().trim() || undefined,
      primerApellido: this.primerApellido().trim(),
      segundoApellido: this.segundoApellido().trim() || undefined,
      correo: this.correo().trim(),
      password: this.password(),
      idPrograma: this.programaId() || undefined,
    };
    this.mensaje.set('');
    this.estado.set('ENVIANDO');
    this.matriculaQr.registrar(payload).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resultado) => {
        this.usuario.set(resultado.usuario);
        this.correoRegistrado.set(payload.correo);
        this.descartarDatos();
        this.estado.set('EXITO');
      },
      error: (error: unknown) => {
        this.mensaje.set(getApiErrorMessage(error));
        this.estado.set('REGISTRO');
      },
    });
  }

  /** Estudiante con sesion abierta: confirma la matricula con la credencial en memoria (token o PIN). */
  matricularConSesion(): void {
    const credencial = this.credencial;
    if (!credencial) {
      return;
    }
    this.mensaje.set('');
    this.estado.set('ENVIANDO');
    const envio = this.programaId()
      ? this.matriculaQr.matricularAutenticado(credencial, this.programaId())
      : this.matriculaQr.matricularAutenticado(credencial);
    envio.pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (resultado) => {
        this.mensajeExito.set(getApiSuccessMessage(resultado, 'Quedaste matriculado en el grupo.'));
        this.descartarDatos();
        this.estado.set('EXITO_SESION');
      },
      error: (error: unknown) => {
        this.mensaje.set(getApiErrorMessage(error));
        this.estado.set('CURSO');
      },
    });
  }

  /** Con cuenta existente: inicia sesion y se matricula en el portal (preservando token o PIN). */
  yaTengoCuenta(): void {
    let returnUrl = '/app/estudiante/materias';
    if (this.credencial?.token) {
      returnUrl = `/app/estudiante/materias?t=${encodeURIComponent(this.credencial.token)}`;
    } else if (this.credencial?.pin) {
      returnUrl = `/app/estudiante/materias?matricula=${encodeURIComponent(this.credencial.pin)}`;
    }
    // DEC-078: el programa ya elegido viaja en el returnUrl para preseleccionarlo al volver del login.
    if (this.programaId()) {
      returnUrl += `${returnUrl.includes('?') ? '&' : '?'}programa=${encodeURIComponent(this.programaId())}`;
    }
    void this.router.navigate(['/login'], {
      queryParams: { returnUrl },
    });
  }

  reiniciar(): void {
    this.credencial = null;
    this.mensaje.set('');
    this.pin.set('');
    this.estado.set('PIN');
  }

  private validar(credencial: CredencialMatricula): void {
    this.credencial = credencial;
    this.mensaje.set('');
    this.estado.set('VALIDANDO');
    this.matriculaQr.validar(credencial).pipe(takeUntilDestroyed(this.destroyRef)).subscribe({
      next: (curso) => {
        this.curso.set(curso);
        this.programaId.set('');
        // TD-119: sin preselección; el usuario elige el tipo de documento.
        this.tipoId.set('');
        this.estado.set('CURSO');
      },
      error: (error: unknown) => {
        this.credencial = null;
        this.mensaje.set(getApiErrorMessage(error));
        this.estado.set(credencial.token ? 'ERROR' : 'PIN');
      },
    });
  }

  private descartarDatos(): void {
    this.credencial = null;
    this.password.set('');
    this.confirmarPassword.set('');
    this.pin.set('');
  }
}
