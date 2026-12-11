import type { MockedObject } from 'vitest';
import { ComponentFixture, DeferBlockState, TestBed } from '@angular/core/testing';
import { By } from '@angular/platform-browser';
import { ActivatedRoute, convertToParamMap } from '@angular/router';
import { provideHttpClient, withXhr } from '@angular/common/http';
import { provideHttpClientTesting } from '@angular/common/http/testing';
import { of } from 'rxjs';
import { StudentCoursesComponent } from './student-courses.component';
import { StudentCoursesListComponent } from './components/student-courses-list.component';
import { StudentCourseDetailComponent } from './components/student-course-detail.component';
import { StudentClaimFormComponent } from './components/student-claim-form.component';
import { StudentMatriculaCodigoModalComponent } from './components/modals/student-matricula-codigo-modal.component';
import { StudentAsistenciaPinModalComponent } from './components/modals/student-asistencia-pin-modal.component';
import { MatriculaQrService } from '../../../core/services/matricula-qr.service';
import { StudentManagementService } from '../../../core/services/student-management.service';
import { AttendanceClaimService } from '../../../core/services/attendance-claim.service';
import { AuthService } from '../../../core/services/auth.service';
import { ConsultasTransversalesService } from '../../../core/services/consultas-transversales.service';
import { ToastService } from '../../../shared/components/toast/toast.component';
import { crearMateria, crearSesion } from '../../../core/testing/student-portal.fixtures';

