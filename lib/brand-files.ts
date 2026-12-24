import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';

// Brand › Logo: every logo file drawn from the brand's one master (brand-kit/<brand>/…svg) when it is asked
// for, so nobody keeps a folder of exports in step. Only the colourways each brand allows:
// - Archy: the wordmark is Royal Blue on white or light grounds and white on dark ones; never Navy, never black.
// - DOC: red on cream, cream on red (and on the Dark and track grounds), and ink with the red square on the
//   light ground. Its square's bar is a hole: the ground shows through it.

/** `colors`: the colourways this mark comes in when not all of them (DOC's symbol has no ink wordmark). */
type Kind = { label: string; viewBox: string; w: number; h: number; colors?: string[] };
type Colorway = { label: string; on: string; fill: string; square?: string; grounds: Record<string, string> };
type LogoSpec = { master: string; kinds: Record<string, Kind>; colors: Record<string, Colorway>; clear: number };

export const LOGOS = {
  archy: {
    master: 'brand-kit/archy/logo.svg',
    kinds: {
      wordmark: { label: 'Wordmark', viewBox: '0 5 252 98', w: 252, h: 98 },
      symbol: { label: 'Symbol', viewBox: '0 5 63 98', w: 63, h: 98 },
    },
    colors: {
      royal: { label: 'Royal Blue', fill: '#013DF5', on: 'White and light backgrounds', grounds: { white: '#FFFFFF' } },
      white: { label: 'White', fill: '#FFFFFF', on: 'Navy, Royal and dark backgrounds', grounds: { navy: '#00004E', royal: '#013DF5' } },
    },
    // Clear space: half the mark's height.
    clear: 0.5,
  },
  doc: {
    master: 'brand-kit/doc/lockup.svg',
    kinds: {
      lockup: { label: 'Lockup', viewBox: '0 0 140.925 51.6', w: 140.925, h: 51.6 },
      symbol: { label: 'Symbol', viewBox: '0 0 47.912 51.6', w: 47.912, h: 51.6, colors: ['red', 'cream'] },
    },
    colors: {
      'ink-red': { label: 'Ink and red', fill: '#222222', square: '#ED0606', on: 'Cream and light backgrounds', grounds: { cream: '#FAF9EE' } },
      red: { label: 'Red', fill: '#ED0606', on: 'Cream backgrounds', grounds: { cream: '#FAF9EE' } },
      cream: { label: 'Cream', fill: '#F3F1D9', on: 'Red, Dark, Startup and Acquisition backgrounds', grounds: { red: '#ED0606', dark: '#222222', startup: '#69228F', acquisition: '#00593E' } },
    },
    // Clear space: the wordmark's cap height, a quarter of the lockup's height.
    clear: 0.25,
  },
} satisfies Record<'archy' | 'doc', LogoSpec>;
export type LogoBrand = keyof typeof LOGOS;
const spec = (brand: LogoBrand): LogoSpec => LOGOS[brand];

// Archy's names, kept for the pages and tests that read them.
export const LOGO_KINDS = LOGOS.archy.kinds;
export const LOGO_COLORS = LOGOS.archy.colors;
export type LogoKind = string;
export type LogoColor = string;
export type LogoFormat = 'svg' | 'png' | 'jpg';

/** Long side of a PNG or JPG, in px. */
export const LOGO_SIZES = [512, 1024, 2048, 4096] as const;

const masters = new Map<string, Promise<string>>();
const readMaster = (file: string) => {
  if (!masters.has(file)) masters.set(file, fs.readFile(path.join(process.cwd(), file), 'utf8'));
  return masters.get(file)!;
};

/** The colourways a mark comes in. */
export const colorsOf = (brand: LogoBrand, kind: string) => spec(brand).kinds[kind]?.colors ?? Object.keys(spec(brand).colors);

export function isLogo(brand: string, kind: string, color: string): brand is LogoBrand {
  return brand in LOGOS && kind in spec(brand as LogoBrand).kinds && colorsOf(brand as LogoBrand, kind).includes(color);
}

