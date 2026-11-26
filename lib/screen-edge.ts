import sharp from 'sharp';
import type { Page } from 'playwright-core';
import { medianLuminance } from './logo-on-photo';

// A product screen (a window or a card of the product) on a white or Ice ground gets a subtle grey edge,
// 2 px Neutral Lightest, so it reads apart from the ground (kit › Product). Measured on the page: the ground
// just outside each screen, with the screen hidden.

/** Luminance (0–1) above which the ground around a screen is too close to its white. */
export const PALE_FROM = 0.88;
const EDGE = 'var(--color-neutral-lightest)';

export async function edgeScreensOnLight(page: Page, width: number): Promise<number> {
  const boxes = (await page.evaluate(() => Array.from(document.querySelectorAll('[data-frame="screen"]')).map((el, i) => {
    (el as HTMLElement).dataset.edgeId = String(i);
    const r = el.getBoundingClientRect();
    return { i, x: r.left, y: r.top, w: r.width, h: r.height };
  }))) as { i: number; x: number; y: number; w: number; h: number }[];
  const vw = page.viewportSize();
  const ring = 16 * (width / 1080);
  let edged = 0;
  for (const b of boxes) {
    if (!b.w || !b.h) continue;
    const sel = `[data-edge-id="${b.i}"]`;
    await page.evaluate((q) => { const el = document.querySelector<HTMLElement>(q); if (el) el.style.visibility = 'hidden'; }, sel);
    // The part of the ring inside the artboard (a window bleeds off it).
    const x = Math.max(0, b.x - ring), y = Math.max(0, b.y - ring);
    const right = Math.min(vw?.width ?? width, b.x + b.w + ring), bottom = Math.min(vw?.height ?? 99999, b.y + b.h + ring);
    let pale = false;
    if (right - x > 2 && bottom - y > 2) {
      const shot = await page.screenshot({ clip: { x, y, width: right - x, height: bottom - y }, type: 'png', animations: 'disabled' });
      const { data, info } = await sharp(shot).raw().toBuffer({ resolveWithObject: true });
      pale = medianLuminance(data, info.channels) > PALE_FROM;
    }
    await page.evaluate(([q, on, edge]) => {
      const el = document.querySelector<HTMLElement>(q);
      if (!el) return;
      el.style.visibility = '';
      if (on) el.style.boxShadow = [el.style.boxShadow, `0 0 0 2px ${edge}`].filter((v) => v && v !== 'none').join(', ');
      delete el.dataset.edgeId;
    }, [sel, pale, EDGE] as const);
    if (pale) edged++;
  }
  return edged;
}
