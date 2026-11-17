import 'server-only';
import { DAILY, MAX_PIXELS, createAsset, readAsset, sourceFor, useAi, type Asset } from './assets';
import { removeBackground } from './cutout';
import type { Brand } from './brands';
import { supabaseAdmin } from './supabase/admin';

// Photo effects on the server, for Claude (the MCP): the same results as Assets in the browser
// (lib/pixel-effects.ts), each saved as a new image in Assets.
// - Remove background: the person alone on transparency, trimmed to them.
// - Pixels behind: the person as photographed, the place behind them in pixel tone.
// - Pixel tone: the whole photo as the dithered grain (a cutout keeps its shape).

type Who = { id: string };
export type PhotoSource = Source;
type Source = { id: string; path: string; name: string; width: number | null; height: number | null; folderId: string | null; brand: Brand };

export const PALETTES = {
  navy: { base: [0, 0, 78], front: [0, 4, 132] },
  royal: { base: [1, 61, 245], front: [1, 105, 250] },
  ice: { base: [153, 209, 255], front: [230, 244, 255] },
  'navy-royal': { base: [0, 0, 78], front: [1, 61, 245] },
} as const;
export type Palette = keyof typeof PALETTES;
// One dither cell, relative to the photo's width (Fine is about 2 px on a 1080 px photo, like the covers).
export const SIZES = { fine: 540, medium: 270, large: 135 } as const;
export type PixelSize = keyof typeof SIZES;
const MAX = 1600; // drawn at most this wide, as in the browser

const sharpLib = async () => (await import('sharp')).default;

// The person of a photo on transparency, the photo's own size (not trimmed): made once and kept
// (masks/<id>.png), shared with Assets → Pixel background.
const making = new Map<string, Promise<Buffer>>();
export async function maskFor(me: Who, asset: Source): Promise<Buffer> {
  const store = supabaseAdmin().storage.from('uploads');
  const key = `masks/${asset.id}.png`;
  const cached = await store.download(key);
  if (cached.data) return Buffer.from(await cached.data.arrayBuffer());
  let job = making.get(asset.id);
  if (!job) {
    if (!(await useAi(me.id, 'cutout'))) throw new Error(`${DAILY.cutout} backgrounds removed today: try again tomorrow.`);
    job = (async () => {
      let out = await removeBackground((await sourceFor(asset)).url);
      if (asset.width && asset.height) out = await (await sharpLib())(out, { limitInputPixels: MAX_PIXELS }).resize(asset.width, asset.height, { fit: 'fill' }).png().toBuffer();
      await store.upload(key, out, { contentType: 'image/png', upsert: true });
      return out;
    })().finally(() => making.delete(asset.id));
    making.set(asset.id, job);
  }
  return job;
}

export async function cutout(me: Who, asset: Source): Promise<Asset> {
  if (!process.env.FAL_KEY) throw new Error('Remove background is not set up yet (FAL_KEY).');
  const png = await maskFor(me, asset);
  const trimmed = await (await sharpLib())(png, { limitInputPixels: MAX_PIXELS }).trim({ threshold: 1 }).png().toBuffer().catch(() => png);
  return createAsset({ ownerId: me.id, body: trimmed, type: 'image/png', name: `${asset.name} · cutout`, kind: 'cutout', parentId: asset.id, folderId: asset.folderId, brand: asset.brand });
}

export async function pixelsBehind(me: Who, asset: Source, palette: Palette = 'navy', size: PixelSize = 'fine'): Promise<Asset> {
  const [{ body }, mask] = await Promise.all([readAsset(asset.path), maskFor(me, asset)]);
  const out = await pixelsBehindImage(body, mask, palette, size);
  return createAsset({ ownerId: me.id, body: out, type: 'image/webp', name: `${asset.name} · pixels behind ${palette}`, kind: 'pixel', parentId: asset.id, folderId: asset.folderId, brand: asset.brand });
}

export async function pixelTone(me: Who, asset: Source, palette: Palette = 'royal', size: PixelSize = 'fine'): Promise<Asset> {
  const { body } = await readAsset(asset.path);
  const out = await pixelToneImage(body, palette, size);
  return createAsset({ ownerId: me.id, body: out, type: 'image/png', name: `${asset.name} · pixel tone ${palette}`, kind: 'pixel', parentId: asset.id, folderId: asset.folderId, brand: asset.brand });
}

