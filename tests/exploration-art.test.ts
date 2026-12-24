import { describe, expect, it } from 'vitest';
import { explorationArtOptions } from '@/lib/art-options';
import { explorationPlan } from '@/lib/compose';
import { applyArt, artPiecesOf, artSlotsOf } from '@/lib/exploration-art';

// An exploration's graphics (what Claude placed with data-piece) are art slots in Canvas: art-<n>.
const HTML = [
  '<div style="position: absolute; inset: 0; background: #FFFFFF"></div>',
  '<div data-piece="illustration" data-id="bowling-night" data-ground="white" style="position: absolute; left: 100px; top: 500px; width: 600px"></div>',
  '<div data-piece="mascot" data-expression="happy" data-bleed="right" data-ground="white" style="width: 400px"></div>',
].join('');

describe('exploration art', () => {
  it('numbers the graphics as slots, all optional', () => {
    expect(artSlotsOf(HTML)).toEqual({ 'art-0': null, 'art-1': null });
    expect(artPiecesOf(HTML).map((p) => [p.kind, p.ground, p.bleed])).toEqual([['illustration', 'white', null], ['mascot', 'white', 'right']]);
  });
  it('without picks marks each graphic as its slot and changes nothing else', async () => {
    const out = await applyArt(HTML, {});
    expect(out).toContain('data-slot="art-0" data-slot-type="art" data-piece="illustration" data-id="bowling-night"');
    expect(out.replace(/ data-slot="art-\d" data-slot-type="art"/g, '')).toBe(HTML);
  });
  it('a pick fits the box of what it replaces, feet where it stood, and keeps its layer name', async () => {
    const out = await applyArt(HTML, { 'art-0': 'mascot-2d:body-bounce-front' });
    const tag = out.match(/<div data-slot="art-0"[^>]*>/)![0];
    expect(tag).toContain('data-piece="mascot-2d"');
    expect(tag).toContain('data-name="Illustration bowling-night"');
    expect(tag).toContain('data-ground="white"');
    const w = Number(tag.match(/width: ([\d.]+)px/)![1]);
    expect(w).toBeLessThan(600);
    // Centred in the old box.
    expect(Number(tag.match(/left: ([\d.]+)px/)![1])).toBeCloseTo(100 + (600 - w) / 2, 0);
  });
  it('a head off an edge takes another face and stays off the edge', async () => {
    const out = await applyArt(HTML, { 'art-1': 'mascot:love' });
    const tag = out.match(/<div data-slot="art-1"[^>]*>/)![0];
    expect(tag).toContain('data-expression="love"');
    expect(tag).toContain('data-bleed="right"');
    expect(tag).not.toContain('data-expression="happy"');
  });
  it('offers what each graphic can become', async () => {
    const scene = await explorationArtOptions(HTML, 'art-0');
    expect(scene.accepts).toEqual(['illustration', 'mascot-2d', 'mascot']);
    expect(scene.illustrations.length).toBeGreaterThan(100);
    const head = await explorationArtOptions(HTML, 'art-1');
    expect(head.accepts).toEqual(['mascot']);
    expect(head.mascot.map((m) => m.value)).toEqual(['mascot:neutral', 'mascot:happy', 'mascot:joyful', 'mascot:love']);
    await expect(explorationArtOptions(HTML, 'art-2')).rejects.toThrow();
  });
  it('the plan draws the picks and reports what each slot shows', async () => {
    const plan = await explorationPlan({ html: HTML, width: 1080, height: 1350, format: 'post', edits: {}, slots: { 'art-0': 'illustration:phone-check-in' } });
    expect(plan.slots).toEqual({ 'art-0': 'illustration:phone-check-in' });
    expect(JSON.parse(plan.fill.values['art-0']!).url).toMatch(/phone-check-in/);
    expect(JSON.parse(plan.fill.values['art-1']!).svg).toMatch(/^<svg/);
    expect(plan.page).toContain('data-slot="art-1"');
  });
});
