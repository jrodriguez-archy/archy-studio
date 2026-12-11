import 'server-only';
import fs from 'node:fs/promises';
import path from 'node:path';
import { generateText } from 'ai';
import { LimitReached, createAsset, spendAi, type Asset } from './assets';
import { rasterizePng } from './illustration-raster';
import { checkIllustration, solidInk } from './illustration-check';
import type { Register } from './illustrations';

// A new illustration made the way the library was (Diseño › Paper › _scripts › illustration): Nano Banana 2
// draws it at 2K on flat green with the register's references, the raster keys it to transparent in the
// brand's colours (lib/illustration-raster.ts), and a drawing with people gets a second file for dark
// grounds where the hair is white, made from the first. Both are kept in the person's Assets.

const MODEL = 'google/gemini-3.1-flash-image';
const TIMEOUT = 150_000;
const REFS = path.join(process.cwd(), 'brand-kit/archy/illustration-refs');

const COMMON = 'Archy brand illustration. Pure black ink (#000000) line drawing over white paper fills, in the same hand as the style references: hand-drawn, confident, round line ends. Shading only as a small regular black dot screen inside the shapes. No grey, no gradients, no other line colours. Isolated subject centred with generous margin, on a perfectly flat pure green #00FF00 background: no floor, no texture, no vignette. The green stays perfectly clean outside the drawing: no shadows, smudges, drips, stray marks or loose fragments on it. Nothing touches or is cut by the image edge: every element, furniture and background objects included, is drawn whole with its own end, never cropped by a straight line; hands and arms are complete. No text, no letters, no numbers, no logos.';
// References: two finished pieces of the library per register (on green, as the model must draw), so the
// people are the library's cast inside a scene. The cast sheet itself is a lineup, and the model copies it.
const REGISTER: Record<Register, { style: string; refs: [string, string][] }> = {
  ink: {
    style: 'Register Ink: medium-bold line with a slight hand wobble, generous dot screen on the sides turned away from the light (light from the top left), one solid black shadow on the ground under the subject, lower right. Black and white; a nurse or hygienist may wear royal blue #013DF5 scrubs. Clothes are white paper with dot shading (or royal blue): solid black only for hair, shoes, small details and the ground shadow, never a whole garment; dark or navy uniforms are drawn royal blue. The people are shown large and whole, from head to feet (never cut at the waist): the group fills most of the picture height.',
    refs: [['ink-scene-1', 'Style reference: a finished piece of this series. Match its hand, people, line and dots; not its subject.'], ['ink-scene-2', 'Style reference: another finished piece of this series; not its subject.']],
  },
  sticker: {
    style: 'Register Sticker: chunky thick outline, fewer, bigger, simpler shapes, like a die-cut sticker object you could hold. Flat white fills; only the key part (the screen, label or button) is flat royal blue #013DF5, never the whole object. The object sits on its own solid black offset block shadow, lower right. Dot screen only on the side faces.',
    refs: [['sticker-1', 'Style reference: a finished sticker of this series; not its object.'], ['sticker-2', 'Style reference: another finished sticker of this series; not its object.']],
  },
  fine: {
    style: 'Register Fine: thin delicate line, lots of white air, strokes may stay open, very sparse small dot patches, no solid shadows (only a short thin ground line). Exactly one flat royal blue #013DF5 area on the main subject.',
    refs: [['fine-scene-1', 'Style reference: a finished wide piece of this series. Match its hand, people, line and dots; not its subject.'], ['fine-scene-2', 'Style reference: another finished wide piece of this series; not its subject.']],
  },
};
const PEOPLE = ' Only the people the subject names, drawn like the people in the style references: same faces, proportions and solid black hair.';
const ARCHY = ' Archy, the brand mascot, is drawn exactly like the mascot references: a round robot head with a solid black visor showing two happy curved white eyes, round ear discs and a short antenna, floating just above a separate rounded royal blue pill-shaped body with a clean white letter A like the logo; no arms, no legs, no neck.';
const HAIR = "Exactly the same image as this one, same drawing, same people, same pose, same colours and same green background, with one change only: every person's hair is now white paper with a black outline and a few black strand lines inside, instead of solid black hair, and every solid black garment, shoe or object on the people is now white paper with its black outline and dot shading. Royal blue areas stay exactly the same royal blue. Do not change anything else.";
// The most solid black a dark-ground file may keep (lib/illustration-check.ts solidInk).
const DARK_SOLID = 0.06;
// The most a light file may keep: the library's stay under 8%.
const LIGHT_SOLID = 0.15;
export const RATIOS = ['1:1', '4:3', '3:2', '16:9', '3:4'] as const;
export type Ratio = (typeof RATIOS)[number];

const ref = (name: string) => fs.readFile(path.join(REFS, `${name}.jpg`));
type Part = { type: 'text'; text: string } | { type: 'image'; image: Buffer; mediaType: string };

async function draw(content: Part[], ratio: Ratio): Promise<Buffer> {
  const result = await generateText({
    model: MODEL,
    messages: [{ role: 'user', content }],
    providerOptions: { google: { imageConfig: { aspectRatio: ratio, imageSize: '2K' } } },
    abortSignal: AbortSignal.timeout(TIMEOUT),
  });
  const file = result.files.find((f) => f.mediaType?.startsWith('image/'));
  if (!file) throw new Error(result.text?.trim() || 'No drawing came back. Try describing it differently.');
  return Buffer.from(file.uint8Array);
}

