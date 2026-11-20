import 'server-only';
import { createAsset, readAsset } from '@/lib/assets';
import { shortId } from '@/lib/asset-ids';
import { capturePhoto, editCanvas, saveCanvas } from '@/lib/canvas-claude';
import { makePlate, modal, warmArchy, type ModalAnswer, type PhotoSpec } from './modal';
import { readJob, saveJob } from './jobs';
import { headOf, liftPeople, onCrop, type Body } from './lift';

// An archyphoto photo made for one photo of a design (path C). The design is measured with its photo
// empty (where it shows clean, where text, the logo and shades sit: the photo map), the photo is made for
// that composition and size, Claude marks the faces on it, and the crop that keeps them where the photo
// shows clean goes into the design.

type Who = { id: string; is_admin: boolean; doc?: boolean };
type MapAnswer = ModalAnswer & { map: { layout: string; free_box?: number[]; shares?: Record<string, number> }; maps: Record<string, string>; piece_mask?: string };
type FitAnswer = ModalAnswer & { crop_png_b64?: string; info?: { cost?: number; faces?: unknown; crop?: [number, number, number, number]; scale?: number; regenerate?: boolean } };
export type Head = [number, number, number];

export async function mapOf(me: Who, piece?: string, photo?: string) {
  const cap = await capturePhoto(me, piece, photo);
  const { black, white, black_notext, frame } = cap.captures;
  const map = await modal<MapAnswer>('map-web', { renders: { black, white, black_notext }, frame });
  return { ...cap, map };
}

export const jpeg = async (png: Buffer, quality = 92) => (await import('sharp')).default(png).jpeg({ quality, mozjpeg: true }).toBuffer();

// The plate as Claude reads it to mark faces: a light grid of tenths, numbered on the edges.
export async function withGrid(img: Buffer, max = 1200): Promise<Buffer> {
  const sharp = (await import('sharp')).default;
  const meta = await sharp(img).metadata();
  const k = Math.min(1, max / Math.max(meta.width!, meta.height!));
  const w = Math.round(meta.width! * k), h = Math.round(meta.height! * k);
  const lines = Array.from({ length: 9 }, (_, i) => i + 1).map((i) => {
    const x = (w * i) / 10, y = (h * i) / 10;
    return `<line x1="${x}" y1="0" x2="${x}" y2="${h}"/><line x1="0" y1="${y}" x2="${w}" y2="${y}"/>`
      + `<text x="${x + 3}" y="14">${i / 10}</text><text x="3" y="${y - 3}">${i / 10}</text>`;
  }).join('');
  const svg = `<svg xmlns="http://www.w3.org/2000/svg" width="${w}" height="${h}"><g stroke="#ffffff" stroke-opacity="0.55" stroke-width="1">${lines.replace(/<text[^>]*>[^<]*<\/text>/g, '')}</g><g font-family="sans-serif" font-size="12" fill="#ffffff" stroke="#000000" stroke-width="0.4" paint-order="stroke">${(lines.match(/<text[^>]*>[^<]*<\/text>/g) ?? []).join('')}</g></svg>`;
  return sharp(img).resize(w, h).composite([{ input: Buffer.from(svg) }]).jpeg({ quality: 85 }).toBuffer();
}

