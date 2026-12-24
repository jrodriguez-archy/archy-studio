import 'server-only';
import crypto from 'node:crypto';
import { limitReached, useAi } from './assets';
import { RATIOS, generateImage } from './generate';
import type { PhotoSpace } from './renderer';
import { supabaseAdmin } from './supabase/admin';

// Placeholder photos: a design never waits for a photo. A missing city, venue or guest photo is filled
// with a photo close to the brief (Unsplash, else one made with AI, else a neutral image), and the answer
// says which ones are placeholders so the real ones can be sent, uploaded to Assets or swapped in Canvas.
// A photo of a specific person (an AE, a speaker) is never searched or made from the brief: a generic
// stand-in portrait holds its place, and the answer says it must be replaced.

// Neutral images in library/placeholders (the last resort, and every person's photo).
export const STATIC: Record<'scene' | 'person', string> = { scene: 'placeholder:scene', person: 'placeholder:person' };
const PERSON = new Set(['person-photo', 'speaker-photo']);
// A staged photo that is the idea of the piece (DOC's Object Photo) is never a stock stand-in: a neutral image.
const NEUTRAL = new Set(['object-photo']);
// Stored placeholders live apart from the team's images (never in Assets).
const DIR = 'placeholders';

/** The seed of a person's stand-in: the slot and the first name given in the piece. */
export const seedFor = (slot: string, slots: Record<string, string | null | undefined>) => `${slot}|${Object.entries(slots).find(([k, v]) => /name/.test(k) && v)?.[1] ?? ''}`;
export const isPhotoFact = (fact: string | null | undefined) => !!fact && /-photo$/.test(fact);
export const isPlaceholder = (v: string | null | undefined) => !!v && (v.startsWith('placeholder:') || v.startsWith(`upload:${DIR}/`));
// A person's stand-in is one of four generic portraits (library/placeholders/person-<n>.jpg; DOC keeps its
// grey silhouette), picked from the seed (the person's name) so the same name keeps the same face.
export const PORTRAITS = 4;
export const staticPlaceholder = (fact: string | null | undefined, seed = '') => {
  if (!(fact && PERSON.has(fact))) return STATIC.scene;
  const n = (parseInt(crypto.createHash('sha1').update(seed).digest('hex').slice(0, 8), 16) % PORTRAITS) + 1;
  return `${STATIC.person}-${n}`;
};
/** The file a placeholder value shows (`placeholder:person-2`, `placeholder:scene`), in the brand's look. */
export const placeholderFile = (v: string, doc = false) => {
  const name = v.slice('placeholder:'.length);
  if (name.startsWith('person')) return doc ? 'person-doc.png' : /^person-[1-9]$/.test(name) ? `${name}.jpg` : 'person-1.jpg';
  return doc ? 'scene-doc.png' : 'scene.png';
};

// What to look for: the place and the kind of moment, from the facts the brief brought.
function queryFor(fact: string, slots: Record<string, string | null>, purpose?: string, idea?: string) {
  // What the brief says the photo shows comes first (an ad's scene, a before and after).
  if (idea?.trim()) return idea.trim().slice(0, 400);
  const city = slots.city?.split(',')[0].trim();
  const evening = purpose === 'hosted-evening';
  if (fact === 'ad-photo') return 'modern dental office front desk';
  if (fact === 'guest-photo') return evening ? 'friends dinner toast restaurant' : 'people networking event';
  if (fact === 'venue-photo') return evening ? 'restaurant interior evening' : 'convention center hall';
  // A city or a cover's ground: the city when known.
  return city ? `${city} city skyline` : evening ? 'restaurant interior evening' : 'convention center hall';
}

/** `limit`: the AI photo was not made because the person's daily limit is reached (said to them). */
export type Placeholder = { slot: string; value: string; source: 'unsplash' | 'ai' | 'neutral'; credit?: string; query?: string; limit?: string };

