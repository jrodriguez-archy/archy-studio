import { describe, expect, it } from 'vitest';
import sharp from 'sharp';
import { LOGO_COLORS, logoFile, logoName, logoSvg } from '@/lib/brand-files';

// Brand › Logo: every file is drawn from the master logo, in the brand's two logo colours only.
describe('brand logo files', () => {
  it('offers Royal Blue and white only (never Navy or black)', () => {
    expect(Object.keys(LOGO_COLORS)).toEqual(['royal', 'white']);
  });
  it('colours the master and crops the symbol', async () => {
    const svg = await logoSvg('symbol', 'royal');
    expect(svg).toContain('viewBox="0 5 63 98"');
    expect(svg).toContain('#013DF5');
    expect(svg).not.toContain('currentColor');
  });
  it('names files people can keep', () => {
    expect(logoName({ kind: 'wordmark', color: 'white', format: 'jpg', size: 2048, ground: 'navy' })).toBe('archy-wordmark-white-on-navy-2048.jpg');
    expect(logoName({ kind: 'symbol', color: 'royal', format: 'svg' })).toBe('archy-symbol-royal.svg');
  });
  it('draws a PNG at the size asked and a JPG with clear space on its ground', async () => {
    const png = await sharp((await logoFile({ kind: 'wordmark', color: 'royal', format: 'png', size: 1024 })).body).metadata();
    expect(png.width).toBe(1024);
    expect(png.hasAlpha).toBe(true);
    const jpg = await logoFile({ kind: 'wordmark', color: 'white', format: 'jpg', size: 2048, ground: 'royal' });
    const m = await sharp(jpg.body).metadata();
    expect(Math.max(m.width!, m.height!)).toBe(2048);
    const corner = await sharp(jpg.body).extract({ left: 0, top: 0, width: 4, height: 4 }).raw().toBuffer();
    expect([corner[0], corner[1], corner[2]]).toEqual([1, 61, 245].map((v) => expect.closeTo(v, -1)) as unknown as number[]);
  });
});
