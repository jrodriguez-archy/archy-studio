import 'server-only';
import { createAsset, readAsset } from '@/lib/assets';
import { shortId } from '@/lib/asset-ids';
import { editCanvas, saveCanvas } from '@/lib/canvas-claude';
import { makePlate, modal, warmArchy, type ArchySpec, type ModalAnswer } from './modal';
import { readJob, saveJob, type Job } from './jobs';
import { jpeg, mapOf, withGrid, type Head } from './piece';
import { bodiesFromVision, headOf, liftPeople } from './lift';

// Archy in a photo (path A), and in a design's photo (path C + A). A photo is made with people and a
// clear spot for him (the plate); for a design it is made for the design's frame and cropped by the
// faces first (archy_photo_fit). Claude reads the photo (vision) and the service places Archy in 3D or
// 2D, at real scale, with the photo's light and shadow. Placing takes 1 to 4 minutes, so it is started
// and then asked about until it is done.

type Who = { id: string; is_admin: boolean; doc?: boolean };
type FitAnswer = ModalAnswer & { crop_png_b64?: string; info?: { cost?: number } };
type ResultAnswer = ModalAnswer & { final_png_b64?: string; final_3d_png_b64?: string; decision?: Decision };

// One finish per placement: a result asked for again while it is being saved waits for that save
// (each call used to save its own copy and its own version of the design).
const finishing = new Map<string, Promise<Done>>();
type Pt = [number, number];
type Box = [number, number, number, number];
export type Vision = {
  heads: Pt[];
  people: Box[];
  hands?: Box[];
  keepout?: Box[];
  target: Pt;
  light: 'window' | 'flash' | 'night';
  light_side: 'left' | 'right' | 'front';
  mode: 'look' | 'busy';
};
type Img = { asset: string; path: string; width?: number; height?: number };
import type { Decision } from './why';
export type { Decision };
export type Done = { decision?: Decision; lifted?: string; asset: string; asset3d?: string; png: Buffer; saved?: string; format?: string; suggestions?: string[]; pieceId?: string };

const pngB64Of = async (path: string) => (await (await import('sharp')).default((await readAsset(path)).body).png().toBuffer()).toString('base64');
const nameOf = (s: string, n = 40) => (s.length > n ? `${s.slice(0, n - 1)}…` : s);

async function loadJob(me: Who, id: string): Promise<Job> {
  const job = await readJob(me.id, id);
  if (!job || job.kind !== 'archybot') throw new Error(`No Archy job ${id} (it is only there for the person who started it).`);
  return job;
}

// Step 1: the photo for Archy, on its own or made for a design's photo.
export async function startArchy(me: Who, input: { spec: ArchySpec; request: string; piece?: string; photo?: string }) {
  warmArchy();
  const m = input.piece ? await mapOf(me, input.piece, input.photo) : null;
  // The placer needs the surface seen from above (about 8° or more); at the counter's own height it sees
  // only its edge and Archy floats. It also needs the free spot at least 1.1 m from the camera (he looks
  // big closer), so the camera stands a few steps back. The plate prompt reads "... on the <surface> in the <where>".
  const where = input.spec.surface
    ? `${input.spec.where ?? 'centre of the frame'}, the photo taken from a few steps back (about two metres) at standing eye height, looking down onto the ${input.spec.surface} so its top is clearly visible`
    : input.spec.where;
  const base: ArchySpec = { ...input.spec, where };
  const spec: ArchySpec = m
    ? { ...base, format: undefined, ratio: undefined, layout: m.map.map.layout, width: Math.round(m.captures.frame.width), height: Math.round(m.captures.frame.height) }
    : base;
  const plate = await makePlate(spec);
  if (plate.status !== 'ok' || !plate.plate_png_b64) return { ok: false as const, reason: 'The photo came out unusable twice (black or flat). Write the scene another way and try again.' };
  const png = Buffer.from(plate.plate_png_b64, 'base64');
  const asset = await createAsset({ ownerId: me.id, body: await jpeg(png), type: 'image/jpeg', name: `archyphoto for Archy · ${nameOf(input.request)}`, kind: 'generated', prompt: input.request, brand: 'archy' });
  const job = await saveJob(me.id, 'archybot', {
    request: input.request, style: input.spec.style ?? '3d', spec,
    plate: { asset: asset.id, path: asset.value.replace(/^upload:/, ''), width: plate.width, height: plate.height },
    ...(m ? { piece: m.piece.id, format: m.piece.format, photo: m.photo, frame: m.captures.frame, layout: m.map.map.layout, maps: m.map.maps, pieceMask: m.map.piece_mask ?? null } : {}),
  });
  return { ok: true as const, job: job.id, piece: m?.piece ?? null, photo: m?.photo ?? null, frame: m?.captures.frame ?? null, layout: m?.map.map.layout ?? null, plate: { asset: asset.id, width: plate.width, height: plate.height }, preview: await withGrid(png) };
}

