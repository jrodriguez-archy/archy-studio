import 'server-only';
import { productPicture, studioImage } from '../studio-image';
import { readFile } from 'node:fs/promises';
import path from 'node:path';
import {
  AlignmentType, BorderStyle, Document, ExternalHyperlink, Footer, Header, HeadingLevel, HeightRule,
  HorizontalPositionRelativeFrom, ImageRun, LevelFormat, LineRuleType, Packer, PageNumber, Paragraph,
  ShadingType, Table, TableCell, TableLayoutType, TableRow, TextRun, TextWrappingType, VerticalAlign,
  VerticalPositionRelativeFrom, WidthType, type ISectionOptions, type ParagraphChild,
} from 'docx';
import type { Block, DocInput } from './contract';

// A Google Doc in the brand, built as a .docx from the Doc master's components (archy-marketing
// tools/docs-master/build-doc-master.js is the master itself; this is the same system, page by page from
// content). Measures are Paper's page units: Letter = 1275 x 1650, 150 per inch. Google turns the
// .docx's styles into real named styles when it converts the upload.

const ART = path.join(process.cwd(), 'brand-kit', 'archy', 'doc-master');

const tw = (px: number) => Math.round(px * 9.6);
const hp = (px: number) => Math.round(px * 0.96);
const img = (px: number) => Math.round(px * 0.64);
const METRIC = { onest: 1.275, inter: 1.21 };
const line = (size: number, lh: number, fam: 'onest' | 'inter' = 'inter') => Math.round((240 * lh) / (size * METRIC[fam]));

const C = { navy: '00004E', royal: '013DF5', white: 'FFFFFF', grey: '666666', border: 'EEEEEE', tint50: 'F3F9FF', tint100: 'E6F4FF', tint200: 'CCEAFF', tint300: '66BFFF', fog: 'F7F7F7' };
const F = { onest: 'Onest SemiBold', onestMed: 'Onest Medium', inter: 'Inter', interMed: 'Inter Medium', interSemi: 'Inter SemiBold' };
const famOf = (font: string) => (font.startsWith('Onest') ? 'onest' : 'inter') as 'onest' | 'inter';

// ------------------------------------------------------------------ fitting
// Average advance of a character in em, to guess how many lines a text takes (Google has no tracking).
const ADVANCE: Record<string, number> = { [F.onest]: 0.56, [F.onestMed]: 0.55, [F.inter]: 0.53, [F.interMed]: 0.54, [F.interSemi]: 0.55 };
export function linesOf(text: string, size: number, width: number, font: string) {
  const per = Math.max(1, Math.floor(width / (size * (ADVANCE[font] ?? 0.55))));
  let lines = 1, used = 0;
  for (const word of text.split(/\s+/)) {
    const w = word.length + (used ? 1 : 0);
    if (used + w > per && used) { lines++; used = word.length; } else used += w;
  }
  return lines;
}
// The largest size (down to 55% of the design's) at which these lines fit the box.
export function fitSize(lines: string[], size: number, ratio: number, width: number, box: number, font = F.onest) {
  for (let s = size; s >= size * 0.55; s -= 2) {
    const h = lines.reduce((sum, l) => sum + linesOf(l, s, width, font) * s * ratio, 0);
    if (h <= box) return s;
  }
  return Math.round(size * 0.55);
}

// ------------------------------------------------------------------ text
type RunOpts = { bold?: boolean; caps?: boolean; link?: string };
const run = (text: string, size?: number, font?: string, color?: string, o: RunOpts = {}) =>
  new TextRun(size ? {
    text, size: hp(size), font, color,
    ...(o.caps ? { allCaps: true, characterSpacing: Math.round(size * 0.48 * 0.08 * 20) } : {}),
  } : { text });

// **bold** and [label](https://…) inside a paragraph of the named style.
function rich(text: string, size?: number, font?: string, color?: string, boldFont = F.interSemi): ParagraphChild[] {
  const out: ParagraphChild[] = [];
  const re = /\*\*(.+?)\*\*|\[([^\]]+)\]\((https?:\/\/[^)\s]+)\)/g;
  let at = 0, m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    if (m.index > at) out.push(run(text.slice(at, m.index), size, font, color));
    if (m[1]) out.push(new TextRun({ text: m[1], font: boldFont, ...(size ? { size: hp(size), color } : { color: C.navy }) }));
    else out.push(new ExternalHyperlink({ link: m[3], children: [new TextRun({ text: m[2], color: C.royal, ...(size ? { size: hp(size), font } : {}) })] }));
    at = m.index + m[0].length;
  }
  if (at < text.length) out.push(run(text.slice(at), size, font, color));
  return out;
}

