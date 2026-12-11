import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { resolveArt } from './art';
import { EXPLORATION } from './compose';
import { ORIGIN, resolveImage } from './fill';
import { placeholderFile } from './placeholders';

// Everything Studio has, as a picture for a Google Doc, a Google Slides deck or another file made outside the
// renderer: a photo (an https link, an Assets image, an archy_photo or generate_image result) or a piece of
// the brand's art (an illustration, Archy flat or in 2D, a product screen or element). Photos fill their frame;
// art keeps its whole shape on a transparent ground, in the version made for the ground it sits on.
//
// Values: https://… · asset:<id> · upload:<path> · illustration:<id> · illustration:asset:<id> ·
// mascot:<face>[/<pose>] · mascot-2d:<figure or pose=…,facing=…> · product:<screen>[/<crop>] · element:<id>

/** kind: photo (fills its frame), art (keeps its whole shape), screen (a whole product screen) or ui (a piece of
 *  the product: a crop or an element). Product pictures keep their full resolution (they are framed and sized
 *  at the end, see productPicture). */
export type StudioImage = { data: Buffer; type: 'png' | 'jpg'; width: number; height: number; kind: 'photo' | 'art' | 'screen' | 'ui' };
export type Ground = 'white' | 'navy' | 'royal';

const ROOT = process.cwd();
export const STUDIO_IMAGE_VALUES = 'an https link to a JPG or PNG, an Assets image (asset:<id>, also what archy_photo and generate_image give), illustration:<id> or illustration:asset:<id> (find_illustrations, make_illustration), mascot:<face>[/<pose>] (the flat Archy, whole body), mascot-2d:<figure id or pose=…,facing=…>, product:<screen>[/<crop>] or element:<id> (the product screens and pieces in get_brand_kit)';

async function bytes(url: string): Promise<Buffer | null> {
  // The renderer's own origin is this project's files.
  if (url.startsWith(`${ORIGIN}/`)) {
    const file = path.resolve(ROOT, decodeURIComponent(new URL(url).pathname).replace(/^\/+/, ''));
    if (!['library', 'brand-kit', 'templates'].some((d) => file.startsWith(path.join(ROOT, d) + path.sep))) return null;
    return fs.readFile(file).catch(() => null);
  }
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    return r.ok ? Buffer.from(await r.arrayBuffer()) : null;
  } catch {
    return null;
  }
}

