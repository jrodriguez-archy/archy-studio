import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// Archy placed in a photo: the job is kept between calls, the placement is asked about until done,
// and a finished job answers with its result instead of placing Archy again.
const store = new Map<string, Record<string, unknown>>();
const assets: Record<string, unknown>[] = [];
vi.mock('server-only', () => ({}));
vi.mock('@/lib/archybot/jobs', () => ({
  saveJob: vi.fn(async (owner: string, kind: string, data: Record<string, unknown>, id = 'job123456') => {
    const job = { ...data, id, owner, kind };
    store.set(id, job);
    return job;
  }),
  readJob: vi.fn(async (_owner: string, id: string) => store.get(id) ?? null),
}));
vi.mock('@/lib/assets', () => ({
  createAsset: vi.fn(async (a: Record<string, unknown>) => { assets.push(a); return { id: `a${assets.length}aaaaaaaaaaaaaaaaaaaaaaaaaaaaaaa`, value: `upload:u/${assets.length}.jpg` }; }),
  readAsset: vi.fn(async () => ({ body: Buffer.from('jpg') })),
}));
vi.mock('@/lib/canvas-claude', () => ({
  editCanvas: vi.fn(async () => ({ png: Buffer.from('design'), piece: { format: 'post' }, suggestions: [] })),
  saveCanvas: vi.fn(async () => ({ id: 'saved-1' })),
}));
vi.mock('@/lib/archybot/piece', () => ({ jpeg: vi.fn(async (b: Buffer) => b), mapOf: vi.fn(), withGrid: vi.fn(async (b: Buffer) => b) }));

const answer = (body: unknown) => new Response(JSON.stringify(body), { status: 200, headers: { 'content-type': 'application/json' } });
const me = { id: 'owner-1', is_admin: false };
const png = Buffer.from('final').toString('base64');

describe('Archy placement', () => {
  beforeEach(() => {
    process.env.MODAL_KEY = 'wk-test'; process.env.MODAL_SECRET = 'ws-test';
    store.clear(); assets.length = 0;
    store.set('job123456', { id: 'job123456', kind: 'archybot', request: 'Archy at the front desk', plate: { asset: 'p1', path: 'u/p.jpg' }, call: 'fc-1' });
  });
  afterEach(() => { vi.unstubAllGlobals(); vi.useRealTimers(); });

  it('asks again every 10 s until it is done, then keeps the result in the job', async () => {
    vi.useFakeTimers();
    const f = vi.fn().mockResolvedValueOnce(answer({ status: 'running' })).mockResolvedValueOnce(answer({ status: 'ok', final_png_b64: png, final_3d_png_b64: png }));
    vi.stubGlobal('fetch', f);
    const { waitArchy } = await import('@/lib/archybot/archy');
    const p = waitArchy(me, 'job123456', 60_000);
    await vi.advanceTimersByTimeAsync(10_000);
    const r = await p;
    expect(r.state).toBe('done');
    expect(f).toHaveBeenCalledTimes(2);
    expect(String(f.mock.calls[0][0])).toMatch(/result-web\.us-east\.modal\.run\?call_id=fc-1$/);
    expect(assets).toHaveLength(2); // the photo and its 3D twin
    expect((store.get('job123456')!.done as { asset: string }).asset).toMatch(/^a1/);
    // Asked again: the same result, nothing placed or saved twice.
    vi.stubGlobal('fetch', vi.fn());
    const again = await waitArchy(me, 'job123456', 60_000);
    expect(again.state === 'done' && again.again).toBe(true);
    expect(assets).toHaveLength(2);
  });

  it('says it is still running when the wait runs out', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'running' })));
    const { waitArchy } = await import('@/lib/archybot/archy');
    expect((await waitArchy(me, 'job123456', 5_000)).state).toBe('running');
  });

  it('passes on "no place for Archy"', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'regenerate', reason: 'no free surface' })));
    const { waitArchy } = await import('@/lib/archybot/archy');
    const r = await waitArchy(me, 'job123456', 5_000);
    expect(r).toMatchObject({ state: 'regenerate', reason: 'no free surface' });
  });

  it('puts the result in the design and saves it when the job is for a design', async () => {
    store.set('job123456', { ...store.get('job123456')!, call: 'fc-design', piece: 'piece-9', photo: { id: 'ph1' }, crop: { asset: 'c1', path: 'u/c.jpg', width: 1080, height: 1210 } });
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'ok', final_png_b64: png })));
    const { waitArchy } = await import('@/lib/archybot/archy');
    const { editCanvas } = await import('@/lib/canvas-claude');
    const r = await waitArchy(me, 'job123456', 5_000);
    expect(r.state === 'done' && r.done.saved).toBe('saved-1');
    expect(vi.mocked(editCanvas).mock.calls.at(-1)![1]).toMatchObject({ piece: 'piece-9', changes: [{ component: 'ph1' }] });
  });
  it('saves one copy when the result is asked for twice at once', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'ok', final_png_b64: png })));
    const { waitArchy } = await import('@/lib/archybot/archy');
    const { saveCanvas } = await import('@/lib/canvas-claude');
    store.set('job123456', { ...store.get('job123456')!, call: 'fc-twice', piece: 'piece-9', photo: { id: 'ph1' }, crop: { asset: 'c1', path: 'u/c.jpg', width: 1080, height: 1210 } });
    const before = vi.mocked(saveCanvas).mock.calls.length;
    const [a, b] = await Promise.all([waitArchy(me, 'job123456', 5_000), waitArchy(me, 'job123456', 5_000)]);
    expect(a.state).toBe('done'); expect(b.state).toBe('done');
    expect(assets).toHaveLength(1);
    expect(vi.mocked(saveCanvas).mock.calls.length - before).toBe(1);
  });

  it('keeps the placer\'s decision with the result', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => answer({ status: 'ok', final_png_b64: png, decision: { kind: 'between', float: true, pitch: -1.3 } })));
    store.set('job123456', { ...store.get('job123456')!, call: 'fc-float' });
    const { waitArchy } = await import('@/lib/archybot/archy');
    const r = await waitArchy(me, 'job123456', 5_000);
    expect(r.state === 'done' && r.done.decision).toMatchObject({ float: true, pitch: -1.3 });
  });
});