type P = { size?: number; lh?: number; fam?: 'onest' | 'inter'; before?: number; after?: number; left?: number; right?: number; align?: (typeof AlignmentType)[keyof typeof AlignmentType]; heading?: (typeof HeadingLevel)[keyof typeof HeadingLevel]; pageBreak?: boolean; keepNext?: boolean };
function p(children: ParagraphChild | ParagraphChild[], o: P = {}) {
  return new Paragraph({
    children: ([] as ParagraphChild[]).concat(children),
    alignment: o.align, heading: o.heading, pageBreakBefore: o.pageBreak, keepNext: o.keepNext,
    indent: o.left || o.right ? { left: tw(o.left ?? 0), right: tw(o.right ?? 0) } : undefined,
    // A paragraph in a named style keeps the style's spacing unless told; a block in Paper terms starts at zero.
    spacing: {
      ...(o.size || o.before !== undefined ? { before: tw(o.before ?? 0) } : {}),
      ...(o.size || o.after !== undefined ? { after: tw(o.after ?? 0) } : {}),
      ...(o.size ? { line: line(o.size, o.lh ?? o.size * 1.2, o.fam), lineRule: LineRuleType.AUTO } : {}),
    },
  });
}
const block = (text: string | ParagraphChild[], size: number, lh: number, font: string, color: string, o: P = {}) =>
  p(typeof text === 'string' ? run(text, size, font, color) : text, { size, lh, fam: famOf(font), ...o });
const eyebrow = (text: string, color: string, o: P = {}, size = 19) =>
  p(run(text, size, F.interMed, color, { caps: true }), { size, lh: size === 19 ? 24 : 26, keepNext: true, ...o });
// Spacers are remembered: the one that ends the content is cut to nothing, or its room could push an empty page.
const spacers = new WeakSet<object>();
const spacer = (px: number) => { const x = p(run('', 2, F.inter, C.white), { size: 2, lh: 2, after: Math.max(0, px - 2) }); spacers.add(x); return x; };

// ------------------------------------------------------------------ images
const art = async (file: string) => readFile(path.join(ART, file));
async function inline(data: Buffer, type: 'png' | 'jpg', w: number, h: number) {
  return new ImageRun({ type, data, transformation: { width: img(w), height: img(h) }, altText: { title: 'Image', description: 'Image', name: 'image' } });
}
// Full-page art is drawn at 2550 × 3300; Google Docs shrinks anything past about 2048 px with a crude filter
// (photos and the mascot's edges turn to stairs), so it goes in at 2000 px tall, shrunk smoothly here.
const pageSized = new Map<string, Promise<Buffer>>();
async function pageArt(file: string | Buffer): Promise<Buffer> {
  const shrink = async (b: Buffer) => (await import('sharp')).default(b).resize(1545, 2000, { fit: 'fill', kernel: 'lanczos3' }).jpeg({ quality: 90, mozjpeg: true }).toBuffer();
  if (typeof file !== 'string') return shrink(file);
  if (!pageSized.has(file)) pageSized.set(file, art(file).then(shrink));
  return pageSized.get(file)!;
}
async function background(file: string | Buffer) {
  return new ImageRun({
    type: 'jpg', data: await pageArt(file), transformation: { width: img(1275), height: img(1650) },
    altText: { title: 'Background', description: 'Page background', name: typeof file === 'string' ? file : 'cover' },
    floating: {
      horizontalPosition: { relative: HorizontalPositionRelativeFrom.PAGE, offset: 0 },
      verticalPosition: { relative: VerticalPositionRelativeFrom.PAGE, offset: 0 },
      behindDocument: true, allowOverlap: true, wrap: { type: TextWrappingType.NONE }, zIndex: 0,
    },
  });
}
// A picture from a link or anything Studio has (lib/studio-image.ts), with its type and size.
async function fetchImage(url: string): Promise<{ data: Buffer; type: 'png' | 'jpg'; w: number; h: number; art?: boolean } | null> {
  const got = await studioImage(url, 'white');
  if ('problem' in got) return null;
  // The product with Archy's frame (rounded corners, hairline border, soft shadow), at most 2000 px wide.
  if (got.kind === 'screen' || got.kind === 'ui') {
    // Nearly the text width: only room for the shadow around it.
    const k = Math.min(1, 1900 / got.width);
    const w = Math.round(got.width * k * 1.04), h = Math.round(got.height * k * 1.06);
    const data = await productPicture(got, w, h, 'contain', 0.96);
    return { data, type: 'png', w, h, art: got.kind === 'ui' };
  }
  return { data: got.data, type: got.type, w: got.width, h: got.height, art: got.kind === 'art' };
}
// A cover whose photo area takes the requester's photo (cover, from the centre) instead of the master's.
async function withPhoto(file: string, photo: string, box: [number, number, number, number], notes: string[], focus?: { x?: number; y?: number }): Promise<string | Buffer> {
  const got = await studioImage(photo, 'white');
  if ('problem' in got) { notes.push(`The cover photo was not used (${got.problem}); the master's photo stays.`); return file; }
  const sharp = (await import('sharp')).default;
  const [x, y, w, h] = box;
  // The photo is cropped to the area around its focus (the subject: 0–1 across and down).
  const k = Math.max(w / got.width, h / got.height);
  const cw = Math.round(w / k), ch = Math.round(h / k);
  // Without a focus the crop sits a little above the middle: in a photo of people the faces are usually in its upper part.
  const fx = focus?.x ?? 0.5, fy = focus?.y ?? 0.42;
  const left = Math.round(Math.min(Math.max(fx * got.width - cw / 2, 0), got.width - cw)), top = Math.round(Math.min(Math.max(fy * got.height - ch / 2, 0), got.height - ch));
  const kept = (cw * ch) / (got.width * got.height);
  if (kept < 0.55) notes.push(`The cover photo is a different shape from its area (${w > h ? 'wide' : 'tall and narrow'}): only ${Math.round(kept * 100)}% of it shows. Look at the cover; a photo made for the area (archy_photo with width ${w} and height ${h}, the subject in the middle) shows it whole, or set photo_focus on the subject.`);
  const fill = await sharp(got.data).extract({ left, top, width: cw, height: ch }).resize(w, h, { kernel: 'lanczos3' }).jpeg({ quality: 88 }).toBuffer();
  return sharp(await art(file)).composite([{ input: fill, left: x, top: y }]).jpeg({ quality: 88, mozjpeg: true }).toBuffer();
}

