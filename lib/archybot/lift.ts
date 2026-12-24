import 'server-only';
import { createAsset } from '@/lib/assets';
import { shortId } from '@/lib/asset-ids';
import { editCanvas } from '@/lib/canvas-claude';
import { modal, type ModalAnswer } from './modal';

// The person over the design's shade (archyphoto portraits and people photos). When a gradient or a
// translucent colour of the design crosses the head of the person the photo is about, the person is cut
// out of the photo (lift-web) and drawn again right over that shade, so the shade darkens the room and
// never the person; text, logo and pixel bands stay on top. Where no shade reaches the head nothing is
// done (and nothing is spent): the person already shows clean.

type Who = { id: string; is_admin: boolean; doc?: boolean };
export type Pt = [number, number];
/** One person: their face, then their chest, in shares of the image. */
export type Body = [Pt, Pt];

// The top of the highest head, as a share of the photo's height: a little above the highest face centre.
export const headOf = (people: Body[]) => Math.max(0, Math.min(...people.map(([face]) => face[1])) - 0.05);

// Points marked on the uncut photo, moved onto the crop fit-web cut from it (crop = [x, y, w, h] in shares
// of the photo). A point that falls outside the crop is left out, and a person without both points too.
export function onCrop(people: Body[], crop: [number, number, number, number]): Body[] {
  const [cx, cy, cw, ch] = crop;
  const move = ([x, y]: Pt): Pt | null => {
    const u = (x - cx) / cw, v = (y - cy) / ch;
    return u < 0 || u > 1 || v < 0 || v > 1 ? null : [+u.toFixed(4), +v.toFixed(4)];
  };
  return people.map(([f, c]) => [move(f), move(c)] as const).filter((b): b is [Pt, Pt] => !!b[0] && !!b[1]);
}

// People boxes and face points (Archy's reading of the crop) as face and chest points: the chest straight
// under the face, a third of the person's box lower (two close points only cut out the head).
export function bodiesFromVision(heads: Pt[], boxes: [number, number, number, number][]): Body[] {
  return heads.map(([x, y], i) => {
    const b = boxes[i];
    const down = b ? 0.35 * (b[3] - b[1]) : 0.2;
    return [[x, y], [x, Math.min(0.97, y + down)]] as Body;
  });
}

/**
 * The photo is already in the design (by the edit that returned `lifts`). If a shade crosses the head,
 * cut the people out of `crop` and put them over it. Returns what was done, and the design's new image
 * when it changed.
 */
export async function liftPeople(me: Who, input: { piece: string; photo: string; crop: Buffer; people: Body[]; parentAsset: string; name: string; lifts?: Record<string, string | null> }) {
  if (!input.people.length) return { lifted: false as const, why: 'no person marked inside the photo' };
  const head = headOf(input.people);
  const over = input.lifts?.[input.photo];
  if (!over) return { lifted: false as const, why: 'no shade of the design reaches their heads' };
  const out = await modal<ModalAnswer & { subject_png_b64?: string }>('lift-web', input.people.length === 1
    ? { crop_png_b64: input.crop.toString('base64'), points: input.people[0] }
    : { crop_png_b64: input.crop.toString('base64'), people: input.people });
  if (!out.subject_png_b64) return { lifted: false as const, why: 'the person could not be cut out' };
  const sharp = (await import('sharp')).default;
  let body = await sharp(Buffer.from(out.subject_png_b64, 'base64')).png({ compressionLevel: 9 }).toBuffer();
  let type = 'image/png';
  if (body.length > 7_500_000) { body = await sharp(body).webp({ quality: 92, alphaQuality: 100 }).toBuffer(); type = 'image/webp'; }
  const asset = await createAsset({ ownerId: me.id, body, type, name: `${input.name} (person lifted)`, kind: 'generated', parentId: input.parentAsset, brand: 'archy' });
  const edited = await editCanvas(me, { piece: input.piece, changes: [{ component: input.photo, lift: { image: `asset:${shortId(asset.id)}`, head } }] });
  return { lifted: true as const, over, png: edited.png, suggestions: edited.suggestions };
}
