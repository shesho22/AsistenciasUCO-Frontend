import { TipoPlantillaAdminDto } from '../../../core/services/admin-email-notification.service';

/** Texto que identifica a un tipo de plantilla: la descripción del servicio o, sin ella, el código del tipo. */
export function etiquetaPlantilla(plantilla: Pick<TipoPlantillaAdminDto, 'tipo' | 'descripcion'>): string {
  const descripcion = plantilla.descripcion?.trim();
  return descripcion ? descripcion : plantilla.tipo;
}