export async function logoSvg(kind: LogoKind, color: LogoColor, brand: LogoBrand = 'archy'): Promise<string> {
  const s = spec(brand), k = s.kinds[kind], c = s.colors[color];
  if (!k || !c) throw new Error('Unknown logo.');
  return (await readMaster(s.master))
    .replace(/<!--[\s\S]*?-->\s*/g, '')
    .replace(/viewBox="[^"]*"/, `viewBox="${k.viewBox}" width="${k.w}" height="${k.h}"`)
    .replace(/currentColor|WORDMARK/g, c.fill)
    .replace(/SQUARE/g, c.square ?? c.fill);
}

export type LogoAsk = { brand?: LogoBrand; kind: LogoKind; color: LogoColor; format: LogoFormat; size?: number; ground?: string };

/** A file name people can keep: archy-wordmark-royal-2048.png, doc-lockup-cream-on-red-1024.jpg. */
export function logoName({ brand = 'archy', kind, color, format, size, ground }: LogoAsk) {
  return [brand, kind, color, format === 'jpg' ? `on-${ground}` : null, format === 'svg' ? null : size].filter(Boolean).join('-') + `.${format}`;
}

/** The asked file. PNG: transparent, trimmed to the mark. JPG: on its ground with the brand's clear space
 *  all around. */
export async function logoFile(ask: LogoAsk): Promise<{ body: Buffer; type: string; name: string }> {
  const brand = ask.brand ?? 'archy';
  const { kind, color, format } = ask;
  const svg = await logoSvg(kind, color, brand);
  if (format === 'svg') return { body: Buffer.from(svg), type: 'image/svg+xml', name: logoName(ask) };
  const size = LOGO_SIZES.includes(ask.size as (typeof LOGO_SIZES)[number]) ? ask.size! : 2048;
  const sharp = (await import('sharp')).default;
  const s = spec(brand), k = s.kinds[kind];
  if (format === 'png') {
    // Drawn at the size asked (a vector rendered large, never a small image scaled up).
    const scale = size / Math.max(k.w, k.h);
    const body = await sharp(Buffer.from(svg), { density: Math.ceil(72 * scale) + 1 })
      .resize({ width: k.w >= k.h ? size : undefined, height: k.h > k.w ? size : undefined }).png().toBuffer();
    return { body, type: 'image/png', name: logoName({ ...ask, size }) };
  }
  const grounds = s.colors[color].grounds;
  const ground = ask.ground && grounds[ask.ground] ? ask.ground : Object.keys(grounds)[0];
  // The whole file (mark + clear space) has the asked long side.
  const pad = k.h * s.clear;
  const scale = size / Math.max(k.w + 2 * pad, k.h + 2 * pad);
  const W = Math.round((k.w + 2 * pad) * scale), H = Math.round((k.h + 2 * pad) * scale);
  const w = Math.round(k.w * scale), h = Math.round(k.h * scale);
  const mark = await sharp(Buffer.from(svg), { density: Math.ceil(72 * scale) + 1 }).resize({ width: w, height: h }).png().toBuffer();
  const body = await sharp({ create: { width: W, height: H, channels: 3, background: grounds[ground] } })
    .composite([{ input: mark, left: Math.round((W - w) / 2), top: Math.round((H - h) / 2) }]).jpeg({ quality: 92 }).toBuffer();
  return { body, type: 'image/jpeg', name: logoName({ ...ask, size, ground }) };
}

/** Every logo of a brand, as a ZIP: each mark and colour in SVG, PNG at 2048 and JPG on each of its grounds. */
export async function logosZip(brand: LogoBrand = 'archy'): Promise<Buffer> {
  const { zipSync } = await import('fflate');
  const s = spec(brand);
  const files: Record<string, Uint8Array> = {};
  for (const kind of Object.keys(s.kinds)) {
    for (const color of colorsOf(brand, kind)) {
      const asks: LogoAsk[] = [{ brand, kind, color, format: 'svg' }, { brand, kind, color, format: 'png', size: 2048 },
        ...Object.keys(s.colors[color].grounds).map((ground) => ({ brand, kind, color, format: 'jpg' as const, size: 2048, ground }))];
      for (const a of asks) {
        const f = await logoFile(a);
        files[`${a.format.toUpperCase()}/${f.name}`] = new Uint8Array(f.body);
      }
    }
  }
  return Buffer.from(zipSync(files, { level: 6 }));
}

