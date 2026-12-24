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

describe('brand mascot and kit files', () => {
  it('draws an agent whole, with his objects, trimmed to him', async () => {
    const { mascotFile, mascotFileSvg } = await import('@/lib/brand-files');
    const svg = await mascotFileSvg({ form: 'body', agent: 'revenue', ground: 'royal', format: 'svg' });
    expect(svg).toContain('data-part="props"');
    const png = await mascotFile({ form: 'body', agent: 'revenue', ground: 'royal', format: 'png', size: 512 });
    const m = await sharp(png.body).metadata();
    expect(Math.max(m.width!, m.height!)).toBe(512);
    expect(png.name).toBe('archy-mascot-agent-revenue-for-royal-512.png');
  });
  it('serves the kit backgrounds and refuses anything else', async () => {
    const { kitFile } = await import('@/lib/brand-files');
    const bg = await kitFile('texture:navy', 'jpg', { size: 1080 });
    expect((await sharp(bg.body).metadata()).width).toBe(1080);
    expect(bg.name).toBe('archy-background-navy-1080.jpg');
    await expect(kitFile('texture:../secrets', 'png')).rejects.toThrow();
    await expect(kitFile('kit/../../etc/passwd.webp', 'png')).rejects.toThrow();
    await expect(kitFile('uploads/someone/photo.webp', 'png')).rejects.toThrow();
  });
});

describe('DOC logo files', () => {
  it('offers only the colourways DOC allows, the symbol without the ink one', async () => {
    const { LOGOS, colorsOf, isLogo } = await import('@/lib/brand-files');
    expect(Object.keys(LOGOS.doc.colors)).toEqual(['ink-red', 'red', 'cream']);
    expect(colorsOf('doc', 'symbol')).toEqual(['red', 'cream']);
    expect(isLogo('doc', 'symbol', 'ink-red')).toBe(false);
    expect(isLogo('doc', 'lockup', 'navy')).toBe(false);
  });
  it('paints the square and the wordmark of the ink-and-red lockup apart', async () => {
    const { logoSvg } = await import('@/lib/brand-files');
    const svg = await logoSvg('lockup', 'ink-red', 'doc');
    expect(svg.match(/fill="#ED0606"/g)?.length).toBe(1);
    expect(svg.match(/fill="#222222"/g)?.length).toBe(25);
    expect(svg).not.toMatch(/SQUARE|WORDMARK|<!--/);
  });
});
