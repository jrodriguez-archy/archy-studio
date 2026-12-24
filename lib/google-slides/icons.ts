import 'server-only';

// Icons on a slide, from Archy's set (Hugeicons Stroke Rounded, the free package): 24 grid, stroke
// 1.5, round caps, in the colour of the master's icon it replaces. Drawn as a PNG (Google Slides
// imports the picture, not an SVG).

type Element = [string, Record<string, string>];
let icons: Record<string, unknown> | null = null;
async function set() {
  if (!icons) icons = (await import('@hugeicons/core-free-icons')) as unknown as Record<string, unknown>;
  return icons;
}

// "calendar-03", "Calendar 03", "Calendar03" and "Calendar03Icon" are the same icon.
const keyOf = (name: string) => `${name.trim().replace(/Icon$/, '').split(/[^A-Za-z0-9]+/).filter(Boolean).map((w) => w[0].toUpperCase() + w.slice(1)).join('')}Icon`;
const plain = (key: string) => key.replace(/Icon$/, '').replace(/([a-z])([A-Z0-9])/g, '$1-$2').replace(/([0-9])([A-Z])/g, '$1-$2').toLowerCase();

export async function findIcon(name: string): Promise<{ ok: true; elements: Element[] } | { ok: false; near: string[] }> {
  const all = await set();
  const key = keyOf(name);
  const hit = all[key];
  if (Array.isArray(hit)) return { ok: true, elements: hit as Element[] };
  const words = plain(key).split('-').filter((w) => w.length > 2 && !/^\d+$/.test(w));
  const near = Object.keys(all).filter((k) => k.endsWith('Icon') && !k.endsWith('FreeIcons') && words.some((w) => plain(k).includes(w))).slice(0, 8).map(plain);
  return { ok: false, near };
}

const kebab = (k: string) => k.replace(/[A-Z]/g, (c) => `-${c.toLowerCase()}`);
export function iconSvg(elements: Element[], color: string, size = 24): string {
  const body = elements.map(([tag, attrs]) => {
    const a = Object.entries(attrs).filter(([k]) => k !== 'key').map(([k, v]) => `${kebab(k)}="${String(v).replace(/currentColor/g, color).replace(/"/g, '&quot;')}"`).join(' ');
    return `<${tag} ${a}/>`;
  }).join('');
  return `<svg xmlns="http://www.w3.org/2000/svg" width="${size}" height="${size}" viewBox="0 0 24 24" fill="none" color="${color}">${body}</svg>`;
}

// The colour the master's icon is drawn in: the average of its visible pixels.
export async function inkColor(png: Uint8Array): Promise<string> {
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(Buffer.from(png)).ensureAlpha().raw().toBuffer({ resolveWithObject: true });
  let r = 0, g = 0, b = 0, n = 0;
  for (let i = 0; i < data.length; i += info.channels) {
    if (data[i + 3] < 200) continue;
    r += data[i]; g += data[i + 1]; b += data[i + 2]; n++;
  }
  if (!n) return '#1B4DFF';
  const hex = (v: number) => Math.round(v / n).toString(16).padStart(2, '0');
  return `#${hex(r)}${hex(g)}${hex(b)}`;
}

export async function iconPng(elements: Element[], color: string, px: number): Promise<Uint8Array> {
  const sharp = (await import('sharp')).default;
  const out = await sharp(Buffer.from(iconSvg(elements, color, px))).png().toBuffer();
  return new Uint8Array(out);
}
