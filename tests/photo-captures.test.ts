import { describe, expect, it } from 'vitest';
import { rmSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import sharp from 'sharp';
import { render } from '@/lib/renderer';

// The photo map's three shots (archyphoto for a piece): the photo layer black, white, and black with the
// text hidden, at the page's own size, with the layer's box. Needs a local Chromium.
describe('photo captures', () => {
  it('draws the photo layer black and white and measures it', async () => {
    const out = await render({ template: 'photo-headline', format: 'post', design: 'photo-bottom', theme: 'royal', slots: { headline: 'Your closet after the cloud', 'image-photo': 'placeholder:scene' }, capture: '[data-slot="image-photo"]' });
    const c = out.captures!;
    expect(c.frame.width).toBeGreaterThan(100);
    if (process.env.CAPTURE_OUT) {
      for (const k of ['black', 'white', 'black_notext'] as const) writeFileSync(path.join(process.env.CAPTURE_OUT, `${k}.png`), Buffer.from(c[k], 'base64'));
      writeFileSync(path.join(process.env.CAPTURE_OUT, 'frame.json'), JSON.stringify(c.frame));
    }
    const px = async (b64: string) => {
      const img = sharp(Buffer.from(b64, 'base64'));
      const meta = await img.metadata();
      expect(meta.width).toBe(out.width);
      const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const x = Math.round(c.frame.x + c.frame.width / 2), y = Math.round(c.frame.y + c.frame.height * 0.75);
      const i = (y * info.width + x) * 3;
      return data[i] + data[i + 1] + data[i + 2];
    };
    // (A shade over the photo tints both: what matters is that the layer itself flips.)
    const black = await px(c.black), white = await px(c.white);
    expect(white - black).toBeGreaterThan(400);
  });
});

// A photo made for its frame (an archyphoto crop) is shown as it is: never reframed as a skyline.
describe('photo made for its frame', () => {
  it('keeps a frame-sized photo whole, corner to corner', async () => {
    const probe = await render({ template: 'photo-headline', format: 'post', design: 'full-photo', theme: 'royal', slots: { headline: 'Your front desk just got a new teammate', 'image-photo': 'placeholder:scene' }, capture: '[data-slot="image-photo"]' });
    const f = probe.captures!.frame;
    const w = Math.round(f.width), h = Math.round(f.height);
    // Grey photo with a red band down its left edge: reframed (zoomed on the middle), the band is gone.
    const band = await sharp({ create: { width: 60, height: h, channels: 3, background: '#ff0000' } }).png().toBuffer();
    // Detail only in a middle stretch, like people in a room: what the automatic framing zooms onto.
    const midH = Math.round(h * 0.25);
    const detail = await sharp({ create: { width: w, height: midH, channels: 3, background: '#808080', noise: { type: 'gaussian', mean: 128, sigma: 60 } } }).png().toBuffer();
    const img = await sharp({ create: { width: w, height: h, channels: 3, background: '#808080' } }).composite([{ input: detail, left: 0, top: Math.round(h * 0.45) }, { input: band, left: 0, top: 0 }]).jpeg().toBuffer();
    // A file inside the template is an image value the renderer reads as it is (no storage needed).
    const file = path.join(process.cwd(), 'templates/photo-headline/_probe-frame.jpg');
    writeFileSync(file, img);
    let out;
    try {
      out = await render({ template: 'photo-headline', format: 'post', design: 'full-photo', theme: 'royal', slots: { headline: 'Your front desk just got a new teammate', 'image-photo': '_probe-frame.jpg' } });
    } finally { rmSync(file, { force: true }); }
    const png = sharp(out.png);
    const meta = await png.metadata();
    const k = meta.width! / out.width;
    const { data, info } = await png.removeAlpha().raw().toBuffer({ resolveWithObject: true });
    if (process.env.CAPTURE_OUT) writeFileSync(path.join(process.env.CAPTURE_OUT, 'frame-made.png'), out.png);
    const x = Math.round((f.x + 20) * k), y = Math.round((f.y + f.height * 0.35) * k);
    const i = (y * info.width + x) * 3;
    expect(data[i]).toBeGreaterThan(150);
    expect(data[i + 1]).toBeLessThan(110);
  });
});

// The person lifted over the design's shade: drawn right after the shade that crosses the head, so the
// shade no longer darkens them; no shade at that height, nothing drawn.
describe('person over the shade', () => {
  it('draws the cut-out after the shade that crosses the head, and only there', async () => {
    const probe = await render({ template: 'photo-headline', format: 'post', design: 'full-photo', theme: 'royal', slots: { headline: 'Your front desk just got a new teammate', 'image-photo': 'placeholder:scene' }, capture: '[data-slot="image-photo"]' });
    const f = probe.captures!.frame;
    const w = Math.round(f.width), h = Math.round(f.height);
    // The "person": a red block near the top of the photo, transparent around it.
    const block = await sharp({ create: { width: 200, height: 200, channels: 4, background: { r: 255, g: 0, b: 0, alpha: 1 } } }).png().toBuffer();
    const subject = await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: block, left: Math.round(w / 2 - 100), top: Math.round(h * 0.2) }]).png().toBuffer();
    const photo = await sharp({ create: { width: w, height: h, channels: 3, background: '#ff0000' } }).jpeg().toBuffer();
    const dir = path.join(process.cwd(), 'templates/photo-headline');
    writeFileSync(path.join(dir, '_probe-photo.jpg'), photo);
    writeFileSync(path.join(dir, '_probe-subject.png'), subject);
    const at = async (head: number, image: string | null) => {
      const out = await render({ template: 'photo-headline', format: 'post', design: 'full-photo', theme: 'royal', slots: { headline: 'Your front desk just got a new teammate', 'image-photo': '_probe-photo.jpg' }, edits: { '5NT-0': { lift: { image, head } } } });
      const img = sharp(out.png);
      const k = (await img.metadata()).width! / out.width;
      const { data, info } = await img.removeAlpha().raw().toBuffer({ resolveWithObject: true });
      const x = Math.round((f.x + f.width / 2) * k), y = Math.round((f.y + h * 0.2 + 100) * k);
      const i = (y * info.width + x) * 3;
      if (process.env.CAPTURE_OUT) writeFileSync(path.join(process.env.CAPTURE_OUT, `lift-${head}-${image ? 'on' : 'off'}.png`), out.png);
      return { lifts: out.lifts, red: data[i], green: data[i + 1] };
    };
    try {
      const off = await at(0.2, null);
      const on = await at(0.2, '_probe-subject.png');
      expect(off.lifts['5NT-0']).toBeTruthy(); // a shade crosses the head: the probe says where it would go
      expect(on.red).toBeGreaterThan(off.red + 40); // the shade darkened the red; lifted, it shows clean
      expect(on.red).toBeGreaterThan(230);
      const middle = await at(0.55, null);
      expect(middle.lifts['5NT-0']).toBeNull(); // no shade at mid-height
    } finally {
      rmSync(path.join(dir, '_probe-photo.jpg'), { force: true });
      rmSync(path.join(dir, '_probe-subject.png'), { force: true });
    }
  });
});
