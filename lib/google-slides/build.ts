import 'server-only';
import { PORTRAITS, staticPlaceholder } from '../placeholders';
import { groundOf, productPicture, studioImage, type Ground } from '../studio-image';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { DeckInput } from './contract';
import { findIcon, iconPng, inkColor } from './icons';
import { addGroups, balanceColumns, closeEmptyBand, groupOf as itemOf, joinShapes, parseShapes, place, reflow } from './reflow';

// A Google Slides deck in the brand, built as a .pptx from the Deck Master (archy-marketing
// slides-export, every shape named after its Paper layer) and its slot catalog (layouts.json). Each
// requested slide is a copy of its master layout with its text slots filled by shape name, text that
// would run past its box set smaller, unused text slots removed and photos swapped. Canvas px: the
// deck is 1920 x 1080 (18 x 10.125 in); 8572.5 EMU per px.

const DIR = path.join(process.cwd(), 'brand-kit', 'archy', 'deck-master');

export type Slot = {
  name: string; kind: 'text' | 'fixed' | 'image'; x: number; y: number; w: number; h: number;
  size?: number; line?: number; font?: string; align?: string; upper?: boolean; wrap?: boolean;
  colors?: string[]; sample?: string; lines?: number; round?: boolean;
};
export type Layout = { slide: number; layout: string; category: string; ground: string | null; holds: string | null; slots: Slot[] };

let cache: { layouts: Layout[]; master: Record<string, Uint8Array> } | null = null;
async function load() {
  if (!cache) {
    const [json, pptx] = await Promise.all([readFile(path.join(DIR, 'layouts.json'), 'utf8'), readFile(path.join(DIR, 'master.pptx'))]);
    cache = { layouts: (JSON.parse(json) as { slides: Layout[] }).slides, master: unzipSync(new Uint8Array(pptx)) };
  }
  return cache;
}
export async function deckLayouts(): Promise<Layout[]> { return (await load()).layouts; }
const findLayout = (layouts: Layout[], name: string) => {
  const n = name.trim().toLowerCase().replace(/\s+/g, ' ');
  return layouts.find((l) => l.layout.toLowerCase() === n) ?? layouts.find((l) => l.layout.toLowerCase().replace(/[^a-z0-9]/g, '') === n.replace(/[^a-z0-9]/g, ''));
};

// ------------------------------------------------------------------ fitting
const ADVANCE = (font = '') => (/Onest/.test(font) ? 0.56 : /SemiBold|Medium/.test(font) ? 0.55 : 0.53);
export function linesFor(text: string, size: number, width: number, font?: string, upper?: boolean) {
  const per = Math.max(1, Math.floor(width / (size * ADVANCE(font) * (upper ? 1.12 : 1))));
  return text.split('\n').reduce((sum, para) => {
    let lines = 1, used = 0;
    for (const word of para.split(/\s+/).filter(Boolean)) {
      const w = word.length + (used ? 1 : 0);
      if (used + w > per && used) { lines++; used = word.length; } else used += w;
    }
    return sum + lines;
  }, 0);
}
// The share of the design's size at which the text keeps to the slot's lines (1 = as designed), down
// to 70%; below that it stays at 70% and the slide is reported as too long.
export function fitScale(slot: Slot, text: string): number {
  if (!slot.size || !slot.w) return 1;
  const allowed = Math.max(slot.lines ?? 1, text.split('\n').length);
  for (let k = 1; k >= 0.7; k -= 0.04) if (linesFor(text, slot.size * k, slot.w, slot.font, slot.upper) <= allowed) return Math.round(k * 100) / 100;
  return 0.7;
}

// ------------------------------------------------------------------ XML pieces
const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');

type Shape = { start: number; end: number; xml: string; name: string; kind: 'sp' | 'pic' };
function shapes(xml: string): Shape[] {
  const out: Shape[] = [];
  const re = /<p:(sp|pic)>[\s\S]*?<\/p:\1>/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(xml))) {
    const name = unesc(m[0].match(/<p:cNvPr id="\d+" name="([^"]*)"/)?.[1] ?? '');
    out.push({ start: m.index, end: m.index + m[0].length, xml: m[0], name, kind: m[1] as 'sp' | 'pic' });
  }
  return out;
}

// New text in a text shape: each line a paragraph styled like the master's paragraph in the same
// place (a two-tone headline keeps its colours line by line), sizes scaled by `k`.
// `style`: another shape whose paragraphs give the look (see rowStyle).
function fillText(sp: string, text: string, k: number, style?: string): string {
  const body = sp.match(/<p:txBody>([\s\S]*?)<\/p:txBody>/);
  if (!body) return sp;
  const head = body[1].match(/^[\s\S]*?(?=<a:p>)/)?.[0] ?? '';
  const src = (style && style.match(/<p:txBody>([\s\S]*?)<\/p:txBody>/)?.[1]) || body[1];
  const paras = [...src.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)].map((p) => ({
    // A property element is either self-closing or holds children (whose own "/>" must not end it).
    pPr: p[1].match(/<a:pPr\b[^>]*\/>|<a:pPr\b[^>]*>[\s\S]*?<\/a:pPr>/)?.[0] ?? '',
    rPr: p[1].match(/<a:rPr\b[^>]*\/>|<a:rPr\b[^>]*>[\s\S]*?<\/a:rPr>/)?.[0] ?? '<a:rPr lang="en-US" dirty="0"/>',
    end: p[1].match(/<a:endParaRPr[^>]*\/>/)?.[0] ?? '',
  }));
  if (!paras.length) return sp;
  const scale = (x: string) => (k === 1 ? x : x.replace(/\b(sz|spc)="(-?\d+)"/g, (_, a, v) => `${a}="${Math.round(+v * k)}"`));
  const lines = text.split('\n');
  const ps = lines.map((line, i) => {
    const t = paras[Math.min(i, paras.length - 1)];
    return `<a:p>${t.pPr}<a:r>${scale(t.rPr)}<a:t>${esc(line)}</a:t></a:r>${scale(t.end)}</a:p>`;
  }).join('');
  return sp.replace(body[0], `<p:txBody>${head}${ps}</p:txBody>`);
}

