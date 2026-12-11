// Rows that fill their container. A Deck Master layout made for N items (table rows, agenda items,
// stat cells, timeline steps) given another number: the items kept share the container's height
// evenly, each centred in its row; the row rules are drawn again between them; the column rules run
// the container's full height. A list in columns given only its first column becomes one column at
// full width. More items than the layout has: the last row is copied (renamed "Row 6 …") and the rows
// share the space again, as long as each row still holds its content.
//
// Everything works on the slide's own shapes (by name and position, canvas px; 8572.5 EMU per px).
// Items are the numbered shape groups ("Row 3 Title", "Stat 4 Value", "Item 05 No").

const EMU = 8572.5;
const unesc = (s: string) => s.replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&quot;/g, '"').replace(/&apos;/g, "'").replace(/&amp;/g, '&');
const escAttr = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

export type Shape = { xml: string; name: string; x: number; y: number; w: number; h: number; text: boolean };
// (Rules and the meta line are numbered too, "Ruler H 4", but they frame the items, they are not items.)
export const groupOf = (name: string) => (/^(Ruler|Meta)\b/.test(name) ? null : name.match(/^(.*?\b\d+)\b/)?.[1] ?? null);
const familyOf = (group: string) => group.replace(/\s*\d+$/, '');
const numberOf = (group: string) => +(group.match(/(\d+)$/)?.[1] ?? 0);

