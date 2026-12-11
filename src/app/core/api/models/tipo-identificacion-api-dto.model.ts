export interface TipoIdentificacionApiDto {
  id: string;
  tipoIdentificacion: string;
  nombre: string;
  /** TD-006B: regla de formato del número de este tipo (la aplica la BD; en el cliente solo es ayuda). */
  admiteLetras?: boolean | null;
  longitudMinima?: number | null;
  longitudMaxima?: number | null;
}