// Path C + A, step 2: the faces Claude marked → the crop for the design's frame. Archy is read and
// placed on the crop, so the design's text, logo and shades stay clear of him.
export async function cropArchy(me: Who, input: { job: string; heads: Head[] }) {
  warmArchy();
  const job = await loadJob(me, input.job);
  if (!job.piece) throw new Error('This Archy photo is not for a design: read it and call archybot_place.');
  const plate = job.plate as Img;
  const fit = await modal<FitAnswer>('fit-web', { plate_png_b64: await pngB64Of(plate.path), maps: job.maps, heads: input.heads });
  if (fit.status !== 'ok' || !fit.crop_png_b64) return { ok: false as const };
  const png = Buffer.from(fit.crop_png_b64, 'base64');
  const asset = await createAsset({ ownerId: me.id, body: await jpeg(png), type: 'image/jpeg', name: `archyphoto crop for Archy · ${nameOf(job.request as string)}`, kind: 'generated', parentId: plate.asset, brand: 'archy' });
  const frame = job.frame as { width: number; height: number };
  await saveJob(me.id, 'archybot', { ...job, crop: { asset: asset.id, path: asset.value.replace(/^upload:/, ''), width: Math.round(frame.width), height: Math.round(frame.height) }, call: null, done: null }, job.id);
  return { ok: true as const, job: job.id, preview: await withGrid(png) };
}

// Step 3: Claude's reading → Archy placed. Starts the work and waits for it up to `waitMs`.
export async function placeArchy(me: Who, input: { job: string; vision: Vision; waitMs: number }) {
  const job = await loadJob(me, input.job);
  if (job.piece && !job.crop) throw new Error('First crop the photo to the design: call archy_photo_fit with this job and the faces.');
  const img = (job.crop ?? job.plate) as Img;
  const vision = { hands: [], keepout: [], ...input.vision, ...(job.piece && job.pieceMask ? { piece_mask: job.pieceMask } : {}) };
  const spec = { style: job.style, request: job.request, ...(job.crop ? { cropped: true, width: img.width, height: img.height } : {}) };
  const started = await modal<ModalAnswer & { call_id?: string }>('place-web', { plate_png_b64: await pngB64Of(img.path), vision, spec });
  if (!started.call_id) throw new Error('The photo service did not start placing Archy. Try again.');
  await saveJob(me.id, 'archybot', { ...job, call: started.call_id, vision: input.vision, done: null }, job.id);
  return waitArchy(me, job.id, input.waitMs);
}

// Asks about a started placement every 10 s until it is done or `waitMs` runs out.
export async function waitArchy(me: Who, id: string, waitMs: number): Promise<
  | { state: 'running'; job: string }
  | { state: 'regenerate'; job: string; reason?: string; decision?: Decision }
  | { state: 'done'; job: string; done: Done; again: boolean }
