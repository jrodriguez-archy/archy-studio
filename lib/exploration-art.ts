import 'server-only';
import { fileForGround, illustrationIndex } from './illustrations';
import { BODY, HEAD } from './mascot';
import { mascot2dIndex, pickFigure, renderFor } from './mascot2d';

// The graphics Claude placed in an exploration (data-piece="mascot", "mascot-2d", "illustration") can be
// swapped in Canvas like a template's art slot. Each one is a slot of the piece, art-<n> in the order they
// appear in the HTML; its value is what the person picked (null: what Claude placed). The HTML Claude
// wrote is kept as it is: the picks are drawn over it each time (applyArt), so going back is always
// possible.

export type ArtPieceKind = 'mascot' | 'mascot-2d' | 'illustration';
export type ArtPiece = { key: string; kind: ArtPieceKind; attrs: string; whole: string; ground: string; bleed: string | null };

const PIECE = /<(div|span)\b([^>]*\bdata-piece="(mascot|mascot-2d|illustration)"[^>]*)>\s*<\/\1>/gi;
const attrOf = (attrs: string, k: string) => attrs.match(new RegExp(`\\bdata-${k}="([^"]+)"`, 'i'))?.[1];

export function artPiecesOf(html: string): ArtPiece[] {
  return [...html.matchAll(PIECE)].map(([whole, , attrs, kind], n) => {
    const bleed = kind === 'mascot' ? attrOf(attrs, 'bleed') ?? 'none' : null;
    return { key: `art-${n}`, kind: kind as ArtPieceKind, attrs, whole, ground: attrOf(attrs, 'ground') ?? (kind === 'mascot' ? 'royal' : ''), bleed };
  });
}

/** The art slots of an exploration (all optional: null draws what Claude placed). */
export const artSlotsOf = (html: string) => Object.fromEntries(artPiecesOf(html).map((p) => [p.key, null as string | null]));

/** A head off an edge takes another face only; anything standing on the piece can become any graphic. */
export const takesOnlyFaces = (p: ArtPiece) => p.kind === 'mascot' && p.bleed !== 'none';

// What compose names each piece when the HTML does not: a pick keeps the name of what it replaces, so
// the layer stays the same one in Canvas (its edits hold).
function ownName(p: ArtPiece) {
  if (p.kind === 'mascot') { const a = attrOf(p.attrs, 'agent'); return a ? `Agent ${a[0].toUpperCase()}${a.slice(1)}` : 'Mascot'; }
  if (p.kind === 'mascot-2d') return 'Mascot 2D';
  const id = attrOf(p.attrs, 'id') ?? '';
  return `Illustration ${id.startsWith('asset:') ? id.slice(6, 14) : id}`;
}

// Height ÷ width of a piece as drawn on its ground (undefined when it cannot be told: it then keeps its width).
async function ratioOf(kind: ArtPieceKind, attrs: string, ground: string): Promise<number | undefined> {
  if (kind === 'mascot') return (attrOf(attrs, 'form') === 'body' || attrOf(attrs, 'agent') ? BODY.h : HEAD.h) / HEAD.w;
  if (kind === 'mascot-2d') {
    const index = await mascot2dIndex();
    const fig = attrOf(attrs, 'fig');
    const got = fig ? index.figures.find((f) => f.id === fig) : undefined;
    const figure = got ?? (() => { const p = pickFigure(index.figures, { form: attrOf(attrs, 'form'), pose: attrOf(attrs, 'pose'), expression: attrOf(attrs, 'expression'), camera: attrOf(attrs, 'camera'), facing: attrOf(attrs, 'facing') }); return 'figure' in p ? p.figure : undefined; })();
    const file = figure?.files[renderFor(ground) ?? 'royal'];
    return file ? file.height / file.width : undefined;
  }
  const id = attrOf(attrs, 'id');
  if (!id) return undefined;
  if (id.startsWith('asset:')) {
    const made = await (await import('./illustration-assets')).findMadeIllustration(id);
    return made ? made.light.height / made.light.width : undefined;
  }
  const ill = (await illustrationIndex()).illustrations.find((i) => i.id === id);
  const got = ill && fileForGround(ill, ground);
  return got && 'file' in got ? got.file.height / got.file.width : undefined;
}

