import { CourseService } from './course.service';
import { CoordinatorManagementService } from './coordinator-management.service';
import { GroupService } from './group.service';
import { StudentService } from './student.service';

/**
 * DEUDA-001 P4a, TD-114: métodos sin llamadores y duplicados que no deben seguir en los servicios.
 *
 * - `CourseService.getDeanCourses` (el decano usa `getDeanCoursesPage`) y
 *   `CoordinatorManagementService.getEstudiantesDirectorio` (la app usa `getEstudiantesDirectorioPagina`) no tienen
 *   llamadores fuera de su servicio.
 * - `getStudentsByGroup` debe existir una sola vez. El dueño es `StudentService`, que ya concentra el padrón del grupo
 *   (`getPadronGrupoPagina`); `GroupService` solo conserva lo propio del grupo.
 */
describe('DEUDA-001 P4a TD-114: servicios sin métodos muertos ni duplicados', () => {
  it('CourseService ya no expone getDeanCourses (el listado del decano es paginado: getDeanCoursesPage)', () => {
    expect('getDeanCourses' in CourseService.prototype).withContext('getDeanCourses sin llamadores').toBeFalse();
    expect('getDeanCoursesPage' in CourseService.prototype).withContext('la ruta vigente se conserva').toBeTrue();
  });

  it('CoordinatorManagementService ya no expone getEstudiantesDirectorio (queda getEstudiantesDirectorioPagina)', () => {
    expect('getEstudiantesDirectorio' in CoordinatorManagementService.prototype)
      .withContext('getEstudiantesDirectorio sin llamadores').toBeFalse();
    expect('getEstudiantesDirectorioPagina' in CoordinatorManagementService.prototype)
      .withContext('la ruta vigente se conserva').toBeTrue();
  });

  it('getStudentsByGroup existe una sola vez: en StudentService y no en GroupService', () => {
    const duenos = [
      ['GroupService', GroupService.prototype],
      ['StudentService', StudentService.prototype],
    ].filter(([, prototipo]) => 'getStudentsByGroup' in (prototipo as object)).map(([nombre]) => nombre);

    expect(duenos).toEqual(['StudentService']);
  });
});
