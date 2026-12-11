import { MIS_MATERIAS_ROUTES } from './student-mis-materias.routes';
import { TabsRutaShellConfig } from '../../../shared/components/tabs/tabs-ruta-shell.component';

describe('MIS_MATERIAS_ROUTES', () => {
    const cascaron = MIS_MATERIAS_ROUTES[0];
    const shell = cascaron.data?.['shell'] as TabsRutaShellConfig;
    const hijas = cascaron.children ?? [];

    it('declara las pestañas materias, horarios y materias matriculadas (plan de estudios), con materias por defecto', () => {
        expect(shell.tabs.map((t) => t.id)).toEqual(['materias', 'horarios', 'plan']);
        expect(shell.tabs.find((t) => t.id === 'plan')?.etiqueta).toBe('Materias matriculadas');
        expect(shell.base).toBe('/app/estudiante/mis-materias');
        expect(hijas[0]).toEqual(expect.objectContaining({ path: '', redirectTo: 'materias', pathMatch: 'full' }));
    });

    it('la pestaña oferta ya no existe y su ruta redirige a materias (HU008 descartada)', () => {
        expect(shell.tabs.some((t) => t.id === 'oferta')).toBe(false);
        expect(hijas.find((r) => r.path === 'oferta')).toEqual(expect.objectContaining({ redirectTo: 'materias', pathMatch: 'full' }));
    });

    it('cada pestaña es una ruta hija diferida con data.tab', async () => {
        for (const tab of shell.tabs) {
            const hija = hijas.find((r) => r.path === tab.id);
            expect(hija?.data?.['tab']).toBe(tab.id);
            expect(await (hija!.loadComponent as () => Promise<unknown>)()).toBeTruthy();
        }
    });
});
