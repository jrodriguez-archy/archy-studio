// The page system of compose_document as pieces, so every page of a document carries the same cover, page
// head and folio without Claude writing them out (and getting a size or a page number wrong):
//   <div data-piece="cover" data-label="Trial recap · Brightwater" data-title="Your trial," data-accent="in results." data-meta="February 4, 2027 · Maya Torres"></div>
//   <div data-piece="page-head" data-label="Next steps" data-title="From yes to live in four weeks"></div>
//   <div data-piece="folio"></div>   (data-on="dark" on a Navy band, data-logo="true" for the logo at the bottom left)
//   <div data-piece="page-body" data-label="Next steps" data-title="From yes to live" data-gap="40">…blocks…</div>
//     an interior page as one column: the head, then its blocks in order with an even gap (no positions to guess)
// Studio writes them out before the page is drawn; the folio gets the page number and the total.

const attrOf = (attrs: string, k: string) => attrs.match(new RegExp(`\\bdata-${k}="([^"]*)"`, 'i'))?.[1];

/** Where the body starts under a page head of one or two lines (letter page units). */
export const PAGE_HEAD_BOTTOM = { one: 246, two: 308 } as const;

export function expandPagePieces(html: string, at: { page: number; total: number; width: number; height: number }): { html: string; problems: string[] } {
  const problems: string[] = [];
  const slide = at.width > at.height;
  const d = slide ? 1 : at.width / 1275;
  const px = (n: number) => `${Math.round(n * d)}px`;
  const m = slide ? 120 : 96;
  // page-body holds blocks: find its closing tag by counting nested divs.
  let src = html;
  for (let guard = 0; guard < 20; guard++) {
    const open = /<div\b([^>]*\bdata-piece="page-body"[^>]*)>/i.exec(src);
    if (!open) break;
    let depth = 1, i = open.index + open[0].length;
    const tag = /<\/?div\b[^>]*>/gi;
    tag.lastIndex = i;
    let m2: RegExpExecArray | null, end = -1;
    while ((m2 = tag.exec(src))) { depth += m2[0][1] === '/' ? -1 : 1; if (!depth) { end = m2.index; i = tag.lastIndex; break; } }
    if (end < 0) { problems.push('The page-body piece is not closed.'); break; }
    const attrs = open[1], inner = src.slice(open.index + open[0].length, end);
    const label = attrOf(attrs, 'label'), title = attrOf(attrs, 'title');
    const gap = Number(attrOf(attrs, 'gap')) || 40;
    const head = title ? `<div data-name="Head" style="display: flex; flex-direction: column; gap: ${px(12)}">${label ? `<div data-name="Label" style="font: 500 ${px(18)}/${px(22)} var(--font-body); letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-royal-blue-500)">${label}</div>` : ''}<div data-name="H1" style="font: 600 ${px(56)}/${px(62)} var(--font-heading); letter-spacing: -0.02em; color: var(--color-blue-tint-800)">${title}</div></div>` : '';
    const box = `<div data-name="Page body" style="position: absolute; left: ${px(m)}; right: ${px(m)}; top: ${px(96)}; bottom: ${px(slide ? 110 : 140)}; display: flex; flex-direction: column; gap: ${px(48)}">${head}<div data-name="Blocks" style="display: flex; flex-direction: column; gap: ${px(gap)}">${inner}</div></div>`;
    src = src.slice(0, open.index) + box + src.slice(i);
  }
  const out = src.replace(/<(div|span)\b([^>]*\bdata-piece="(cover|page-head|folio)"[^>]*)>\s*<\/\1>/gi, (_whole, _tag: string, attrs: string, kind: string) => {
    const label = attrOf(attrs, 'label');
    const title = attrOf(attrs, 'title');
    if (kind === 'folio') {
      const dark = attrOf(attrs, 'on') === 'dark';
      const inset = slide ? 56 : 64;
      const logo = attrOf(attrs, 'logo') === 'true' ? `<div data-piece="logo" data-name="Logo Archy" style="position: absolute; left: ${px(m)}; bottom: ${px(inset)}; width: ${px(slide ? 160 : 150)}"></div>` : '';
      return `${logo}<div data-name="Folio" style="position: absolute; right: ${px(inset)}; bottom: ${px(inset)}; font: 400 ${px(slide ? 22 : 18)}/${px(slide ? 28 : 24)} var(--font-body); color: ${dark ? 'var(--color-blue-tint-300)' : 'var(--color-neutral)'}">archy.com · ${at.page} of ${at.total}</div>`;
    }
    if (!title) { problems.push(`The ${kind} piece needs data-title.`); return ''; }
    if (kind === 'page-head') {
      const eyebrow = label ? `<div data-name="Label" style="position: absolute; left: ${px(m)}; top: ${px(96)}; font: 500 ${px(18)}/${px(22)} var(--font-body); letter-spacing: 0.06em; text-transform: uppercase; color: var(--color-royal-blue-500)">${label}</div>` : '';
      return `${eyebrow}<div data-name="H1" style="position: absolute; left: ${px(m)}; top: ${px(label ? 136 : 96)}; width: ${Math.round(at.width - 2 * m * d)}px; font: 600 ${px(56)}/${px(62)} var(--font-heading); letter-spacing: -0.02em; color: var(--color-blue-tint-800)">${title}</div>`;
    }
    // The cover: a Navy band over the top of the page with the white logo; the label, the title and the meta
    // line stack up from the band's bottom margin, so a two-line title grows upward into the band's room.
    const band = Number(attrOf(attrs, 'height')) || 600;
    const accent = attrOf(attrs, 'accent');
    // A long title steps down so it stays on two or three lines under the logo (about 24 characters a line at 96).
    const chars = (title + (accent ? ` ${accent}` : '')).replace(/&[a-z]+;/g, ' ').length;
    const size = chars > 44 ? 76 : chars > 30 ? 84 : 96;
    const meta = attrOf(attrs, 'meta');
    return `<div data-name="Cover Band" style="position: absolute; left: 0; top: 0; width: ${at.width}px; height: ${px(band)}; background: var(--color-blue-tint-800)"></div>`
      + `<div data-piece="logo" data-name="Logo Archy" style="position: absolute; left: ${px(m)}; top: ${px(96)}; width: ${px(210)}"></div>`
      + `<div data-name="Cover" style="position: absolute; left: ${px(m)}; bottom: ${Math.round(at.height - (band - 88) * d)}px; width: ${Math.round(at.width - 2 * m * d)}px; display: flex; flex-direction: column; align-items: flex-start; gap: ${px(28)}">`
      + (label ? `<div data-name="Label" style="display: flex; align-items: center; gap: ${px(14)}"><div style="width: ${px(32)}; height: ${px(3)}; background: var(--color-blue-tint-300)"></div><span style="font: 500 ${px(20)}/${px(24)} var(--font-body); letter-spacing: 0.08em; text-transform: uppercase; color: var(--color-blue-tint-300)">${label}</span></div>` : '')
      + `<div data-name="Title" style="font: 600 ${px(size)}/${px(Math.round(size * 1.05))} var(--font-heading); letter-spacing: -0.02em; color: var(--color-white)">${title}${accent ? ` <span style="color: var(--color-blue-tint-300)">${accent}</span>` : ''}</div>`
      + (meta ? `<div data-name="Meta" style="font: 400 ${px(22)}/${px(30)} var(--font-body); color: var(--color-blue-tint-300)">${meta}</div>` : '')
      + `</div>`;
  });
  return { html: out, problems };
}
