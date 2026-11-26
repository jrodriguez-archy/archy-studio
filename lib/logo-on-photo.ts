import sharp from 'sharp';
import type { Page } from 'playwright-core';
import type { Edits } from './canvas-shared';

// The Archy wordmark over a photo follows the photo, not the theme (kit rule 1): Royal Blue where the
// photo around it is light, white where it is dark. A template's logo colour is set for its placeholder
// photo; once the requester's photo is in, the render measures the area around each logo that sits on a
// photo and picks the colour again.

export const ROYAL = '#013DF5';
export const WHITE = '#FFFFFF';
/** Median luminance (0–1) above which the area reads light. */
export const LIGHT_FROM = 0.55;
/** How far around the logo the photo is read (CSS px on a 1080 piece). */
const RING = 28;

export const logoColorFor = (luminance: number) => (luminance > LIGHT_FROM ? ROYAL : WHITE);

/** Median relative luminance (0–1) of an RGB(A) raw buffer, skipping transparent pixels. */
export function medianLuminance(raw: Buffer, channels: number): number {
  const values: number[] = [];
  for (let i = 0; i + 2 < raw.length; i += channels) {
    if (channels === 4 && raw[i + 3] < 128) continue;
    values.push((0.2126 * raw[i] + 0.7152 * raw[i + 1] + 0.0722 * raw[i + 2]) / 255);
  }
  if (!values.length) return 0;
  values.sort((a, b) => a - b);
  return values[Math.floor(values.length / 2)];
}

type Spot = { node: string; x: number; y: number; w: number; h: number };

// In the page: the wordmarks whose box overlaps a photo slot showing a photo.
function logosOnPhotos(skip: string[]): Spot[] {
  const out: { node: string; x: number; y: number; w: number; h: number }[] = [];
  const photos = [...document.querySelectorAll<HTMLElement>('[data-slot-type="image"]')].filter((p) => {
    const cs = getComputedStyle(p);
    return /url\(/.test(cs.backgroundImage) && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0;
  });
  for (const svg of document.querySelectorAll<SVGSVGElement>('svg[viewBox="0 5 252 98"]')) {
    const node = svg.getAttribute('data-node') ?? '';
    if (skip.includes(node)) continue;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    const over = photos.some((p) => {
      const q = p.getBoundingClientRect();
      return r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top;
    });
    if (over) out.push({ node, x: r.left, y: r.top, w: r.width, h: r.height });
  }
  return out;
}

/** Recolours, in the page, each wordmark that sits on a photo to suit that photo. Returns node → colour. */
export async function fitLogosToPhotos(page: Page, edits: Edits, width: number): Promise<Record<string, string>> {
  // A colour set by hand on the logo stays.
  const skip = Object.entries(edits).filter(([, e]) => e?.style?.color).map(([id]) => id);
  const spots = (await page.evaluate(logosOnPhotos, skip)) as Spot[];
  const chosen: Record<string, string> = {};
  const vw = page.viewportSize();
  const ring = RING * (width / 1080);
  for (const s of spots) {
    const sel = s.node ? `svg[data-node="${s.node}"]` : 'svg[viewBox="0 5 252 98"]';
    await page.evaluate((q) => { const el = document.querySelector<SVGElement>(q); if (el) el.style.visibility = 'hidden'; }, sel);
    const x = Math.max(0, s.x - ring), y = Math.max(0, s.y - ring);
    const clip = { x, y, width: Math.min((vw?.width ?? width) - x, s.w + 2 * ring), height: Math.min((vw?.height ?? 99999) - y, s.h + 2 * ring) };
    const shot = await page.screenshot({ clip, type: 'png', animations: 'disabled' });
    const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
    const colour = logoColorFor(medianLuminance(data, info.channels));
    await page.evaluate(([q, c]) => {
      const el = document.querySelector<SVGElement>(q);
      if (!el) return;
      el.style.visibility = '';
      el.style.fill = c;
      for (const n of el.querySelectorAll<SVGElement>('g, path, rect, circle, polygon')) {
        if (n.getAttribute('fill') && n.getAttribute('fill') !== 'none') n.setAttribute('fill', c);
        if (n.style.fill) n.style.fill = c;
      }
    }, [sel, colour] as const);
    chosen[s.node || sel] = colour;
  }
  return chosen;
}