// The model sometimes paints a pale green that does not key: then the corners keep their colour.
async function keyedWell(body: Buffer): Promise<boolean> {
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(body).removeAlpha().resize(64, 64, { fit: 'fill' }).raw().toBuffer({ resolveWithObject: true });
  let green = 0, n = 0;
  for (const [x0, y0] of [[0, 0], [56, 0], [0, 56], [56, 56]]) for (let y = y0; y < y0 + 8; y++) for (let x = x0; x < x0 + 8; x++) {
    const p = (y * info.width + x) * 3; n++;
    if (data[p + 1] - Math.max(data[p], data[p + 2]) > 110) green++;
  }
  return green / n > 0.8;
}

export type Drawn = { light: { png: Buffer; width: number; height: number }; dark: { png: Buffer; width: number; height: number } | null; note?: string };
type Ask = { subject: string; register: Register; ratio?: Ratio; people?: boolean; archy?: boolean };

/** Draws a new illustration: the light file, and the dark-ground one when it has people. `spend` counts each paid call. */
export async function drawIllustration(input: Ask, spend: () => Promise<void> = async () => {}): Promise<Drawn> {
  const { subject, register } = input;
  const ratio = input.ratio ?? (register === 'fine' ? '16:9' : register === 'sticker' ? '4:3' : '3:2');
  const people = input.people ?? register !== 'sticker';
  // The mascot by any of his names: each drawing of him is checked against his shape.
  const archy = input.archy ?? /\b(Archy|mascot|robot)\b/i.test(subject);

  const content: Part[] = [];
  const reg = REGISTER[register];
  for (const [name, label] of [...reg.refs, ...(archy ? [['mascot-sheet', 'The mascot Archy: draw him exactly like this.'], ['mascot-happy', 'The mascot Archy, happy.']] as [string, string][] : [])]) {
    content.push({ type: 'text', text: label }, { type: 'image', image: await ref(name), mediaType: 'image/jpeg' });
  }
  const only = register === 'sticker' ? ' Object only: no people, no hands, no faces.' : people ? PEOPLE : ' No people.';
  content.push({ type: 'text', text: `Now draw a NEW illustration. Subject: ${subject}. ${COMMON} ${reg.style}${only}${archy ? ARCHY : ''}` });

  // At most two drawings: one more when the green came out pale (it would not key) or the check found a
  // fault (lib/illustration-check.ts). Failing twice is not kept: the person gets the reasons.
  const clean = { onePiece: register === 'sticker', smudge: register === 'ink' ? 0.12 : undefined };
  let green: Buffer | null = null;
  let light: { png: Buffer; width: number; height: number } | null = null;
  let problems: string[] = [];
  for (let i = 0; i < 2 && !light; i++) {
    await spend();
    const b = await draw(content, ratio);
    if (!(await keyedWell(b))) { problems = ['the background came out a pale green Studio cannot cut out']; continue; }
    const drawn = await rasterizePng(b, clean);
    // A whole garment in solid black reads as a hole on any ground but white: drawn again.
    if (register !== 'sticker' && (await solidInk(drawn.png)) > LIGHT_SOLID) { problems = ['large solid black areas (a black garment or object)']; continue; }
    const check = await checkIllustration(drawn.png, { subject, register, archy });
    if (check.pass) { green = b; light = drawn; } else problems = check.problems;
  }
  if (!green || !light) throw new Error(`The drawing came out wrong twice (${problems.join('; ') || 'no reason given'}). Try again, maybe with a simpler subject, or use one from the library (find_illustrations).`);
  let dark: Drawn['dark'] = null;
  let darkNote: string | null = null;
  if (people) {
    try {
      await spend();
      const hair = await draw([{ type: 'image', image: green, mediaType: 'image/png' }, { type: 'text', text: HAIR }], ratio);
      if (await keyedWell(hair)) {
        const drawn = await rasterizePng(hair, clean);
        // Redrawn for the hair, Archy can come back deformed: a dark file with a wrong Archy is not kept.
        // Solid black areas left (a black uniform) would sink into Navy: such a file is not kept.
        if ((await solidInk(drawn.png)) > DARK_SOLID) darkNote = 'No dark-ground file: the drawing keeps large solid black areas that would disappear on Navy. Use it on White or Ice.';
        else if (!archy || (await checkIllustration(drawn.png, { subject, register, archy })).pass) dark = drawn;
      }
    } catch (e) {
      // The light file stands on its own; on dark grounds it is drawn as it is. A limit reached is said.
      if (e instanceof LimitReached) darkNote = `No dark-ground file (white hair): ${e.detail}`;
    }
  }
  return { light, dark, ...(darkNote ? { note: darkNote } : {}) };
}

export type Made = { light: Asset; dark: Asset | null; width: number; height: number; note?: string };

/** Draws a new illustration and keeps it (and its dark-ground file) in the owner's Assets. */
export async function makeIllustration(input: Ask & { ownerId: string }): Promise<Made> {
  const { ownerId, subject, register } = input;
  const spend = () => spendAi(ownerId, 'explore');
  const drawn = await drawIllustration(input, spend);
  const name = `Illustration · ${subject.length > 60 ? `${subject.slice(0, 59)}…` : subject}`;
  const light = await createAsset({ ownerId, body: drawn.light.png, type: 'image/png', name, kind: 'generated', prompt: `illustration:${register} · ${subject}`, brand: 'archy' });
  const dark = drawn.dark ? await createAsset({ ownerId, body: drawn.dark.png, type: 'image/png', name: `${name} · dark ground`, kind: 'generated', parentId: light.id, prompt: `illustration-dark:${register} · ${subject}`, brand: 'archy' }) : null;
  return { light, dark, width: drawn.light.width, height: drawn.light.height, ...(drawn.note ? { note: drawn.note } : {}) };
}