// Where the master highlights one item only because of its sample copy ("Row 3 Timing" in Royal Blue:
// the sample's AI-first row), new copy takes the style most of its siblings (same slot in the other
// items) share. Only the layouts listed: elsewhere a highlighted item is design (Archy's bar, the last
// milestone, white text on a filled card). Returns the sibling to style from, or undefined.
const colorsOf = (xml: string) => [...(xml.match(/<p:txBody>[\s\S]*?<\/p:txBody>/)?.[0] ?? '').matchAll(/(?:srgbClr|schemeClr) val="(\w+)"/g)].map((m) => m[1]).join(',');
const OPTIONAL_PICTURES: Record<string, RegExp> = { 'Market Map': /^Logo Slot/ };
const SAMPLE_HIGHLIGHT: Record<string, RegExp> = { 'Comparison Table': /^Row \d+ Timing$/ };
export function rowStyle(layout: string, name: string, master: { name: string; xml: string }[]): string | undefined {
  if (!SAMPLE_HIGHLIGHT[layout]?.test(name)) return undefined;
  const m = name.match(/^(.*?)(\d+)\b(.*)$/);
  if (!m) return undefined;
  const sibs = master.filter((s) => { const t = s.name.match(/^(.*?)(\d+)\b(.*)$/); return t && t[1] === m[1] && t[3] === m[3] && /<a:t>[^<]/.test(s.xml); });
  if (sibs.length < 3) return undefined;
  const count = new Map<string, number>();
  for (const s of sibs) count.set(colorsOf(s.xml), (count.get(colorsOf(s.xml)) ?? 0) + 1);
  const [top, n] = [...count].sort((a, b) => b[1] - a[1])[0];
  const self = sibs.find((s) => s.name === name) ?? sibs.find((s) => +s.name.match(/(\d+)/)![1] === +m[2]);
  const mine = self ? colorsOf(self.xml) : top;
  if (mine === top || n * 2 <= sibs.length) return undefined;
  return sibs.find((s) => colorsOf(s.xml) === top)!.xml;
}

// The room a text box really has. Drawn wider than its column (Paper's box runs past the column's
// rule): cut back to 40 px before the rule, so copy that wraps stays in its column (only a box still
// 300 px wide or more; a figure or number crossing a rule by design keeps its width). Free space under
// it, down to the next thing in its column (text, picture, rule): copy longer than its lines grows the
// box into it (only the lines it needs), keeping its designed size before it is set smaller.
function withinColumn(slot: Slot, sp: string, master: { name: string; x: number; y: number; w: number; h: number; text: boolean }[], text: string): { slot: Slot; xml: string } {
  let out = slot, xml = sp;
  const rule = slot.align && slot.align !== 'left' ? undefined : master
    .filter((r) => r.w <= 4 && r.h > r.w && !r.text && r.x > slot.x + 8 && r.x < slot.x + slot.w - 2 && r.y < slot.y + slot.h && r.y + r.h > slot.y)
    .sort((a, b) => a.x - b.x)[0];
  const w = rule ? rule.x - 40 - slot.x : 0;
  if (rule && w >= 300) { out = { ...out, w }; xml = xml.replace(/(<a:ext cx=")\d+(")/, `$1${Math.round(w * EMU)}$2`); }
  const line = out.line ?? (out.size ?? 20) * 1.2;
  if (out.wrap !== false && out.size && !/anchor="(ctr|b)"/.test(sp)) {
    const below = master.filter((m) => m.name !== out.name && !/^Meta\b/.test(m.name) && m.y >= out.y + out.h - 1
      && Math.min(m.x + m.w, out.x + out.w) - Math.max(m.x, out.x) > 20);
    const limit = below.length ? Math.min(...below.map((m) => m.y)) : 1056;
    const room = Math.floor((limit - 24 - out.y) / line);
    const need = linesFor(out.upper ? text.toUpperCase() : text, out.size, out.w, out.font, out.upper);
    const lines = Math.min(room, need);
    if (lines > Math.max(out.lines ?? 1, text.split('\n').length)) {
      const h = lines * line;
      out = { ...out, lines, h };
      xml = xml.replace(/(<a:ext cx="\d+" cy=")\d+(")/, `$1${Math.round(h * EMU)}$2`);
    }
  }
  return { slot: out, xml };
}

