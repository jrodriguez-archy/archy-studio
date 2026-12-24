import { describe, expect, it } from 'vitest';
import { logoColorFor, medianLuminance, ROYAL, WHITE } from '../lib/logo-on-photo';

const px = (rgb: number[][], a = 255) => Buffer.from(rgb.flatMap((c) => [...c, a]));

describe('logo over a photo', () => {
  it('reads the median luminance and skips transparent pixels', () => {
    expect(medianLuminance(px([[255, 255, 255], [255, 255, 255], [0, 0, 0]]), 4)).toBeCloseTo(1);
    expect(medianLuminance(Buffer.concat([px([[0, 0, 0]]), px([[255, 255, 255]], 0)]), 4)).toBe(0);
    expect(medianLuminance(Buffer.from([20, 20, 20, 30, 30, 30, 240, 240, 240]), 3)).toBeLessThan(0.2);
  });
  it('is Royal on a light photo and white on a dark one', () => {
    expect(logoColorFor(0.9)).toBe(ROYAL);
    expect(logoColorFor(0.1)).toBe(WHITE);
    expect(logoColorFor(0.55)).toBe(WHITE);
  });
});

import { checksFor, compose, withStableIds } from '../lib/compose';
import { renderComposition } from '../lib/renderer';

describe('logo over a photo in an exploration', () => {
  const piece = (ground: string) => withStableIds(`
<div style="position: absolute; inset: 0; background-color: ${ground}"></div>
<div data-name="Photo" data-image="asset:ae-john-hickmott" style="position: absolute; left: 0; top: 0; width: 1080px; height: 1350px; background-size: cover"></div>
<div data-piece="logo" data-name="Logo Archy" style="position: absolute; left: 80px; top: 80px; width: 234px"></div>`);
  for (const [ground, colour] of [['#F4F1EC', 'rgb(1, 61, 245)'], ['#1A1410', 'rgb(255, 255, 255)']] as const) {
    it(`paints the logo ${colour} on a ${ground} photo`, async () => {
      const comp = await compose({ html: piece(ground), width: 1080, height: 1350, brand: 'archy' });
      const drawn = await renderComposition({ page: comp.page, images: comp.images, width: 1080, height: 1350, checks: await checksFor(1080, 1350, 'archy') });
      expect(drawn.report.errors.filter((e) => /logo/i.test(e.message) && e.code === 'contrast')).toEqual([]);
    }, 60_000);
  }
});