// ------------------------------------------------------------------ tables
const NONE: { style: (typeof BorderStyle)[keyof typeof BorderStyle]; size: number; color: string } = { style: BorderStyle.NONE, size: 0, color: 'FFFFFF' };
const NO_BORDERS = { top: NONE, bottom: NONE, left: NONE, right: NONE, insideHorizontal: NONE, insideVertical: NONE };
const rule = (color: string, px = 2) => ({ style: BorderStyle.SINGLE, size: Math.max(2, Math.round(px * 0.48 * 8)), color });
type Border = { style: (typeof BorderStyle)[keyof typeof BorderStyle]; size: number; color: string };
type CellO = { pad?: [number, number, number, number]; fill?: string; valign?: 'top' | 'center' | 'bottom'; bt?: Border; bb?: Border; bl?: Border; br?: Border; span?: number };
function cell(children: (Paragraph | Table)[] | Paragraph, w: number, o: CellO = {}) {
  const m = o.pad ?? [0, 0, 0, 0];
  return new TableCell({
    width: { size: tw(w), type: WidthType.DXA }, children: ([] as (Paragraph | Table)[]).concat(children),
    shading: o.fill ? { type: ShadingType.CLEAR, color: 'auto', fill: o.fill } : undefined,
    margins: { top: tw(m[0]), right: tw(m[1]), bottom: tw(m[2]), left: tw(m[3]) },
    verticalAlign: o.valign ?? VerticalAlign.TOP,
    borders: { top: o.bt ?? NONE, bottom: o.bb ?? NONE, left: o.bl ?? NONE, right: o.br ?? NONE },
    columnSpan: o.span,
  });
}
function table(widths: number[], rows: TableCell[][], o: { header?: boolean; heights?: number[] } = {}) {
  return new Table({
    width: { size: tw(widths.reduce((a, b) => a + b, 0)), type: WidthType.DXA }, columnWidths: widths.map(tw),
    layout: TableLayoutType.FIXED, borders: NO_BORDERS,
    rows: rows.map((cells, i) => new TableRow({
      children: cells, cantSplit: true, tableHeader: !!o.header && i === 0,
      height: o.heights?.[i] ? { value: tw(o.heights[i]), rule: HeightRule.EXACT } : undefined,
    })),
  });
}

// ------------------------------------------------------------------ frames
const LETTER = { width: 12240, height: 15840 };
const empty = () => p(run('', 2, F.inter, C.white), { size: 2, lh: 2 });
const COVER_TOP = 75;
function cursor() {
  let y = COVER_TOP;
  return { at(target: number) { const b = Math.max(0, target - y); y = Math.max(y, target); return b; }, add(h: number) { y += h; }, get y() { return y; } };
}
async function coverSection(bg: string | Buffer, children: (Paragraph | Table)[]): Promise<ISectionOptions> {
  return {
    properties: { page: { size: LETTER, margin: { top: tw(COVER_TOP), bottom: tw(60), left: tw(150), right: tw(150), header: tw(30), footer: tw(30) } } },
    headers: { default: new Header({ children: [empty()] }) }, footers: { default: new Footer({ children: [empty()] }) },
    children: [p(await background(bg), { size: 2, lh: 2 }), ...children],
  };
}
async function interiorFrame() {
  const header = new Header({ children: [p(await inline(await art('wordmark-royal.png'), 'png', 165, 64))] });
  const foot = (child: ParagraphChild, align: (typeof AlignmentType)[keyof typeof AlignmentType]) => cell(p(child, { align, size: 19, lh: 24 }), 487.5);
  const footer = new Footer({ children: [table([487.5, 487.5], [[
    foot(run('archy.com', 19, F.inter, C.grey), AlignmentType.LEFT),
    foot(new TextRun({ children: [PageNumber.CURRENT], size: hp(19), font: F.inter, color: C.grey }), AlignmentType.RIGHT),
  ]])] });
  return (children: (Paragraph | Table)[]): ISectionOptions => ({
    properties: { page: { size: LETTER, margin: { top: tw(202), bottom: tw(150), left: tw(150), right: tw(150), header: tw(75), footer: tw(86) } } },
    headers: { default: header }, footers: { default: footer }, children,
  });
}

