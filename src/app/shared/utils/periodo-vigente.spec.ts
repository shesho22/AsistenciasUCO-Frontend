import { PeriodoAcademicoItem } from '../../core/models/role-management.model';
import { periodoVigenteId } from './periodo-vigente';

describe('periodoVigenteId', () => {
  const periodo = (id: string, estado: PeriodoAcademicoItem['estado']): PeriodoAcademicoItem =>
    ({ id, codigo: id, nombre: id, fechaInicio: '2026-01-01', fechaFin: '2026-06-01', estado });

  it('devuelve el período que la base marca ACTIVO', () => {
    expect(periodoVigenteId([periodo('a', 'CERRADO'), periodo('b', 'ACTIVO'), periodo('c', 'PLANEACION')])).toBe('b');
  });

  it('sin período en curso (o sin períodos) devuelve vacío: se muestran todos', () => {
    expect(periodoVigenteId([periodo('a', 'CERRADO'), periodo('c', 'PLANEACION')])).toBe('');
    expect(periodoVigenteId([])).toBe('');
  });
});
