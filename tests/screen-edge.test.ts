import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { checksFor, compose, withStableIds } from '@/lib/compose';
import { renderComposition } from '@/lib/renderer';

// A product window on a white or Ice ground gets a 2 px Neutral Lightest edge; on a dark ground none.
const piece = (ground: string) => withStableIds(`
<div style="position: absolute; inset: 0; background-color: ${ground}"></div>
<div data-piece="product" data-screen="schedule" data-start="day" style="position: absolute; left: 200px; top: 500px; width: 880px"></div>`);

async function leftEdge(ground: string) {
  const comp = await compose({ html: piece(ground), width: 1080, height: 1350, brand: 'archy' });
  const drawn = await renderComposition({ page: comp.page, images: comp.images, width: 1080, height: 1350, checks: await checksFor(1080, 1350, 'archy') });
  const { data, info } = await sharp(drawn.png).raw().toBuffer({ resolveWithObject: true });
  const at = (x: number, y: number) => { const i = (y * info.width + x) * info.channels; return [data[i], data[i + 1], data[i + 2]]; };
  return at(199, 700);
}

describe('product screen edge', () => {
  it('draws the grey edge on white', async () => {
    expect(await leftEdge('#FFFFFF')).toEqual([238, 238, 238]);
  }, 60_000);
  it('leaves a screen on Royal without it', async () => {
    const px = await leftEdge('#013DF5');
    expect(px[2]).toBeGreaterThan(200);
    expect(px[0]).toBeLessThan(40);
  }, 60_000);
});
