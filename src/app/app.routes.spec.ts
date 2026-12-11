import { TestBed } from '@angular/core/testing';
import { Router, Routes, UrlTree, provideRouter } from '@angular/router';
import { routes } from './app.routes';
import { AuthService } from './core/services/auth.service';
import { roleGuard } from './core/guards/role.guard';
import { RUTA_SIN_ENTIDAD, coordinadorConProgramaGuard, decanoConFacultadGuard, esperarPerfilGuard, } from './core/guards/entidad-asignada.guard';

describe('application routes', () => {
    it('/app/asistencia autoriza exclusivamente DOCENTE', () => {
        const appRoute = routes.find((route) => route.path === 'app');
        const attendanceRoute = appRoute?.children?.find((route) => route.path === 'asistencia');

        expect(attendanceRoute?.data?.['roles']).toEqual(['DOCENTE']);
    });

    it('DECANO, ADMIN y ADMINISTRADOR no pueden abrir la pantalla operativa de registro', () => {
        const appRoute = routes.find((route) => route.path === 'app');
        const attendanceRoute = appRoute?.children?.find((route) => route.path === 'asistencia');
        const roles = attendanceRoute?.data?.['roles'] as string[];

        for (const role of ['DECANO', 'ADMINISTRADOR', 'COORDINADOR', 'ESTUDIANTE']) {
            expect(roles).not.toContain(role);
        }
    });

    it('B1-F-39 /app/admin/festivos ya no es una pantalla propia: el acceso del administrador vive en la pestaña de configuracion', () => {
        const appRoute = routes.find((route) => route.path === 'app');
        const festivos = appRoute?.children?.find((route) => route.path === 'admin/festivos');
        const configuracion = appRoute?.children?.find((route) => route.path === 'admin/configuracion');

        expect(festivos?.redirectTo).toBeDefined();
        expect(festivos?.loadComponent).toBeUndefined();
        expect(configuracion?.canActivate?.length).toBeGreaterThan(0);
        const roles = configuracion?.data?.['roles'] as string[];
        expect(roles).toContain('ADMINISTRADOR');
        for (const role of ['DOCENTE', 'ESTUDIANTE', 'COORDINADOR', 'DECANO']) {
            expect(roles).not.toContain(role);
        }
    });

    it('resuelve adecuadamente los componentes cargados de forma perezosa en todas las rutas', async () => {
        const resolverRutas = async (listaRutas: typeof routes) => {
            for (const ruta of listaRutas) {
                if (typeof ruta.loadComponent === 'function') {
                    const comp = await ruta.loadComponent();
                    expect(comp).toBeTruthy();
                }
                if (ruta.children && ruta.children.length > 0) {
                    await resolverRutas(ruta.children);
                }
            }
        };

        await resolverRutas(routes);
    });

    it('las rutas de solicitudes de ingreso fueron retiradas', async () => {
        const appRoute = routes.find((route) => route.path === 'app');
        expect(appRoute?.children?.some((r) => r.path === 'estudiante/solicitudes')).toBe(false);

        const auth = {
            isAuthenticated: vi.fn().mockName("AuthService.isAuthenticated"),
            initializeSessionOnce: vi.fn().mockName("AuthService.initializeSessionOnce"),
            hasPendingAuthenticationRedirect: vi.fn().mockName("AuthService.hasPendingAuthenticationRedirect")
        };
        auth.isAuthenticated.mockReturnValue(false);
        auth.initializeSessionOnce.mockResolvedValue(false);
        auth.hasPendingAuthenticationRedirect.mockReturnValue(false);

        TestBed.configureTestingModule({
            providers: [provideRouter(routes), { provide: AuthService, useValue: auth }],
        });
        const router = TestBed.inject(Router);
        await router.navigateByUrl('/app/estudiante/solicitudes');
        expect(router.url).toContain('/login');
    });

    describe('CULM-001 simplificación del decano y del coordinador', () => {
        const hijas = () => routes.find((route) => route.path === 'app')?.children ?? [];
        const ruta = (path: string) => hijas().find((route) => route.path === path);

        for (const dest of ['decano/mi-facultad', 'decano/seguimiento', 'decano/directorio']) {
            it(`${dest} exige sesión, autoriza solo al DECANO y carga de forma diferida`, () => {
                const r = ruta(dest);
                expect(r?.canActivate?.length).toBeGreaterThan(0);
                expect(r?.data?.['roles']).toEqual(['DECANO']);
                expect(r?.loadChildren !== undefined || (r?.children?.length ?? 0) > 0).toBe(true);
            });
        }

        for (const dest of ['coordinador/programa', 'coordinador/asistencia', 'coordinador/indicadores']) {
            it(`${dest} autoriza solo al COORDINADOR`, () => {
                const r = ruta(dest);
                expect(r?.canActivate?.length).toBeGreaterThan(0);
                expect(r?.data?.['roles']).toEqual(['COORDINADOR']);
            });
        }

        const decanoAntiguas: Array<[
            string,
            string
        ]> = [
            ['decano/facultad', 'decano/mi-facultad/programas'],
            ['decano/estructura', 'decano/mi-facultad/programas'],
            ['decano/programas', 'decano/mi-facultad/programas'],
            ['decano/coordinadores', 'decano/mi-facultad/coordinadores'],
            ['decano/areas', 'decano/mi-facultad/areas'],
            ['decano/infraestructura', 'decano/mi-facultad/areas'],
            ['decano/indicadores', 'decano/seguimiento/indicadores'],
            ['decano/consolidado-asistencia', 'decano/seguimiento/consolidado'],
            ['decano/cronograma', 'decano/seguimiento/cronograma'],
            ['decano/docentes', 'decano/directorio/docentes'],
            ['decano/estudiantes', 'decano/directorio/estudiantes'],
            ['decano/asignaturas', 'decano/directorio/asignaturas'],
            ['decano/grupos', 'decano/directorio/grupos'],
        ];
        const coordinadorAntiguas: Array<[
            string,
            string
        ]> = [
            ['coordinador/grupos', 'coordinador/programa/grupos'],
            ['coordinador/materias', 'coordinador/programa/materias'],
            ['coordinador/docentes', 'coordinador/programa/docentes'],
            ['coordinador/periodos', 'coordinador/programa/periodos'],
            ['coordinador/asistencias', 'coordinador/asistencia'],
            ['coordinador/consolidado-asistencia', 'coordinador/asistencia'],
        ];
        for (const [antigua, destino] of [...decanoAntiguas, ...coordinadorAntiguas]) {
            it(`${antigua} solo redirige a ${destino}`, () => {
                const r = ruta(antigua);
                expect(r?.redirectTo).toBe(destino);
                expect(r?.pathMatch).toBe('full');
                expect(r?.loadComponent).toBeUndefined();
            });
        }

        it('las rutas que conviven con los nuevos destinos se mantienen: periodos, revisiones, mallas y detalle de grupo', () => {
            for (const path of ['decano/periodos', 'decano/revisiones-cancelacion', 'decano/programas/:planId', 'decano/grupos/:grupoId',
                'coordinador/estudiantes', 'coordinador/planes-estudio', 'coordinador/planes-estudio/nuevo', 'coordinador/revisiones-cancelacion']) {
                expect(ruta(path), path).toBeDefined();
                expect(ruta(path)?.redirectTo, path).toBeUndefined();
            }
        });

        it('cada destino de redirección apunta a una ruta real (sin redirecciones encadenadas ni rotas)', () => {
            const reales = new Set(hijas().filter((r) => !r.redirectTo).map((r) => r.path));
            for (const [, destino] of [...decanoAntiguas, ...coordinadorAntiguas]) {
                const raiz = destino.split('/').slice(0, 2).join('/');
                expect(reales.has(raiz) || reales.has(destino), destino).toBe(true);
            }
        });

        it('Directorio resuelve :entidad y redirige la raíz a docentes', () => {
            const directorio = ruta('decano/directorio');
            expect(directorio?.children?.find((r) => r.path === '')?.redirectTo).toBe('docentes');
            expect(directorio?.children?.some((r) => r.path === ':entidad' && r.loadComponent)).toBe(true);
        });

        it('las rutas hijas de Mi facultad, Seguimiento y Programa declaran su pestaña y cargan un componente real', async () => {
            const { MI_FACULTAD_ROUTES, SEGUIMIENTO_ROUTES, TABS_MI_FACULTAD, TABS_SEGUIMIENTO } = await import('./features/dean/dean.routes');
            const { PROGRAMA_ROUTES, TABS_PROGRAMA } = await import('./features/coordinator/coordinator.routes');
            const casos: Array<[
                Routes,
                readonly {
                    id: string;
                }[],
                string
            ]> = [
                [MI_FACULTAD_ROUTES, TABS_MI_FACULTAD, 'programas'],
                [SEGUIMIENTO_ROUTES, TABS_SEGUIMIENTO, 'indicadores'],
                [PROGRAMA_ROUTES, TABS_PROGRAMA, 'grupos'],
            ];
            for (const [rutas, tabs, porDefecto] of casos) {
                const hijasShell = rutas[0].children ?? [];
                expect(hijasShell.find((r) => r.path === '')?.redirectTo).toBe(porDefecto);
                const conTab = hijasShell.filter((r) => r.data?.['tab']);
                expect(conTab.map((r) => r.path)).toEqual(tabs.map((t) => t.id));
                for (const r of conTab) {
                    expect(r.data?.['tab']).toBe(r.path);
                    expect(await (r.loadComponent as () => Promise<unknown>)()).toBeTruthy();
                }
                expect(rutas[0].data?.['tabs']).toBe(tabs);
            }
        });

        it('el consolidado del decano se abre como decano y las pestañas hijas ocultan su título', async () => {
            const { SEGUIMIENTO_ROUTES, MI_FACULTAD_ROUTES } = await import('./features/dean/dean.routes');
            const consolidado = SEGUIMIENTO_ROUTES[0].children?.find((r) => r.path === 'consolidado');
            expect(consolidado?.data?.['comoDecano']).toBe(true);
            for (const r of [...(SEGUIMIENTO_ROUTES[0].children ?? []), ...(MI_FACULTAD_ROUTES[0].children ?? [])].filter((x) => x.data?.['tab'] && x.path !== 'programas')) {
                expect(r.data?.['embebido'], String(r.path)).toBe(true);
            }
        });
    });

    describe('configuracion unificada del administrador', () => {
        const appChildren = () => routes.find((route) => route.path === 'app')?.children ?? [];

        it('/app/admin/configuracion existe, exige sesion y autoriza solo al administrador', () => {
            const cfg = appChildren().find((route) => route.path === 'admin/configuracion');
            expect(cfg).toBeDefined();
            expect(cfg?.canActivate?.length).toBeGreaterThan(0);
            const roles = cfg?.data?.['roles'] as string[];
            expect(roles).toContain('ADMINISTRADOR');
            for (const role of ['DOCENTE', 'ESTUDIANTE', 'COORDINADOR', 'DECANO']) {
                expect(roles).not.toContain(role);
            }
        });

        const antiguas: Array<[
            string,
            string
        ]> = [
            ['admin/catalogos', 'catalogos'],
            ['admin/festivos', 'festivos'],
            ['admin/correos', 'correo'],
            ['admin/areas', 'areas'],
        ];
        for (const [ruta, tab] of antiguas) {
            it(`${ruta} redirige a /app/admin/configuracion/${tab}`, () => {
                const ruta$ = appChildren().find((route) => route.path === ruta);
                expect(ruta$?.loadComponent).toBeUndefined();
                expect(ruta$?.redirectTo).toBe(`admin/configuracion/${tab}`);
            });
        }

        it('admin/estados redirige a los catálogos del sistema con los estados preseleccionados', () => {
            const ruta$ = appChildren().find((route) => route.path === 'admin/estados');
            expect(ruta$?.loadComponent).toBeUndefined();
            TestBed.configureTestingModule({ providers: [provideRouter([])] });
            const destino = TestBed.runInInjectionContext(() => (ruta$?.redirectTo as () => UrlTree)());
            expect(TestBed.inject(Router).serializeUrl(destino)).toBe('/app/admin/configuracion/catalogos?catalogo=estados-reclamo');
        });

        it('/app/admin/configuracion carga sus rutas hijas de forma diferida', () => {
            const cfg = appChildren().find((route) => route.path === 'admin/configuracion');
            expect(cfg?.loadChildren).toBeDefined();
            expect(cfg?.loadComponent).toBeUndefined();
        });

        it('admin/sistema se conserva para las operaciones y las carga como rutas hijas (auditoria y cierre masivo)', () => {
            const sistema = appChildren().find((route) => route.path === 'admin/sistema');
            expect(sistema?.loadChildren).toBeDefined();
            expect(sistema?.loadComponent).toBeUndefined();
        });
    });

    describe('UX admin/estudiante: vistas con pestañas y rutas antiguas redirigidas', () => {
        const appChildren = () => routes.find((route) => route.path === 'app')?.children ?? [];
        const ruta = (path: string) => appChildren().find((r) => r.path === path);

        for (const path of ['admin/personas', 'admin/estructura', 'admin/sistema']) {
            it(`${path} exige sesion, solo ADMINISTRADOR y carga sus hijas de forma diferida`, () => {
                const r = ruta(path);
                expect(r?.canActivate?.length).toBeGreaterThan(0);
                const roles = r?.data?.['roles'] as string[];
                expect(roles).toContain('ADMINISTRADOR');
                for (const rol of ['DOCENTE', 'ESTUDIANTE', 'COORDINADOR', 'DECANO'])
                    expect(roles).not.toContain(rol);
                expect(r?.loadChildren).toBeDefined();
                expect(r?.loadComponent).toBeUndefined();
            });
        }

        it('estudiante/mis-materias exige sesion, solo ESTUDIANTE y carga sus hijas de forma diferida', () => {
            const r = ruta('estudiante/mis-materias');
            expect(r?.canActivate?.length).toBeGreaterThan(0);
            expect(r?.data?.['roles']).toEqual(['ESTUDIANTE']);
            expect(r?.loadChildren).toBeDefined();
        });

        const redirecciones: Array<[
            string,
            string
        ]> = [
            ['admin/estudiantes', 'admin/personas/estudiantes'],
            ['admin/docentes', 'admin/personas/docentes'],
            ['admin/decanos', 'admin/personas/decanos'],
            ['admin/asignaturas', 'admin/personas/asignaturas'],
            ['admin/facultades', 'admin/estructura/facultades'],
            ['admin/instituciones', 'admin/estructura/instituciones'],
            ['admin/configuracion/mensajes', 'admin/mensajes'],
            ['estudiante/materias', 'estudiante/mis-materias/materias'],
            ['estudiante/horarios', 'estudiante/mis-materias/horarios'],
            ['estudiante/oferta', 'estudiante/mis-materias/materias'],
        ];
        for (const [antigua, nueva] of redirecciones) {
            if (antigua === 'admin/configuracion/mensajes')
                continue;
            it(`${antigua} redirige a /app/${nueva}`, () => {
                const r = ruta(antigua);
                expect(r?.loadComponent).toBeUndefined();
                expect(r?.redirectTo).toBe(nueva);
                expect(r?.pathMatch).toBe('full');
            });
        }

        it('admin/mensajes y admin/seguridad son rutas propias solo del administrador (el menu las oculta si no hay componente externo)', () => {
            for (const path of ['admin/mensajes', 'admin/seguridad']) {
                const r = ruta(path);
                expect(r?.loadComponent).toBeDefined();
                expect(r?.canActivate?.length).toBeGreaterThan(0);
                expect(r?.data?.['roles']).toContain('ADMINISTRADOR');
            }
        });

        it('se conservan indicadores y periodos como pantallas del administrador', () => {
            for (const path of ['admin/indicadores', 'admin/periodos']) {
                expect(ruta(path)?.loadComponent).toBeDefined();
            }
        });

        it('se conservan alertas y reclamos del estudiante', () => {
            for (const path of ['estudiante/alertas', 'estudiante/reclamos']) {
                expect(ruta(path)?.loadComponent).toBeDefined();
                expect(ruta(path)?.data?.['roles']).toEqual(['ESTUDIANTE']);
            }
        });
    });

    describe('HU178: decano sin facultad y coordinador sin programa', () => {
        const hijas = () => routes.find((route) => route.path === 'app')?.children ?? [];
        const ruta = (path: string) => hijas().find((route) => route.path === path);

        for (const dest of [
            'decano/mi-facultad',
            'decano/seguimiento',
            'decano/directorio',
            'decano/grupos/:grupoId',
            'decano/programas/:planId',
            // Ajuste 2026-11-19: el listado de revisiones se filtra por la facultad; sin ella nunca habría datos.
            'decano/revisiones-cancelacion',
        ]) {
            it(`${dest} exige que el decano tenga facultad (después de la regla de rol)`, () => {
                const guards = ruta(dest)?.canActivate ?? [];
                expect(guards).toContain(roleGuard);
                expect(guards).toContain(decanoConFacultadGuard);
                expect(guards.indexOf(roleGuard)).toBeLessThan(guards.indexOf(decanoConFacultadGuard));
            });
        }

        it('decano/periodos (calendario institucional) no depende de la facultad y no se bloquea', () => {
            const guards = ruta('decano/periodos')?.canActivate ?? [];
            expect(guards).toContain(roleGuard);
            expect(guards).not.toContain(decanoConFacultadGuard);
        });

        for (const dest of [
            'coordinador/programa',
            'coordinador/asistencia',
            'coordinador/indicadores',
            'coordinador/planes-estudio',
            'coordinador/planes-estudio/nuevo',
            'coordinador/planes-estudio/:planId/editar',
            'coordinador/planes-estudio/:planId/malla',
            'coordinador/planes-estudio/:planId/asignaturas/nueva',
            'coordinador/planes-estudio/:planId/asignaturas/:asignaturaId/editar',
            'coordinador/estudiantes',
            'coordinador/solicitudes-sesion',
            // Ajuste 2026-11-19: el listado de revisiones se filtra por el programa; sin él nunca habría datos.
            'coordinador/revisiones-cancelacion',
        ]) {
            it(`${dest} exige que el coordinador tenga programa (después de la regla de rol)`, () => {
                const guards = ruta(dest)?.canActivate ?? [];
                expect(guards).toContain(roleGuard);
                expect(guards).toContain(coordinadorConProgramaGuard);
                expect(guards.indexOf(roleGuard)).toBeLessThan(guards.indexOf(coordinadorConProgramaGuard));
            });
        }

        for (const [rol, guard] of [
            ['DECANO', decanoConFacultadGuard],
            ['COORDINADOR', coordinadorConProgramaGuard],
        ] as const) {
            it(`el aviso único del ${rol} vive en ${RUTA_SIN_ENTIDAD[rol]}, solo para ese rol`, () => {
                const r = ruta(RUTA_SIN_ENTIDAD[rol].replace('/app/', ''));
                expect(r?.canActivate).toContain(roleGuard);
                expect(r?.canActivate ?? []).not.toContain(guard);
                expect(r?.data?.['roles']).toEqual([rol]);
                expect(r?.data?.['rol']).toBe(rol);
                expect(r?.loadComponent).toBeDefined();
            });
        }

        it('el panel principal espera el perfil del decano y del coordinador antes de cargar', () => {
            expect(ruta('dashboard')?.canActivate).toContain(esperarPerfilGuard);
        });
    });
});