// ------------------------------------------------------------------ styles
const styles = {
  default: {
    document: { run: { font: F.inter, size: hp(23), color: C.navy }, paragraph: { spacing: { line: line(23, 34), after: tw(14) } } },
    title: { run: { font: F.onest, size: hp(96), color: C.navy }, paragraph: { spacing: { before: 0, after: tw(24), line: line(96, 98, 'onest') }, keepNext: true } },
    heading1: { run: { font: F.onest, size: hp(46), color: C.navy }, paragraph: { spacing: { before: 0, after: tw(18), line: line(46, 52, 'onest') }, keepNext: true } },
    heading2: { run: { font: F.onest, size: hp(31), color: C.navy }, paragraph: { spacing: { before: tw(36), after: tw(12), line: line(31, 38, 'onest') }, keepNext: true } },
    heading3: { run: { font: F.onest, size: hp(27), color: C.navy }, paragraph: { spacing: { before: tw(24), after: tw(8), line: line(27, 34, 'onest') }, keepNext: true } },
    heading4: { run: { font: F.onest, size: hp(23), color: C.navy }, paragraph: { spacing: { before: tw(20), after: tw(6), line: line(23, 30, 'onest') }, keepNext: true } },
    hyperlink: { run: { color: C.royal, underline: {} } },
  },
  paragraphStyles: [{ id: 'Subtitle', name: 'Subtitle', basedOn: 'Normal', next: 'Normal', quickFormat: true, run: { font: F.inter, size: hp(31), color: C.grey }, paragraph: { spacing: { before: 0, after: tw(36), line: line(31, 44) } } }],
};
const numbering = {
  config: [
    { reference: 'dots', levels: [{ level: 0, format: LevelFormat.BULLET, text: '•', alignment: AlignmentType.LEFT, style: { run: { color: C.royal }, paragraph: { indent: { left: tw(28), hanging: tw(28) } } } }] },
    { reference: 'numbers', levels: [{ level: 0, format: LevelFormat.DECIMAL, text: '%1.', alignment: AlignmentType.LEFT, style: { run: { color: C.royal, font: F.interSemi }, paragraph: { indent: { left: tw(36), hanging: tw(36) } } } }] },
  ],
};
// A list made of separate lists restarts its numbers: each numbered block gets its own instance.
let listInstance = 0;
// Pictures without a set height grow by this much when a page would otherwise be left with an empty bottom (the balance pass, app/mcp/route.ts).
let grow = 1;
const item = (it: string | { lead: string; text: string }, ref: 'dots' | 'numbers', last: boolean, instance?: number, together = false) => new Paragraph({
  keepNext: together && !last,
  numbering: { reference: ref, level: 0, ...(instance ? { instance } : {}) },
  spacing: { after: tw(last ? 14 : ref === 'dots' ? 8 : 8), line: line(23, 34), lineRule: LineRuleType.AUTO },
  children: typeof it === 'string' ? rich(it) : [new TextRun({ text: it.lead, font: F.interSemi }), ...rich(' ' + it.text)],
});

// ================================================================== blocks
type Out = { children: (Paragraph | Table)[]; checklists: string[]; notes: string[] };

