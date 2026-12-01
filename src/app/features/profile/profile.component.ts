import { Component, OnInit, inject, signal, computed, effect, untracked, ChangeDetectionStrategy } from '@angular/core';
import { Location } from '@angular/common';
import { Router } from '@angular/router';
import { AuthService, NOMBRE_MARCADOR_SESION } from '../../core/services/auth.service';
import { TEXTO_CARGANDO } from '../../core/utils/cifra-indicador';
import { UserRole } from '../../core/models/user.model';
import { BadgeComponent, BadgeVariant } from '../../shared/components/badge/badge.component';
import { ButtonComponent } from '../../shared/components/button/button.component';
import { AvatarComponent } from '../../shared/components/avatar/avatar.component';
import { ProfileLinksComponent } from './components/profile-links.component';
import { PerfilInstitucionalStore, TEXTO_SIN_REGISTRAR } from './perfil-institucional.store';

@Component({
    selector: 'app-profile',
    changeDetection: ChangeDetectionStrategy.OnPush,
    // APP-06: un solo estado de perfil institucional por pantalla, compartido con <app-profile-links>.
    providers: [PerfilInstitucionalStore],
    imports: [
    BadgeComponent,
    ButtonComponent,
    AvatarComponent,
    ProfileLinksComponent
],
    template: `
    <div class="space-y-4 animate-fade-in">
      <!-- Barra Superior de Navegación "Atrás" -->
      <div class="superficie flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 p-3 sm:p-4">
        <div class="flex items-center gap-3">
          <app-button variant="secondary" size="sm" (click)="goBack()">
            <svg class="w-4 h-4 mr-1.5 shrink-0" fill="none" stroke="currentColor" viewBox="0 0 24 24">
              <path stroke-linecap="round" stroke-linejoin="round" stroke-width="2" d="M10 19l-7-7m0 0l7-7m-7 7h18" />
            </svg>
            Volver
          </app-button>
          <div>
            <h1 class="font-serif font-bold text-xl sm:text-2xl text-warm-900 leading-tight">
              Mi Perfil Institucional
            </h1>
            <p class="text-xs text-warm-500">
              Administra tu información personal, datos de contacto y revisa tus credenciales académicas.
            </p>
          </div>
        </div>

        <div class="flex items-center gap-2 self-end sm:self-auto">
          <app-badge [variant]="getRoleBadgeVariant(currentRole())" size="md">
            {{ currentRole() }}
          </app-badge>
        </div>
      </div>

      <!-- Layout Bento del Perfil -->
      <div class="grid grid-cols-1 lg:grid-cols-3 gap-3 items-start">
        <!-- Columna 1: Tarjeta de Resumen Visual e Identidad -->
        <div class="lg:col-span-1 space-y-4">
          <div class="superficie p-3 sm:p-4 text-center space-y-3">
            <!-- Icono con la Letra del Nombre (Reactivo en tiempo real) -->
            <div class="flex justify-center">
              <app-avatar [name]="computedFullName()" size="xl"></app-avatar>
            </div>

            <div>
              <h2 class="font-serif font-bold text-xl text-warm-900 leading-tight" data-testid="perfil-resumen-nombre">
                {{ computedFullName() }}
              </h2>
              <p class="text-xs text-primary-800 font-semibold mt-0.5" data-testid="perfil-resumen-correo">
                {{ correoVisible() }}
              </p>
              <p class="text-[11px] text-warm-500 mt-1">
                {{ user()?.department }}
              </p>
            </div>

            <div class="p-3 bg-warm-50 rounded-xl border border-warm-200/80 text-left space-y-2 text-xs">
              <div class="flex items-center justify-between">
                <span class="text-warm-500">Institución:</span>
                <span class="font-bold text-warm-900">{{ user()?.institutionName || 'UCO' }}</span>
              </div>
              <div class="flex items-center justify-between">
                <span class="text-warm-500">Documento:</span>
                <span class="font-mono font-semibold text-warm-800" data-testid="perfil-resumen-documento">{{ identificacion().documento }}</span>
              </div>
            </div>
          </div>
        </div>

        <!-- Columna 2: Información Personal e Institucional -->
        <div class="lg:col-span-2 space-y-4">
          <form class="space-y-3">
            <!-- Bloque 1: Datos Personales (Modo Consulta) -->
            <div class="superficie p-3 sm:p-4 space-y-3">
              <div class="border-b border-warm-100 pb-2 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2">
                <div>
                  <h3 class="font-serif font-bold text-base text-warm-900">
                    Información Personal y de Contacto
                  </h3>
                  <p class="text-xs text-warm-500">
                    Datos personales registrados actualmente en tu expediente institucional.
                  </p>
                </div>

                <span class="text-[11px] font-semibold text-warm-600 bg-warm-100 px-2.5 py-1 rounded-full border border-warm-200">
                  Modo Consulta
                </span>
              </div>

              <!-- Modo Consulta: HU006 es solo lectura -->
              <div class="grid grid-cols-2 xl:grid-cols-4 gap-2">
                <div class="bg-warm-50/70 p-2.5 rounded-xl border border-warm-200/80">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold tracking-wider">Primer Nombre</span>
                  <span class="font-bold text-warm-900 text-sm mt-0.5 block">{{ formModel.primerNombre || '—' }}</span>
                </div>

                <div class="bg-warm-50/70 p-2.5 rounded-xl border border-warm-200/80">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold tracking-wider">Segundo Nombre</span>
                  <span class="font-semibold text-warm-900 text-sm mt-0.5 block">{{ formModel.segundoNombre || '—' }}</span>
                </div>

                <div class="bg-warm-50/70 p-2.5 rounded-xl border border-warm-200/80">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold tracking-wider">Primer Apellido</span>
                  <span class="font-bold text-warm-900 text-sm mt-0.5 block">{{ formModel.primerApellido || '—' }}</span>
                </div>

                <div class="bg-warm-50/70 p-2.5 rounded-xl border border-warm-200/80">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold tracking-wider">Segundo Apellido</span>
                  <span class="font-semibold text-warm-900 text-sm mt-0.5 block">{{ formModel.segundoApellido || '—' }}</span>
                </div>
              </div>
            </div>

            <!-- Bloque 2: Información Institucional (Solo Lectura) -->
            <div class="superficie p-3 sm:p-4 space-y-3">
              <div class="border-b border-warm-100 pb-2 flex items-center justify-between gap-2">
                <div>
                  <h3 class="font-serif font-bold text-base text-warm-900">
                    Datos Institucionales y de Acceso
                  </h3>
                  <p class="text-xs text-warm-500">
                    Información asignada por la Dirección de Admisiones y Registro Académico.
                  </p>
                </div>
                <span class="text-[11px] font-semibold text-warm-500 bg-warm-100 px-2.5 py-1 rounded-full border border-warm-200">
                  Solo Lectura
                </span>
              </div>

              <div class="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-2 text-xs">
                <div class="bg-warm-50 p-3 rounded-xl border border-warm-200/70">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold">Correo Institucional</span>
                  <span class="font-semibold text-warm-900 font-mono text-xs" data-testid="perfil-correo-institucional">{{ correoVisible() }}</span>
                </div>

                <div class="bg-warm-50 p-3 rounded-xl border border-warm-200/70">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold">Tipo de Identificación</span>
                  <span class="font-semibold text-warm-900 text-xs" data-testid="perfil-tipo-identificacion">{{ identificacion().tipo }}</span>
                </div>

                <div class="bg-warm-50 p-3 rounded-xl border border-warm-200/70">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold">Número de Identificación</span>
                  <span class="font-semibold text-warm-900 font-mono text-xs" data-testid="perfil-numero-identificacion">{{ identificacion().numero }}</span>
                </div>

                <div class="bg-warm-50 p-3 rounded-xl border border-warm-200/70">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold">Dependencia / Departamento</span>
                  <span class="font-semibold text-warm-900 text-xs">{{ user()?.department }}</span>
                </div>

                <div class="bg-warm-50 p-3 rounded-xl border border-warm-200/70">
                  <span class="text-warm-500 block text-[10px] uppercase font-bold">Rol en el Sistema</span>
                  <span class="font-bold text-primary-800 text-xs">{{ currentRole() }}</span>
                </div>
              </div>
            </div>

          </form>

          <!-- HU006: expediente y vinculos institucionales leidos de la DB (GET /usuarios/perfil) -->
          <app-profile-links />
        </div>
      </div>
    </div>
  `
})
export class ProfileComponent implements OnInit {
  private readonly authService = inject(AuthService);
  private readonly location = inject(Location);
  private readonly router = inject(Router);
  private readonly perfilStore = inject(PerfilInstitucionalStore);

