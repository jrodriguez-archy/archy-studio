import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { makePlate, modal, modalUrl } from '@/lib/archybot/modal';

const answer = (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } });

describe('Archybot service client', () => {
  beforeEach(() => { process.env.MODAL_KEY = 'wk-test'; process.env.MODAL_SECRET = 'ws-test'; });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.MODAL_KEY; delete process.env.MODAL_SECRET; });

  it('sends the proxy token and the JSON body to the endpoint', async () => {
    const f = vi.fn(async () => answer({ status: 'ok', map: {} }));
    vi.stubGlobal('fetch', f);
    await modal('map-web', { frame: { x: 0 } });
    const [url, init] = f.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toBe(modalUrl('map-web'));
    expect(url).toBe('https://jrodriguez-archy--archybot-map-web.us-east.modal.run');
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>)['Modal-Key']).toBe('wk-test');
    expect((init.headers as Record<string, string>)['Modal-Secret']).toBe('ws-test');
    expect(JSON.parse(init.body as string)).toEqual({ frame: { x: 0 } });
  });

  it('turns a refusal sent as HTTP 200 into an error with its reason', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'error', reason: 'the photo frame has no free area' })));
    await expect(modal('map-web', {})).rejects.toThrow(/no free area/);
  });

  it('says when the key is refused or missing', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({}, 401)));
    await expect(modal('fit-web', {})).rejects.toThrow(/refused Studio's key/);
    delete process.env.MODAL_KEY;
    await expect(modal('fit-web', {})).rejects.toThrow(/not set up/);
  });

  it('tries a black or flat photo once more, then gives up', async () => {
    const f = vi.fn()
      .mockResolvedValueOnce(answer({ status: 'regenerate', run: 'r', seed: 1, width: 1024, height: 1280 }))
      .mockResolvedValueOnce(answer({ status: 'ok', run: 'r', seed: 2, width: 1024, height: 1280, plate_png_b64: 'AAAA' }));
    vi.stubGlobal('fetch', f);
    const ok = await makePlate({ scene: 'A hygienist with a patient', format: '4:5' });
    expect(ok.status).toBe('ok');
    expect(ok.tries).toBe(2);
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'regenerate', run: 'r', seed: 1, width: 1, height: 1 })));
    const bad = await makePlate({ scene: 'A hygienist with a patient', format: '4:5' });
    expect(bad.status).toBe('regenerate');
    expect(bad.tries).toBe(2);
  });
});

describe('waking the Archy machines', () => {
  beforeEach(() => { process.env.MODAL_KEY = 'wk-test'; process.env.MODAL_SECRET = 'ws-test'; });
  afterEach(() => { vi.unstubAllGlobals(); delete process.env.MODAL_KEY; delete process.env.MODAL_SECRET; });

  it('calls warm-web without waiting, and a missing endpoint fails nothing', async () => {
    const { warmArchy } = await import('@/lib/archybot/modal');
    const f = vi.fn(async () => new Response('not found', { status: 404 }));
    vi.stubGlobal('fetch', f);
    expect(warmArchy()).toBeUndefined();
    await new Promise((ok) => setTimeout(ok, 10));
    expect(String((f.mock.calls[0] as unknown as [string])[0])).toBe(modalUrl('warm-web'));
  });
});
