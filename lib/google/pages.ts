import 'server-only';

// Reads the PDF Google exports of a Doc made by make_google_doc and finds what a designer would fix:
// a blank page, a page that ends on a heading, a page left short before more text, the last few lines
// spilling onto a page of their own. Positions are PDF points from the top (Letter is 612 x 792); the
// interior pages' text runs from 97 pt (under the header logo) to 720 pt (above the footer).

const BODY_TOP = 97, BODY_BOTTOM = 720;
/** The interior text area as fractions of the page height, for measuring what a page's drawing fills. */
export const BODY_BAND: [number, number] = [BODY_TOP / 792, BODY_BOTTOM / 792];
const HEADING = 14;      // pt: Heading 2 is 15, Heading 1 22, Title 46; body text is 11
const TITLE = 40;
// How full a page must be: a page that ends earlier because the next block moved on, and the last page before a
// full-page closing.
const GAP = 0.82, LAST_GAP = 0.86;

export type PageInfo = {
  page: number;
  kind: 'cover' | 'interior' | 'blank';
  fill: number;          // share of the text area used, 0 to 1 (interior pages)
  first: string;         // the page's first heading, or its first line
  headings?: string[];   // every heading on it (interior pages), to know which section sits where
};
export type PageIssue = { page: number; kind: 'blank' | 'heading-alone' | 'short' | 'spill' | 'gap'; text: string };

type Item = { y: number; size: number; text: string };

async function readItems(pdf: Uint8Array): Promise<Item[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: pdf, disableFontFace: true, useSystemFonts: false, isEvalSupported: false }).promise;
  const pages: Item[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { height } = page.getViewport({ scale: 1 });
    const content = await page.getTextContent();
    pages.push(content.items.flatMap((i) => {
      if (!('str' in i) || !i.str.trim()) return [];
      return [{ y: height - i.transform[5], size: Math.hypot(i.transform[0], i.transform[1]), text: i.str.trim() }];
    }));
  }
  await doc.destroy();
  return pages;
}

/** `ink`: per page, how far its drawing reaches in the text area (pictures count, not only text), 0–1. */
export function describePages(pages: Item[][], ink: number[] = []): { pages: PageInfo[]; issues: PageIssue[] } {
  const info: PageInfo[] = pages.map((items, i) => {
    // The interior footer is "archy.com" alone in small type; a cover's footer line can also hold an
    // archy.com address ("Updated November 2026 · people@archy.com"), so it must not count.
    const footer = items.some((t) => t.y > BODY_BOTTOM && t.text === 'archy.com' && t.size <= 10);
    const body = items.filter((t) => t.y >= BODY_TOP - 12 && t.y <= BODY_BOTTOM).sort((a, b) => a.y - b.y);
    const heading = body.find((t) => t.size >= HEADING);
    const first = (heading ?? body[0] ?? items[0])?.text ?? '';
    if (!items.length || (footer && !body.length)) return { page: i + 1, kind: 'blank', fill: 0, first: '' };
    if (!footer) return { page: i + 1, kind: 'cover', fill: 1, first };
    const last = body[body.length - 1];
    const text = Math.min(1, Math.max(0, (last.y - BODY_TOP) / (BODY_BOTTOM - BODY_TOP)));
    return { page: i + 1, kind: 'interior', fill: Math.max(text, Math.min(1, ink[i] ?? 0)), first, headings: body.filter((t) => t.size >= HEADING).map((t) => t.text) };
  });

  const issues: PageIssue[] = [];
  info.forEach((p, i) => {
    const items = pages[i];
    const next = info[i + 1];
    if (p.kind === 'blank') { issues.push({ page: p.page, kind: 'blank', text: `Page ${p.page} is blank.` }); return; }
    if (p.kind !== 'interior') return;
    const body = items.filter((t) => t.y >= BODY_TOP - 12 && t.y <= BODY_BOTTOM).sort((a, b) => a.y - b.y);
    const last = body[body.length - 1];
    // A heading as the page's last line: its text is on the next page.
    if (next && last && last.size >= HEADING && last.text.length < 90) {
      issues.push({ page: p.page, kind: 'heading-alone', text: `Page ${p.page} ends with the heading "${last.text}" alone; its text starts on page ${next.page}.` });
    }
    // The last lines of a page spilled onto a page of their own.
    const prev = info[i - 1];
    // (A page that opens on a heading holds a whole section that moved down whole: that is fine.)
    const spill = prev?.kind === 'interior' && prev.fill > 0.85 && p.fill < 0.25 && !!body[0] && body[0].size < HEADING
      && (!next || next.kind !== 'interior' || startsTitle(pages[i + 1]));
    if (spill) {
      issues.push({ page: p.page, kind: 'spill', text: `Page ${p.page} holds only the last few lines of page ${prev.page} ("${body[0]?.text ?? ''}"…). Shorten or remove a block on page ${prev.page} so it ends there.` });
      return;
    }
    // A nearly empty page right before the closing (a short last section that fell onto a page of its own).
    if (next?.kind === 'interior' && startsTitle(pages[i + 1]) && p.fill < 0.15) {
      issues.push({ page: p.page, kind: 'short', text: `Page ${p.page} is only ${Math.round(p.fill * 100)}% full and the closing starts on page ${next.page}: the Doc carries a nearly empty page. Move that last section into the section before it, into the closing (its after blocks), or cut it.` });
      return;
    }
    // A page left short although more text follows on the next one (not when the next is a closing).
    if (next?.kind === 'interior' && !startsTitle(pages[i + 1]) && p.fill < 0.35) {
      issues.push({ page: p.page, kind: 'short', text: `Page ${p.page} is only ${Math.round(p.fill * 100)}% full and the text goes on at page ${next.page} ("${next.first}"). If the next section starts a new page on purpose, keep it; otherwise send it without new_page, or move a table or block up.` });
      return;
    }
    // A page that ends early because the next block did not fit under it: an empty bottom a reader notices.
    // (Juan, 2026-12: a quarter of a page left empty already reads as a hole.)
    if (next?.kind === 'interior' && !startsTitle(pages[i + 1]) && p.fill < GAP) {
      issues.push({ page: p.page, kind: 'gap', text: `Page ${p.page} ends at ${Math.round(p.fill * 100)}% because what follows ("${next.first}") did not fit under it: an empty bottom. Fill it: a bigger picture on that page (image height), a short block moved up, or two short sections joined.` });
      return;
    }
    // The last page before a full-page closing, left mostly empty.
    if (next?.kind === 'cover' && p.fill < LAST_GAP) {
      issues.push({ page: p.page, kind: 'gap', text: `Page ${p.page}, the last before the closing, ends at ${Math.round(p.fill * 100)}%: an empty bottom. Fill it with what the brief already gives: a bigger picture, a short quote, a stat band or a callout from facts in the Doc; never new facts.` });
    }
  });
  return { pages: info, issues };
}
const startsTitle = (items: Item[] | undefined) => {
  const body = (items ?? []).filter((t) => t.y >= BODY_TOP - 12 && t.y <= BODY_BOTTOM).sort((a, b) => a.y - b.y);
  return body.slice(0, 3).some((t) => t.size >= TITLE);
};

export async function checkPages(pdf: Uint8Array, ink: number[] = []) {
  return describePages(await readItems(pdf), ink);
}
