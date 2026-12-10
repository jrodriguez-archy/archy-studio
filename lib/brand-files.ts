import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

// Brand › Logo: every logo file drawn from the one master (brand-kit/archy/logo.svg) when it is asked for,
// so nobody keeps a folder of exports in step. The wordmark is Royal Blue on white or light grounds and
// white on dark ones: never Navy, never black (the archy plugin's brand rules).

export const LOGO_KINDS = {
  wordmark: { label: 'Wordmark', viewBox: '0 5 252 98', w: 252, h: 98 },
  symbol: { label: 'Symbol', viewBox: '0 5 63 98', w: 63, h: 98 },
} as const;
export type LogoKind = keyof typeof LOGO_KINDS;

export const LOGO_COLORS = {
  royal: { label: 'Royal Blue', hex: '#013DF5', on: 'White and light backgrounds', grounds: { white: '#FFFFFF' } },
  white: { label: 'White', hex: '#FFFFFF', on: 'Navy, Royal and dark backgrounds', grounds: { navy: '#00004E', royal: '#013DF5' } },
} as const;
export type LogoColor = keyof typeof LOGO_COLORS;
export type LogoFormat = 'svg' | 'png' | 'jpg';

/** Long side of a PNG or JPG, in px. */
export const LOGO_SIZES = [512, 1024, 2048, 4096] as const;

let master: Promise<string> | null = null;
const readMaster = () => (master ??= fs.readFile(path.join(process.cwd(), 'brand-kit/archy/logo.svg'), 'utf8'));

export async function logoSvg(kind: LogoKind, color: LogoColor): Promise<string> {
  const k = LOGO_KINDS[kind];
  return (await readMaster())
    .replace(/viewBox="[^"]*"/, `viewBox="${k.viewBox}" width="${k.w}" height="${k.h}"`)
    .replace(/currentColor/g, LOGO_COLORS[color].hex);
}

export type LogoAsk = { kind: LogoKind; color: LogoColor; format: LogoFormat; size?: number; ground?: string };

/** A file name people can keep: archy-wordmark-royal-2048.png, archy-symbol-white-on-navy-1024.jpg. */
export function logoName({ kind, color, format, size, ground }: LogoAsk) {
  return ['archy', kind, color, format === 'jpg' ? `on-${ground}` : null, format === 'svg' ? null : size].filter(Boolean).join('-') + `.${format}`;
}

/** The asked file. PNG: transparent, trimmed to the mark. JPG: on its ground with clear space of half the
 *  mark's height all around (the brand's minimum). */
export async function logoFile(ask: LogoAsk): Promise<{ body: Buffer; type: string; name: string }> {
  const { kind, color, format } = ask;
  const svg = await logoSvg(kind, color);
  if (format === 'svg') return { body: Buffer.from(svg), type: 'image/svg+xml', name: logoName(ask) };
  const size = LOGO_SIZES.includes(ask.size as (typeof LOGO_SIZES)[number]) ? ask.size! : 2048;
  const sharp = (await import('sharp')).default;
  const k = LOGO_KINDS[kind];
  if (format === 'png') {
    // Drawn at the size asked (a vector rendered large, never a small image scaled up).
    const scale = size / Math.max(k.w, k.h);
    const body = await sharp(Buffer.from(svg), { density: Math.ceil(72 * scale) + 1 })
      .resize({ width: k.w >= k.h ? size : undefined, height: k.h > k.w ? size : undefined }).png().toBuffer();
    return { body, type: 'image/png', name: logoName({ ...ask, size }) };
  }
  const grounds = LOGO_COLORS[color].grounds as Record<string, string>;
  const ground = ask.ground && grounds[ask.ground] ? ask.ground : Object.keys(grounds)[0];
  // The whole file (mark + clear space) has the asked long side.
  const pad = k.h / 2;
  const scale = size / Math.max(k.w + 2 * pad, k.h + 2 * pad);
  const W = Math.round((k.w + 2 * pad) * scale), H = Math.round((k.h + 2 * pad) * scale);
  const w = Math.round(k.w * scale), h = Math.round(k.h * scale);
  const mark = await sharp(Buffer.from(svg), { density: Math.ceil(72 * scale) + 1 }).resize({ width: w, height: h }).png().toBuffer();
  const body = await sharp({ create: { width: W, height: H, channels: 3, background: grounds[ground] } })
    .composite([{ input: mark, left: Math.round((W - w) / 2), top: Math.round((H - h) / 2) }]).jpeg({ quality: 92 }).toBuffer();
  return { body, type: 'image/jpeg', name: logoName({ ...ask, size, ground }) };
}

/** Every logo, as a ZIP: each mark and colour in SVG, PNG at 2048 and JPG on each of its grounds. */
export async function logosZip(): Promise<Buffer> {
  const { zipSync } = await import('fflate');
  const files: Record<string, Uint8Array> = {};
  for (const kind of Object.keys(LOGO_KINDS) as LogoKind[]) {
    for (const color of Object.keys(LOGO_COLORS) as LogoColor[]) {
      const asks: LogoAsk[] = [{ kind, color, format: 'svg' }, { kind, color, format: 'png', size: 2048 },
        ...Object.keys(LOGO_COLORS[color].grounds).map((ground) => ({ kind, color, format: 'jpg' as const, size: 2048, ground }))];
      for (const a of asks) {
        const f = await logoFile(a);
        files[`${a.format.toUpperCase()}/${f.name}`] = new Uint8Array(f.body);
      }
    }
  }
  return Buffer.from(zipSync(files, { level: 6 }));
}
