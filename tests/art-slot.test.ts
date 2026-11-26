import { describe, expect, it } from 'vitest';
import { artGround, kindOf, parseAsk, resolveArt } from '@/lib/art';
import { prepareFill } from '@/lib/fill';
import { render } from '@/lib/renderer';

// The art slot: the graphic is chosen per piece; Studio draws the version made for the slot's ground.
const noImages = async (v: string) => v;

describe('art slot', () => {
  it('reads what is asked', () => {
    expect(kindOf('mascot-2d:body-tilt-q3r')).toBe('mascot-2d');
    expect(kindOf('mascot:love')).toBe('mascot');
    expect(kindOf('asset:x')).toBe('image');
    expect(parseAsk('pose=tilt, facing=left')).toEqual({ pose: 'tilt', facing: 'left' });
    expect(parseAsk('body-tilt-q3r')).toEqual({ id: 'body-tilt-q3r' });
    expect(artGround(undefined, 'navy')).toBe('navy');
    expect(artGround({ ground: { royal: 'ice' } }, 'royal')).toBe('ice');
  });
  it('picks the 2D render made for the ground', async () => {
    const a = await resolveArt('mascot-2d:pose=tilt,facing=left', undefined, 'white', noImages);
    expect(a.kind === 'image' && a.figure).toBe('body-tilt-q3r-plain');
    const b = await resolveArt('mascot-2d:body-tilt-q3r', undefined, 'navy', noImages);
    expect(b.kind === 'image' && b.url).toMatch(/body-tilt-q3r-navy\.webp$/);
  });
  it('draws the flat mascot and refuses what the slot cannot take', async () => {
    const a = await resolveArt('mascot:love', { accepts: ['mascot'], form: 'head' }, 'royal', noImages);
    expect(a.kind).toBe('svg');
    await expect(resolveArt('mascot-2d:pose=tilt', { accepts: ['mascot'], form: 'head' }, 'royal', noImages)).rejects.toThrow(/takes mascot/);
    await expect(resolveArt('mascot:grumpy', undefined, 'royal', noImages)).rejects.toThrow(/unknown expression/);
  });
  it('fills a template art slot and keeps the design graphic when empty', async () => {
    const plan = await prepareFill({ template: 'countdown-mascot', format: 'post', slots: { 'art-mascot': 'mascot:love' }, fillDefaults: true });
    expect(JSON.parse(plan.fill.values['art-mascot']!).kind).toBe('svg');
    const empty = await prepareFill({ template: 'countdown-mascot', format: 'post', slots: {}, fillDefaults: true });
    expect(empty.fill.values['art-mascot'] ?? null).toBeNull();
    const out = await render({ template: 'countdown-mascot', format: 'post', slots: { 'art-mascot': 'mascot:joyful' }, fillDefaults: true });
    expect(out.png.length).toBeGreaterThan(10_000);
  }, 60_000);
});