> {
  const job = await loadJob(me, id);
  const done = job.done as (Omit<Done, 'png'> & { path: string }) | null | undefined;
  if (done) return { state: 'done', job: id, again: true, done: { ...done, png: (await readAsset(done.path)).body } };
  if (!job.call) throw new Error('Archy has not been placed on this photo yet: call archybot_place with the reading.');
  const end = Date.now() + waitMs;
  for (;;) {
    const r = await modal<ResultAnswer>('result-web', undefined, `?call_id=${encodeURIComponent(job.call as string)}`);
    if (r.status === 'ok' && r.final_png_b64) {
      const call = job.call as string;
      const busy = finishing.get(call);
      if (busy) return { state: 'done', job: id, again: true, done: await busy };
      // Claimed before anything is awaited, so a second ask at the same moment waits for this one.
      let fromHere = true;
      const p = (async () => {
        const fresh = await loadJob(me, id); // another server may have saved it meanwhile
        const kept = fresh.done as (Omit<Done, 'png'> & { path: string }) | null | undefined;
        if (kept && fresh.call === call) { fromHere = false; return { ...kept, png: (await readAsset(kept.path)).body }; }
        return finish(me, fresh, r);
      })();
      finishing.set(call, p);
      p.catch(() => {}).finally(() => setTimeout(() => finishing.delete(call), 600_000));
      const done = await p;
      return { state: 'done', job: id, again: !fromHere, done };
    }
    if (r.status === 'regenerate') return { state: 'regenerate', job: id, reason: r.reason, decision: r.decision };
    if (r.status !== 'running') throw new Error(`Placing Archy failed: ${String(r.reason ?? r.status).slice(0, 300)}`);
    if (Date.now() + 10_000 > end) return { state: 'running', job: id };
    await new Promise((ok) => setTimeout(ok, 10_000));
  }
}

async function finish(me: Who, job: Job, r: ResultAnswer): Promise<Done> {
  const base = (job.crop ?? job.plate) as Img;
  const png = Buffer.from(r.final_png_b64!, 'base64');
  const body = await jpeg(png);
  const asset = await createAsset({ ownerId: me.id, body, type: 'image/jpeg', name: `Archy · ${nameOf(job.request as string)}`, kind: 'generated', parentId: base.asset, prompt: job.request as string, brand: 'archy' });
  let asset3d: string | undefined;
  if (r.final_3d_png_b64) {
    const a3 = await createAsset({ ownerId: me.id, body: await jpeg(Buffer.from(r.final_3d_png_b64, 'base64')), type: 'image/jpeg', name: `Archy 3D · ${nameOf(job.request as string)}`, kind: 'generated', parentId: base.asset, prompt: job.request as string, brand: 'archy' });
    asset3d = a3.id;
  }
  const out: Done = { asset: asset.id, asset3d, png: body, decision: r.decision };
  if (job.piece) {
    const photo = job.photo as { id: string };
    // The people (not Archy) over the design's shade when it reaches their heads, read from the same crop.
    const v = job.vision as Vision | undefined;
    const people = v ? bodiesFromVision(v.heads, v.people) : [];
    const probe = people.length ? { lift: { image: null, head: headOf(people) } } : {};
    const edited = await editCanvas(me, { piece: job.piece as string, changes: [{ component: photo.id, image: `asset:${shortId(asset.id)}`, ...probe }] });
    let shown = edited.png, suggestions = edited.suggestions;
    if (people.length) {
      try {
        const l = await liftPeople(me, { piece: job.piece as string, photo: photo.id, crop: png, people, parentAsset: asset.id, name: `Archy · ${nameOf(job.request as string)}`, lifts: edited.lifts });
        if (l.lifted) { shown = l.png; suggestions = l.suggestions; out.lifted = l.over; }
      } catch { /* the design stays as placed, without the lift */ }
    }
    const saved = await saveCanvas(me, job.piece as string);
    Object.assign(out, { png: shown, saved: saved.id, format: edited.piece.format, suggestions, pieceId: job.piece as string });
  }
  const { png: _png, ...keep } = out;
  await saveJob(me.id, 'archybot', { ...job, done: { ...keep, path: asset.value.replace(/^upload:/, '') } }, job.id);
  return out;
}