// ---- Brand › Mascot: the flat mascot drawn for the ground he will sit on (his antenna and edges follow it) ----

export const MASCOT_GROUNDS = { white: '#FFFFFF', ice: '#E6F4FF', royal: '#013DF5', navy: '#00004E' } as const;
export type MascotGroundKey = keyof typeof MASCOT_GROUNDS;
export type MascotAsk = { form: 'head' | 'body'; expression?: string; pose?: string; agent?: string; ground: MascotGroundKey; format: LogoFormat; size?: number };

/** The mascot's SVG for a download: his viewBox opened up so a pose or an agent's objects are never cut. */
export async function mascotFileSvg(ask: MascotAsk): Promise<string> {
  const { AGENTS, EXPRESSIONS, POSES, HEAD, BODY, mascotSvg } = await import('./mascot');
  const agent = ask.agent && ask.agent in AGENTS ? (ask.agent as keyof typeof AGENTS) : undefined;
  const pose = !agent && ask.pose && ask.pose in POSES ? (ask.pose as keyof typeof POSES) : undefined;
  const form = agent || pose ? 'body' : ask.form;
  const expression = (EXPRESSIONS as readonly string[]).includes(ask.expression ?? '') ? ask.expression as (typeof EXPRESSIONS)[number]
    : agent ? AGENTS[agent].face : pose ? POSES[pose].face : 'happy';
  const props = agent ? (await fs.readFile(path.join(process.cwd(), 'brand-kit/archy/mascot', `props-${agent}.svg`), 'utf8')).replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '') : undefined;
  const svg = mascotSvg({ id: 'm', form, expression, ground: ask.ground, raise: false, pose, props: props && `<g data-part="props">${props}</g>` });
  const box = form === 'body' ? BODY : HEAD;
  const m = Math.round(box.w * 0.12);
  const [vw, vh] = [box.w + 2 * m, box.h + 2 * m].map((n) => +n.toFixed(2));
  return svg.replace(/viewBox="[^"]*"/, `viewBox="${-m} ${-m} ${vw} ${vh}"`).replace(/width="100%" height="100%"/, `width="${vw}" height="${vh}"`);
}

export function mascotName(ask: MascotAsk) {
  const what = ask.agent ? `agent-${ask.agent}` : ask.pose ? `${ask.pose}` : `${ask.form}-${ask.expression ?? 'happy'}`;
  return ['archy-mascot', what, `for-${ask.ground}`, ask.format === 'svg' ? null : ask.size].filter(Boolean).join('-') + `.${ask.format}`;
}

/** The mascot file: SVG; PNG transparent and trimmed to him; JPG on his ground with some air around. */
export async function mascotFile(ask: MascotAsk): Promise<{ body: Buffer; type: string; name: string }> {
  const svg = await mascotFileSvg(ask);
  if (ask.format === 'svg') return { body: Buffer.from(svg), type: 'image/svg+xml', name: mascotName(ask) };
  const size = LOGO_SIZES.includes(ask.size as (typeof LOGO_SIZES)[number]) ? ask.size! : 2048;
  const sharp = (await import('sharp')).default;
  const vw = Number(svg.match(/width="([\d.]+)"/)![1]);
  // Drawn large, then trimmed to the mascot and brought to the asked long side.
  const big = await sharp(Buffer.from(svg), { density: Math.ceil((72 * size * 1.3) / vw) }).png().toBuffer();
  const trimmed = await sharp(big).trim({ threshold: 1 }).png().toBuffer();
  const meta = await sharp(trimmed).metadata();
  const long = Math.max(meta.width!, meta.height!);
  if (ask.format === 'png') {
    const body = await sharp(trimmed).resize({ width: meta.width! >= meta.height! ? size : undefined, height: meta.height! > meta.width! ? size : undefined }).png().toBuffer();
    return { body, type: 'image/png', name: mascotName({ ...ask, size }) };
  }
  const inner = Math.round(size * 0.8);
  const fit = await sharp(trimmed).resize({ width: meta.width! === long ? inner : undefined, height: meta.height! === long ? inner : undefined }).png().toBuffer();
  const fm = await sharp(fit).metadata();
  const body = await sharp({ create: { width: size, height: size, channels: 3, background: MASCOT_GROUNDS[ask.ground] } })
    .composite([{ input: fit, left: Math.round((size - fm.width!) / 2), top: Math.round((size - fm.height!) / 2) }]).jpeg({ quality: 92 }).toBuffer();
  return { body, type: 'image/jpeg', name: mascotName({ ...ask, size }) };
}

