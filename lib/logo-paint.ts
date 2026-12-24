// The Archy wordmark over a photo (kit rule 1), the parts that run inside a page: which wordmarks sit on
// a photo, and painting one in its colour. Plain code with no imports: the renderer runs these in its page
// and Canvas in its frame (lib/logo-on-photo.ts measures the colour on the server).

export type LogoSpot = { node: string; x: number; y: number; w: number; h: number };

/** The wordmarks in `doc` whose box overlaps a photo showing (a photo slot, an exploration image). */
export function logosOnPhotosIn(doc: Document, skip: string[]): LogoSpot[] {
  const view = doc.defaultView!;
  const out: LogoSpot[] = [];
  const photos: Element[] = [];
  for (const p of Array.from(doc.querySelectorAll('[data-slot-type="image"], [data-image], img'))) {
    const cs = view.getComputedStyle(p);
    const shows = p.tagName === 'IMG' || /url\(/.test(cs.backgroundImage);
    if (shows && !p.closest('svg') && cs.visibility !== 'hidden' && cs.display !== 'none' && +cs.opacity > 0) photos.push(p);
  }
  for (const svg of Array.from(doc.querySelectorAll('svg[viewBox="0 5 252 98"]'))) {
    const node = svg.getAttribute('data-node') || '';
    if (skip.indexOf(node) >= 0) continue;
    const r = svg.getBoundingClientRect();
    if (!r.width || !r.height) continue;
    let over = false;
    for (const p of photos) {
      const q = p.getBoundingClientRect();
      if (r.left < q.right && r.right > q.left && r.top < q.bottom && r.bottom > q.top) { over = true; break; }
    }
    if (over) out.push({ node, x: r.left, y: r.top, w: r.width, h: r.height });
  }
  return out;
}

/** Paints each wordmark in `doc` (by data-node, or by a selector) in its colour. */
export function paintLogosIn(doc: Document, colours: Record<string, string>) {
  for (const key of Object.keys(colours)) {
    const c = colours[key];
    const el = doc.querySelector(key.indexOf('svg') === 0 ? key : `svg[data-node="${key}"]`) as SVGElement | null;
    if (!el) continue;
    // An exploration's logo is drawn in currentColor: its holder's colour is all it takes (and the checks
    // can still hide it like a text).
    const holder = el.closest('[data-name="Logo Archy"]') as HTMLElement | null;
    if (holder && el.querySelector('[fill="currentColor"]')) { holder.style.color = c; continue; }
    el.style.fill = c;
    for (const n of Array.from(el.querySelectorAll('g, path, rect, circle, polygon')) as SVGElement[]) {
      const f = n.getAttribute('fill');
      if (f && f !== 'none') n.setAttribute('fill', c);
      if (n.style.fill) n.style.fill = c;
    }
  }
}
