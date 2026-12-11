import { ChangeDetectionStrategy, Component, OnInit, computed, input, output, signal } from '@angular/core';
import { FormsModule } from '@angular/forms';
import { ModalComponent } from '../../../../shared/components/modal/modal.component';
import { FormFieldComponent } from '../../../../shared/components/form-field/form-field.component';
import { getSafeTextError } from '../../../../core/validation/form-fields.util';
import { DatosPersona, CambioDatoPersona, CampoPersona, DatosPersonaComponent } from '../../../../shared/components/datos-persona/datos-persona.component';
import { TipoIdentificacionItem } from '../../../../core/services/catalog.service';
import { normalizarNumeroIdentificacion, parseIdentificationNumber, reglaDeTipo } from '../../../../core/validation/request-form-validation.util';
import { getPersonNameError, getPersonNamesError, getStaffEmailError } from '../../../../core/validation/form-fields.util';
import { mensajeUi } from '../../../../core/messages/mensajes-ui';
import {
  CatalogoPrograma,
  CoordinadorConProgramaPayload,
  CoordinadorOpcion,
  ProgramaAcademico,
  ProgramaPayload,
} from '../../../../core/models/programa-academico.model';

const NOMBRE_MAXIMO = 50;

/** Alta (programa = null) y edición de un programa académico (HU076, HU077). */
@Component({
    selector: 'app-dean-programa-form-modal',
    changeDetection: ChangeDetectionStrategy.OnPush,
    imports: [FormsModule, ModalComponent, FormFieldComponent, DatosPersonaComponent],
    template: `
    <app-modal [isOpen]="true" [title]="esEdicion() ? 'Editar programa académico' : 'Nuevo programa académico'" (closed)="cancelar()">
      <form class="space-y-4" (ngSubmit)="enviar()">
        <app-form-field label="Nombre del programa" [required]="true" [errorMessage]="errorNombre()">
          <input
            name="nombre"
            type="text"
            maxlength="50"
            [ngModel]="nombre()"
            (ngModelChange)="nombre.set($event)"
            class="w-full px-3 py-2 bg-white border border-warm-200 rounded-xl text-sm"
          />
        </app-form-field>

        <app-form-field label="Tipo de programa" [required]="true" [errorMessage]="errorTipo()">
          <select name="tipo" [ngModel]="idTipoPrograma()" (ngModelChange)="idTipoPrograma.set($event)" class="w-full px-3 py-2 bg-white border border-warm-200 rounded-xl text-sm">
            <option value="">{{ tiposPrograma().length === 0 ? '-- No hay tipos de programa disponibles --' : '-- Selecciona un tipo --' }}</option>
            @for (t of tiposPrograma(); track t.id) {
              <option [value]="t.id">{{ t.nombre }}</option>
            }
          </select>
        </app-form-field>

        @if (sinCoordinadoresLibres()) {
          <fieldset class="space-y-3 p-3 rounded-2xl border border-warm-200 bg-warm-50/60" data-testid="coordinador-nuevo">
            <legend class="px-2 text-sm font-bold text-warm-800">Coordinador del programa</legend>
            <p class="text-xs text-warm-600">{{ avisoSinCoordinadores() }}</p>
            <app-datos-persona
              [datos]="persona()"
              [tiposIdentificacion]="tiposIdentificacion()"
              [errores]="erroresPersona()"
              placeholderCorreo="coordinador.programa@uco.edu.co"
              (cambio)="alCambiarDato($event)"
            />
          </fieldset>
        } @else {
          <app-form-field label="Coordinador" [required]="true" [errorMessage]="errorCoordinador()">
            <select name="coordinador" [ngModel]="idCoordinador()" (ngModelChange)="idCoordinador.set($event)" class="w-full px-3 py-2 bg-white border border-warm-200 rounded-xl text-sm">
              <option value="">{{ opcionesCoordinador().length === 0 ? '-- No hay coordinadores disponibles --' : '-- Selecciona un coordinador --' }}</option>
              @for (c of opcionesCoordinador(); track c.id) {
                <option [value]="c.id">{{ c.nombre }}</option>
              }
            </select>
          </app-form-field>
        }

        <div class="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <app-form-field label="Modalidad">
            <select name="modalidad" [ngModel]="idModalidad()" (ngModelChange)="idModalidad.set($event)" class="w-full px-3 py-2 bg-white border border-warm-200 rounded-xl text-sm">
              <option value="">Sin definir</option>
              @for (m of modalidades(); track m.id) {
                <option [value]="m.id">{{ m.nombre }}</option>
              }
            </select>
          </app-form-field>
          <app-form-field label="Jornada">
            <select name="jornada" [ngModel]="idJornada()" (ngModelChange)="idJornada.set($event)" class="w-full px-3 py-2 bg-white border border-warm-200 rounded-xl text-sm">
              <option value="">Sin definir</option>
              @for (j of jornadas(); track j.id) {
                <option [value]="j.id">{{ j.nombre }}</option>
              }
            </select>
          </app-form-field>
        </div>

        @if (error()) {
          <p class="text-xs font-semibold text-danger-600" role="alert">{{ error() }}</p>
        }

        <div class="flex justify-end gap-2">
          <button type="button" (click)="cancelar()" class="px-3.5 py-2 rounded-xl bg-warm-50 hover:bg-warm-100 text-xs font-semibold text-warm-700 border border-warm-200">
            Cancelar
          </button>
          <button type="submit" [disabled]="guardando()" class="px-3.5 py-2 rounded-xl bg-primary-700 hover:bg-primary-800 disabled:opacity-40 text-xs font-bold text-white">
            {{ esEdicion() ? 'Guardar cambios' : 'Crear programa' }}
          </button>
        </div>
      </form>
    </app-modal>
  `
})
export class DeanProgramaFormModalComponent implements OnInit {
  readonly programa = input<ProgramaAcademico | null>(null);
  readonly coordinadoresDisponibles = input<CoordinadorOpcion[]>([]);
  readonly tiposPrograma = input<CatalogoPrograma[]>([]);
  readonly modalidades = input<CatalogoPrograma[]>([]);
  readonly jornadas = input<CatalogoPrograma[]>([]);
  /** H-63: catalogo y dominio para registrar al coordinador cuando la facultad no tiene ninguno libre. */
  readonly tiposIdentificacion = input<readonly TipoIdentificacionItem[]>([]);
  readonly dominioCorreo = input<string | null>(null);
  readonly error = input<string>('');
  readonly guardando = input<boolean>(false);