// ---- Brand › 2D mascot, Illustrations, Backgrounds: the kit's own files, converted when asked ----

const KIT_FILE = /^kit\/(illustrations|mascot2d)\/[a-z0-9/._-]+\.webp$/i;
const TEXTURES = ['white', 'pure-white', 'mist', 'ice', 'sky', 'royal-blue', 'primary', 'deep-blue', 'navy'] as const;
export const BACKGROUNDS = TEXTURES;
export type KitFormat = 'png' | 'jpg' | 'webp';

/** A kit file (kit/… in the public bucket, texture:<name> or product:<file>) as PNG, JPG or WebP, at its size or smaller. */
export async function kitFile(src: string, format: KitFormat, opts: { size?: number; name?: string; ground?: string } = {}): Promise<{ body: Buffer; type: string; name: string }> {
  const sharp = (await import('sharp')).default;
  let input: Buffer;
  let base: string;
  const texture = src.match(/^texture:([a-z-]+)$/)?.[1];
  const product = src.match(/^product:((?:elements\/)?[a-z0-9-]+\.webp)$/)?.[1];
  if (product) {
    input = await fs.readFile(path.join(process.cwd(), 'brand-kit/archy/product', product));
    base = `archy-product-${product.replace(/^elements\//, '').replace(/\.webp$/, '')}`;
  } else if (texture) {
    if (!(TEXTURES as readonly string[]).includes(texture)) throw new Error('Unknown background.');
    input = await fs.readFile(path.join(process.cwd(), 'brand-kit/archy/textures', `${texture}.png`));
    base = `archy-background-${texture}`;
  } else {
    if (!KIT_FILE.test(src) || src.includes('..')) throw new Error('Not a brand file.');
    const { illustrationIndex } = await import('./illustrations');
    const { publicFile } = await import('./mascot2d');
    const res = await fetch(publicFile((await illustrationIndex()).bucket || 'thumbs', src), { signal: AbortSignal.timeout(20_000) });
    if (!res.ok) throw new Error('This file is not available right now.');
    input = Buffer.from(await res.arrayBuffer());
    base = `archy-${src.split('/').pop()!.replace(/\.webp$/, '').replace(/-[0-9a-f]{8}$/, '')}`;
  }
  const name = (opts.name?.replace(/[^a-z0-9-]/gi, '').toLowerCase() || base) + (opts.size ? `-${opts.size}` : '') + `.${format}`;
  let img = sharp(input);
  if (opts.size) img = img.resize(opts.size, opts.size, { fit: 'inside', withoutEnlargement: true });
  if (format === 'png') return { body: await img.png().toBuffer(), type: 'image/png', name };
  if (format === 'webp') return { body: await img.webp({ quality: 90 }).toBuffer(), type: 'image/webp', name };
  return { body: await img.flatten({ background: opts.ground && /^#[0-9a-f]{6}$/i.test(opts.ground) ? opts.ground : '#FFFFFF' }).jpeg({ quality: 92 }).toBuffer(), type: 'image/jpeg', name };
}
