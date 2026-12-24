import { createHash } from 'node:crypto';
import { generateText } from 'ai';
import sharp from 'sharp';
import { checkIllustration } from './illustration-check';
import { rasterizePng } from './illustration-raster';
import type { IllustrationFile, Register, Shape } from './illustrations';

// A scene in the shape a slot asks for (lib/illustrations.ts › shapes): the same drawing recomposed as a
// wide panoramic band (21:9) or a tall box (4:5), with the same people. The light version is recomposed
// from the scene on green; a scene with people gets its white-hair version from that same drawing, so both
// tones match. Used by scripts/illustration-shapes.ts (the library, in bulk) and on demand (the Canvas
// picker's button, make_illustration's `from`): each shape is drawn once and kept for everyone.

export const SHAPES: Record<Shape, { ratio: string; ask: string }> = {
  wide: { ratio: '21:9', ask: 'Recompose this same illustration for a very wide, low panoramic frame, filling the whole width with the people kept large (filling most of the height of the frame). Only spread and extend what is already in the scene: the same people side by side in one row, the same furniture or setting stretched longer (a longer table, a longer lane, more of the same room). Add no new objects, equipment or props that are not in the original. A small green margin around.' },
  tall: { ratio: '4:5', ask: 'Recompose this same illustration for a frame a bit taller than wide. Bring the people closer together, larger, and arrange the scene so it fills the portrait frame, with a generous green margin around. Every object already in the scene stays fully visible, never hidden behind a person. Add no new people, objects or props that are not in the original: one person stays one person.' },
};
const KEEP = 'No background panel or coloured block behind the drawing: the green shows all around it. Keep the same people (same faces, hair, clothes), the same poses and moment, the same objects, the same drawing style, black line, dot shading and royal blue, and the same flat pure green #00FF00 background. Everything whole from head to feet, nothing cut by the image edge. Clothes stay white paper with a black outline and dot shading, never filled solid black. No text. The green stays perfectly clean outside the drawing.';
const HAIR = "Exactly the same image as this one, same drawing, same people, same pose, same colours and same green background, with one change only: every person's hair is now white paper with a black outline and a few black strand lines inside, instead of solid black hair. Do not change anything else.";
const MODEL = 'google/gemini-3.1-flash-image';

/** Why a scene should not be drawn in a shape (null: it can be). Each refusal is a shape that came back
 *  wrong when tried, two paid drawings each time:
 *  - a sticker is one object: it sits in any box as drawn;
 *  - a scene narrower than about square (one or two standing people) never spread into a wide band: it came
 *    back cloned or as narrow as before;
 *  - a single standing figure (about 0.3 to 0.4:1) already sits right in a tall box; widening it to 4:5 means
 *    adding people or props (dentist-portrait). Every good tall came from 0.84 up. */
export function shapeRefusal(register: Register | null, ratio: number, shape: Shape): string | null {
  if (register === 'sticker') return 'A sticker is one object: it fits any box as drawn.';
  if (shape === 'wide' && ratio < 1.05) return 'This scene is too narrow to spread into a wide band: it is drawn whole in the box.';
  if (shape === 'tall' && ratio < 0.6) return 'A single standing figure already fits a tall box as drawn.';
  return null;
}

/** The most AI images one shape takes from the daily limit: the drawing and, when it fails a check, one
 *  more try; then the white-hair version when there are people. The checks are a small vision model, not
 *  images: they cost cents and are not counted. */
export const MOST_IMAGES = (people: boolean) => (people ? 3 : 2);

async function draw(src: Buffer, text: string, ratio: string): Promise<Buffer> {
  const r = await generateText({ model: MODEL, messages: [{ role: 'user', content: [{ type: 'file', data: src, mediaType: 'image/png' }, { type: 'text', text }] }], providerOptions: { google: { imageConfig: { aspectRatio: ratio, imageSize: '2K' } } }, abortSignal: AbortSignal.timeout(150_000) });
  const f = r.files.find((x) => x.mediaType?.startsWith('image/'));
  if (!f) throw new Error(r.text?.slice(0, 200) || 'No drawing came back.');
  return Buffer.from(f.uint8Array);
}

export type Drawn = { png: Buffer; width: number; height: number };

/** Draws one shape of a scene from its light file (any format sharp reads). `spend` is called before each
 *  paid drawing (it throws to stop: the daily limit). At most two tries; failing twice throws the reasons. */
