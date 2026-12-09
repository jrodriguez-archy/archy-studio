import { describe, expect, it } from 'vitest';
import { artOptions } from '@/lib/art-options';
import { MOST_CALLS, shapeFileName, shapeRefusal, shapesFromNames } from '@/lib/illustration-shapes';
import { makeShape } from '@/lib/make-shape';

// A scene's wide or tall version, made when someone asks (paid) and kept for everyone. Nothing here draws.
describe('illustration shapes', () => {
  it('refuses the shapes that came back wrong when tried', () => {
    expect(shapeRefusal('sticker', 1.3, 'wide')).toMatch(/one object/);
    expect(shapeRefusal('ink', 0.95, 'wide')).toMatch(/too narrow/);
    expect(shapeRefusal('ink', 0.32, 'tall')).toMatch(/single standing figure/);
    expect(shapeRefusal('ink', 1.11, 'tall')).toBeNull();
    expect(shapeRefusal('fine', 1.6, 'wide')).toBeNull();
    expect(MOST_CALLS(true)).toBe(5);
    expect(MOST_CALLS(true, true)).toBe(6);
  });
  it('reads the shapes made on demand back from their file names, a light file meaning whole', () => {
    const f = { name: 'x-tall-0a1b2c3d.webp', width: 1280, height: 1600 };
    const names = [shapeFileName('golf-day', 'tall', 'dark', f), shapeFileName('golf-day', 'tall', 'light', f), shapeFileName('bowling-night', 'wide', 'dark', f), 'locks'];
    const got = shapesFromNames('v1', names);
    expect(Object.keys(got)).toEqual(['golf-day']);
    expect(got['golf-day'].tall).toEqual({ light: { path: 'kit/illustrations/v1/shapes/golf-day--tall--light--1280x1600--0a1b2c3d.webp', width: 1280, height: 1600 }, dark: { path: 'kit/illustrations/v1/shapes/golf-day--tall--dark--1280x1600--0a1b2c3d.webp', width: 1280, height: 1600 } });
  });
  it('the picker offers to make a missing shape only where it can come out right', async () => {
    const og = await artOptions({ template: 'night-out-scene', format: 'og', slot: 'art-scene' });
    const by = (id: string) => og.illustrations.find((o) => o.value === `illustration:${id}`);
    expect(by('bowling-night')?.canShape).toBeUndefined();
    expect(by('phone-check-in')).toMatchObject({ shaped: false });
    expect(by('phone-check-in')?.canShape).toBeUndefined();
    expect(by('dentist-dictates')).toBeUndefined();
  });
  it('a dry ask spends nothing and says what it would take', async () => {
    expect(await makeShape({ ref: 'phone-check-in', shape: 'tall', requester: 'nobody', dry: true })).toMatchObject({ status: 'refused' });
    expect(await makeShape({ ref: 'bowling-night', shape: 'tall', requester: 'nobody', dry: true })).toEqual({ status: 'exists' });
    // Retired (a deformed Archy): never offered, never reshaped.
    expect(await makeShape({ ref: 'dentist-dictates', shape: 'tall', requester: 'nobody', dry: true })).toMatchObject({ status: 'refused' });
    const a = await makeShape({ ref: 'archy-over-city', shape: 'wide', requester: 'nobody', dry: true });
    expect(['would-make', 'exists', 'refused']).toContain(a.status);
  });
});
