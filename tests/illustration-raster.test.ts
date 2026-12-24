import { describe, expect, it } from 'vitest';
import { rasterizeGreen } from '@/lib/illustration-raster';

// The raster that turns a drawing on green into the library's look (port of rasterize.py).
function canvas(w: number, h: number) {
  const px = new Uint8Array(w * h * 3);
  for (let p = 0; p < w * h; p++) { px[p * 3] = 0; px[p * 3 + 1] = 255; px[p * 3 + 2] = 0; }
  const fill = (x0: number, y0: number, x1: number, y1: number, c: number[]) => { for (let y = y0; y < y1; y++) for (let x = x0; x < x1; x++) px.set(c, (y * w + x) * 3); };
  return { px, fill };
}

describe('illustration raster', () => {
  it('keys the green, keeps ink and paper, turns lines over Royal white and drops specks', () => {
    const w = 200, h = 160;
    const { px, fill } = canvas(w, h);
    fill(20, 20, 180, 140, [0, 0, 0]);          // black outline block
    fill(26, 26, 174, 134, [255, 255, 255]);     // white paper inside
    fill(60, 40, 160, 120, [1, 61, 245]);        // a Royal area
    fill(60, 78, 160, 84, [0, 0, 0]);            // a content line across the Royal
    fill(5, 150, 8, 153, [0, 0, 0]);             // a speck floating on the green
    const r = rasterizeGreen(px, w, h);
    const at = (x: number, y: number) => { const q = (y * r.width + x) * 4; return [...r.data.subarray(q, q + 4)]; };
    // cropped to the drawing with a 16 px margin: (20,20) → (16,16)
    expect(r.width).toBe(160 + 31); // as rasterize.py: the far edge is exclusive
    const off = 20 - 16;
    expect(at(30 - off, 30 - off)).toEqual([255, 255, 255, 255]);          // paper
    expect(at(22 - off, 80 - off)).toEqual([0, 0, 0, 255]);                // outline stays black
    expect(at(100 - off, 60 - off).slice(0, 3)).toEqual([1, 61, 245]);     // Royal kept
    expect(at(110 - off, 81 - off).slice(0, 3)).toEqual([255, 255, 255]);  // line over Royal turned white
    expect(at(0, 0)[3]).toBe(0);                                           // the green is transparent
  });
  it('keeps a sticker to its one piece: a smudge left on the green goes', () => {
    const w = 200, h = 160;
    const { px, fill } = canvas(w, h);
    fill(20, 20, 120, 120, [0, 0, 0]);
    fill(26, 26, 114, 114, [255, 255, 255]);
    fill(150, 100, 180, 130, [60, 120, 60]);     // a dull smudge, apart from the sticker
    const kept = rasterizeGreen(px, w, h);
    const one = rasterizeGreen(px, w, h, { onePiece: true });
    expect(kept.width).toBeGreaterThan(one.width);   // the smudge widened the crop
    expect(one.width).toBe(100 + 31);
  });
  it('drops a half-keyed smudge beside an ink scene but keeps a crisp loose part', () => {
    const w = 260, h = 160;
    const { px, fill } = canvas(w, h);
    fill(20, 20, 120, 120, [0, 0, 0]); fill(26, 26, 114, 114, [255, 255, 255]);   // the scene
    fill(150, 60, 170, 80, [0, 0, 0]);                                              // a crisp loose part (confetti)
    fill(200, 40, 240, 120, [110, 160, 110]);                                       // a greenish smudge, half keyed
    const at = (r: { data: Buffer; width: number }, x: number, y: number) => r.data[(y * r.width + x) * 4 + 3];
    const off = 20 - 16;
    const kept = rasterizeGreen(px, w, h);
    const ink = rasterizeGreen(px, w, h, { smudge: 0.12 });
    expect(at(kept, 220 - off, 80 - off)).toBeGreaterThan(0);   // without the rule the smudge stays
    expect(ink.width).toBeLessThan(kept.width);                  // with it, it goes (the crop shrinks)
    expect(at(ink, 160 - off, 70 - off)).toBe(255);             // the confetti stays
  });
  it('refuses a drawing with nothing on the green', () => {
    const { px } = canvas(40, 40);
    expect(() => rasterizeGreen(px, 40, 40)).toThrow(/Nothing was drawn/);
  });
});