export async function drawShape(source: Buffer, scene: { about: string; register: Register; archy?: boolean; people: boolean }, shape: Shape, spend: () => Promise<void> = async () => {}): Promise<{ light: Drawn; dark: Drawn | null; note?: string }> {
  const src = await sharp(source).flatten({ background: '#00FF00' }).resize(1800, 1800, { fit: 'inside' }).png().toBuffer();
  let green: Buffer | null = null, light: Drawn | null = null, why = '';
  for (let i = 0; i < 2 && !light; i++) {
    await spend();
    const b = await draw(src, `${SHAPES[shape].ask} ${KEEP}`, SHAPES[shape].ratio);
    const r = await rasterizePng(b, { smudge: 0.12 });
    // It must really have the shape: a scene that cannot spread comes back as narrow as it was once cropped
    // to the drawing. Measured before the check, which is paid.
    const ratio = r.width / r.height;
    if (shape === 'wide' ? ratio < 1.9 : ratio > 1 || ratio < 0.7) { why = `came back ${ratio.toFixed(2)}:1, not ${shape}`; continue; }
    const c = await checkIllustration(r.png, { subject: scene.about, register: scene.register, archy: scene.archy });
    if (c.pass) { green = b; light = r; } else why = c.problems.join('; ');
  }
  if (!green || !light) throw new Error(`The ${shape} version came out wrong twice (${why || 'no reason given'}). The scene stays drawn whole in the box.`);
  let dark: Drawn | null = null;
  let note: string | null = null;
  if (scene.people) {
    try {
      await spend();
      const drawn = await rasterizePng(await draw(green, HAIR, SHAPES[shape].ratio), { smudge: 0.12 });
      // Redrawn for the hair, Archy can come back deformed: a dark file with a wrong Archy is not kept.
      if (!scene.archy || (await checkIllustration(drawn.png, { subject: scene.about, register: scene.register, archy: true })).pass) dark = drawn;
    } catch (e) {
      // The light file stands on its own; on dark grounds it is drawn as it is. A limit reached is said.
      if ((e as Error).name === 'LimitReached') note = `No dark-ground file (white hair): ${(e as { detail?: string }).detail ?? (e as Error).message}`;
    }
  }
  return { light, dark, ...(note ? { note } : {}) };
}

/** The library's files: 1600 px webp, named by their content (the bucket caches each name for a year). */
export async function libraryWebp(png: Buffer, base: string) {
  const buf = await sharp(png).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 92 }).toBuffer();
  const meta = await sharp(buf).metadata();
  return { buf, name: `${base}-${createHash('sha1').update(buf).digest('hex').slice(0, 8)}.webp`, width: meta.width!, height: meta.height! };
}

// ---- Shapes made on demand for the library: kept next to its files, read back by name ----
// kit/illustrations/<version>/shapes/<id>--<shape>--<light|dark>--<w>x<h>--<hash>.webp. One listing gives
// every shape made (no manifest to keep in step); the dark file goes up first, so a light file means done.

export const shapesDir = (version: string) => `kit/illustrations/${version}/shapes`;
const NAME = /^([a-z0-9-]+)--(wide|tall)--(light|dark)--(\d+)x(\d+)--[0-9a-f]+\.webp$/;

export type ShapeFiles = { light: IllustrationFile; dark?: IllustrationFile };

/** The shapes made on demand, by library id, from the folder's listing. */
export function shapesFromNames(version: string, names: string[]): Record<string, Partial<Record<Shape, ShapeFiles>>> {
  const parts: Record<string, Partial<Record<Shape, Partial<ShapeFiles>>>> = {};
  for (const n of names) {
    const m = n.match(NAME);
    if (!m) continue;
    const [, id, shape, tone, w, h] = m;
    ((parts[id] ??= {})[shape as Shape] ??= {})[tone as 'light' | 'dark'] = { path: `${shapesDir(version)}/${n}`, width: +w, height: +h };
  }
  const out: Record<string, Partial<Record<Shape, ShapeFiles>>> = {};
  for (const [id, shapes] of Object.entries(parts)) for (const [s, f] of Object.entries(shapes)) if (f?.light) (out[id] ??= {})[s as Shape] = f as ShapeFiles;
  return out;
}

export const shapeFileName = (id: string, shape: Shape, tone: 'light' | 'dark', file: { name: string; width: number; height: number }) =>
  `${id}--${shape}--${tone}--${file.width}x${file.height}--${file.name.match(/-([0-9a-f]{8})\.webp$/)![1]}.webp`;
