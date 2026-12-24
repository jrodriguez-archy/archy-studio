import 'server-only';
import { supabaseAdmin } from '@/lib/supabase/admin';

// A person's own designs found by what they say (find_designs in the MCP): the headline and copy, the set's
// title, the template, an exploration's text, and the words of the photos they use (an archyphoto's scene,
// an upload's name), so "the office manager one" finds a design whose headline never says it.

type Row = { id: string; set_id: string | null; set_title: string | null; template: string; format: string; design: string | null; theme: string | null; slots: Record<string, unknown> | null; html: string | null; brand: string | null; created_at: string };
export type FoundSet = { setId: string; score: number; rows: Row[]; photo?: string };

const MEDIA = /^(asset|upload|placeholder|https?):/;

export function rankSets(rows: Row[], photoWords: (v: string) => string, words?: string): FoundSet[] {
  const textOf = (r: Row) => {
    const slots = Object.values(r.slots ?? {}).filter((v): v is string => typeof v === 'string').map((v) => (MEDIA.test(v) ? photoWords(v) : v));
    const images = r.html ? [...r.html.matchAll(/data-image="([^"]+)"/g)].map((m) => photoWords(m[1])) : [];
    const html = r.html ? r.html.replace(/<[^>]+>/g, ' ') : '';
    return [r.set_title, r.template.replace(/-/g, ' '), r.design, ...slots, ...images, html].filter(Boolean).join(' ').toLowerCase();
  };
  const terms = (words ?? '').toLowerCase().split(/[^a-z0-9#]+/).filter((w) => w.length > 1);
  // One entry per set, with its newest version of each format (rows come newest first).
  const sets = new Map<string, FoundSet>();
  for (const r of rows) {
    const key = r.set_id ?? r.id;
    const s = sets.get(key) ?? { setId: key, score: 0, rows: [] };
    if (!s.rows.some((x) => x.format === r.format)) s.rows.push(r);
    sets.set(key, s);
  }
  for (const s of sets.values()) {
    // What its photo shows (the scene it was made from), so a person can tell two designs apart.
    const r0 = s.rows[0];
    const media = [...Object.values(r0.slots ?? {}).filter((v): v is string => typeof v === 'string' && MEDIA.test(v)), ...(r0.html ? [...r0.html.matchAll(/data-image="([^"]+)"/g)].map((m) => m[1]) : [])];
    const scene = media.map(photoWords).find((w) => w.trim());
    if (scene) s.photo = scene.replace(/archyphoto( crop)? · [^\n]*?(Photo|…)\s*/g, '').replace(/\s+/g, ' ').trim().slice(0, 140);
    const t = s.rows.map(textOf).join(' ');
    s.score = terms.length ? terms.filter((w) => t.includes(w)).length / terms.length : 1;
  }
  const need = terms.length > 2 ? 0.6 : 1;
  return [...sets.values()].filter((s) => s.score >= need).sort((a, b) => b.score - a.score || b.rows[0].created_at.localeCompare(a.rows[0].created_at));
}

export async function findDesigns(ownerId: string, opts: { words?: string; withDoc: boolean; limit: number }): Promise<FoundSet[]> {
  const db = supabaseAdmin();
  let q = db.from('renders').select('id, set_id, set_title, template, format, design, theme, slots, html, brand, created_at').eq('user_id', ownerId).is('archived_at', null).order('created_at', { ascending: false }).limit(400);
  if (!opts.withDoc) q = q.neq('brand', 'doc');
  const { data, error } = await q;
  if (error) throw new Error(error.message);
  const { data: own } = await db.from('assets').select('id, name, prompt, parent_id').eq('owner_id', ownerId).is('deleted_at', null).order('created_at', { ascending: false }).limit(800);
  const byId = new Map((own ?? []).map((a) => [a.id as string, a]));
  // A crop or an edit keeps no scene of its own: its parent's words (the photo it was cut from) count too.
  const photoWords = (v: string) => {
    const id = v.match(/^asset:([0-9a-f-]{6,})/i)?.[1]?.toLowerCase();
    let a = id ? (own ?? []).find((x) => (x.id as string).startsWith(id)) : null;
    const words: string[] = [];
    for (let hops = 0; a && hops < 3; hops++) { words.push(`${a.name ?? ''} ${a.prompt ?? ''}`); a = a.parent_id ? byId.get(a.parent_id as string) ?? null : null; }
    return words.join(' ');
  };
  return rankSets((data ?? []) as Row[], photoWords, opts.words).slice(0, opts.limit);
}