export async function photoPlaceholder(input: { slot: string; fact: string | null; slots: Record<string, string | null>; purpose?: string; userId?: string | null; idea?: string; madeFrom?: Placeholder | null; spaces?: PhotoSpace[] }): Promise<Placeholder> {
  const { slot, fact } = input;
  if (!fact || PERSON.has(fact) || NEUTRAL.has(fact)) return { slot, value: staticPlaceholder(fact, seedFor(slot, input.slots)), source: 'neutral' };
  const query = queryFor(fact, input.slots, input.purpose, input.idea);
  // The second photo of a pair (Split's After) is made from the first: same place, people and camera.
  const pairedWith = input.madeFrom?.source === 'ai' && input.madeFrom.value.startsWith('upload:') ? input.madeFrom.value.slice(7) : null;
  const shape = composeFor(input.spaces);
  const key = crypto.createHash('sha1').update(`${pairedWith ?? ''}|${query}|${shape ? `${shape.ratio}|${shape.zone}` : ''}`).digest('hex').slice(0, 16);
  // The same search gives the same photo (stored once).
  const known = await stored(key);
  if (known) return { slot, value: `upload:${known.path}`, source: known.source, credit: known.credit, query };
  // A scene the brief describes is made with AI first, art-directed like an exploration image (a stock
  // search rarely finds a described moment); a short generic query tries Unsplash first.
  const described = !!input.idea && input.idea.trim().split(/\s+/).length >= 6;
  let limit: string | null = null;
  const ai = async () => {
    if (!input.userId) return null;
    if (!(await useAi(input.userId, 'generate'))) { limit = (await limitReached(input.userId, 'generate')).detail; return null; }
    const source = pairedWith ? await download(pairedWith) : null;
    const prompt = source
      ? `The same place, the same people and the same camera as this photo, the other side of the contrast: ${query}. The same person looks exactly the same: face, hairstyle, clothes and accessories unchanged. Keep the light and the lens; change only what the contrast changes.`
      : described ? `${query}${shape ? `\n${shape.note}` : ''}` : `A photo for a placeholder: ${query}.`;
    const png = await generateImage(prompt, shape?.ratio ?? '4:5', source, 'archy', 45_000, described || !!source); // the design waits for it: the neutral photo after 45 s
    const path = await store(key, 'ai', png);
    return { slot, value: `upload:${path}`, source: 'ai' as const, query };
  };
  const unsplash = async () => {
    const u = await fromUnsplash(query);
    if (!u) return null;
    const path = await store(key, 'unsplash', u.body);
    return { slot, value: `upload:${path}`, source: 'unsplash' as const, credit: u.credit, query };
  };
  for (const tryOne of described || pairedWith ? [ai, unsplash] : [unsplash, ai]) {
    try {
      const got = await tryOne();
      if (got) return limit ? { ...got, limit } : got;
    } catch { /* next source */ }
  }
  return { slot, value: STATIC.scene, source: 'neutral', query, ...(limit ? { limit } : {}) };
}

async function fromUnsplash(query: string): Promise<{ body: Buffer; credit: string } | null> {
  const key = process.env.UNSPLASH_ACCESS_KEY;
  if (!key) return null;
  const headers = { Authorization: `Client-ID ${key}`, 'Accept-Version': 'v1' };
  const res = await fetch(`https://api.unsplash.com/search/photos?${new URLSearchParams({ query, per_page: '5', content_filter: 'high' })}`, { headers, signal: AbortSignal.timeout(8_000) });
  if (!res.ok) return null;
  const hit = (await res.json()).results?.[0] as { urls: { raw: string }; links: { download_location: string }; user: { name: string } } | undefined;
  if (!hit) return null;
  const img = await fetch(`${hit.urls.raw}&w=2000&q=80&fm=jpg`, { signal: AbortSignal.timeout(15_000) });
  if (!img.ok) return null;
  // Unsplash asks for a download to be counted when a photo is used.
  fetch(hit.links.download_location, { headers }).catch(() => {});
  return { body: Buffer.from(await img.arrayBuffer()), credit: `Photo by ${hit.user.name} on Unsplash` };
}

async function download(path: string): Promise<{ body: Buffer; type: string } | null> {
  const { data } = await supabaseAdmin().storage.from('uploads').download(path);
  return data ? { body: Buffer.from(await data.arrayBuffer()), type: data.type || 'image/png' } : null;
}