export function parseShapes(xml: string): { head: string; shapes: Shape[]; tail: string } {
  const open = xml.indexOf('<p:spTree>');
  const close = xml.lastIndexOf('</p:spTree>');
  const inner = xml.slice(open + 10, close);
  const shapes: Shape[] = [];
  let lead = '';
  let last = 0;
  for (const m of inner.matchAll(/<p:(sp|pic|cxnSp)>[\s\S]*?<\/p:\1>/g)) {
    if (!shapes.length) lead = inner.slice(0, m.index);
    last = m.index! + m[0].length;
    const g = m[0].match(/<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/);
    const [x, y, w, h] = g ? g.slice(1).map((v) => +v / EMU) : [0, 0, 0, 0];
    shapes.push({ xml: m[0], name: unesc(m[0].match(/name="([^"]*)"/)?.[1] ?? ''), x, y, w, h, text: /<a:t>[^<]/.test(m[0]) });
  }
  return { head: xml.slice(0, open + 10) + lead, shapes, tail: inner.slice(last) + xml.slice(close) };
}
export const joinShapes = (p: { head: string; shapes: Shape[]; tail: string }) => p.head + p.shapes.map((s) => s.xml).join('') + p.tail;

export function place(s: Shape, x: number, y: number, w = s.w, h = s.h): Shape {
  const xml = s.xml
    .replace(/<a:off x="-?\d+" y="-?\d+"(\s*)\/>/, `<a:off x="${Math.round(x * EMU)}" y="${Math.round(y * EMU)}"$1/>`)
    .replace(/<a:ext cx="\d+" cy="\d+"/, `<a:ext cx="${Math.round(w * EMU)}" cy="${Math.round(h * EMU)}"`);
  return { ...s, xml, x, y, w, h };
}
const thinH = (s: Shape) => s.h <= 4 && s.w > s.h && !s.text;
const thinV = (s: Shape) => s.w <= 4 && s.h > s.w && !s.text;

// A copy of a shape with a new name and a fresh id.
function cloned(s: Shape, name: string, id: number): Shape {
  const xml = s.xml.replace(/<p:cNvPr id="\d+" name="[^"]*"/, `<p:cNvPr id="${id}" name="${escAttr(name)}"`);
  return { ...s, xml, name };
}
const nextId = (shapes: Shape[]) => Math.max(1, ...shapes.map((s) => +(s.xml.match(/<p:cNvPr id="(\d+)"/)?.[1] ?? 0))) + 1;

// More items than the layout: copies of the family's last group, numbered on ("Row 6 …"), stacked
// under it for now (reflow places them). Returns the names made, mapped to the master name they copy.
export function addGroups(p: { shapes: Shape[] }, wanted: Set<string>): Map<string, string> {
  const made = new Map<string, string>();
  const groups = [...new Set(p.shapes.map((s) => groupOf(s.name)).filter(Boolean) as string[])];
  const byFamily = new Map<string, string[]>();
  for (const g of groups) byFamily.set(familyOf(g), [...(byFamily.get(familyOf(g)) ?? []), g]);
  for (const name of wanted) {
    const g = groupOf(name);
    if (!g || groups.includes(g)) continue;
    const fam = byFamily.get(familyOf(g));
    if (!fam || fam.length < 2) continue;
    const last = fam.sort((a, b) => numberOf(a) - numberOf(b))[fam.length - 1];
    if (numberOf(g) <= numberOf(last)) continue;
    const width = (last.match(/(\d+)$/)?.[1] ?? '').length;
    const id0 = nextId(p.shapes);
    const label = `${familyOf(g)} ${String(numberOf(g)).padStart(width, '0')}`;
    if (groups.includes(label)) continue;
    const copies = p.shapes.filter((s) => groupOf(s.name) === last).map((s, i) => {
      const nm = label + s.name.slice(last.length);
      made.set(nm, s.name);
      return cloned(s, nm, id0 + i);
    });
    p.shapes.push(...copies);
    groups.push(label);
    fam.push(label);
  }
  return made;
}

type Box = { x: number; y: number; r: number; b: number };
const boxOf = (ss: Shape[]): Box => ({ x: Math.min(...ss.map((s) => s.x)), y: Math.min(...ss.map((s) => s.y)), r: Math.max(...ss.map((s) => s.x + s.w)), b: Math.max(...ss.map((s) => s.y + s.h)) });
// What a top-anchored text box really fills: its lines (wrapped by an estimate of the glyph width)
// at its size and leading, never more than the box. A box sized for two lines holding one would
// otherwise centre its row too high.
const PX_PER_PT = 1920 / (18 * 72);
function inkH(s: Shape): number {
  if (!s.text || /anchor="(ctr|b)"/.test(s.xml)) return s.h;
  const pt = +(s.xml.match(/<a:rPr\b[^>]*\bsz="(\d+)"/)?.[1] ?? 0) / 100;
  if (!pt) return s.h;
  const lead = +(s.xml.match(/<a:lnSpc><a:spcPct val="(\d+)"/)?.[1] ?? 120000) / 100000;
  const perLine = Math.max(1, Math.floor(s.w / (pt * PX_PER_PT * 0.55)));
  const lines = [...s.xml.matchAll(/<a:p>([\s\S]*?)<\/a:p>/g)]
    .map((p) => [...p[1].matchAll(/<a:t>([^<]*)<\/a:t>/g)].map((t) => t[1]).join(''))
    .filter(Boolean).reduce((n, t) => n + Math.ceil(t.length / perLine), 0);
  return lines ? Math.min(s.h, lines * pt * PX_PER_PT * lead) : s.h;
}
const inkBoxOf = (ss: Shape[]): Box => ({ ...boxOf(ss), b: Math.max(...ss.map((s) => s.y + inkH(s))) });
const clusters = (vals: number[], tol: number) => {
  const out: number[] = [];
  for (const v of [...vals].sort((a, b) => a - b)) if (!out.length || v - out[out.length - 1] > tol) out.push(v);
  return out;
};

// `master`: the master slide's shapes (before any text left or rows were copied), which give the
// layout's own rows and columns. `ok: false` when the layout is not a list of rows this can reflow.
/** A list numbered down its columns (Agenda: 01–04 on the left, 05–08 on the right) given more items than
 *  one column holds but fewer than all: the items are spread evenly over the columns (five as three and
 *  two), so a full column never stands beside an almost empty one. Returns the text keyed to its new
 *  slots, or null when the list is not like that. */
export function balanceColumns(master: Shape[], text: Record<string, string>): Record<string, string> | null {
  const groups = [...new Set(master.map((s) => groupOf(s.name)).filter(Boolean) as string[])];
  const fams = new Map<string, string[]>();
  for (const g of groups) fams.set(familyOf(g), [...(fams.get(familyOf(g)) ?? []), g]);
  const [, fam] = [...fams.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (!fam || fam.length < 4) return null;
  const ordered = [...fam].sort((a, b) => numberOf(a) - numberOf(b));
  const box = new Map(ordered.map((g) => [g, boxOf(master.filter((s) => groupOf(s.name) === g))]));
  const colsX = clusters(ordered.map((g) => box.get(g)!.x), 40);
  const rowsY = clusters(ordered.map((g) => box.get(g)!.y), 24);
  const cols = colsX.length, rows = rowsY.length;
  if (cols < 2 || cols * rows !== ordered.length) return null;
  const colOf = (g: string) => colsX.findIndex((x, i) => box.get(g)!.x >= x - 40 && (i === cols - 1 || box.get(g)!.x < colsX[i + 1] - 40));
  const rowOf = (g: string) => rowsY.findIndex((y, i) => box.get(g)!.y >= y - 24 && (i === rows - 1 || box.get(g)!.y < rowsY[i + 1] - 24));
  // Numbered down the columns: the first column holds the first `rows` items.
  if (!ordered.slice(0, rows).every((g) => colOf(g) === 0)) return null;
  const given = ordered.filter((g) => Object.entries(text).some(([k, v]) => v && groupOf(k) === g));
  const n = given.length;
  if (n <= rows || n >= cols * rows || given.some((g, i) => g !== ordered[i])) return null;
  const perCol = Math.ceil(n / cols);
  if (perCol === rows) return null;
  const at = (c: number, r: number) => ordered.find((g) => colOf(g) === c && rowOf(g) === r)!;
  const to = new Map(given.map((g, i) => [g, at(Math.floor(i / perCol), i % perCol)]));
  const out: Record<string, string> = {};
  for (const [k, v] of Object.entries(text)) {
    const g = groupOf(k);
    const target = g ? to.get(g) : undefined;
    if (!g || !target || !fam.includes(g)) { if (!(g && fam.includes(g) && !to.has(g))) out[k] = v; continue; }
    out[target + k.slice(g.length)] = v;
  }
  return out;
}

export function reflow(p: { head: string; shapes: Shape[]; tail: string }, master: Shape[], kept: (group: string) => boolean): { ok: boolean; note?: string } {
  const masterGroups = new Set(master.map((s) => groupOf(s.name)).filter(Boolean) as string[]);
  const all = [...new Set([...p.shapes, ...master].map((s) => groupOf(s.name)).filter(Boolean) as string[])];
  const fams = new Map<string, string[]>();
  for (const g of all) fams.set(familyOf(g), [...(fams.get(familyOf(g)) ?? []), g]);
  const [, groups] = [...fams.entries()].sort((a, b) => b[1].length - a[1].length)[0] ?? [];
  if (!groups || groups.length < 2) return { ok: false };
  const shapesOf = (g: string) => p.shapes.filter((s) => groupOf(s.name) === g);
  const original = groups.filter((g) => masterGroups.has(g));
  const masterOf = (g: string) => master.filter((s) => groupOf(s.name) === g);
  const boxes = new Map(groups.map((g) => [g, boxOf(masterGroups.has(g) ? masterOf(g) : shapesOf(g))]));
  const rowsY = clusters(original.map((g) => boxes.get(g)!.y), 24);
  const colsX = clusters(original.map((g) => boxes.get(g)!.x), 40);
  const rowOf = (g: string) => rowsY.findIndex((y, i) => boxes.get(g)!.y >= y - 24 && (i === rowsY.length - 1 || boxes.get(g)!.y < rowsY[i + 1] - 24));
  const colOf = (g: string) => colsX.findIndex((x, i) => boxes.get(g)!.x >= x - 40 && (i === colsX.length - 1 || boxes.get(g)!.x < colsX[i + 1] - 40));
  const keep = groups.filter((g) => kept(g) && shapesOf(g).length);
  const added = groups.filter((g) => !masterGroups.has(g));
  if (!keep.length) return { ok: false };
  const fam = boxOf(original.flatMap(masterOf));

  // Which shape: rows (whole rows kept) or one column (only the first column kept, a list in columns).
  const keptOriginal = keep.filter((g) => masterGroups.has(g));
  const oneColumn = colsX.length > 1 && keptOriginal.every((g) => colOf(g) === 0) && !added.length;
  // Whole rows, except that the last row with items may be partly filled (five items over two columns).
  const lastKeptRow = Math.max(...rowsY.map((_, r) => (original.some((g) => rowOf(g) === r && kept(g)) ? r : -1)));
  const wholeRows = rowsY.every((_, r) => {
    const inRow = original.filter((g) => rowOf(g) === r);
    return inRow.every(kept) || !inRow.some(kept) || r === lastKeptRow;
  }) && (colsX.length === 1 || !added.length);
  if (!oneColumn && !wholeRows) return { ok: false };

  // The container: from the rule above the first row to the rule that closes the list (the page's
  // bottom rule, or a rule above text that stays, like a footer takeaway).
  const rules = p.shapes.filter(thinH);
  const above = [...new Set(rules.filter((s) => s.y <= fam.y + 4).map((s) => s.y))].sort((a, b) => b - a);
  let top = above.length ? above[0] : fam.y - 24;
  // A band of column labels left empty (no labels sent) joins the rows: its rule leaves and the
  // container starts at the rule above it.
  const emptyBand = new Set<Shape>();
  if (above.length > 1 && top - above[1] < 120 && !p.shapes.some((s) => s.text && s.y + s.h > above[1] + 2 && s.y < top - 2)) {
    for (const s of rules) if (Math.abs(s.y - top) < 2) emptyBand.add(s);
    top = above[1];
  }
  const textBelow = (y: number) => p.shapes.some((s) => s.text && s.y > y + 2 && !groupOf(s.name));
  const closing = rules.filter((s) => s.w > 1000 && s.y >= fam.b - 6 && (s.y >= 1050 || textBelow(s.y))).map((s) => s.y);
  const bottom = closing.length ? Math.min(...closing) : Math.min(1056, fam.b + 40);

  // Only a list framed by its rules alone: anything else in that space over the items' columns (a
  // role line above points, a logo row under them, a chart's bars and axis, a diagram's connectors)
  // means the layout places its items itself, and they stay where the master has them. (What is on the
  // slide now: a label band left empty is not in the way.)
  const mine = new Set(groups);
  const foreign = p.shapes.some((s) => {
    if (mine.has(groupOf(s.name) ?? '') || thinH(s) || thinV(s) || /^(Ruler|Meta)\b/.test(s.name)) return false;
    if (s.w >= (fam.r - fam.x) * 0.9 && s.h >= (bottom - top) * 0.9) return false; // a ground or card behind it all
    const ox = Math.min(s.x + s.w, fam.r) - Math.max(s.x, fam.x);
    const oy = Math.min(s.y + s.h, bottom - 2) - Math.max(s.y, top + 2);
    return ox > 20 && oy > 4;
  });
  if (foreign) return { ok: false };

  // The items, in reading order (row by row; a single column top to bottom), one per new row.
  const rowsKept: string[][] = oneColumn
    ? keep.sort((a, b) => numberOf(a) - numberOf(b)).map((g) => [g])
    : rowsY.map((_, r) => keptOriginal.filter((g) => rowOf(g) === r)).filter((r) => r.length)
      .concat(added.sort((a, b) => numberOf(a) - numberOf(b)).map((g) => [g]));
  const n = rowsKept.length;
  const contentH = Math.max(...rowsKept.map((r) => { const b = boxOf(r.flatMap(shapesOf)); return b.b - b.y; }));
  if (!rowsKept.length) return { ok: false };
  const rowH = (bottom - top) / n;
  if (rowH < contentH + 16) return { ok: true, note: `${n} rows do not fit this layout (at most ${Math.max(1, Math.floor((bottom - top) / (contentH + 16)))}): split the content across two slides.` };

  // Rules: the inner row rules leave, new ones go between the rows; column rules run top to bottom.
  // (A row rule may run the full width of the page, like the one between two rows of stats.)
  const inner = rules.filter((s) => s.y > top + 2 && s.y < bottom - 2 && ((s.x >= fam.x - 120 && s.x + s.w <= fam.r + 120) || s.w > 1800));
  const model = inner[0] ?? null;
  const gone = new Set<Shape>([...inner, ...emptyBand]);
  const span = model ? { x: Math.min(...inner.map((s) => s.x)), r: Math.max(...inner.map((s) => s.x + s.w)) } : null;
  if (oneColumn) {
    // The rules between the columns leave: one column at full width.
    for (const s of p.shapes.filter(thinV)) if (s.x > fam.x + 40 && s.x < fam.r - 4 && s.y < bottom && s.y + s.h > top) gone.add(s);
  }
  const moved = new Map<Shape, Shape>();
  for (const s of p.shapes.filter(thinV)) {
    if (gone.has(s) || s.y > top + 6 || s.y + s.h < Math.min(bottom, fam.b) - 6) continue;
    moved.set(s, place(s, s.x, s.y, s.w, bottom - s.y));
  }
  rowsKept.forEach((row, i) => {
    const members = row.flatMap(shapesOf);
    const b = inkBoxOf(members);
    const dy = top + i * rowH + (rowH - (b.b - b.y)) / 2 - b.y;
    for (const s of members) moved.set(s, place(s, s.x, s.y + dy));
  });
  const fresh: Shape[] = [];
  if (model && span) {
    let id = nextId(p.shapes);
    for (let i = 1; i < n; i++) fresh.push(place(cloned(model, `Ruler Row ${i}`, id++), span.x, top + i * rowH - model.h / 2, span.r - span.x, model.h));
  }
  // Items not kept (their text already left) go with anything else of theirs.
  const dropped = new Set(groups.filter((g) => !kept(g)).flatMap(shapesOf));
  p.shapes = p.shapes.filter((s) => !gone.has(s) && !dropped.has(s)).map((s) => moved.get(s) ?? s);
  // New rules go right after the last rule, so they sit under the text like the others.
  const at = p.shapes.reduce((k, s, i) => (thinH(s) || thinV(s) ? i : k), -1) + 1;
  p.shapes.splice(at, 0, ...fresh);
  return { ok: true };
}

// A band of its own between two rules (a grid's label strip) whose text was left out: the band's
// lower rule leaves and the rows under it share the freed room, each row's content kept centred in
// its row. (Lists that reflow close an empty band themselves; this is for every other layout.)
export function closeEmptyBand(p: { head: string; shapes: Shape[]; tail: string }, master: Shape[]): boolean {
  const ys = (ss: Shape[]) => [...new Set(ss.filter((s) => thinH(s) && s.w > 1000).map((s) => Math.round(s.y)))].sort((a, b) => a - b);
  const now = ys(p.shapes);
  const between = (ss: Shape[], a: number, b: number) => ss.filter((s) => !thinH(s) && !thinV(s) && s.y >= a + 2 && s.y + s.h <= b - 2);
  for (let i = 0; i + 1 < now.length; i++) {
    const [a, b] = [now[i], now[i + 1]];
    if (a < 300 || b - a >= 120) continue;
    if (between(p.shapes, a, b).length || !between(master, a, b).some((s) => s.text)) continue;
    const rows = now.slice(i + 1).filter((y) => y > b);
    if (!rows.length) return false;
    const bottom = rows[rows.length - 1];
    const k = (bottom - a) / (bottom - b);
    const map = (y: number) => a + (y - b) * k;
    const bounds = [b, ...rows];
    p.shapes = p.shapes.filter((s) => !(thinH(s) && Math.abs(s.y - b) < 2)).map((s) => {
      if (thinV(s)) return s;
      if (thinH(s)) return s.y > b + 2 && s.y < bottom - 2 ? place(s, s.x, map(s.y)) : s;
      const c = s.y + s.h / 2;
      const r = bounds.findIndex((y, j) => j + 1 < bounds.length && c > y && c < bounds[j + 1]);
      if (r < 0) return s;
      const mid = (bounds[r] + bounds[r + 1]) / 2;
      return place(s, s.x, s.y + (map(bounds[r]) + map(bounds[r + 1])) / 2 - mid);
    });
    return true;
  }
  return false;
}