async function addBlock(b: Block, out: Out, next?: Block) {
  const k = out.children;
  // Text that introduces a picture stays on its page with it.
  const withNext = next?.type === 'image';
  switch (b.type) {
    case 'paragraph': k.push(p(rich(b.text), withNext ? { keepNext: true } : {})); break;
    case 'subheading': k.push(p(run(b.text), { heading: HeadingLevel.HEADING_2 })); break;
    case 'bullets': b.items.forEach((it, i) => k.push(item(it, 'dots', i === b.items.length - 1, undefined, b.items.length <= 6))); break;
    case 'numbered': { const n = ++listInstance; b.items.forEach((it, i) => k.push(item(it, 'numbers', i === b.items.length - 1, n, b.items.length <= 6))); break; }
    case 'checklist': b.items.forEach((t, i) => { k.push(p(run(t), { after: i === b.items.length - 1 ? 14 : 6 })); out.checklists.push(t); }); break;
    case 'page_break': k.push(p(run(''), { pageBreak: true, size: 2, lh: 2 })); break;
    case 'callout':
      k.push(table([975], [[cell([
        ...(b.label ? [p(run(b.label, 19, F.interSemi, C.royal, { caps: true }), { size: 19, lh: 24, after: 8 })] : []),
        block(rich(b.text, 23, F.inter, C.navy), 23, 34, F.inter, C.navy),
      ], 975, { fill: C.tint100, pad: [30, 36, 30, 36], bl: { style: BorderStyle.SINGLE, size: 31, color: C.royal } })]]));
      k.push(spacer(28)); break;
    case 'stats': {
      const n = b.items.length, w = Math.floor(975 / n), ws = b.items.map((_, i) => (i === n - 1 ? 975 - w * (n - 1) : w)), bd = rule(C.border);
      const size = n > 3 ? 60 : 72;
      k.push(table(ws, [b.items.map((s, i) => cell([block(s.value, size, size + 4, F.onest, C.royal, { after: 8 }), block(s.label, 21, 30, F.inter, C.grey)],
        ws[i], { pad: [32, i === n - 1 ? 0 : 24, 32, i ? 32 : 0], bt: bd, bb: bd, bl: i ? bd : NONE }))]));
      k.push(spacer(36)); break;
    }
    case 'stat_band':
      k.push(table([340, 635], [[
        cell(p(run(b.value, 120, F.onest, C.white), { size: 120, lh: 116, fam: 'onest' }), 340, { fill: C.navy, pad: [44, 0, 44, 48], valign: VerticalAlign.CENTER }),
        cell([eyebrow(b.label, C.tint300, { after: 10 }), block(b.text, 25, 36, F.inter, C.tint100)], 635, { fill: C.navy, pad: [44, 48, 44, 0], valign: VerticalAlign.CENTER }),
      ]]));
      k.push(spacer(40)); break;
    case 'quote': {
      const [name, ...rest] = (b.by ?? '').split(' · ');
      k.push(table([98, 877], [[
        cell(p(await inline(await art('pixel-quote.png'), 'png', 60, 50), { before: 12 }), 98),
        cell([
          block(b.text, 44, 56, F.onestMed, C.navy, { after: b.by ? 22 : 0 }),
          ...(b.by ? [block([run(name, 23, F.interSemi, C.navy), ...(rest.length ? [run(' · ' + rest.join(' · '), 23, F.inter, C.grey)] : [])], 23, 32, F.inter, C.navy)] : []),
        ], 877),
      ]]));
      k.push(spacer(40)); break;
    }
    case 'band':
      // One cell: Google draws a hairline between two cells of the same colour.
      k.push(table([975], [[cell([
        ...(b.label ? [eyebrow(b.label, C.tint200, { after: 8 })] : []),
        p([...(b.number ? [run(b.number, 96, F.onest, C.tint300)] : []), run((b.number ? '  ' : '') + b.title, 52, F.onest, C.white)], { size: 52, lh: 58, fam: 'onest' }),
      ], 975, { fill: C.royal, pad: [40, 44, 40, 44] })]]));
      k.push(spacer(44)); break;
    case 'tip':
      k.push(table([310, 665], [[
        cell(p(await inline(await art('tip-mascot.png'), 'png', 250, 103), { size: 2, lh: 2 }), 310, { fill: C.fog, pad: [57, 0, 0, 32], valign: VerticalAlign.BOTTOM }),
        cell([p(run(b.label ?? 'Archy tip', 19, F.interSemi, C.royal, { caps: true }), { size: 19, lh: 24, after: 6 }), block(rich(b.text, 23, F.inter, C.navy), 23, 34, F.inter, C.navy)], 665,
          { fill: C.fog, pad: [0, 36, 0, 0], valign: VerticalAlign.CENTER }),
      ]], { heights: [160] }));
      k.push(spacer(40)); break;
    case 'image': {
      const im = await fetchImage(b.url);
      if (!im) { out.notes.push(`The image ${b.url} could not be read (a JPG or PNG link is needed); it was left out.`); break; }
      // Art (an illustration, Archy, a screen) sits at a modest size unless a height is given; a photo spans the text width.
      const natural = Math.round((975 * im.h) / im.w);
      const h = Math.min(b.height ?? (im.art ? Math.min(Math.round(460 * grow), natural) : natural), 1100);
      const w = Math.min(975, Math.round((h * im.w) / im.h));
      // Air above and below a picture, so it never sits tight against the text around it; its caption sits close under it.
      const air = Math.round(32 * grow);
      k.push(p(await inline(im.data, im.type, w, h), { before: air, after: b.caption ? 16 : air + 8, keepNext: !!b.caption, ...(im.art ? { align: AlignmentType.CENTER } : {}) }));
      if (b.caption) k.push(block(rich(b.caption, 21, F.inter, C.grey), 21, 30, F.inter, C.grey, { after: air + 8, ...(im.art ? { align: AlignmentType.CENTER } : {}) }));
      break;
    }
    case 'table': {
      const n = b.columns.length;
      const rel = b.widths?.length === n ? b.widths : Array(n).fill(1);
      const sum = rel.reduce((a, c) => a + c, 0);
      const ws = rel.map((r) => Math.floor((975 * r) / sum)); ws[n - 1] += 975 - ws.reduce((a, c) => a + c, 0);
      const bd = rule(C.tint200, 1);
      const edges = (i: number) => ({ bl: i === 0 ? bd : NONE, br: i === n - 1 ? bd : NONE });
      const rows: TableCell[][] = [b.columns.map((t, i) => cell(block(t, 19, 26, F.interMed, C.white), ws[i], { fill: C.navy, pad: [14, 18, 14, 18] }))];
      const groups = new Map((b.groups ?? []).map((g) => [g.before_row, g.label]));
      const zebra = !b.groups?.length;
      b.rows.forEach((r, ri) => {
        const g = groups.get(ri);
        if (g) rows.push([cell(p(run(g, 16, F.interSemi, C.royal, { caps: true }), { size: 16, lh: 22 }), 975, { span: n, fill: C.tint50, pad: [8, 18, 8, 18], bb: bd, bl: bd, br: bd })]);
        rows.push(b.columns.map((_, i) => {
          const t = r[i] ?? '';
          const look: [string, string] = i === b.accent_column ? [F.interMed, C.royal] : i === 0 ? [F.interMed, C.navy] : [F.inter, n > 2 && i === n - 2 && b.accent_column == null ? C.grey : C.navy];
          // The last two rows stay together, so a table never leaves one row alone on a new page.
          const tie = b.rows.length > 3 && ri === b.rows.length - 2;
          return cell(block(rich(t, 19, look[0], look[1]), 19, 28, look[0], look[1], { keepNext: tie }), ws[i], { fill: zebra && ri % 2 ? C.tint50 : C.white, pad: [10, 18, 10, 18], bb: bd, ...edges(i) });
        }));
      });
      k.push(table(ws, rows, { header: true }));
      k.push(spacer(36)); break;
    }
  }
}