async function stored(key: string): Promise<{ path: string; source: 'unsplash' | 'ai'; credit?: string } | null> {
  const { data } = await supabaseAdmin().storage.from('uploads').list(DIR, { search: key, limit: 1 });
  const f = data?.[0];
  if (!f) return null;
  const meta = (f.metadata ?? {}) as { source?: string };
  return { path: `${DIR}/${f.name}`, source: f.name.includes('-ai') || meta.source === 'ai' ? 'ai' : 'unsplash' };
}

async function store(key: string, source: 'unsplash' | 'ai', body: Buffer): Promise<string> {
  const path = `${DIR}/${key}-${source}.${source === 'ai' ? 'png' : 'jpg'}`;
  const { error } = await supabaseAdmin().storage.from('uploads').upload(path, body, { contentType: source === 'ai' ? 'image/png' : 'image/jpeg', upsert: true });
  if (error) throw new Error(error.message);
  return path;
}

// One line for the answer: which photos are placeholders and how to replace them.
export function placeholderNote(list: Placeholder[]) {
  if (!list.length) return '';
  const what = list.map((p) => `${p.slot} (${p.source === 'unsplash' ? `Unsplash, "${p.query}"` : p.source === 'ai' ? `made with AI, "${p.query}"` : p.value.startsWith('placeholder:person-') ? 'a stand-in portrait of a made-up person: it must be replaced before posting' : 'a neutral placeholder'})`).join(', ');
  const limited = list.find((p) => p.limit);
  const limitLine = limited ? ` The AI photo for ${list.filter((p) => p.limit).map((p) => p.slot).join(', ')} was not made: daily limit reached. ${limited.limit} Tell the requester plainly; it is not an error.` : '';
  return `Placeholder photos, not the real ones: ${what}.${limitLine} Tell the requester and ask for the real photos: an https link, an image uploaded in Studio → Assets (give its ID), or replaced by hand in Canvas. Photos attached in the chat (Studio cannot read them) or on their computer: give them one link to send them (request_photos), then get_photos. Render again with the same set when they arrive.`;
}

// The shape and composition of a photo made for its space in the design: one image serves every format, so
// it is drawn at a ratio between the frames' and the subject is kept inside the part every format shows
// clean (what no crop cuts and nothing covers: a pixel fade, a label, the logo, the CTA).
export function composeFor(spaces?: PhotoSpace[]): { ratio: string; zone: number[]; note: string } | null {
  if (!spaces?.length) return null;
  const rs = spaces.map((s) => s.w / s.h);
  const want = Math.sqrt(Math.min(...rs) * Math.max(...rs));
  const [ratio, [a, b]] = Object.entries(RATIOS).reduce((x, y) => (Math.abs(Math.log(y[1][0] / y[1][1] / want)) < Math.abs(Math.log(x[1][0] / x[1][1] / want)) ? y : x));
  const R = a / b;
  let zone = [0, 0, 1, 1];
  for (const s of spaces) {
    const r = s.w / s.h, fw = Math.min(1, r / R), fh = Math.min(1, R / r);
    const [l, t, rr, bb] = s.clean;
    const z = [0.5 - fw / 2 + l * fw, 0.5 - fh / 2 + t * fh, 0.5 - fw / 2 + rr * fw, 0.5 - fh / 2 + bb * fh];
    zone = [Math.max(zone[0], z[0]), Math.max(zone[1], z[1]), Math.min(zone[2], z[2]), Math.min(zone[3], z[3])];
  }
  // Never a zone too small to hold anyone: at least the middle half each way.
  if (zone[2] - zone[0] < 0.5) zone = [0.25, zone[1], 0.75, zone[3]];
  if (zone[3] - zone[1] < 0.35) { const m = (zone[1] + zone[3]) / 2; zone = [zone[0], Math.max(0.05, m - 0.2), zone[2], Math.min(0.95, m + 0.2)]; }
  const pct = (n: number) => `${Math.round(n * 100)}%`;
  const note = `Composition for the design it goes in (it is cropped to several formats and partly covered by the layout): a wider shot, camera pulled back, so the whole subject (the people with what they act on, heads and hands included) fits together inside the area from ${pct(zone[0])} to ${pct(zone[2])} across and ${pct(zone[1])} to ${pct(zone[3])} down, with breathing room around it. Outside that area only calm, continuous surroundings (walls, shelves, floor), nothing that matters near the edges.`;
  return { ratio, zone: zone.map((n) => +n.toFixed(2)), note };
}
