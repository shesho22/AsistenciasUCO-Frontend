const ALLOWED_SPECIAL_CHARS = '!@#$%^&*()_+-=%';

/** TD-006: el número de identificación es texto de 4 a 20 caracteres (solo A-Z y 0-9), igual que en BD y backend. */
export const IDENTIFICACION_MIN_LENGTH = 4;
export const IDENTIFICACION_MAX_LENGTH = 20;
const IDENTIFICACION_FORMATO = /^[A-Za-z0-9]{4,20}$/;

export type IdentificationNumberResult =
  | { valid: true; value: string }
  | { valid: false; error: string };

/** Quita espacios de los extremos y pasa a mayúsculas: la forma en que se envía y se guarda. */
export function normalizarNumeroIdentificacion(input: string | null | undefined): string {
  return (input ?? '').trim().toUpperCase();
}

/**
 * TD-006B: regla de formato del número según el tipo de documento (viene de GET /tipos-identificacion).
 * La BD es la que decide; en el cliente solo sirve de ayuda antes de enviar.
 */
export interface ReglaNumeroIdentificacion {
  tipoIdentificacion?: string;
  admiteLetras?: boolean | null;
  longitudMinima?: number | null;
  longitudMaxima?: number | null;
}

/** Regla del tipo con ese id dentro de la lista cargada (undefined si no se conoce). */
export function reglaDeTipo<T extends { id: string } & ReglaNumeroIdentificacion>(
  tipos: readonly T[] | null | undefined,
  idTipo: string | null | undefined
): T | undefined {
  return idTipo ? (tipos ?? []).find((t) => t.id === idTipo) : undefined;
}

function errorReglaDeTipo(valor: string, regla: ReglaNumeroIdentificacion | null | undefined): string | null {
  if (!regla || regla.admiteLetras == null || regla.longitudMinima == null || regla.longitudMaxima == null) {
    return null;
  }
  const tipo = regla.tipoIdentificacion ? ` (${regla.tipoIdentificacion})` : '';
  if (!regla.admiteLetras && !/^[0-9]+$/.test(valor)) {
    return `Para este tipo de documento${tipo} el número solo admite dígitos.`;
  }
  if (valor.length < regla.longitudMinima || valor.length > regla.longitudMaxima) {
    return `Para este tipo de documento${tipo} el número debe tener entre ${regla.longitudMinima} y ${regla.longitudMaxima} caracteres.`;
  }
  return null;
}

export function parseIdentificationNumber(
  input: string,
  regla?: ReglaNumeroIdentificacion | null
): IdentificationNumberResult {
  const recortado = (input ?? '').trim();

  if (!recortado) {
    return {
      valid: false,
      error: 'El campo Número de Identificación es obligatorio.',
    };
  }

  // Se valida antes de subir a mayúsculas para no aceptar caracteres que cambian al normalizar (p. ej. "ß").
  if (!IDENTIFICACION_FORMATO.test(recortado)) {
    return {
      valid: false,
      error: 'El número de identificación debe tener entre 4 y 20 caracteres, solo letras y números, sin espacios.',
    };
  }

  const errorTipo = errorReglaDeTipo(recortado, regla);
  if (errorTipo) {
    return { valid: false, error: errorTipo };
  }

  return { valid: true, value: recortado.toUpperCase() };
}

export function getPasswordValidationError(
  password: string,
  identificationNumber: string
): string | undefined {
  if (!password) {
    return 'El campo Contraseña es obligatorio.';
  }

  if (password.length < 8) {
    return 'El campo Contraseña debe tener más de 8 caracteres.';
  }

  if (password.length > 255) {
    return 'El campo Contraseña debe tener menos de 255 caracteres.';
  }

  if (/\s/.test(password)) {
    return 'El campo Contraseña no debe contener espacios en blanco.';
  }

  if (!/\p{Lu}/u.test(password)) {
    return 'El campo Contraseña debe incluir al menos una letra mayúscula (A-Z).';
  }

  if (!/\p{Ll}/u.test(password)) {
    return 'El campo Contraseña debe incluir al menos una letra minúscula (a-z).';
  }

  if (!/\p{Nd}/u.test(password)) {
    return 'El campo Contraseña debe incluir al menos un número (0-9).';
  }

  const hasAllowedSpecialCharacter = Array.from(password).some((character) =>
    ALLOWED_SPECIAL_CHARS.includes(character)
  );

  if (!hasAllowedSpecialCharacter) {
    return 'El campo Contraseña debe incluir al menos un carácter especial permitido (!@#$%^&*()_+-=%).';
  }

  if (password === identificationNumber.trim()) {
    return 'El campo Contraseña no debe ser igual al número de identificación.';
  }

  return undefined;
}

export function validateInstitutionalEmail(email: string): { valid: boolean; error?: string } {
  const normalized = (email || '').trim();
  if (!normalized) {
    return { valid: false, error: 'El campo Correo Institucional es obligatorio.' };
  }
  const emailRegex = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
  if (!emailRegex.test(normalized)) {
    return {
      valid: false,
      error: 'El campo Correo Institucional debe tener un formato válido (ej. usuario@uco.edu.co).',
    };
  }
  return { valid: true };
}
