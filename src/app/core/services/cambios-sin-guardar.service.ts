import { Injectable, computed, signal } from '@angular/core';

/**
 * Registro, en memoria, de las pantallas que tienen cambios sin guardar (p. ej. marcas de asistencia sin enviar).
 * Lo consulta `AuthService` para no mandar la página al proveedor de identidad (renovación por redirección completa)
 * mientras el usuario podría perder lo marcado. No guarda nada en storage.
 */
@Injectable({ providedIn: 'root' })
export class CambiosSinGuardarService {
  private readonly porClave = signal<Readonly<Record<string, number>>>({});

  /** `true` si alguna pantalla registró al menos un cambio sin guardar. */
  readonly hayCambios = computed(() => Object.values(this.porClave()).some((cantidad) => cantidad > 0));

  /** Registra (o limpia con 0) la cantidad de cambios sin guardar de una pantalla identificada por `clave`. */
  registrar(clave: string, cantidad: number): void {
    const actual = this.porClave();
    if ((actual[clave] ?? 0) === cantidad) return;
    if (cantidad <= 0) {
      const { [clave]: _descartada, ...resto } = actual;
      this.porClave.set(resto);
      return;
    }
    this.porClave.set({ ...actual, [clave]: cantidad });
  }
}