// ================================================================== covers
type Cover = DocInput['cover'];
const metaLine = (c: Cover) => c.footer ?? [c.meta?.prepared_for && `Prepared for ${c.meta.prepared_for}`, c.meta?.prepared_by && `by ${c.meta.prepared_by}`, c.meta?.date].filter(Boolean).join(' · ');

async function cover(c: Cover, notes: string[]): Promise<ISectionOptions | null> {
  if (c.design === 'none') return null;
  const kids: (Paragraph | Table)[] = [];
  const cur = cursor();
  const [t1, t2] = c.title;
  // The title lines as one block of the design: same size for both, shrunk until they fit the box.
  const title = (y: number, size: number, ratio: number, width: number, box: number, c1: string, c2: string, right = 0) => {
    const s = fitSize(c.title, size, ratio, width, box);
    if (s < size) notes.push(`The cover title was set at ${Math.round((s / size) * 100)}% of the design's size to fit.`);
    kids.push(block(t1, s, s * ratio, F.onest, c1, { before: cur.at(y), right })); cur.add(linesOf(t1, s, width, F.onest) * s * ratio);
    if (t2) { kids.push(block(t2, s, s * ratio, F.onest, c2, { right })); cur.add(linesOf(t2, s, width, F.onest) * s * ratio); }
  };
  const sub = (text: string | undefined, y: number, size: number, lh: number, width: number, color: string) => {
    if (!text) return;
    kids.push(block(text, size, lh, F.inter, color, { before: cur.at(y), right: 975 - width })); cur.add(linesOf(text, size, width, F.inter) * lh);
  };
  const kicker = (text: string | undefined, y: number, color: string, align?: (typeof AlignmentType)[keyof typeof AlignmentType], right = 0) => {
    if (!text) return;
    kids.push(eyebrow(text, color, { before: cur.at(y), align, right }, 21)); cur.add(26);
  };
  const foot = (y: number, color: string, align?: (typeof AlignmentType)[keyof typeof AlignmentType], right = 0) => {
    const t = metaLine(c);
    if (t) kids.push(block(t, 25, 34, F.inter, color, { before: cur.at(y), align, right }));
  };
  const mascot = { 'mascot-navy': ['bg-cover-navy-mascot.jpg', C.tint300, C.white, C.tint300, C.tint100], 'mascot-royal': ['bg-cover-royal-mascot.jpg', C.tint100, C.white, C.tint300, C.tint100], 'mascot-white': ['bg-cover-white-mascot.jpg', C.royal, C.navy, C.grey, C.grey] } as const;

  switch (c.design) {
    case 'navy-pixel': {
      kicker(c.kicker, 620, C.tint300);
      title(682, 124, 128 / 124, 975, 396, C.white, C.tint300);
      sub(c.subtitle, cur.y + 24, 31, 44, 820, C.tint100);
      const cols = (['prepared_for', 'prepared_by', 'date'] as const).map((key) => [{ prepared_for: 'Prepared for', prepared_by: 'Prepared by', date: 'Date' }[key], c.meta?.[key]] as const).filter(([, v]) => v);
      if (cols.length) {
        // The row sits under the cover's line (y 1330 in the art) with room to spare: Google sets the title and
        // subtitle a little shorter than the estimate, which would lift the labels onto the line.
        kids.push(spacer(Math.max(48, 1405 - cur.y)));
        kids.push(table(cols.map(() => 325), [cols.map(([label, value]) => cell([eyebrow(label, C.tint300, { after: 10 }), block(value!, 27, 36, F.inter, C.white)], 325))]));
      }
      return coverSection('bg-cover-navy-pixel.jpg', kids);
    }
    case 'photo-band':
      kicker(c.kicker, 972, C.royal);
      title(1026, 88, 94 / 88, 975, 188 + 60, C.navy, C.grey);
      sub(c.subtitle, cur.y + 20, 27, 38, 975, C.grey);
      foot(1482, C.grey);
      return coverSection(c.photo ? await withPhoto('bg-cover-photo-band.jpg', c.photo, [0, 0, 2550, 1748], notes, c.photo_focus) : 'bg-cover-photo-band.jpg', kids);
    case 'royal-figure':
      kicker(c.kicker, 172, C.white, AlignmentType.RIGHT);
      if (c.figure) {
        const s = fitSize([c.figure], 400, 0.95, 975, 380);
        kids.push(block(c.figure, s, s * 0.95, F.onest, C.white, { before: cur.at(430) })); cur.add(380);
        sub(c.figure_caption, 818, 31, 44, 700, C.tint100);
      } else notes.push('The royal-figure cover was made without its number (figure).');
      title(1223, 80, 84 / 80, 975, 168, C.white, C.tint200);
      if (c.subtitle) notes.push('The royal-figure cover has no subtitle line; the subtitle was left out.');
      foot(cur.y + 40, C.tint100);
      return coverSection('bg-cover-royal-figure.jpg', kids);
    case 'mascot-navy': case 'mascot-royal': case 'mascot-white': {
      const [bg, label, l1, l2, small] = mascot[c.design];
      kicker(c.kicker, 740, label);
      title(798, 124, 126 / 124, 975, 270, l1, l2);
      sub(c.subtitle, cur.y + 32, 31, 44, 620, small);
      foot(1461, small, AlignmentType.RIGHT);
      return coverSection(bg, kids);
    }
    case 'split-photo': // the old name: made as photo-top
    case 'photo-top':
      kicker(c.kicker, 968, C.royal);
      title(1026, 76, 82 / 76, 975, 246, C.navy, C.grey);
      sub(c.subtitle, cur.y + 32, 29, 42, 975, C.grey);
      foot(1466, C.grey);
      return coverSection(c.photo ? await withPhoto('bg-cover-photo-top.jpg', c.photo, [308, 576, 1934, 1224], notes, c.photo_focus) : 'bg-cover-photo-top.jpg', kids);
    case 'editorial': {
      kicker(c.kicker, 172, C.grey, AlignmentType.RIGHT);
      title(470, 140, 1, 975, 280, C.navy, C.royal);
      sub(c.subtitle, cur.y + 40, 34, 48, 780, C.grey);
      const items = c.contents ?? [];
      if (items.length === 3) {
        kids.push(spacer(Math.max(0, 1152 - cur.y)));
        const toc = (n: string, t: string, pg: string | undefined, pad: [number, number, number, number]) => cell([
          block(n, 48, 52, F.onest, C.royal, { after: 14 }), block(t, 27, 36, F.interMed, C.navy, { after: pg ? 14 : 0 }), ...(pg ? [block(pg, 23, 32, F.inter, C.grey)] : []),
        ], 325, { pad });
        kids.push(table([325, 325, 325], [[toc(items[0].number, items[0].title, items[0].page, [44, 32, 44, 0]), toc(items[1].number, items[1].title, items[1].page, [44, 32, 44, 42]), toc(items[2].number, items[2].title, items[2].page, [44, 0, 44, 42])]]));
        const f = metaLine(c);
        if (f) kids.push(block(f, 25, 34, F.inter, C.grey, { before: 80 }));
      } else {
        notes.push('The editorial cover needs three contents items; its contents row was left empty.');
        foot(1490, C.grey);
      }
      return coverSection('bg-cover-editorial.jpg', kids);
    }
  }
}