  readonly guardar = output<ProgramaPayload>();
  /** H-63: alta combinada (coordinador nuevo + programa nuevo) cuando no hay coordinadores libres. */
  readonly guardarConCoordinador = output<CoordinadorConProgramaPayload>();
  readonly cerrar = output<void>();

  readonly nombre = signal('');
  readonly idTipoPrograma = signal('');
  readonly idCoordinador = signal('');
  readonly idModalidad = signal('');
  readonly idJornada = signal('');

  readonly esEdicion = computed(() => this.programa() !== null);
  readonly avisoSinCoordinadores = computed(() => mensajeUi('UI_DEAN_PROGRAMAS_GESTION_004'));

  /** H-63: en el alta, sin coordinadores libres el formulario pide los datos del coordinador en lugar del selector. */
  readonly sinCoordinadoresLibres = computed(() => !this.esEdicion() && this.opcionesCoordinador().length === 0);

  private readonly datosIngresados = signal<DatosPersona>({
    tipoIdentificacionId: '',
    numeroIdentificacion: '',
    primerNombre: '',
    segundoNombre: '',
    primerApellido: '',
    segundoApellido: '',
    correo: '',
  });

  /** En edición el coordinador actual sigue siendo elegible aunque ya no figure como disponible. */
  readonly opcionesCoordinador = computed<CoordinadorOpcion[]>(() => {
    const disponibles = this.coordinadoresDisponibles();
    const actual = this.programa();
    if (!actual || disponibles.some((c) => c.id === actual.idCoordinador)) {
      return disponibles;
    }
    return [...disponibles, { id: actual.idCoordinador, nombre: actual.nombreCoordinador ?? actual.idCoordinador }];
  });

  readonly valido = computed(() => {
    const nombre = this.nombre().trim();
    return (
      nombre.length > 0 &&
      nombre.length <= NOMBRE_MAXIMO &&
      getSafeTextError(nombre, 'Nombre del programa', { maxLength: NOMBRE_MAXIMO }) === null &&
      !!this.idTipoPrograma() &&
      (this.sinCoordinadoresLibres() ? this.personaValida() : !!this.idCoordinador())
    );
  });

  /** Datos del coordinador tal como los ingresó el usuario; el tipo de documento no se preselecciona (TD-119). */
  readonly persona = computed<DatosPersona>(() => this.datosIngresados());

  /** Mismas reglas del alta de coordinador (el backend sigue siendo la autoridad). */
  private personaValida(): boolean {
    const p = this.persona();
    return (
      !!p.tipoIdentificacionId &&
      parseIdentificationNumber(p.numeroIdentificacion, reglaDeTipo(this.tiposIdentificacion(), p.tipoIdentificacionId)).valid &&
      !!p.primerNombre.trim() &&
      !!p.primerApellido.trim() &&
      getPersonNamesError(p) === null &&
      getStaffEmailError(p.correo, this.dominioCorreo()) === null
    );
  }