// ------------------------------------------------------------------ trimming a grid
// A layout made for N items (agenda rows, stats, table rows, columns) given fewer: the items' text
// leaves, and so must the lines that framed them. Items are the numbered slot groups ("Row 3 …",
// "Stat 4 …", "Item 05 …"). When the items left out all sit below the ones kept (the last rows), the
// vertical rules stop at the last kept row and the rules and cards below it go; when they sit to the
// right (the last column), the row rules stop at that column and what is right of it goes. The page's
// frame (the full-height side rules, the top and bottom rules, a rule above text that stays) stays.
const EMU = 8572.5;
type Geo = { start: number; end: number; xml: string; name: string; x: number; y: number; w: number; h: number };
function geometry(xml: string): Geo[] {
  const out: Geo[] = [];
  for (const m of xml.matchAll(/<p:(sp|pic|cxnSp)>[\s\S]*?<\/p:\1>/g)) {
    const g = m[0].match(/<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/);
    if (!g) continue;
    const [x, y, w, h] = g.slice(1).map((v) => +v / EMU);
    out.push({ start: m.index!, end: m.index! + m[0].length, xml: m[0], name: unesc(m[0].match(/name="([^"]*)"/)?.[1] ?? ''), x, y, w, h });
  }
  return out;
}
const groupOf = (name: string) => name.match(/^(.*?\b\d+)\b/)?.[1] ?? null;
type Box = { x: number; y: number; r: number; b: number };
const union = (boxes: Box[]): Box => ({ x: Math.min(...boxes.map((q) => q.x)), y: Math.min(...boxes.map((q) => q.y)), r: Math.max(...boxes.map((q) => q.r)), b: Math.max(...boxes.map((q) => q.b)) });

export function trimGrid(xml: string, lay: Layout, given: (name: string) => boolean): string {
  const groups = new Map<string, { kept: boolean; boxes: Box[] }>();
  for (const sl of lay.slots) {
    const g = sl.kind === 'text' ? groupOf(sl.name) : null;
    if (!g) continue;
    const e = groups.get(g) ?? { kept: false, boxes: [] };
    e.kept ||= given(sl.name);
    e.boxes.push({ x: sl.x, y: sl.y, r: sl.x + sl.w, b: sl.y + sl.h });
    groups.set(g, e);
  }
  const kept = [...groups.values()].filter((g) => g.kept).flatMap((g) => g.boxes);
  const gone = [...groups.values()].filter((g) => !g.kept).flatMap((g) => g.boxes);
  if (!kept.length || !gone.length) return xml;
  const K = union(kept), R = union(gone);
  const shapesNow = geometry(xml);
  const isText = (s: Geo) => /<p:txBody>/.test(s.xml) && /<a:t>[^<]/.test(s.xml);
  const keptTextBelow = (y: number) => shapesNow.some((s) => isText(s) && s.y > y + 2 && !(s.y >= R.y - 4 && s.y + s.h <= R.b + 4));
  const thinH = (s: Geo) => s.h <= 4 && s.w > s.h, thinV = (s: Geo) => s.w <= 4 && s.h > s.w;
  const edits: { s: Geo; xml: string | null }[] = [];
  const resize = (s: Geo, cx: number | null, cy: number | null) => s.xml.replace(/(<a:ext cx=")(\d+)(" cy=")(\d+)/, (_m, a, w, b, h) => `${a}${cx == null ? w : Math.round(cx * EMU)}${b}${cy == null ? h : Math.round(cy * EMU)}`);

  if (R.y >= K.b - 4) {
    // The last rows left out: cut at the rule under the last kept row.
    const cuts = shapesNow.filter((s) => thinH(s) && s.y >= K.b - 6 && s.y <= R.y + 6).map((s) => s.y);
    // Only a real grid is trimmed: without a rule between the kept and the left-out items (a cover's
    // presenters, say) the text alone leaves.
    if (!cuts.length) return xml;
    const cut = Math.min(...cuts);
    const below = shapesNow.filter((s) => thinH(s) && s.w > 1000 && s.y >= R.b - 6).map((s) => s.y);
    const end = below.length ? Math.min(...below) : 1080;
    for (const s of shapesNow) {
      if (isText(s)) continue;
      // The side rules of the page's frame (at the margins) keep their length.
      if (thinV(s) && s.x > 100 && s.x < 1815 && s.y < cut - 2 && s.y + s.h > cut + 2 && s.y + s.h <= end + 6) edits.push({ s, xml: resize(s, null, cut - s.y) });
      else if (thinH(s) && s.y > cut + 2 && s.y < end - 2) edits.push({ s, xml: null });
      else if (thinH(s) && Math.abs(s.y - end) <= 2 && end < 1050 && !keptTextBelow(end)) edits.push({ s, xml: null });
      else if (!thinH(s) && !thinV(s) && s.y >= cut - 2 && s.y + s.h <= end + 2 && s.x >= R.x - 40 && s.x + s.w <= R.r + 40) edits.push({ s, xml: null });
    }
  } else if (R.x >= K.r - 4) {
    // The last column left out: cut at the rule right of the last kept column.
    const cuts = shapesNow.filter((s) => thinV(s) && s.x >= K.r - 6 && s.x <= R.x + 6).map((s) => s.x);
    if (!cuts.length) return xml;
    const cut = Math.min(...cuts);
    const top = Math.min(K.y, R.y) - 60, bottom = Math.max(K.b, R.b) + 200;
    for (const s of shapesNow) {
      if (isText(s) || s.y < top || s.y > bottom) continue;
      if (thinH(s) && s.x < cut - 2 && s.x + s.w > cut + 2 && s.w < 1900) edits.push({ s, xml: resize(s, cut - s.x, null) });
      else if (thinV(s) && s.x > cut + 2 && s.x < Math.min(1810, R.r + 40)) edits.push({ s, xml: null });
      else if (!thinH(s) && !thinV(s) && s.x >= cut - 2 && s.x + s.w <= R.r + 40 && s.y >= R.y - 40 && s.y + s.h <= R.b + 40) edits.push({ s, xml: null });
    }
  } else return xml;

  for (const e of edits.sort((a, b) => b.s.start - a.s.start)) xml = xml.slice(0, e.s.start) + (e.xml ?? '') + xml.slice(e.s.end);
  return xml;
}

// A picture for an image slot, drawn at 2x the frame: a photo fills it (cover, from the centre, JPEG); art
// (an illustration, Archy, a product screen) keeps its whole shape, centred on a transparent frame (PNG).
// Drawn at 2x the frame, but never past 2000 px on the long side: Google Slides and Docs shrink anything
// larger to about 2048 px with a crude filter (edges turn to stairs), so Studio sends the final size itself.
const MAX_PX = 2000;
async function framed(value: string, slot: { x: number; y: number; w: number; h: number }, ground: Ground): Promise<{ data: Uint8Array; type: 'jpg' | 'png' } | { problem: string }> {
  const got = await studioImage(value, ground);
  if ('problem' in got) return got;
  const sharp = (await import('sharp')).default;
  const k = Math.min(2, MAX_PX / Math.max(slot.w, slot.h));
  const w = Math.round(slot.w * k), h = Math.round(slot.h * k);
  if (got.kind === 'photo') return { data: new Uint8Array(await sharp(got.data).resize(w, h, { fit: 'cover', position: 'centre' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer()), type: 'jpg' };
  // The product as Archy shows it (rounded, hairline border, soft shadow): a whole screen as a window running off
  // the frame's right and bottom, a piece of it (a crop, an element) contained in the part on the slide.
  if (got.kind === 'screen' || got.kind === 'ui') {
    const visW = Math.round(Math.max(1, Math.min(slot.w, SLIDE.w - 96 - slot.x)) * k), visH = Math.round(Math.max(1, Math.min(slot.h, SLIDE.h - 72 - slot.y)) * k);
    const pic = await productPicture(got, got.kind === 'screen' ? w : visW, got.kind === 'screen' ? h : visH, got.kind === 'screen' ? 'window' : 'contain');
    const out = got.kind === 'screen' ? pic : await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } }).composite([{ input: pic, left: 0, top: 0 }]).png().toBuffer();
    return { data: new Uint8Array(out), type: 'png' };
  }
  // Art keeps its whole shape inside the part of the frame that is on the slide (a frame running off the
  // right or bottom edge keeps a margin's room from it), with a little air.
  const visW = Math.round(Math.max(1, Math.min(slot.w, SLIDE.w - 96 - slot.x)) * k), visH = Math.round(Math.max(1, Math.min(slot.h, SLIDE.h - 72 - slot.y)) * k);
  const inner = await sharp(got.data).resize(Math.round(visW * 0.92), Math.round(visH * 0.92), { fit: 'inside', kernel: 'lanczos3' }).png().toBuffer();
  const m = await sharp(inner).metadata();
  const out = await sharp({ create: { width: w, height: h, channels: 4, background: { r: 0, g: 0, b: 0, alpha: 0 } } })
    .composite([{ input: inner, left: Math.round((visW - (m.width ?? visW)) / 2), top: Math.round((visH - (m.height ?? visH)) / 2) }]).png({ compressionLevel: 9 }).toBuffer();
  return { data: new Uint8Array(out), type: 'png' };
}
const masterShrunk = new Map<string, Promise<Uint8Array>>();
async function shrinkMedia(data: Uint8Array, name: string): Promise<Uint8Array> {
  const sharp = (await import('sharp')).default;
  const m = await sharp(Buffer.from(data)).metadata().catch(() => null);
  if (!m?.width || !m.height || Math.max(m.width, m.height) <= MAX_PX) return data;
  const img = sharp(Buffer.from(data)).resize(MAX_PX, MAX_PX, { fit: 'inside', kernel: 'lanczos3' });
  return new Uint8Array(await (/\.png$/i.test(name) ? img.png({ compressionLevel: 9 }) : img.jpeg({ quality: 88, mozjpeg: true })).toBuffer());
}
const SLIDE = { w: 1920, h: 1080 };
const EMU_PX = 8572.5;

// ------------------------------------------------------------------ the deck
export async function buildDeck(input: DeckInput): Promise<{ buffer: Buffer; notes: string[]; slides: { layout: string; slot_notes: string[] }[] }> {
  const { layouts, master } = await load();
  const files: Record<string, Uint8Array> = { ...master };
  const notes: string[] = [];
  const report: { layout: string; slot_notes: string[] }[] = [];

  // Every master slide and notes page leaves; the requested ones come back as new parts.
  // (Folder entries go too: some apps refuse a package that has them.)
  for (const f of Object.keys(files)) if (f.endsWith('/') || /^ppt\/(slides|notesSlides)\/(_rels\/)?(slide|notesSlide)\d+\.xml(\.rels)?$/.test(f)) delete files[f];

  let media = 0;
  for (const [i, s] of input.slides.entries()) {
    const n = i + 1;
    const lay = findLayout(layouts, s.layout);
    if (!lay) throw new Error(`No layout "${s.layout}". Layouts: ${layouts.map((l) => l.layout).join(', ')}.`);
    const slotNotes: string[] = [];
    let xml = strFromU8(master[`ppt/slides/slide${lay.slide}.xml`]);
    // The master's footer carries the year it was drawn in ("Archy © 2026"): the deck says this year.
    xml = xml.replace(/(©|&#169;|&#xA9;)(\s*)20\d\d/g, `$1$2${new Date().getFullYear()}`);
    let rels = strFromU8(master[`ppt/slides/_rels/slide${lay.slide}.xml.rels`]).replace(/<Relationship [^>]*notesSlide[^>]*\/>/g, '');
    const bySlot = new Map(lay.slots.map((sl) => [sl.name, sl]));
    const text = Object.fromEntries(Object.entries(s.text).map(([k, v]) => [k.trim(), v.replace(/\r/g, '').trim()]));
    const unknown = Object.keys(text).filter((k) => bySlot.get(k)?.kind !== 'text');
    if (unknown.length) slotNotes.push(`No text slot ${unknown.map((u) => `"${u}"`).join(', ')} on ${lay.layout} (its slots: ${lay.slots.filter((x) => x.kind === 'text').map((x) => x.name).join(', ')}); left out.`);
    const photos = s.photos ?? {};
    const faces = new Set<string>();

    // More items than the layout holds: the last item is copied and numbered on before filling.
    const masterShapes = parseShapes(xml).shapes;
    // A list numbered down its columns, given fewer items than it holds: spread evenly over the columns.
    {
      const spread = balanceColumns(masterShapes, text);
      if (spread) { for (const k of Object.keys(text)) delete text[k]; Object.assign(text, spread); }
    }
    {
      const pp = parseShapes(xml);
      const made = addGroups(pp, new Set(Object.keys(text)));
      if (made.size) {
        xml = joinShapes(pp);
        for (const [copy, from] of made) { const t = bySlot.get(from); if (t) bySlot.set(copy, { ...t, name: copy }); }
        const fixedUnknown = unknown.filter((u) => !made.has(u));
        if (fixedUnknown.length !== unknown.length) slotNotes.splice(0, slotNotes.length, ...(fixedUnknown.length ? [`No text slot ${fixedUnknown.map((u) => `"${u}"`).join(', ')} on ${lay.layout}; left out.`] : []));
      }
    }

    // Text of one kind (every "Body N", "Description N", "Row N Title") shares one size: the smallest
    // any of them needs, so a grid never mixes sizes.
    // (Room is measured without the pictures that will leave: a market map's unsent logos.)
    const roomShapes = masterShapes.filter((m) => !(OPTIONAL_PICTURES[lay.layout]?.test(m.name) && !photos[m.name]));
    const own = new Map<string, number>();
    for (const sh of shapes(xml)) {
      const slot = bySlot.get(sh.name);
      const t = text[sh.name];
      if (slot?.kind !== 'text' || sh.kind !== 'sp' || !t) continue;
      const fit = withinColumn(slot, sh.xml, roomShapes, t).slot;
      own.set(sh.name, fitScale(fit, fit.upper ? t.toUpperCase() : t));
    }
    const kindOf = (name: string) => `${name.replace(/\s*\d+\b/g, '').trim()}@${bySlot.get(name)?.size ?? ''}`;
    const shared = new Map<string, number>();
    for (const [name, k] of own) shared.set(kindOf(name), Math.min(k, shared.get(kindOf(name)) ?? 1));
    const matched = new Set<string>();

    let noPartner = false;
    let logosOut = 0;
    // From the last shape to the first, so earlier offsets stay valid.
    for (const sh of shapes(xml).reverse()) {
      // The page number (not a catalog slot: the master fills it from position too).
      if (sh.name === 'Meta Page') { xml = xml.slice(0, sh.start) + fillText(sh.xml, String(n).padStart(2, '0'), 1) + xml.slice(sh.end); continue; }
      // An icon chosen for the item's topic takes the master icon's place, size and colour.
      const iconName = sh.kind === 'pic' ? s.icons?.[sh.name] : undefined;
      if (iconName) {
        const rid = sh.xml.match(/r:embed="([^"]+)"/)?.[1];
        const target = rid && rels.match(new RegExp(`<Relationship Id="${rid}"[^>]*Target="\\.\\./media/([^"]+)"`))?.[1];
        const found = await findIcon(iconName);
        if (!found.ok) { slotNotes.push(`No icon "${iconName}" in Archy's set (Hugeicons)${found.near.length ? `; close: ${found.near.join(', ')}` : ''}. "${sh.name}" keeps the master's icon.`); continue; }
        if (!rid || !target) continue;
        const color = files[`ppt/media/${target}`] ? await inkColor(files[`ppt/media/${target}`]) : '#1B4DFF';
        const px = Math.round(+(sh.xml.match(/<a:ext cx="(\d+)"/)?.[1] ?? 342900) / EMU * 4);
        const file = `studio-${n}-${++media}.png`;
        files[`ppt/media/${file}`] = await iconPng(found.elements, color, px);
        rels = rels.replace(new RegExp(`(<Relationship Id="${rid}"[^>]*Target=")[^"]+(")`), `$1../media/${file}$2`);
        continue;
      }
      const slot = bySlot.get(sh.name);
      if (!slot) continue;
      if (slot.kind === 'text' && sh.kind === 'sp') {
        const t = text[sh.name];
        // A slot left out leaves the slide, except a mark that is design, not copy (a quote mark).
        if (!t) { if (!/^[^\p{L}\p{N}]+$/u.test(slot.sample ?? '')) xml = xml.slice(0, sh.start) + xml.slice(sh.end); continue; }
        // Labels the design sets in capitals (eyebrows, categories) are written in capitals, as in the master.
        const { slot: fit, xml: ownXml } = withinColumn(slot, sh.xml, roomShapes, t);
        const shown = fit.upper ? t.toUpperCase() : t;
        const mineK = own.get(sh.name) ?? 1;
        const k = shared.get(kindOf(sh.name)) ?? mineK;
        // Still long at the smallest size: more than a line past its box.
        const long = mineK <= 0.7 && linesFor(shown, (fit.size ?? 20) * 0.7, fit.w, fit.font, fit.upper) * (fit.line ?? (fit.size ?? 20) * 1.2) * 0.7 > fit.h + (fit.line ?? (fit.size ?? 20) * 1.2) * 0.7;
        if (mineK < 1) slotNotes.push(`"${sh.name}" set at ${Math.round(mineK * 100)}% to fit${long ? ' and still runs long: shorten it' : ''}.`);
        else if (k < 1) matched.add(sh.name);
        xml = xml.slice(0, sh.start) + fillText(ownXml, shown, k, rowStyle(lay.layout, sh.name, masterShapes)) + xml.slice(sh.end);
      } else if (slot.kind === 'image' && sh.kind === 'pic') {
        const url = photos[sh.name];
        // No partner: the "Archy + partner" lockup becomes Archy alone (the "+" leaves with the logo).
        if (!url && sh.name === 'Partner Logo' && bySlot.has('Plus')) { xml = xml.slice(0, sh.start) + xml.slice(sh.end); noPartner = true; continue; }
        // Logos that only decorate a cell (a market map's vendors) leave when none are sent.
        if (!url && OPTIONAL_PICTURES[lay.layout]?.test(sh.name)) { xml = xml.slice(0, sh.start) + xml.slice(sh.end); logosOut++; continue; }
        // A person's portrait with no photo sent: a generic stand-in face (never the grey placeholder), picked by
        // their name so the same person keeps the same face; the requester is told to send the real one.
        const prefix = sh.name.replace(/\s*Portrait$/, '');
        let stand = !url && /Portrait$/.test(sh.name) ? staticPlaceholder('person-photo', `${sh.name}|${text[`${prefix} Name`] ?? text['Attribution Name'] ?? ''}`) : null;
        // Two people on one slide never share a stand-in face.
        for (let k = 0; stand && faces.has(stand) && k < PORTRAITS; k++) stand = stand.replace(/\d+$/, (d) => String((+d % PORTRAITS) + 1));
        if (stand) faces.add(stand);
        if (!url && !stand) { slotNotes.push(`"${sh.name}" keeps its placeholder picture.`); continue; }
        if (stand) slotNotes.push(`"${sh.name}" shows a stand-in portrait of a made-up person (a placeholder picture): send the real photo before it is shown.`);
        // The picture fills the frame as placed on the slide (its master crop leaves: the new picture is made for the frame).
        const off = sh.xml.match(/<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>/), ext = sh.xml.match(/<a:ext cx="(\d+)" cy="(\d+)"\s*\/>/);
        const frame = off && ext ? { x: +off[1] / EMU_PX, y: +off[2] / EMU_PX, w: +ext[1] / EMU_PX, h: +ext[2] / EMU_PX } : slot;
        const img = await framed(url ?? stand!, frame, groundOf(lay.ground));
        if ('problem' in img) { slotNotes.push(`The picture for "${sh.name}" was not used: ${img.problem} Its placeholder stays.`); continue; }
        const rid = sh.xml.match(/r:embed="([^"]+)"/)?.[1];
        if (!rid) continue;
        const file = `studio-${n}-${++media}.${img.type}`;
        files[`ppt/media/${file}`] = img.data;
        xml = xml.slice(0, sh.start) + sh.xml.replace(/<a:srcRect\b[^>]*\/>/, '').replace(/<a:stretch\s*\/>/, '<a:stretch><a:fillRect/></a:stretch>') + xml.slice(sh.end);
        rels = rels.replace(new RegExp(`(<Relationship Id="${rid}"[^>]*Target=")[^"]+(")`), `$1../media/${file}$2`);
      }
    }
    const iconSlots = new Set(shapes(strFromU8(master[`ppt/slides/slide${lay.slide}.xml`])).filter((x) => x.kind === 'pic' && /\bIcon\b/.test(x.name)).map((x) => x.name));
    const strayIcons = Object.keys(s.icons ?? {}).filter((k) => !iconSlots.has(k));
    if (strayIcons.length) slotNotes.push(`No icon slot ${strayIcons.map((k) => `"${k}"`).join(', ')} on ${lay.layout}${iconSlots.size ? ` (its icons: ${[...iconSlots].join(', ')})` : ''}; left out.`);
    if (matched.size) slotNotes.push(`Set smaller to match the others of their kind: ${[...matched].reverse().join(', ')}.`);
    // Each cell that lost its logos: its text moves down half the room they left, centred in the cell.
    if (logosOut) {
      const pp = parseShapes(xml);
      const here = new Set(pp.shapes.map((x) => x.name));
      const gone = masterShapes.filter((m) => !here.has(m.name) && OPTIONAL_PICTURES[lay.layout]?.test(m.name));
      const cells = new Map<string, { bottom: number; top: number; members: typeof pp.shapes }>();
      for (const t of pp.shapes) {
        if (!t.text || /^(Meta|Ruler)\b/.test(t.name)) continue;
        // Which cell, from where the master has the text (a box grown for its lines reaches lower).
        const o = masterShapes.find((m) => m.name === t.name) ?? t;
        const logos = gone.filter((g) => g.y >= o.y + o.h - 2 && g.y - (o.y + o.h) < 150 && Math.min(g.x + g.w, o.x + o.w) - Math.max(g.x, o.x) > 20);
        if (!logos.length) continue;
        const key = logos.map((g) => g.name).sort().join('|');
        const c = cells.get(key) ?? { bottom: Math.max(...logos.map((g) => g.y + g.h)), top: o.y, members: [] };
        c.members.push(t);
        c.top = Math.min(c.top, o.y);
        cells.set(key, c);
      }
      // One move per row of cells (cells that start at the same height), set by its tallest block, so
      // the labels across a row stay on one line.
      const moved = new Map<string, number>();
      const rows = new Map<number, number>();
      const rowOf = (c: { top: number }) => [...rows.keys()].find((y) => Math.abs(y - c.top) < 8) ?? c.top;
      for (const c of cells.values()) {
        const dy = (c.bottom - Math.max(...c.members.map((t) => t.y + t.h))) / 2;
        const r = rowOf(c);
        rows.set(r, Math.min(dy, rows.get(r) ?? dy));
      }
      for (const c of cells.values()) for (const t of c.members) moved.set(t.name, rows.get(rowOf(c))!);
      if (moved.size) {
        pp.shapes = pp.shapes.map((x) => (moved.has(x.name) ? place(x, x.x, x.y + moved.get(x.name)!) : x));
        xml = joinShapes(pp);
      }
    }
    if (logosOut) slotNotes.push(`${logosOut} logo slots left out (no logos sent); send logo links to show them.`);
    if (noPartner) for (const sh of shapes(xml).reverse()) if (sh.name === 'Plus') xml = xml.slice(0, sh.start) + xml.slice(sh.end);
    // The items kept fill their container (rows share its height; a list in columns given only its
    // first column becomes one column); when the layout is not a list of rows, the empty grid is trimmed.
    {
      const pp = parseShapes(xml);
      const given = new Set(Object.keys(text).filter((k) => text[k]).map(itemOf).filter(Boolean) as string[]);
      const res = reflow(pp, masterShapes, (g) => given.has(g));
      if (res.note) slotNotes.push(res.note);
      if (res.ok && !res.note) xml = joinShapes(pp);
      else if (!res.ok) xml = trimGrid(xml, lay, (name) => !!text[name]);
    }
    {
      const pp = parseShapes(xml);
      if (closeEmptyBand(pp, masterShapes)) xml = joinShapes(pp);
    }
    const missing = lay.slots.filter((x) => x.kind === 'text' && !text[x.name] && !/^[^\p{L}\p{N}]+$/u.test(x.sample ?? '')).map((x) => x.name);
    if (missing.length) slotNotes.push(`Removed (no text given): ${missing.join(', ')}.`);
    files[`ppt/slides/slide${n}.xml`] = strToU8(xml);
    files[`ppt/slides/_rels/slide${n}.xml.rels`] = strToU8(rels);
    report.push({ layout: lay.layout, slot_notes: slotNotes });
  }

  // Light slides carry the content; three dark or Royal slides in a row read heavy (the brand keeps them for a
  // cover, a divider or one emphasis): said on the third, with the run.
  const dark = input.slides.map((sl) => !/^light/i.test(findLayout(layouts, sl.layout)?.ground ?? 'Light'));
  for (let i = 0; i < dark.length; i++) {
    if (!dark[i] || (i > 0 && dark[i - 1])) continue;
    let end = i;
    while (end + 1 < dark.length && dark[end + 1]) end++;
    if (end - i >= 2) report[i + 2].slot_notes.push(`Slides ${i + 1}–${end + 1} are all dark or Royal in a row: put a light slide between them or move one (dark is for a cover, a divider or one emphasis).`);
    i = end;
  }

  // A divider that counts its part ("Part 1 of 3 · 8 slides") is checked against the slides up to the next
  // divider or the closing: a count written by hand is easy to get wrong.
  const divider = (l: string) => /^(Section Divider|Section Preview|Chapter Split|Session Divider)/i.test(l);
  input.slides.forEach((sl, i) => {
    if (!divider(sl.layout)) return;
    const said = Object.values(sl.text).join(' ').match(/(\d+)\s+slides?\b/i);
    if (!said) return;
    let end = i + 1;
    while (end < input.slides.length && !divider(input.slides[end].layout) && !/^Closing/i.test(input.slides[end].layout)) end++;
    const real = end - i - 1;
    if (real !== +said[1]) report[i].slot_notes.push(`It says ${said[1]} slides, but its part has ${real} (slides ${i + 2}–${end}): fix the count.`);
  });

  // The deck's slide list, relationships and content types.
  const count = input.slides.length;
  let pres = strFromU8(files['ppt/presentation.xml']);
  pres = pres.replace(/<p:sldIdLst>[\s\S]*?<\/p:sldIdLst>/, `<p:sldIdLst>${Array.from({ length: count }, (_, i) => `<p:sldId id="${256 + i}" r:id="rIdS${i + 1}"/>`).join('')}</p:sldIdLst>`);
  files['ppt/presentation.xml'] = strToU8(pres);
  let prels = strFromU8(files['ppt/_rels/presentation.xml.rels']).replace(/<Relationship [^>]*relationships\/slide" [^>]*\/>/g, '');
  prels = prels.replace('</Relationships>', `${Array.from({ length: count }, (_, i) => `<Relationship Id="rIdS${i + 1}" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/slide" Target="slides/slide${i + 1}.xml"/>`).join('')}</Relationships>`);
  files['ppt/_rels/presentation.xml.rels'] = strToU8(prels);
  let types = strFromU8(files['[Content_Types].xml']).replace(/<Override PartName="\/ppt\/(slides\/slide|notesSlides\/notesSlide)\d+\.xml"[^>]*\/>/g, '');
  if (!/Extension="jpg"/i.test(types)) types = types.replace('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">', '$&<Default Extension="jpg" ContentType="image/jpeg"/>');
  if (!/Extension="png"/i.test(types)) types = types.replace('<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">', '$&<Default Extension="png" ContentType="image/png"/>');
  types = types.replace('</Types>', `${Array.from({ length: count }, (_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`);
  files['[Content_Types].xml'] = strToU8(types);
  if (files['docProps/core.xml']) files['docProps/core.xml'] = strToU8(strFromU8(files['docProps/core.xml']).replace(/<dc:title>[\s\S]*?<\/dc:title>/, `<dc:title>${esc(input.title)}</dc:title>`));
  if (files['docProps/app.xml']) files['docProps/app.xml'] = strToU8(strFromU8(files['docProps/app.xml']).replace(/<Slides>\d+<\/Slides>/, `<Slides>${count}</Slides>`).replace(/<Notes>\d+<\/Notes>/, '<Notes>0</Notes>'));

  // Only the pictures something still points to stay in the file.
  const used = new Set<string>();
  for (const [f, data] of Object.entries(files)) if (f.endsWith('.rels')) for (const m of strFromU8(data).matchAll(/Target="(?:\.\.\/)?media\/([^"]+)"/g)) used.add(m[1]);
  for (const f of Object.keys(files)) if (f.startsWith('ppt/media/') && !used.has(f.slice(10))) delete files[f];

  // The master's own large pictures (a full-slide capture, a texture) go in at 2000 px at most, shrunk
  // smoothly here: Google shrinks anything larger with a crude filter.
  for (const f of Object.keys(files)) if (f.startsWith('ppt/media/') && !f.startsWith('ppt/media/studio-') && /\.(png|jpe?g)$/i.test(f)) {
    const done = masterShrunk.get(f) ?? masterShrunk.set(f, shrinkMedia(files[f], f)).get(f)!;
    files[f] = await done;
  }
  for (const r of report) notes.push(...r.slot_notes.filter((t) => /shorten|could not/.test(t)));
  return { buffer: Buffer.from(zipSync(files, { level: 6 })), notes, slides: report };
}

// The guide Claude reads before a deck (get_brand_pack google_slides): each layout with its text slots
// and about how many characters each holds at its designed size, and its image slots.
export async function layoutGuide() {
  const { layouts, master } = await load();
  return layouts.map((l) => ({
    layout: l.layout, group: l.category, holds: l.holds,
    text: l.slots.filter((s) => s.kind === 'text').map((s) => {
      const per = Math.max(1, Math.floor(s.w / ((s.size ?? 20) * ADVANCE(s.font) * (s.upper ? 1.12 : 1))));
      const lines = s.lines ?? 1;
      const two = (s.colors?.length ?? 1) > 1 && (s.sample ?? '').includes('\n');
      return `${s.name} (~${per * lines} chars${lines > 1 ? `, ${lines} lines` : ''}${two ? ', two-tone: one line per colour' : ''})`;
    }),
    images: l.slots.filter((s) => s.kind === 'image').map((s) => s.name),
    ...(() => {
      const icons = shapes(strFromU8(master[`ppt/slides/slide${l.slide}.xml`])).filter((x) => x.kind === 'pic' && /\bIcon\b/.test(x.name)).map((x) => x.name);
      return icons.length ? { icons } : {};
    })(),
  }));
}