// A picture with a real transparent part is art (its shape is the design); anything else is a photo.
async function prepared(buf: Buffer, kind?: 'photo' | 'art', crop?: number[], cap = 2000): Promise<StudioImage> {
  const sharp = (await import('sharp')).default;
  let img = sharp(buf, { limitInputPixels: 80_000_000 }).rotate();
  if (crop) img = img.extract({ left: Math.round(crop[0]), top: Math.round(crop[1]), width: Math.round(crop[2]), height: Math.round(crop[3]) });
  const meta = await sharp(await img.clone().png().toBuffer()).metadata();
  let art = kind === 'art';
  if (!kind && meta.hasAlpha) {
    const { data, info } = await img.clone().ensureAlpha().resize(64, 64, { fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
    let clear = 0;
    for (let i = 3; i < data.length; i += 4) if (data[i] < 200) clear++;
    art = clear / (info.width * info.height) > 0.02;
  }
  // At most 2000 px on the long side: Google Docs and Slides shrink anything larger to about 2048 px with a
  // crude filter (edges turn to stairs), so the picture goes in already at a size they keep.
  img = img.resize(cap, cap, { fit: 'inside', withoutEnlargement: true, kernel: 'lanczos3' });
  const out = art ? await img.png({ compressionLevel: 9 }).toBuffer() : await img.flatten({ background: '#ffffff' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
  const m = await sharp(out).metadata();
  return { data: out, type: art ? 'png' : 'jpg', width: m.width ?? 1000, height: m.height ?? 1000, kind: art ? 'art' : 'photo' };
}

// A stand-in (placeholder:person-2) is one of Studio's own files; the rest go through the renderer's resolver.
const resolve = (v: string) => (v.startsWith('placeholder:') ? Promise.resolve(`${ORIGIN}/library/placeholders/${placeholderFile(v)}`) : resolveImage(EXPLORATION, v, ORIGIN));

/** The picture a value stands for, on `ground`, or why it cannot be used there. */
export async function studioImage(value: string, ground: Ground = 'white'): Promise<StudioImage | { problem: string }> {
  const v = value.trim();
  try {
    if (/^https:\/\//i.test(v) || /^data:image\//.test(v) || v.startsWith('asset:') || v.startsWith('upload:') || v.startsWith('placeholder:')) {
      const buf = await bytes(/^(https:\/\/|data:image\/)/i.test(v) ? v : await resolve(v));
      return buf ? await prepared(buf) : { problem: `${v} could not be read (a JPG or PNG is needed).` };
    }
    if (v.startsWith('illustration:') || v.startsWith('mascot-2d:') || v.startsWith('mascot:')) {
      const kind = v.startsWith('illustration:') ? 'illustration' : v.startsWith('mascot-2d:') ? 'mascot-2d' : 'mascot';
      const art = await resolveArt(v, { accepts: [kind], form: 'body', anchor: 'center' }, ground, resolve);
      if (art.kind === 'svg') {
        const sharp = (await import('sharp')).default;
        const svg = art.svg.replace(/<svg\b([^>]*)>/, (_m, a: string) => `<svg${a.replace(/\s(width|height)="[^"]*"/g, '')} width="2000">`);
        return prepared(await sharp(Buffer.from(svg), { density: 300 }).png().toBuffer(), 'art');
      }
      const buf = await bytes(art.url);
      return buf ? await prepared(buf, 'art') : { problem: `${v} could not be read.` };
    }
    if (v.startsWith('product:') || v.startsWith('element:')) {
      const kit = JSON.parse(await fs.readFile(path.join(ROOT, 'brand-kit/archy/product.json'), 'utf8')) as {
        screens: Record<string, { file: string; crops?: Record<string, { box: number[] }> }>;
        elements: Record<string, { file: string }>;
      };
      if (v.startsWith('element:')) {
        const el = kit.elements[v.slice(8)];
        if (!el) return { problem: `No product element "${v.slice(8)}" (get_brand_kit lists them).` };
        const buf = await fs.readFile(path.join(ROOT, 'brand-kit/archy/product', el.file));
        return { ...(await prepared(buf, 'art', undefined, 6000)), kind: 'ui' };
      }
      const [id, crop] = v.slice(8).split('/');
      const sc = kit.screens[id];
      if (!sc) return { problem: `No product screen "${id}" (get_brand_kit lists them).` };
      const box = crop ? sc.crops?.[crop]?.box : undefined;
      if (crop && !box) return { problem: `Screen "${id}" has no crop "${crop}" (its crops: ${Object.keys(sc.crops ?? {}).join(', ') || 'none'}).` };
      const buf = await fs.readFile(path.join(ROOT, 'brand-kit/archy/product', sc.file));
      // Screens are drawn at 2x: a crop box in screen px doubles. A whole screen fills its frame; a crop is a piece.
      const out = await prepared(buf, 'art', box?.map((n) => n * 2), 6000);
      return { ...out, kind: box ? 'ui' : 'screen' };
    }
    return { problem: `"${v}" is not a picture Studio knows: use ${STUDIO_IMAGE_VALUES}.` };
  } catch (e) {
    return { problem: (e as Error).message };
  }
}

/** A product screen or piece drawn as Archy shows its product: rounded corners, a hairline border and a soft
 *  shadow, at w × h px. `window`: a whole screen set in from the top left and running off the right and bottom
 *  (a capture at a size whose text can be read); otherwise the picture is contained and centred, never blown
 *  up past its own pixels. */
export async function productPicture(img: StudioImage, w: number, h: number, mode: 'window' | 'contain', room = 0.86): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const unit = Math.max(1, Math.min(w, h) / 700);
  const radius = Math.round(14 * unit), line = Math.max(2, Math.round(1.5 * unit)), blur = Math.round(18 * unit), lift = Math.round(8 * unit);
  let pw: number, ph: number, left: number, top: number;
  if (mode === 'window') {
    const pad = Math.round(Math.min(w, h) * 0.07);
    const k = Math.max((h - pad) / img.height, (w - pad) / img.width) * 1.15;
    pw = Math.round(img.width * k); ph = Math.round(img.height * k); left = pad; top = pad;
  } else {
    const k = Math.min((w * room) / img.width, (h * room) / img.height, 1);
    pw = Math.round(img.width * k); ph = Math.round(img.height * k); left = Math.round((w - pw) / 2); top = Math.round((h - ph) / 2);
  }
  const shot = await sharp(img.data).resize(pw, ph, { kernel: 'lanczos3' }).png().toBuffer();
  const round = Buffer.from(`<svg width="${pw}" height="${ph}"><rect width="${pw}" height="${ph}" rx="${radius}" ry="${radius}"/></svg>`);
  const rounded = await sharp(shot).composite([{ input: round, blend: 'dest-in' }]).png().toBuffer();
  const border = Buffer.from(`<svg width="${pw}" height="${ph}"><rect x="${line / 2}" y="${line / 2}" width="${pw - line}" height="${ph - line}" rx="${radius}" ry="${radius}" fill="none" stroke="#E1E5F2" stroke-width="${line}"/></svg>`);
  const shadow = await sharp(Buffer.from(`<svg width="${w}" height="${h}"><rect x="${left}" y="${top + lift}" width="${pw}" height="${ph}" rx="${radius}" fill="#00004E" fill-opacity="0.10"/></svg>`)).blur(blur).png().toBuffer();
  const cropTo = (b: Buffer) => sharp(b).extract({ left: 0, top: 0, width: Math.min(pw, w - left), height: Math.min(ph, h - top) }).png().toBuffer();
  const framed = await sharp(rounded).composite([{ input: border }]).png().toBuffer();
  return sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: shadow }, { input: await cropTo(framed), left, top }]).png({ compressionLevel: 9 }).toBuffer();
}

/** The ground a deck layout's picture sits on (layouts.json `ground`). */
export const groundOf = (g: string | null | undefined): Ground => (/royal/i.test(g ?? '') ? 'royal' : /dark/i.test(g ?? '') ? 'navy' : 'white');
