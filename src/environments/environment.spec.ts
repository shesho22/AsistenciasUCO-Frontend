import { environment } from './environment';

describe('environment.features (CULM-001 B.1)', () => {
    it('B1-F-04 la cancelación de sesión (HU047) está habilitada', () => {
        expect(environment.features.sessionCancelEnabled).toBe(true);
    });

    it('B2-F-04 la proyección QR (HU175) está habilitada con el contrato de B.2', () => {
        expect(environment.features.sessionQrEnabled).toBe(true);
    });

    it('F-ADM-016: useFrontendMocks ignora localStorage y no usa localStorage como fuente de verdad', () => {
        localStorage.setItem('USE_MOCKS', 'true');
        window.env = { USE_MOCKS: 'false' };
        expect(environment.useFrontendMocks).toBe(false);
        localStorage.removeItem('USE_MOCKS');
    });

    it('SEG-12: sin SECURITY_PROVIDER el proveedor por defecto es baseline, no legacy', () => {
        window.env = {};
        expect(environment.security.provider).toBe('baseline');
        window.env = { SECURITY_PROVIDER: '  ' };
        expect(environment.security.provider).toBe('baseline');
    });

    it('SEG-12: legacy solo se activa si se fija explícito y un valor desconocido sigue siendo invalid', () => {
        window.env = { SECURITY_PROVIDER: 'legacy' };
        expect(environment.security.provider).toBe('legacy');
        window.env = { SECURITY_PROVIDER: 'otro' };
        expect(environment.security.provider).toBe('invalid');
    });

    it('F-ADM-016: las banderas muertas (sessionsEnabled, attendanceEnabled) fueron retiradas', () => {
        const features = environment.features as unknown as Record<string, unknown>;
        expect(features['sessionsEnabled']).toBeUndefined();
        expect(features['attendanceEnabled']).toBeUndefined();
        expect(features['teacherClaimsEnabled']).toBeUndefined();
    });
});
