import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/assets', () => ({ createAsset: vi.fn() }));
vi.mock('@/lib/canvas-claude', () => ({ editCanvas: vi.fn() }));
import { bodiesFromVision, headOf, liftPeople, onCrop } from '@/lib/archybot/lift';

describe('person over the shade: points', () => {
  it('moves points from the photo onto the crop and leaves out what falls outside', () => {
    // The crop is the right half of the photo, its lower 80%.
    const out = onCrop([[[0.75, 0.5], [0.75, 0.7]], [[0.25, 0.5], [0.25, 0.7]]], [0.5, 0.2, 0.5, 0.8]);
    expect(out).toEqual([[[0.5, 0.375], [0.5, 0.625]]]);
  });
  it('takes the top of the highest head a little above its face', () => {
    expect(headOf([[[0.3, 0.4], [0.3, 0.6]], [[0.6, 0.3], [0.6, 0.5]]])).toBeCloseTo(0.25);
  });
  it('puts the chest a third of the person\'s box under the face', () => {
    expect(bodiesFromVision([[0.4, 0.3]], [[0.3, 0.2, 0.5, 0.8]])).toEqual([[[0.4, 0.3], [0.4, 0.51]]]);
  });
  it('spends nothing when no shade reaches the heads', async () => {
    const f = vi.fn();
    vi.stubGlobal('fetch', f);
    const r = await liftPeople({ id: 'u', is_admin: false }, { piece: 'p', photo: 'ph', crop: Buffer.from(''), people: [[[0.5, 0.5], [0.5, 0.7]]], parentAsset: 'a', name: 'x', lifts: { ph: null } });
    expect(r.lifted).toBe(false);
    expect(f).not.toHaveBeenCalled();
    vi.unstubAllGlobals();
  });
});