  user = this.authService.currentUser;
  /** APP-06: documento leido solo del GET institucional; nunca del token. */
  identificacion = this.perfilStore.identificacion;

  currentRole = computed<UserRole>(() => {
    const role = this.user()?.role;
    return (role || 'DOCENTE') as UserRole;
  });

  formModel = {
    primerNombre: '',
    segundoNombre: '',
    primerApellido: '',
    segundoApellido: '',
  };

  /** Nombres vigentes en pantalla: los del perfil institucional, o los de la sesión mientras este no llega. */
  private readonly nombresVisibles = signal({ ...this.formModel });

  computedFullName = computed(() => {
    const n = this.nombresVisibles();
    const fn = [n.primerNombre, n.segundoNombre, n.primerApellido, n.segundoApellido].filter(Boolean).join(' ');
    const nombre = fn.trim() || this.perfilStore.perfil()?.nombreCompleto || this.user()?.name || 'Usuario';
    // H-76: el marcador de la sesión («Usuario Institucional») no es un nombre real; mientras llega el perfil se dice que carga.
    return nombre === NOMBRE_MARCADOR_SESION && !this.perfilStore.perfil() && this.perfilStore.cargando() ? TEXTO_CARGANDO : nombre;
  });

  correoVisible = computed(() => {
    const perfil = this.perfilStore.perfil();
    return perfil ? perfil.correo || TEXTO_SIN_REGISTRAR : this.user()?.email;
  });