describe('StudentCoursesComponent (vistas y modales conducidos por sus subcomponentes)', () => {
  let fixture: ComponentFixture<StudentCoursesComponent>;
  let component: StudentCoursesComponent;
  let students: Record<string, ReturnType<typeof vi.fn>>;
  let claims: MockedObject<AttendanceClaimService>;
  let matriculas: { matricularAutenticado: ReturnType<typeof vi.fn> };
  let toast: MockedObject<ToastService>;

  const materia = crearMateria({ codigo: 'MAT1', nombre: 'Mate' });
  const sesionReclamable = crearSesion({ estadoAsistencia: 'AUSENTE', reclamable: true, numeroSesion: 4 });
  const pagina = (elementos: unknown[]) => ({ exitoso: true, elementos, numeroPagina: 1, tamanoPagina: 12, totalElementos: elementos.length, totalPaginas: 1 });

  async function resolverDefers(): Promise<void> {
    for (let i = 0; i < 3; i++) {
      fixture.detectChanges();
      for (const b of await fixture.getDeferBlocks()) await b.render(DeferBlockState.Complete);
    }
    fixture.detectChanges();
  }
  const hijo = <T>(tipo: new (...args: never[]) => T): T => fixture.debugElement.query(By.directive(tipo)).componentInstance as T;

  beforeEach(async () => {
    students = {
      getMaterias: vi.fn().mockReturnValue(of({ exitoso: true, datos: [materia] })),
      getMateriasPagina: vi.fn().mockReturnValue(of(pagina([materia]))),
      getResumenMaterias: vi.fn().mockReturnValue(of({ exitoso: true, datos: null })),
      invalidarCacheMaterias: vi.fn(),
    };
    claims = {
      getConfiguracionReclamos: vi.fn().mockReturnValue(of({ exitoso: true, datos: { maximoSoportes: 3, tamanioMaximoBytes: 5242880, tiposPermitidos: ['application/pdf'], limiteSubidasPorMinuto: 10, diasLimiteJustificacion: 5 } })),
      getSesionesPorMateria: vi.fn().mockReturnValue(of({ exitoso: true, datos: [sesionReclamable], total: 1 })),
      invalidarSesionesMateria: vi.fn(),
      eliminarReclamo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Reclamo retirado' })),
      subirSoporte: vi.fn().mockReturnValue(of({ exitoso: true, datos: { fileId: 'f-1', nombre: 'a.pdf', url: '/u', tamanio: 2048 } })),
      crearReclamo: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Radicado' })),
    } as unknown as MockedObject<AttendanceClaimService>;
    matriculas = { matricularAutenticado: vi.fn().mockReturnValue(of({ exitoso: true, mensajeUsuario: 'Matriculado' })) };
    toast = { success: vi.fn(), error: vi.fn(), warning: vi.fn(), info: vi.fn() } as unknown as MockedObject<ToastService>;

    TestBed.configureTestingModule({
      imports: [StudentCoursesComponent],
      providers: [
        provideHttpClient(withXhr()),
        provideHttpClientTesting(),
        { provide: StudentManagementService, useValue: students },
        { provide: AttendanceClaimService, useValue: claims },
        { provide: MatriculaQrService, useValue: matriculas },
        { provide: AuthService, useValue: { currentUser: () => ({ id: 'u-1', name: 'Ana', email: 'ana@uco.edu.co' }) } },
        { provide: ConsultasTransversalesService, useValue: { getCategoriasJustificacion: () => of({ exitoso: true, datos: [] }) } },
        { provide: ToastService, useValue: toast },
        { provide: ActivatedRoute, useValue: { snapshot: { queryParamMap: convertToParamMap({}) } } },
      ],
    });
    fixture = TestBed.createComponent(StudentCoursesComponent);
    component = fixture.componentInstance;
    fixture.detectChanges();
    await fixture.whenStable();
    fixture.detectChanges();
  });

  it('la lista: búsqueda con retardo, página, tamaño y reintento consultan los servicios', async () => {
    vi.useFakeTimers();
    try {
      const lista = hijo(StudentCoursesListComponent);
      students['getMateriasPagina'].mockClear();
      lista.busquedaChange.emit('arqui');
      await vi.advanceTimersByTimeAsync(400);
      expect(students['getMateriasPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ busqueda: 'arqui' }));
      lista.paginaChange.emit(2);
      expect(students['getMateriasPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ pagina: 2 }));
      lista.tamanoChange.emit(6);
      expect(students['getMateriasPagina']).toHaveBeenLastCalledWith(expect.objectContaining({ tamano: 6, pagina: 1 }));
      students['getResumenMaterias'].mockClear();
      lista.retry.emit();
      expect(students['getResumenMaterias']).toHaveBeenCalledTimes(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('abrir matrícula por código y registrar con PIN muestran sus modales; los modales se cierran', async () => {
    const lista = hijo(StudentCoursesListComponent);
    lista.openCodeEnrollment.emit();
    lista.registrarConPin.emit();
    expect(component.modalMatriculaGrupoVisible()).toBe(true);
    expect(component.modalAsistenciaPinVisible()).toBe(true);
    await resolverDefers();

    hijo(StudentMatriculaCodigoModalComponent).closed.emit();
    hijo(StudentAsistenciaPinModalComponent).closed.emit();
    expect(component.modalMatriculaGrupoVisible()).toBe(false);
    expect(component.modalAsistenciaPinVisible()).toBe(false);
  });

  it('el modal de matrícula envía el PIN, matricula, cierra y recarga las materias', async () => {
    component.abrirModalMatriculaGrupo();
    await resolverDefers();
    students['getMateriasPagina'].mockClear();
    hijo(StudentMatriculaCodigoModalComponent).submitted.emit('123456');
    expect(matriculas.matricularAutenticado).toHaveBeenCalledWith({ pin: '123456' });
    expect(toast.success).toHaveBeenCalledWith('Matriculado');
    expect(component.modalMatriculaGrupoVisible()).toBe(false);
    expect(students['invalidarCacheMaterias']).toHaveBeenCalled();
    expect(students['getMateriasPagina']).toHaveBeenCalled();
  });

  it('el modal de PIN de asistencia, al registrar, recarga las sesiones del detalle abierto', async () => {
    hijo(StudentCoursesListComponent).viewDetail.emit(materia);
    await resolverDefers();
    component.irARegistroConPin();
    await resolverDefers();
    claims.getSesionesPorMateria.mockClear();
    hijo(StudentAsistenciaPinModalComponent).registrado.emit({} as never);
    expect(claims.invalidarSesionesMateria).toHaveBeenCalledWith(materia.id);
    expect(claims.getSesionesPorMateria).toHaveBeenCalledTimes(1);
  });

  it('el detalle: tamaño, retiro de reclamo y volver a la lista', async () => {
    hijo(StudentCoursesListComponent).viewDetail.emit(materia);
    await resolverDefers();
    expect(component.vistaActual()).toBe('DETALLE');
    const detalle = hijo(StudentCourseDetailComponent);

    claims.getSesionesPorMateria.mockClear();
    detalle.tamanoCambiado.emit(30);
    expect(claims.getSesionesPorMateria).toHaveBeenLastCalledWith(materia.id, expect.objectContaining({ tamano: 30, pagina: 1 }));

    detalle.withdrawClaim.emit(crearSesion({ reclamoId: 'rec-1' }));
    expect(claims.eliminarReclamo).toHaveBeenCalledWith('rec-1');
    expect(toast.success).toHaveBeenCalledWith('Reclamo retirado');

    detalle.back.emit();
    expect(component.vistaActual()).toBe('LISTA');
    expect(component.selectedMateria()).toBeNull();
  });

  it('del detalle al formulario de reclamo por sesión y por toma, y de regreso con Volver', async () => {
    hijo(StudentCoursesListComponent).viewDetail.emit(materia);
    await resolverDefers();
    hijo(StudentCourseDetailComponent).startClaim.emit(sesionReclamable);
    await resolverDefers();
    expect(component.vistaActual()).toBe('RECLAMO');
    hijo(StudentClaimFormComponent).back.emit();
    await resolverDefers();
    expect(component.vistaActual()).toBe('DETALLE');

    const toma = { idToma: 't-1', numero: 1, estado: 'AUSENTE', reclamable: true } as never;
    hijo(StudentCourseDetailComponent).startClaimToma.emit({ sesion: sesionReclamable, toma });
    await resolverDefers();
    expect(component.vistaActual()).toBe('RECLAMO');
    expect(component.tomaReclamar()).toEqual(toma);
  });

  it('el formulario de reclamo: adjuntar, quitar y radicar llegan al servicio y regresan al detalle', async () => {
    hijo(StudentCoursesListComponent).viewDetail.emit(materia);
    await resolverDefers();
    hijo(StudentCourseDetailComponent).startClaim.emit(sesionReclamable);
    await resolverDefers();
    const form = hijo(StudentClaimFormComponent);

    form.adjuntar.emit(new File([new Uint8Array(8)], 'a.pdf', { type: 'application/pdf' }));
    expect(claims.subirSoporte).toHaveBeenCalledTimes(1);
    expect(component.archivosAdjuntos()).toHaveLength(1);
    form.quitar.emit(0);
    expect(component.archivosAdjuntos()).toHaveLength(0);

    const input = { files: [new File([new Uint8Array(8)], 'b.pdf', { type: 'application/pdf' })], value: 'x' } as unknown as HTMLInputElement;
    form.fileSelected.emit({ target: input } as unknown as Event);
    expect(claims.subirSoporte).toHaveBeenCalledTimes(2);
    form.removeFile.emit();
    expect(component.archivosAdjuntos()).toHaveLength(0);

    form.submitted.emit({ categoria: 'Otro' as never, justificacion: 'Estuve enfermo' });
    expect(claims.crearReclamo).toHaveBeenCalledWith(expect.objectContaining({ sesionId: sesionReclamable.id, justificacionSolicitud: 'Estuve enfermo' }), expect.any(String));
    expect(toast.success).toHaveBeenCalledWith('Radicado');
    expect(component.vistaActual()).toBe('DETALLE');
  });
});