// ================================================================== closings
type Closing = NonNullable<DocInput['closing']>;
async function closing(c: Closing, frame: Awaited<ReturnType<typeof interiorFrame>>, out: Out): Promise<ISectionOptions | null> {
  if (c.design === 'none') return null;
  if (c.design === 'next-steps') {
    const k: (Paragraph | Table)[] = [];
    if (c.eyebrow ?? 'What happens now') k.push(eyebrow(c.eyebrow ?? 'What happens now', C.royal, { after: 20 }, 21));
    k.push(p(run((c.title ?? ['Next steps']).join(' ')), { heading: HeadingLevel.TITLE, after: 56 }));
    if (c.steps?.length) {
      const pad = c.steps.length > 3 ? 20 : 30;
      k.push(table([130, 845], c.steps.map((s, i) => [
        cell(block(String(i + 1).padStart(2, '0'), 56, 56, F.onest, C.royal), 130, { pad: [pad, 0, pad, 0], bt: rule(C.border) }),
        cell([block(s.title, 31, 38, F.onest, C.navy, { after: s.text ? 6 : 0 }), ...(s.text ? [block(rich(s.text, 23, F.inter, C.grey), 23, 32, F.inter, C.grey)] : [])], 845, { pad: [pad, 0, pad, 0], bt: rule(C.border) }),
      ])));
      k.push(spacer(48));
    }
    const sub: Out = { children: k, checklists: out.checklists, notes: out.notes };
    for (const [j, b] of (c.after ?? []).entries()) await addBlock(b, sub, c.after?.[j + 1]);
    if (c.callout) {
      k.push(table([975], [[cell([
        p(run(c.callout.title, 31, F.onest, C.navy), { size: 31, lh: 38, fam: 'onest', after: 8 }),
        block(rich(c.callout.text, 23, F.inter, C.navy), 23, 32, F.inter, C.navy),
      ], 975, { fill: C.tint100, pad: [40, 44, 40, 44] })]]));
    }
    return frame(k);
  }
  const k: (Paragraph | Table)[] = [];
  const cur = cursor();
  // A contact page with nobody to reach would leave its lower half empty: it becomes the thank-you page.
  if (c.design === 'contact' && !c.person && !c.qr_url) {
    out.notes.push('The contact closing had no one to reach (person: name, role, email or phone), so it was made as the thank-you page; send person for the contact page.');
    c = { ...c, design: 'thank-you', title: c.title ?? ['Thank you.'] };
  }
  if (c.design === 'contact') {
    const [l1, l2] = c.title ?? ['Let’s keep', 'talking.'];
    if (c.eyebrow ?? 'Next step') { k.push(eyebrow(c.eyebrow ?? 'Next step', C.tint300, { before: cur.at(300) }, 21)); cur.add(26); }
    const s = fitSize([l1, l2 ?? ''].filter(Boolean), 124, 126 / 124, 975, 252);
    k.push(block(l1, s, s * 126 / 124, F.onest, C.white, { before: cur.at(358) }));
    if (l2) k.push(block(l2, s, s * 126 / 124, F.onest, C.tint300));
    k.push(spacer(Math.max(0, 819 - 610)));
    const person = c.person;
    const info = person ? [
      block(person.name, 44, 50, F.onest, C.white, { after: 6 }),
      ...(person.role ? [block(person.role, 25, 34, F.inter, C.tint100, { after: 28 })] : []),
      ...(person.email ? [eyebrow('Email', C.tint300, { after: 2 }), block(person.email, 27, 36, F.inter, C.white, { after: 14 })] : []),
      ...(person.phone ? [eyebrow('Phone', C.tint300, { after: 2 }), block(person.phone, 27, 36, F.inter, C.white)] : []),
    ] : [p(run(''))];
    const qr = c.qr_url ? await fetchImage(c.qr_url) : null;
    if (c.qr_url && !qr) out.notes.push('The QR link could not be read (a PNG or JPG is needed); the contact page has no QR.');
    if (qr) {
      k.push(table([663, 312], [[
        cell(info, 663),
        cell([
          table([312], [[cell(p(await inline(qr.data, qr.type, 300, 300)), 312, { fill: C.white, pad: [6, 6, 6, 6] })]]),
          block(c.qr_caption ?? 'Scan to book time with me', 21, 28, F.interMed, C.tint100, { align: AlignmentType.CENTER, before: 18 }),
        ], 312),
      ]]));
    } else k.push(table([975], [[cell(info, 975)]]));
    return coverSection('bg-closing-contact.jpg', k);
  }
  // thank-you
  const t = (c.title ?? ['Thank you.']).join(' ');
  const s = fitSize([t], 180, 176 / 180, 975, 352);
  k.push(block(t, s, s * 176 / 180, F.onest, C.white, { before: cur.at(400) })); cur.add(linesOf(t, s, 975, F.onest) * s * 176 / 180);
  if (c.text) k.push(block(c.text, 31, 44, F.inter, C.tint100, { before: cur.at(Math.max(612, cur.y + 36)), right: 295 }));
  return coverSection('bg-closing-thanks.jpg', k);
}

