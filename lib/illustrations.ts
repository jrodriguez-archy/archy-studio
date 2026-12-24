import fs from 'node:fs/promises';
import path from 'node:path';
import { publicFile } from './mascot2d';

// The illustration library (black ink, white paper, one Royal accent, dot shading), drawn in three
// registers: sticker (single objects, chunky, block shadow), ink (people and scenes) and fine (wide, calm,
// lots of air). Rasters with a transparent ground; a piece with people has a second file for dark grounds,
// where the hair is white so it does not sink into Navy. Index: brand-kit/archy/illustrations.json
// (scripts/upload-illustrations.ts); files in the public bucket.

export type IllustrationFile = { path: string; width: number; height: number };
export type Register = 'sticker' | 'ink' | 'fine';
export type Shape = 'wide' | 'tall';
type Files = { light: IllustrationFile; dark?: IllustrationFile };
/** `shapes`: the same scene recomposed for a slot of another shape (wide: a low panoramic band, about 2.35:1;
 *  tall: a bit taller than wide, about 0.85:1), made from it with the same people (scripts/illustration-shapes.ts). */
/** `retired`: why it is no longer offered (a wrong Archy); pieces that already use it still draw it. */
export type Illustration = { id: string; register: Register; about: string; people: boolean; archy: boolean; files: Files; shapes?: Partial<Record<Shape, Files>>; retired?: string };
type Index = { version: string; bucket: string; illustrations: Illustration[] };

export const REGISTERS: Record<Register, string> = {
  sticker: 'one object, chunky outline and block shadow: an icon-like accent, a list item, a small corner',
  ink: 'people and scenes at the practice, events and the team: the main picture of a piece',
  fine: 'wide, calm scenes with lots of air: a band across the piece, a web or landing header',
};

// Light grounds take the drawing as it is; dark ones the white-hair file. On Royal the drawing's own
// Royal accent would disappear, so it never sits straight on it.
const LIGHT = ['white', 'light', 'neutral-super-light', 'ice', 'mist', 'tint-50', 'tint-100', 'tint-200', 'pale'];
const DARK = ['navy', 'dark', 'primary', 'deep-blue', 'tint-800', 'tint-700'];
const ROYAL = ['royal', 'royal-blue', 'blue', 'sky', 'tint-300'];
export const GROUNDS_ILLUSTRATION = [...LIGHT, ...DARK];

export function fileForGround(ill: Pick<Illustration, 'files'> & { shapes?: Illustration['shapes'] }, ground: string, shape?: Shape): { file: IllustrationFile; tone: 'light' | 'dark' } | { problem: string } {
  const g = ground.toLowerCase();
  // The version made for the slot's shape when there is one; the scene as drawn otherwise.
  if (shape && ill.shapes?.[shape]) ill = { files: ill.shapes[shape]! };
  if (ROYAL.includes(g)) return { problem: 'Illustrations never sit straight on Royal (their own Royal accent disappears): put them on White, Ice, Navy or Primary, or on a white card.' };
  if (DARK.includes(g)) return { file: ill.files.dark ?? ill.files.light, tone: 'dark' };
  if (LIGHT.includes(g)) return { file: ill.files.light, tone: 'light' };
  return { problem: `Unknown ground "${ground}" for an illustration (${GROUNDS_ILLUSTRATION.join(', ')}).` };
}

let cached: Promise<Index> | null = null;
function baseIndex(root: string): Promise<Index> {
  if (cached && process.env.NODE_ENV === 'production') return cached;
  cached = fs.readFile(path.join(root, 'brand-kit/archy/illustrations.json'), 'utf8').then(JSON.parse).catch(() => ({ version: '', bucket: '', illustrations: [] }));
  return cached;
}

// The shapes made on demand (lib/illustration-shapes.ts) live in the bucket, not in the index file: read
// with one listing, kept for half a minute (a shape just made is seen at once where it was made).
let made: { at: number; names: Promise<string[]> } | null = null;
export const forgetMadeShapes = () => { made = null; };
async function madeShapeNames(index: Index): Promise<string[]> {
  if (!index.bucket || !process.env.NEXT_PUBLIC_SUPABASE_URL || !process.env.SUPABASE_SECRET_KEY) return [];
  if (!made || Date.now() - made.at > 30_000) {
    const names = (async () => {
      const { supabaseAdmin } = await import('./supabase/admin');
      const { shapesDir } = await import('./illustration-shapes');
      const { data } = await supabaseAdmin().storage.from(index.bucket).list(shapesDir(index.version), { limit: 1000 });
      return (data ?? []).map((f) => f.name);
    })().catch(() => [] as string[]);
    made = { at: Date.now(), names };
  }
  return made.names;
}

/** The library, with the shapes made on demand where the index file has none. */
export async function illustrationIndex(root = process.cwd()): Promise<Index> {
  const index = await baseIndex(root);
  const names = await madeShapeNames(index);
  if (!names.length) return index;
  const { shapesFromNames } = await import('./illustration-shapes');
  const extra = shapesFromNames(index.version, names);
  return { ...index, illustrations: index.illustrations.map((i) => (extra[i.id] ? { ...i, shapes: { ...extra[i.id], ...i.shapes } } : i)) };
}

export const illustrationUrl = (index: Index, file: IllustrationFile) => publicFile(index.bucket, file.path);

const STOP = new Set(['a', 'an', 'the', 'of', 'and', 'or', 'with', 'for', 'to', 'in', 'on', 'at', 'by', 'from', 'is', 'are', 'some', 'small', 'big', 'one', 'two', 'three', 'four']);
const words = (s: string) => s.toLowerCase().split(/[^a-z0-9]+/).filter((w) => w.length > 1 && !STOP.has(w));
// Loose stems so "reminders" finds "reminder" and "booking" finds "book".
const stem = (w: string) => w.replace(/(ings|ing|ers|er|es|s|ed)$/, '') || w;

export type Find = { query?: string; register?: Register; people?: boolean; archy?: boolean; limit?: number };

/** Illustrations for a message, best first: words in the query against the id and what it shows. */
export function findIllustrations(list: Illustration[], ask: Find): Illustration[] {
  let pool = list.filter((i) => !i.retired);
  if (ask.register) pool = pool.filter((i) => i.register === ask.register);
  if (ask.people !== undefined) pool = pool.filter((i) => i.people === ask.people);
  if (ask.archy !== undefined) pool = pool.filter((i) => i.archy === ask.archy);
  const q = [...new Set(words(ask.query ?? '').map(stem))];
  if (!q.length) return pool.slice(0, ask.limit ?? 30);
  const scored = pool.map((i) => {
    const idw = words(i.id.replace(/-/g, ' ')).map(stem);
    const ab = words(i.about).map(stem);
    const score = q.reduce((s, w) => s + (idw.includes(w) ? 3 : 0) + (ab.includes(w) ? 1 : 0) + (ab.some((a) => a.length > 3 && w.length > 3 && (a.startsWith(w) || w.startsWith(a))) ? 0.5 : 0), 0);
    return { i, score };
  }).filter((x) => x.score > 0);
  scored.sort((a, b) => b.score - a.score);
  return scored.slice(0, ask.limit ?? 12).map((x) => x.i);
}
