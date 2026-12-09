import { describe, expect, it } from 'vitest';
import { artOptions } from '@/lib/art-options';

// The Canvas art picker offers only what each art slot accepts, drawn for the slot's ground.
describe('art options', () => {
  it('a scene slot offers ink and fine scenes, with the shape of each format', async () => {
    const post = await artOptions({ template: 'night-out-scene', format: 'post', slot: 'art-scene' });
    expect(post.accepts).toEqual(['illustration', 'image']);
    expect(post.registers).toEqual(['ink', 'fine']);
    expect(post.illustrations.length).toBeGreaterThan(40);
    expect(post.illustrations.every((o) => o.register !== 'sticker')).toBe(true);
    expect(post.mascot.length + post.mascot2d.length).toBe(0);
    // Navy ground: people with white hair.
    expect(post.illustrations.find((o) => o.value === 'illustration:bowling-night')?.thumb).toMatch(/bowling-night-dark/);
    const og = await artOptions({ template: 'night-out-scene', format: 'og', slot: 'art-scene' });
    expect(og.shape).toBe('tall');
    expect(og.illustrations.find((o) => o.value === 'illustration:bowling-night')).toMatchObject({ shaped: true });
    expect(og.illustrations.find((o) => o.value === 'illustration:phone-check-in')).toMatchObject({ shaped: false });
  });
  it('a head off the edge offers the flat mascot faces only', async () => {
    const o = await artOptions({ template: 'countdown-mascot', format: 'post', slot: 'art-mascot' });
    expect(o.accepts).toEqual(['mascot']);
    expect(o.mascot.map((m) => m.value)).toEqual(['mascot:neutral', 'mascot:happy', 'mascot:joyful', 'mascot:love']);
    expect(o.mascot.every((m) => m.svg?.startsWith('<svg'))).toBe(true);
    expect(o.illustrations).toEqual([]);
  });
  it('a figure slot offers whole 2D figures, poses and agents, never the cheer pose', async () => {
    const o = await artOptions({ template: 'hiring', format: 'post', slot: 'art-mascot' });
    expect(o.mascot2d.length).toBeGreaterThan(50);
    expect(o.mascot2d.some((m) => /cheer/.test(m.value))).toBe(false);
    expect(o.mascot.some((m) => m.value === 'mascot:agent-scribe')).toBe(true);
  });
  it('refuses a slot that is not art', async () => {
    await expect(artOptions({ template: 'night-out-scene', format: 'post', slot: 'headline' })).rejects.toThrow(/not an art slot/);
  });
});