// The effects on image files (no storage): a WebP of the photo with the grain behind the person, and a
// PNG of the whole photo in the grain.
export async function pixelsBehindImage(photo: Buffer, mask: Buffer, palette: Palette, size: PixelSize): Promise<Buffer> {
  const sharp = await sharpLib();
  const { data, info } = await sharp(photo, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  const ground = await dithered(data, info.width, info.height, palette, info.width / SIZES[size]);
  const person = await sharp(mask, { limitInputPixels: MAX_PIXELS }).resize(info.width, info.height, { fit: 'fill' }).png().toBuffer();
  return sharp(ground).composite([{ input: person }]).webp({ quality: 90 }).toBuffer();
}

export async function pixelToneImage(photo: Buffer, palette: Palette, size: PixelSize): Promise<Buffer> {
  const sharp = await sharpLib();
  const { data, info } = await sharp(photo, { limitInputPixels: MAX_PIXELS }).rotate().resize({ width: MAX, height: MAX, fit: 'inside', withoutEnlargement: true }).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  return dithered(data, info.width, info.height, palette, info.width / SIZES[size]);
}

// The ordered dither of lib/pixel-effects.ts: auto-contrast on the visible pixels (1% each end), Bayer 8×8
// into 5 colours from base to front, in square cells of `cell` px. Transparent pixels stay transparent.
const bayer8 = (() => {
  let B = [[0, 2], [3, 1]];
  while (B.length < 8) {
    const k = B.length, prev = B;
    B = Array.from({ length: 2 * k }, (_, y) => Array.from({ length: 2 * k }, (_, x) => 4 * prev[y % k][x % k] + [0, 2, 3, 1][Math.floor(y / k) * 2 + Math.floor(x / k)]));
  }
  return B;
})();

async function dithered(rgba: Buffer, width: number, height: number, palette: Palette, cell: number, steps = 4): Promise<Buffer> {
  const sharp = await sharpLib();
  const c = Math.max(1, cell);
  const W = Math.max(1, Math.round(width / c)), H = Math.max(1, Math.round(height / c));
  const d = await sharp(rgba, { raw: { width, height, channels: 4 } }).resize(W, H, { fit: 'fill' }).raw().toBuffer();
  const lum = new Float32Array(W * H), hist = new Array(256).fill(0);
  let seen = 0;
  for (let i = 0; i < W * H; i++) {
    const v = 0.299 * d[i * 4] + 0.587 * d[i * 4 + 1] + 0.114 * d[i * 4 + 2];
    lum[i] = v;
    if (d[i * 4 + 3] > 8) { hist[Math.round(v)]++; seen++; }
  }
  const cut = seen * 0.01;
  let lo = 0, hi = 255, acc = 0;
  for (; lo < 255 && (acc += hist[lo]) < cut; lo++);
  acc = 0;
  for (; hi > 0 && (acc += hist[hi]) < cut; hi--);
  const { base, front } = PALETTES[palette];
  const pal = Array.from({ length: steps + 1 }, (_, i) => base.map((b, k) => Math.round(b + ((front[k] - b) * i) / steps)));
  for (let y = 0; y < H; y++) for (let x = 0; x < W; x++) {
    const i = y * W + x;
    if (d[i * 4 + 3] <= 8) { d[i * 4 + 3] = 0; continue; }
    const v = Math.min(255, Math.max(0, ((lum[i] - lo) / Math.max(1, hi - lo)) * 255));
    const t = (bayer8[y % 8][x % 8] + 0.5) / 64;
    const col = pal[Math.min(steps, Math.max(0, Math.floor((v / 255) * steps + t)))];
    d[i * 4] = col[0]; d[i * 4 + 1] = col[1]; d[i * 4 + 2] = col[2]; d[i * 4 + 3] = 255;
  }
  return sharp(d, { raw: { width: W, height: H, channels: 4 } }).resize(width, height, { fit: 'fill', kernel: 'nearest' }).png().toBuffer();
}
