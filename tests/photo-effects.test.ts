import sharp from 'sharp';
import { describe, expect, it } from 'vitest';
import { PALETTES, pixelToneImage, pixelsBehindImage } from '@/lib/photo-effects';

// A 200×100 photo (a horizontal gradient) and a mask that keeps a 40×40 square in its middle.
const W = 200, H = 100;
const photo = () => sharp(Buffer.from(Array.from({ length: W * H }, (_, i) => { const v = Math.round(((i % W) / W) * 255); return [v, 255 - v, 128]; }).flat()), { raw: { width: W, height: H, channels: 3 } }).png().toBuffer();
const mask = () => sharp({ create: { width: W, height: H, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
  .composite([{ input: { create: { width: 40, height: 40, channels: 4, background: { r: 250, g: 10, b: 10, alpha: 1 } } }, left: 80, top: 30 }]).png().toBuffer();
const palette = (k: keyof typeof PALETTES) => { const { base, front } = PALETTES[k]; return Array.from({ length: 5 }, (_, i) => base.map((b, c) => Math.round(b + ((front[c] - b) * i) / 4)).join(',')); };

describe('photo effects', () => {
  it('pixel tone draws the whole photo in the palette, at the photo size', async () => {
    const out = await pixelToneImage(await photo(), 'royal', 'large');
    const { data, info } = await sharp(out).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
    expect([info.width, info.height]).toEqual([W, H]);
    const allowed = new Set(palette('royal'));
    for (let i = 0; i < W * H; i += 37) expect(allowed.has(`${data[i * 4]},${data[i * 4 + 1]},${data[i * 4 + 2]}`)).toBe(true);
  });

  it('pixels behind keeps the person and puts the grain everywhere else', async () => {
    const out = await pixelsBehindImage(await photo(), await mask(), 'navy', 'medium');
    const { data, info } = await sharp(out).raw().toBuffer({ resolveWithObject: true });
    const px = (x: number, y: number) => [...data.subarray((y * info.width + x) * info.channels, (y * info.width + x) * info.channels + 3)];
    const [r, g, b] = px(100, 50); // inside the mask: the person
    expect(r).toBeGreaterThan(200); expect(g).toBeLessThan(60); expect(b).toBeLessThan(60);
    const [r2, g2, b2] = px(10, 10); // outside: navy grain
    expect(r2).toBeLessThan(20); expect(g2).toBeLessThan(20); expect(b2).toBeGreaterThan(60); expect(b2).toBeLessThan(150);
  });
});