// A slot value (the same words as a template's art slot) as the attributes of a piece.
function attrsFor(value: string, p: ArtPiece): { kind: ArtPieceKind; attrs: string } | null {
  if (value.startsWith('illustration:')) return { kind: 'illustration', attrs: `data-id="${value.slice(13)}"` };
  if (value.startsWith('mascot-2d:')) return { kind: 'mascot-2d', attrs: `data-fig="${value.slice(10)}"` };
  if (!value.startsWith('mascot:')) return null;
  const [first, second] = value.slice(7).split('/');
  if (takesOnlyFaces(p)) {
    // The same head off the same edge, with another face.
    const kept = p.attrs.replace(/\s*data-piece="[^"]*"/i, '').replace(/\s*data-(expression|name)="[^"]*"/gi, '').replace(/\s*style="[^"]*"/i, '');
    return { kind: 'mascot', attrs: `${kept.trim()} data-expression="${first}"` };
  }
  if (first.startsWith('agent-')) return { kind: 'mascot', attrs: `data-form="body" data-agent="${first.slice(6)}"` };
  return { kind: 'mascot', attrs: `data-form="body" data-expression="${first}"${second ? ` data-pose="${second}"` : ''}` };
}

const num = (style: string, k: string) => Number(style.match(new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*(-?[\\d.]+)px`, 'i'))?.[1]);
const setNum = (style: string, k: string, v: number) => (new RegExp(`(?:^|;)\\s*${k}\\s*:`, 'i').test(style)
  ? style.replace(new RegExp(`((?:^|;)\\s*${k}\\s*:\\s*)-?[\\d.]+px`, 'i'), `$1${v.toFixed(1)}px`) : `${style}; ${k}: ${v.toFixed(1)}px`);

/** The HTML with the person's picks drawn in: each art piece marked as its slot (data-slot art-<n>), the
 *  picked ones swapped. A pick fits the box of what it replaces (its feet where the old one stood). */
export async function applyArt(html: string, slots: Record<string, string | null | undefined> = {}): Promise<string> {
  const pieces = artPiecesOf(html);
  let out = html;
  for (const p of pieces) {
    const value = slots[p.key];
    const mark = ` data-slot="${p.key}" data-slot-type="art"`;
    const tag = p.whole.match(/^<(div|span)/i)![1];
    const next = value ? attrsFor(value, p) : null;
    if (!next) { out = out.replace(p.whole, p.whole.replace(/^<(div|span)\b/i, `<$1${mark}`)); continue; }
    let style = p.attrs.match(/\bstyle="([^"]*)"/i)?.[1] ?? '';
    const w = num(style, 'width');
    if (w && !takesOnlyFaces(p)) {
      const [r0, r1] = await Promise.all([ratioOf(p.kind, p.attrs, p.ground), ratioOf(next.kind, next.attrs, p.ground)]);
      if (r0 && r1) {
        const h0 = w * r0;
        const w1 = Math.min(w, h0 / r1), h1 = w1 * r1;
        style = setNum(style, 'width', w1);
        const left = num(style, 'left'), top = num(style, 'top');
        if (!Number.isNaN(left)) style = setNum(style, 'left', left + (w - w1) / 2);
        if (!Number.isNaN(top)) style = setNum(style, 'top', top + h0 - h1);
      }
    }
    const name = attrOf(p.attrs, 'name') ?? ownName(p);
    const ground = p.ground ? ` data-ground="${p.ground}"` : '';
    const own = takesOnlyFaces(p) ? next.attrs : `${next.attrs}${ground}`;
    const extra = takesOnlyFaces(p) ? '' : ' data-bleed="none"';
    out = out.replace(p.whole, `<${tag}${mark} data-piece="${next.kind}" data-name="${name}" ${own}${next.kind === 'mascot' ? extra : ''} style="${style}"></${tag}>`);
  }
  return out;
}

/** What each art slot shows now on the composed page, as a template's art slot reports it ({kind, url} or
 *  {kind: 'svg', svg}): the Canvas thumbnail and the picker's preview. */
export function artPreviews(page: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of page.matchAll(/<(div|span)\b[^>]*\bdata-slot="(art-\d+)"[^>]*>/gi)) {
    const [open, , key] = m;
    const url = open.match(/background-image:\s*url\(&quot;([^&]+)&quot;\)/i)?.[1];
    if (url) { out[key] = JSON.stringify({ kind: 'image', url: url.replace(/&amp;/g, '&') }); continue; }
    const rest = page.slice(m.index! + open.length);
    const svg = rest.match(/^\s*(<svg[\s\S]*?<\/svg>)/i)?.[1];
    if (svg) out[key] = JSON.stringify({ kind: 'svg', svg });
  }
  return out;
}
