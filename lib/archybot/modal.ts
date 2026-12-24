import 'server-only';

// The Archybot service on Modal: archyphoto photos (Qwen-Image + the archyphoto LoRA on Comfy Cloud),
// the photo map of a piece, the crop by faces, the person lifted out, and Archy placed in a photo.
// Auth is a Modal proxy token (MODAL_KEY / MODAL_SECRET, server only). Every answer is JSON with a
// status; a refused request still comes back as HTTP 200 with status "error" and its reason.

export type Endpoint = 'plate-web' | 'map-web' | 'fit-web' | 'lift-web' | 'place-web' | 'result-web' | 'warm-web';
const TIMEOUT: Record<Endpoint, number> = {
  'plate-web': 240_000, // about 40 s warm; a cold start or a busy Comfy queue takes longer
  'map-web': 60_000,
  'fit-web': 60_000,
  'lift-web': 150_000, // about 3 s warm; a cold GPU took 49 s and once more than 120 s
  'place-web': 60_000,
  'result-web': 30_000,
  'warm-web': 10_000,
};
export const modalUrl = (name: Endpoint) => `https://jrodriguez-archy--archybot-${name}.us-east.modal.run`;
export const modalConfigured = () => !!(process.env.MODAL_KEY && process.env.MODAL_SECRET);

export type ModalAnswer = { status: string; reason?: string; [k: string]: unknown };

export async function modal<T extends ModalAnswer = ModalAnswer>(name: Endpoint, body?: unknown, query = ''): Promise<T> {
  if (!modalConfigured()) throw new Error('archyphoto is not set up yet (MODAL_KEY, MODAL_SECRET).');
  let res: Response;
  try {
    res = await fetch(modalUrl(name) + query, {
      method: body === undefined ? 'GET' : 'POST',
      headers: { 'Content-Type': 'application/json', 'Modal-Key': process.env.MODAL_KEY!, 'Modal-Secret': process.env.MODAL_SECRET! },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(TIMEOUT[name]),
    });
  } catch (e) {
    throw new Error((e as Error).name === 'TimeoutError' ? `The photo service took too long (${name}). Try again.` : `The photo service could not be reached (${name}).`);
  }
  if (res.status === 401 || res.status === 403) throw new Error('The photo service refused Studio\'s key (MODAL_KEY, MODAL_SECRET).');
  const out = (await res.json().catch(() => null)) as T | null;
  if (!res.ok || !out) throw new Error(`The photo service failed (${name}: ${res.status}).`);
  if (out.status === 'error') throw new Error(`The photo service refused it: ${String(out.reason ?? 'no reason given').slice(0, 300)}`);
  return out;
}

// What the plate service takes for an archyphoto photo (paths B and C).
export type PhotoSpec = {
  scene: string;
  shot?: 'close' | 'medium' | 'wide';
  look?: 'everyday' | 'modern' | 'premium' | 'office';
  light?: 'window' | 'flash' | 'night';
  avoid?: string[];
  outside_dental?: boolean;
  no_people?: boolean;
  layout?: string;
  format?: '4:5' | '1:1' | '16:9' | '9:16';
  ratio?: string;
  width?: number;
  height?: number;
};
// What the plate service takes for a photo made for Archy (path A): people and a clear spot where he goes.
export type ArchySpec = {
  place: string;
  people: string;
  action: string;
  light: 'window' | 'flash' | 'night';
  mode: 'look' | 'busy';
  surface?: string;
  where?: string;
  look?: 'everyday' | 'modern' | 'premium' | 'office';
  style?: '3d' | '2d';
  /** Things kept out of the photo (the negative prompt); Studio adds its own room rules. */
  avoid?: string[];
  layout?: string;
  format?: '4:5' | '1:1' | '16:9' | '9:16';
  ratio?: string;
  width?: number;
  height?: number;
};
export type Plate = { status: 'ok' | 'regenerate'; run: string; seed: number; width: number; height: number; plate_png_b64?: string; reason?: string };

// The plate service sets every photo in "an ordinary neighbourhood dental practice", so the model puts a
// dental chair even in an office or at the front desk. A room without treatment gets the service's office
// look (the administrative side of a small practice) unless Claude asked for modern or premium, and the
// chair is kept out through the negative prompt (avoid) as well, never by naming it in the scene (that
// would add it).
const NO_TREATMENT = /\b(office|front desk|reception|waiting room|front counter|check-?in|desk|break ?room|storeroom|closet|hallway|parking)\b/i;
const TREATMENT = /dental chair|treatment|operatory|exam(ination)? room|cleaning|check-?up|x-?ray|in the chair/i;
// The service joins avoid (its first 3) into one negative phrase, so Studio's own words go into the last one
// and never take a place Claude used.
const EMPTY = /\b(empty|nobody|no one|no people|unoccupied|deserted)\b/i;
const ALONE = /\balone\b|by (her|him|them)self|nobody else|no one else|on (her|his|their) own|by themselves/i;
export function roomRules(spec: PhotoSpec): PhotoSpec;
export function roomRules(spec: PhotoSpec | ArchySpec): PhotoSpec | ArchySpec;
export function roomRules(spec: PhotoSpec | ArchySpec): PhotoSpec | ArchySpec {
  // A stock photo is read from its scene; a photo for Archy from where it is and who is in it.
  const text = 'scene' in spec ? spec.scene : `${spec.place} ${spec.people} ${spec.action}`;
  if ('scene' in spec && spec.outside_dental) return spec;
  const add: string[] = [];
  const office = NO_TREATMENT.test(text) && !TREATMENT.test(text) && (!spec.look || spec.look === 'everyday');
  // The office look alone still let a dental chair into a front desk (test of 2026-11-23), so the chair
  // stays in the negative prompt too.
  if (NO_TREATMENT.test(text) && !TREATMENT.test(text) && !(spec.avoid ?? []).some((a) => /dental chair/i.test(a))) add.push('dental chair, dental unit with hoses, dental light, dental instruments');
  if (ALONE.test(text)) add.push('other people, people in the background');
  // An empty place ("nobody in the room"): the service's own no-people switch, which keeps faces and hands out.
  const empty = 'scene' in spec && !spec.no_people && EMPTY.test(spec.scene) && !ALONE.test(spec.scene);
  if (!add.length && !empty && !office) return spec;
  const avoid = [...(spec.avoid ?? []), ...add];
  return { ...spec, ...(office ? { look: 'office' as const } : {}), ...(empty ? { no_people: true } : {}), ...(add.length ? { avoid: avoid.length <= 3 ? avoid : [...avoid.slice(0, 2), avoid.slice(2).join(', ')] } : {}) };
}

// One photo; a black or flat result ("regenerate") is tried once more by itself.
export async function makePlate(spec: PhotoSpec | ArchySpec, run?: string): Promise<Plate & { tries: number }> {
  spec = roomRules(spec);
  let tries = 0;
  for (;;) {
    tries++;
    const out = await modal<Plate & ModalAnswer>('plate-web', { run, spec });
    if (out.status === 'ok' && out.plate_png_b64) return { ...out, tries };
    if (tries >= 2) return { ...out, status: 'regenerate', tries };
  }
}

// Wakes the GPU machines that place Archy (depth, person masks, Blender) while the photo is being made,
// so placing does not wait for a cold start. Never waited on and never fails anything: before the
// service has warm-web, the call just comes back 404.
export function warmArchy(): void {
  if (!modalConfigured()) return;
  modal('warm-web', undefined).catch(() => {});
}