// ================================================================== the document
/** opts.grow: every picture without a set height grows (or shrinks) by it; growBy: the same per section, by index. */
export async function buildDoc(input: DocInput, opts: { grow?: number; growBy?: number[] } = {}): Promise<{ buffer: Buffer; checklists: string[]; notes: string[]; pictures: number }> {
  listInstance = 0;
  grow = opts.grow ?? 1;
  const out: Out = { children: [], checklists: [], notes: [] };
  const frame = await interiorFrame();
  const sections: ISectionOptions[] = [];
  const c = await cover(input.cover, out.notes);
  if (c) sections.push(c);
  for (const [i, s] of input.sections.entries()) {
    const start = out.children.length;
    if (s.eyebrow) out.children.push(eyebrow(s.eyebrow, C.royal, { after: 14 }));
    if (s.heading) out.children.push(p(run(s.heading), { heading: HeadingLevel.HEADING_1 }));
    grow = opts.growBy?.[i] ?? opts.grow ?? 1;
    for (const [j, b] of s.blocks.entries()) await addBlock(b, out, s.blocks[j + 1]);
    grow = opts.grow ?? 1;
    // A section follows the one before with room above it; new_page puts it on a page of its own.
    if (i > 0 && out.children.length > start) out.children.splice(start, 0, s.new_page ? p(run(''), { pageBreak: true, size: 2, lh: 2 }) : spacer(40));
  }
  // The last block's room after it would only push an empty page before the closing.
  while (out.children.length && spacers.has(out.children[out.children.length - 1])) out.children.pop();
  if (out.children.length) sections.push(frame(out.children));
  if (input.closing) {
    const cl = await closing(input.closing, frame, out);
    if (cl) sections.push(cl);
  }
  if (!sections.length) sections.push(frame([p(run(''))]));
  const doc = new Document({ creator: 'Archy Studio', title: input.title, styles, numbering, sections });
  // Pictures the balance pass can grow: those without a height of their own.
  const pictures = [...input.sections.flatMap((x) => x.blocks), ...(input.closing?.after ?? [])].filter((b) => b.type === 'image' && !b.height).length;
  return { buffer: Buffer.from(await Packer.toBuffer(doc)), checklists: out.checklists, notes: out.notes, pictures };
}
