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

describe('rooms without treatment', () => {
  it('gives an office or front desk the office look and keeps the dental chair out, not out of a treatment room', async () => {
    const { roomRules } = await import('@/lib/archybot/modal');
    const pick = (s: { look?: string; avoid?: string[] }) => ({ look: s.look, avoid: s.avoid });
    const CHAIR = 'dental chair, dental unit with hoses, dental light, dental instruments';
    expect(pick(roomRules({ scene: 'An office manager at her desk on the phone, shelves of binders behind her' }))).toEqual({ look: 'office', avoid: [CHAIR] });
    expect(roomRules({ scene: 'A receptionist at the front desk greets a patient', look: 'everyday', avoid: ['smiling'] })).toMatchObject({ look: 'office', avoid: ['smiling', CHAIR] });
    // A look Claude chose stays; the chair is kept out with avoid.
    expect(roomRules({ scene: 'A receptionist at the front desk greets a patient', look: 'premium', avoid: ['smiling'] })).toMatchObject({ look: 'premium', avoid: ['smiling', CHAIR] });
    expect(roomRules({ scene: 'An office manager at her desk', look: 'office' }).avoid).toEqual([CHAIR]);
    // A treatment room and anything outside the practice keep their look.
    expect(pick(roomRules({ scene: 'A hygienist shows a teen patient how to floss in the treatment room' }))).toEqual({ look: undefined, avoid: undefined });
    expect(pick(roomRules({ scene: 'Practice owners at a dinner, an office party', outside_dental: true }))).toEqual({ look: undefined, avoid: undefined });
    // Claude used all three: Studio's words join the last one, never take its place.
    expect(roomRules({ scene: 'An office manager alone at her desk', look: 'modern', avoid: ['smiling', 'laughing', 'other people'] }).avoid)
      .toEqual(['smiling', 'laughing', `other people, ${CHAIR}, other people, people in the background`]);
    expect(roomRules({ scene: 'An office manager alone at her desk', avoid: ['smiling'] })).toMatchObject({ look: 'office', avoid: ['smiling', CHAIR, 'other people, people in the background'] });
    // An empty place: the no-people switch.
    expect(roomRules({ scene: 'An empty, bright office interior, nobody in the room' })).toMatchObject({ no_people: true, look: 'office', avoid: [CHAIR] });
    expect(roomRules({ scene: 'A hygienist with a patient in the treatment room' }).no_people).toBeUndefined();
    // A photo for Archy at the front desk too.
    expect(pick(roomRules({ place: 'a bright front desk with the waiting room behind it', people: 'a receptionist and a patient', action: 'both look at', light: 'window', mode: 'look' }))).toEqual({ look: 'office', avoid: [CHAIR] });
    expect(pick(roomRules({ place: 'a treatment room', people: 'a hygienist and a patient in the dental chair', action: 'smile at', light: 'window', mode: 'look' }))).toEqual({ look: undefined, avoid: undefined });
  });
});