  /** Mensaje bajo el campo de la persona; los obligatorios solo tras intentar guardar. */
  errorPersona(campo: CampoPersona): string {
    const p = this.persona();
    const vacio = (v: string) => !v.trim();
    switch (campo) {
      case 'primerNombre':
        return vacio(p.primerNombre) ? (this.intentado() ? 'El primer nombre es obligatorio.' : '') : getPersonNameError(p.primerNombre, 'Primer Nombre') ?? '';
      case 'segundoNombre':
        return getPersonNameError(p.segundoNombre, 'Segundo Nombre') ?? '';
      case 'primerApellido':
        return vacio(p.primerApellido) ? (this.intentado() ? 'El primer apellido es obligatorio.' : '') : getPersonNameError(p.primerApellido, 'Primer Apellido') ?? '';
      case 'segundoApellido':
        return getPersonNameError(p.segundoApellido, 'Segundo Apellido') ?? '';
      case 'tipoIdentificacionId':
        return this.intentado() && vacio(p.tipoIdentificacionId) ? 'Seleccione el tipo de documento.' : '';
      case 'numeroIdentificacion': {
        if (!this.intentado()) return '';
        const r = parseIdentificationNumber(p.numeroIdentificacion, reglaDeTipo(this.tiposIdentificacion(), p.tipoIdentificacionId));
        return r.valid ? '' : r.error;
      }
      case 'correo':
        return this.intentado() ? getStaffEmailError(p.correo, this.dominioCorreo()) ?? '' : '';
    }
  }

  readonly erroresPersona = computed<Partial<Record<CampoPersona, string>>>(() => {
    const campos: CampoPersona[] = ['tipoIdentificacionId', 'numeroIdentificacion', 'primerNombre', 'segundoNombre', 'primerApellido', 'segundoApellido', 'correo'];
    return Object.fromEntries(campos.map((c) => [c, this.errorPersona(c)]));
  });

  alCambiarDato(cambio: CambioDatoPersona): void {
    this.datosIngresados.update((p) => ({ ...p, [cambio.campo]: cambio.valor }));
  }

  /** Se activa al intentar guardar para mostrar bajo cada campo lo que falta (F-DEC-S03). */
  readonly intentado = signal(false);

  readonly errorNombre = computed(() => {
    const nombre = this.nombre().trim();
    // DEC-073: el formato (texto seguro) se avisa mientras se escribe; lo obligatorio, al intentar guardar.
    const formato = getSafeTextError(nombre, 'Nombre del programa', { maxLength: NOMBRE_MAXIMO });
    if (formato) return formato;
    if (!this.intentado()) return '';
    return nombre.length === 0 ? 'El nombre del programa es obligatorio.' : '';
  });
  readonly errorTipo = computed(() => (this.intentado() && !this.idTipoPrograma() ? 'Seleccione el tipo de programa.' : ''));
  readonly errorCoordinador = computed(() => (this.intentado() && !this.idCoordinador() ? 'Seleccione el coordinador del programa.' : ''));

  ngOnInit(): void {
    const p = this.programa();
    if (p) {
      this.nombre.set(p.nombre);
      this.idTipoPrograma.set(p.idTipoPrograma);
      this.idCoordinador.set(p.idCoordinador);
      this.idModalidad.set(p.idModalidad ?? '');
      this.idJornada.set(p.idJornada ?? '');
    }
  }

  enviar(): void {
    if (this.guardando()) return;
    this.intentado.set(true);
    if (!this.valido()) {
      return;
    }
    if (this.sinCoordinadoresLibres()) {
      this.emitirConCoordinador();
      return;
    }
    this.guardar.emit({
      nombre: this.nombre().trim(),
      idTipoPrograma: this.idTipoPrograma(),
      idCoordinador: this.idCoordinador(),
      idModalidad: this.idModalidad() || null,
      idJornada: this.idJornada() || null,
    });
  }

  private emitirConCoordinador(): void {
    const p = this.persona();
    const modalidad = this.idModalidad();
    const jornada = this.idJornada();
    this.guardarConCoordinador.emit({
      tipoIdentificacionId: p.tipoIdentificacionId,
      numeroIdentificacion: normalizarNumeroIdentificacion(p.numeroIdentificacion),
      primerNombre: p.primerNombre.trim(),
      segundoNombre: p.segundoNombre.trim(),
      primerApellido: p.primerApellido.trim(),
      segundoApellido: p.segundoApellido.trim(),
      correo: p.correo.trim(),
      idPrograma: null,
      programaNuevo: {
        nombre: this.nombre().trim(),
        idTipoPrograma: this.idTipoPrograma(),
        ...(modalidad ? { idModalidad: modalidad } : {}),
        ...(jornada ? { idJornada: jornada } : {}),
      },
    });
  }

  cancelar(): void {
    this.cerrar.emit();
  }
}