// Step 1: map the design's photo, make the photo for it, keep the job; the plate goes back to Claude.
export async function startPiecePhoto(me: Who, input: { piece?: string; photo?: string; spec: Omit<PhotoSpec, 'layout' | 'width' | 'height' | 'format' | 'ratio'> }) {
  warmArchy(); // the person cut-out (lift) runs on the same GPU machines
  const m = await mapOf(me, input.piece, input.photo);
  const frame = m.captures.frame;
  const plate = await makePlate({ ...input.spec, layout: m.map.map.layout, width: Math.round(frame.width), height: Math.round(frame.height) });
  if (plate.status !== 'ok' || !plate.plate_png_b64) return { ok: false as const, reason: 'The photo came out unusable twice (black or flat). Write the scene another way and try again.' };
  const png = Buffer.from(plate.plate_png_b64, 'base64');
  const name = input.spec.scene.length > 40 ? `${input.spec.scene.slice(0, 39)}…` : input.spec.scene;
  const asset = await createAsset({ ownerId: me.id, body: await jpeg(png), type: 'image/jpeg', name: `archyphoto · ${name}`, kind: 'generated', prompt: input.spec.scene, brand: 'archy' });
  const job = await saveJob(me.id, 'photo', {
    piece: m.piece.id, format: m.piece.format, photo: m.photo, frame, layout: m.map.map.layout, maps: m.map.maps, pieceMask: m.map.piece_mask ?? null,
    spec: input.spec, plate: { asset: asset.id, path: asset.value.replace(/^upload:/, ''), width: plate.width, height: plate.height },
  });
  return { ok: true as const, job: job.id, piece: m.piece, photo: m.photo, frame, layout: m.map.map.layout, plate: { asset: asset.id, width: plate.width, height: plate.height }, preview: await withGrid(png) };
}

// Step 2: the faces Claude marked → the crop for the design's photo → into the design, saved. `also`:
// the same photo in other formats of the design (each its own canvas id), fitted from the same plate.
export async function finishPiecePhoto(me: Who, input: { job: string; heads: Head[]; also?: string[]; lift?: Body[] }) {
  const job = await readJob(me.id, input.job);
  if (!job || job.kind !== 'photo') throw new Error(`No photo job ${input.job} (it is only there for the person who started it).`);
  const plate = job.plate as { asset: string; path: string };
  const photo = job.photo as { id: string; name: string; slot: string | null };
  const platePng = await (await import('sharp')).default((await readAsset(plate.path)).body).png().toBuffer();
  const plateB64 = platePng.toString('base64');

  const place = async (pieceId: string, maps: unknown, photoRef: string) => {
    const fit = await modal<FitAnswer>('fit-web', { plate_png_b64: plateB64, maps, heads: input.heads });
    if (fit.status !== 'ok' || !fit.crop_png_b64) return { pieceId, ok: false as const, cost: fit.info?.cost };
    const cropPng = Buffer.from(fit.crop_png_b64, 'base64');
    const crop = await jpeg(cropPng);
    const asset = await createAsset({ ownerId: me.id, body: crop, type: 'image/jpeg', name: `archyphoto crop · ${photo.name}`, kind: 'generated', parentId: plate.asset, brand: 'archy' });
    // The people marked for the lift, moved onto this crop; the same render says whether a shade reaches them.
    const people = input.lift?.length && fit.info?.crop ? onCrop(input.lift, fit.info.crop) : [];
    const probe = people.length ? { lift: { image: null, head: headOf(people) } } : {};
    const edited = await editCanvas(me, { piece: pieceId, changes: [{ component: photoRef, image: `asset:${shortId(asset.id)}`, ...probe }] });
    let png = edited.png, suggestions = edited.suggestions, lift: Awaited<ReturnType<typeof liftPeople>> | null = null;
    if (people.length) {
      try {
        lift = await liftPeople(me, { piece: pieceId, photo: photoRef, crop: cropPng, people, parentAsset: asset.id, name: `archyphoto · ${photo.name}`, lifts: edited.lifts });
        if (lift.lifted) ({ png, suggestions } = lift);
      } catch (e) {
        lift = { lifted: false as const, why: (e as Error).message };
      }
    }
    const saved = await saveCanvas(me, pieceId);
    return { pieceId, ok: true as const, asset: asset.id, png, saved: saved.id, format: edited.piece.format, suggestions, lift };
  };

  const main = await place(job.piece as string, job.maps, photo.id);
  const others = [];
  if (main.ok) for (const id of input.also ?? []) {
    try {
      const m = await mapOf(me, id, photo.slot ?? photo.name);
      others.push(await place(m.piece.id, m.map.maps, m.photo.id));
    } catch (e) {
      others.push({ pieceId: id, ok: false as const, error: (e as Error).message });
    }
  }
  return { main, others };
}
