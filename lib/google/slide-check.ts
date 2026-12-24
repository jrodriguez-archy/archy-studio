import 'server-only';

// Reads the PDF Google exports of a deck made by make_google_slides and finds what Google's own layout
// broke: text that runs off the slide, and text that wrapped onto more lines than its slot has and now
// sits on the text under it (Google Slides never shrinks text to fit). Positions are slide px
// (1920 × 1080), read from PDF points (720 × 405 per slide).

export type SlideItem = { x: number; top: number; bottom: number; w: number; size: number; text: string };
export type SlideIssue = { slide: number; kind: 'off-slide' | 'overlap'; text: string };

const W = 1920, H = 1080;

async function readItems(pdf: Uint8Array): Promise<SlideItem[][]> {
  const pdfjs = await import('pdfjs-dist/legacy/build/pdf.mjs');
  const doc = await pdfjs.getDocument({ data: pdf, disableFontFace: true, useSystemFonts: false, isEvalSupported: false }).promise;
  const slides: SlideItem[][] = [];
  for (let n = 1; n <= doc.numPages; n++) {
    const page = await doc.getPage(n);
    const { width, height } = page.getViewport({ scale: 1 });
    const k = W / width;
    const content = await page.getTextContent();
    slides.push(content.items.flatMap((i) => {
      if (!('str' in i) || !i.str.trim()) return [];
      const size = Math.hypot(i.transform[0], i.transform[1]) * k;
      const base = (height - i.transform[5]) * k;
      return [{ x: i.transform[4] * k, top: base - size * 0.78, bottom: base + size * 0.22, w: i.width * k, size, text: i.str.trim() }];
    }));
  }
  await doc.destroy();
  return slides;
}

const clip = (t: string) => (t.length > 40 ? `${t.slice(0, 38)}…` : t);

export function describeSlides(slides: SlideItem[][]): SlideIssue[] {
  const issues: SlideIssue[] = [];
  slides.forEach((items, i) => {
    const slide = i + 1;
    const off = items.filter((t) => t.x + t.w > W + 2 || t.bottom > H + 2 || t.x < -2 || t.top < -2);
    if (off.length) issues.push({ slide, kind: 'off-slide', text: `Slide ${slide}: "${clip(off[0].text)}" runs off the slide.` });
    // Two pieces of text on different lines that cover each other.
    const seen = new Set<string>();
    for (let a = 0; a < items.length; a++) for (let b = a + 1; b < items.length; b++) {
      const p = items[a], q = items[b];
      const lowH = Math.min(p.bottom - p.top, q.bottom - q.top);
      if (Math.abs(p.top - q.top) < lowH * 0.35) continue; // the same line
      const ox = Math.min(p.x + p.w, q.x + q.w) - Math.max(p.x, q.x);
      const oy = Math.min(p.bottom, q.bottom) - Math.max(p.top, q.top);
      if (ox > Math.min(p.w, q.w) * 0.2 && oy > lowH * 0.3) {
        const [upper, lower] = p.top < q.top ? [p, q] : [q, p];
        const key = `${upper.text}|${lower.text}`;
        if (seen.has(key)) continue;
        seen.add(key);
        issues.push({ slide, kind: 'overlap', text: `Slide ${slide}: "${clip(upper.text)}" runs into "${clip(lower.text)}" (more lines than its slot): shorten it.` });
      }
    }
  });
  return issues;
}

export async function checkSlides(pdf: Uint8Array): Promise<{ slides: number; issues: SlideIssue[] }> {
  const items = await readItems(pdf);
  return { slides: items.length, issues: describeSlides(items) };
}
