import { PeriodoAcademicoItem } from '../../core/models/role-management.model';

/**
 * Id del período vigente que ya resolvió la base (estado ACTIVO); vacío si no hay uno en curso (se muestran todos). El cliente no
 * calcula la vigencia con fechas ni con su reloj.
 */
export function periodoVigenteId(periodos: readonly PeriodoAcademicoItem[]): string {
  return periodos.find((p) => p.estado === 'ACTIVO')?.id ?? '';
}
