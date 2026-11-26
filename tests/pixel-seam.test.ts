import { describe, expect, it } from 'vitest';
import fs from 'node:fs';
import sharp from 'sharp';
import { checksFor, compose, withStableIds } from '@/lib/compose';
import { renderComposition } from '@/lib/renderer';

// The pixel seam: cells in the block's blue, closing into a full row on the block's side.
const piece = withStableIds(`
<div data-name="Photo" data-image="asset:ae-john-hickmott" style="position: absolute; left: 0; top: 0; width: 1080px; height: 760px; background-color: #8899AA; background-size: cover"></div>
<div data-name="Block" style="position: absolute; left: 0; top: 760px; width: 1080px; height: 590px; background-color: var(--color-blue-tint-800)"></div>
<div data-piece="pixel-seam" data-block="navy" data-side="bottom" style="position: absolute; left: 0; top: 616px; width: 1080px"></div>`);

describe('pixel seam', () => {
  it('draws six rows ending in a full row of the block colour', async () => {
    const comp = await compose({ html: piece, width: 1080, height: 1350, brand: 'archy' });
    expect(comp.problems).toEqual([]);
    expect(comp.page).toMatch(/data-name="Pixel Seam"[^>]*height: 144px/);
    const drawn = await renderComposition({ page: comp.page, images: comp.images, width: 1080, height: 1350, checks: await checksFor(1080, 1350, 'archy') });
    if (process.env.SEAM_OUT) fs.writeFileSync(process.env.SEAM_OUT, drawn.png);
    const { data, info } = await sharp(drawn.png).raw().toBuffer({ resolveWithObject: true });
    const at = (x: number, y: number) => { const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
    // The closing row (y 736–760) is solid navy (its own small variations) from edge to edge: no photo through it.
    for (let x = 2; x < 1080; x += 37) { const [r, g, b] = at(x, 748); expect(r).toBeLessThan(16); expect(g).toBeLessThan(16); expect(b).toBeGreaterThan(55); expect(b).toBeLessThan(125); }
  }, 60_000);
  it('names a missing block colour or length', async () => {
    const a = await compose({ html: withStableIds('<div data-piece="pixel-seam" style="width: 400px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(a.problems.join(' ')).toMatch(/needs data-block/);
    const b = await compose({ html: withStableIds('<div data-piece="pixel-seam" data-block="royal" data-side="left" style="width: 400px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(b.problems.join(' ')).toMatch(/needs a height/);
  });
});
