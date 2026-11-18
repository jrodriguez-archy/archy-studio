import 'server-only';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { strFromU8, strToU8, unzipSync, zipSync } from 'fflate';
import type { DeckInput } from './contract';
import { addGroups, groupOf as itemOf, joinShapes, parseShapes, reflow } from './reflow';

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

// A photo cropped to its frame (cover, from the centre), as a JPEG at 2x the frame.
async function framed(url: string, slot: Slot): Promise<Uint8Array | null> {
  try {
    const r = await fetch(url, { signal: AbortSignal.timeout(15000) });
    if (!r.ok) return null;
    const sharp = (await import('sharp')).default;
    const buf = Buffer.from(await r.arrayBuffer());
    const out = await sharp(buf).rotate().resize(Math.round(slot.w * 2), Math.round(slot.h * 2), { fit: 'cover', position: 'centre' }).jpeg({ quality: 86, mozjpeg: true }).toBuffer();
    return new Uint8Array(out);
  } catch {
    return null;
  }
}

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
    let rels = strFromU8(master[`ppt/slides/_rels/slide${lay.slide}.xml.rels`]).replace(/<Relationship [^>]*notesSlide[^>]*\/>/g, '');
    const bySlot = new Map(lay.slots.map((sl) => [sl.name, sl]));
    const text = Object.fromEntries(Object.entries(s.text).map(([k, v]) => [k.trim(), v.replace(/\r/g, '').trim()]));
    const unknown = Object.keys(text).filter((k) => bySlot.get(k)?.kind !== 'text');
    if (unknown.length) slotNotes.push(`No text slot ${unknown.map((u) => `"${u}"`).join(', ')} on ${lay.layout} (its slots: ${lay.slots.filter((x) => x.kind === 'text').map((x) => x.name).join(', ')}); left out.`);
    const photos = s.photos ?? {};

    // More items than the layout holds: the last item is copied and numbered on before filling.
    const masterShapes = parseShapes(xml).shapes;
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

    // From the last shape to the first, so earlier offsets stay valid.
    for (const sh of shapes(xml).reverse()) {
      // The page number (not a catalog slot: the master fills it from position too).
      if (sh.name === 'Meta Page') { xml = xml.slice(0, sh.start) + fillText(sh.xml, String(n).padStart(2, '0'), 1) + xml.slice(sh.end); continue; }
      const slot = bySlot.get(sh.name);
      if (!slot) continue;
      if (slot.kind === 'text' && sh.kind === 'sp') {
        const t = text[sh.name];
        // A slot left out leaves the slide, except a mark that is design, not copy (a quote mark).
        if (!t) { if (!/^[^\p{L}\p{N}]+$/u.test(slot.sample ?? '')) xml = xml.slice(0, sh.start) + xml.slice(sh.end); continue; }
        const k = fitScale(slot, slot.upper ? t.toUpperCase() : t);
        if (k < 1) slotNotes.push(`"${sh.name}" set at ${Math.round(k * 100)}% to fit${k <= 0.7 && linesFor(t, (slot.size ?? 20) * 0.7, slot.w, slot.font, slot.upper) > Math.max(slot.lines ?? 1, t.split('\n').length) ? ' and still runs long: shorten it' : ''}.`);
        xml = xml.slice(0, sh.start) + fillText(sh.xml, t, k, rowStyle(lay.layout, sh.name, masterShapes)) + xml.slice(sh.end);
      } else if (slot.kind === 'image' && sh.kind === 'pic') {
        const url = photos[sh.name];
        if (!url) { slotNotes.push(`"${sh.name}" keeps its placeholder picture.`); continue; }
        const img = await framed(url, slot);
        if (!img) { slotNotes.push(`The photo for "${sh.name}" could not be read (a JPG or PNG link is needed); its placeholder stays.`); continue; }
        const rid = sh.xml.match(/r:embed="([^"]+)"/)?.[1];
        if (!rid) continue;
        const file = `studio-${n}-${++media}.jpg`;
        files[`ppt/media/${file}`] = img;
        rels = rels.replace(new RegExp(`(<Relationship Id="${rid}"[^>]*Target=")[^"]+(")`), `$1../media/${file}$2`);
      }
    }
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
    const missing = lay.slots.filter((x) => x.kind === 'text' && !text[x.name] && !/^[^\p{L}\p{N}]+$/u.test(x.sample ?? '')).map((x) => x.name);
    if (missing.length) slotNotes.push(`Removed (no text given): ${missing.join(', ')}.`);
    files[`ppt/slides/slide${n}.xml`] = strToU8(xml);
    files[`ppt/slides/_rels/slide${n}.xml.rels`] = strToU8(rels);
    report.push({ layout: lay.layout, slot_notes: slotNotes });
  }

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
  types = types.replace('</Types>', `${Array.from({ length: count }, (_, i) => `<Override PartName="/ppt/slides/slide${i + 1}.xml" ContentType="application/vnd.openxmlformats-officedocument.presentationml.slide+xml"/>`).join('')}</Types>`);
  files['[Content_Types].xml'] = strToU8(types);
  if (files['docProps/core.xml']) files['docProps/core.xml'] = strToU8(strFromU8(files['docProps/core.xml']).replace(/<dc:title>[\s\S]*?<\/dc:title>/, `<dc:title>${esc(input.title)}</dc:title>`));
  if (files['docProps/app.xml']) files['docProps/app.xml'] = strToU8(strFromU8(files['docProps/app.xml']).replace(/<Slides>\d+<\/Slides>/, `<Slides>${count}</Slides>`).replace(/<Notes>\d+<\/Notes>/, '<Notes>0</Notes>'));

  // Only the pictures something still points to stay in the file.
  const used = new Set<string>();
  for (const [f, data] of Object.entries(files)) if (f.endsWith('.rels')) for (const m of strFromU8(data).matchAll(/Target="(?:\.\.\/)?media\/([^"]+)"/g)) used.add(m[1]);
  for (const f of Object.keys(files)) if (f.startsWith('ppt/media/') && !used.has(f.slice(10))) delete files[f];

  for (const r of report) notes.push(...r.slot_notes.filter((t) => /shorten|could not/.test(t)));
  return { buffer: Buffer.from(zipSync(files, { level: 6 })), notes, slides: report };
}

// The guide Claude reads before a deck (get_brand_pack google_slides): each layout with its text slots
// and about how many characters each holds at its designed size, and its image slots.
export async function layoutGuide() {
  return (await deckLayouts()).map((l) => ({
    layout: l.layout, group: l.category, holds: l.holds,
    text: l.slots.filter((s) => s.kind === 'text').map((s) => {
      const per = Math.max(1, Math.floor(s.w / ((s.size ?? 20) * ADVANCE(s.font) * (s.upper ? 1.12 : 1))));
      const lines = s.lines ?? 1;
      const two = (s.colors?.length ?? 1) > 1 && (s.sample ?? '').includes('\n');
      return `${s.name} (~${per * lines} chars${lines > 1 ? `, ${lines} lines` : ''}${two ? ', two-tone: one line per colour' : ''})`;
    }),
    images: l.slots.filter((s) => s.kind === 'image').map((s) => s.name),
  }));
}