  constructor() {
    // Al llegar el perfil institucional, el formulario de consulta toma sus nombres (salvo edición en curso).
    effect(() => {
      if (this.perfilStore.perfil()) {
        untracked(() => this.resetForm());
      }
    });
  }

  ngOnInit(): void {
    this.resetForm();
    // El GET se hace aquí, con PerfilService, no con AuthService.fetchProfileFromBackend (bandera obsoleta).
    this.perfilStore.cargar();
  }

  resetForm(): void {
    const current = this.perfilStore.perfil() ?? this.user();
    if (current) {
      this.formModel = {
        primerNombre: current.primerNombre || '',
        segundoNombre: current.segundoNombre || '',
        primerApellido: current.primerApellido || '',
        segundoApellido: current.segundoApellido || '',
      };
      this.nombresVisibles.set({ ...this.formModel });
    }
  }

  goBack(): void {
    if (window.history.length > 1) {
      this.location.back();
    } else {
      void this.router.navigate(['/app/dashboard']);
    }
  }

  getRoleBadgeVariant(role: UserRole): BadgeVariant {
    switch (role) {
      case 'ADMINISTRADOR':
        return 'danger';
      case 'DECANO':
        return 'info';
      case 'COORDINADOR':
        return 'warning';
      case 'DOCENTE':
        return 'info';
      case 'ESTUDIANTE':
        return 'success';
      default:
        return 'neutral';
    }
  }
}
