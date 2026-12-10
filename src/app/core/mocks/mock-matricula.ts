/**
 * TD-112: estado de matricula del simulador con la forma del backend real. El directorio del mock guarda `ACTIVO`/`INACTIVO`,
 * pero el backend entrega el codigo `A`/`I` (`codigoEstado`) y el nombre institucional (`nombreEstado`).
 */
export function codigoMatriculaMock(estado: string): 'A' | 'I' {
  return estado === 'ACTIVO' || estado === 'A' ? 'A' : 'I';
}

export function nombreMatriculaMock(estado: string): 'Activo' | 'Inactivo' {
  return codigoMatriculaMock(estado) === 'A' ? 'Activo' : 'Inactivo';
}
