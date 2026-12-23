import { SilentAuthFrame } from './silent-auth-frame';

describe('SilentAuthFrame (PB-11)', () => {
  const URL_IDP = 'about:blank#idp';
  const marco = () => document.querySelector('iframe');

  function enviar(data: unknown, origin = window.location.origin, source: MessageEventSource | null = marco()!.contentWindow): void {
    window.dispatchEvent(new MessageEvent('message', { data, origin, source }));
  }

  afterEach(() => vi.useRealTimers());

  it('entrega la respuesta del marco y lo retira', async () => {
    const respuesta = new SilentAuthFrame().authorize(URL_IDP);
    expect(marco()?.style.display).toBe('none');

    enviar('?code=c-1&state=s-1');

    expect(await respuesta).toEqual({ code: 'c-1', state: 's-1' });
    expect(marco()).toBeNull();
  });

  it('entrega el error del IdP (sin sesión SSO)', async () => {
    const respuesta = new SilentAuthFrame().authorize(URL_IDP);
    enviar('?error=login_required&state=s-1');
    expect(await respuesta).toEqual({ error: 'login_required', state: 's-1' });
  });

  it('ignora mensajes de otro origen, de otra ventana o con otra forma y termina por tiempo', async () => {
    vi.useFakeTimers();
    const respuesta = new SilentAuthFrame().authorize(URL_IDP, 1_000);
    const rechazo = expect(respuesta).rejects.toThrow('marco oculto');

    enviar('?code=ajeno&state=s-1', 'http://otro.test');
    enviar('?code=ajeno&state=s-1', window.location.origin, window);
    enviar({ code: 'ajeno' });
    enviar('code=ajeno');
    expect(marco()).not.toBeNull();

    await vi.advanceTimersByTimeAsync(1_000);
    await rechazo;
    expect(marco()).toBeNull();
  });
});
