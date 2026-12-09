// Library scenes in the shapes a slot may ask for (lib/illustrations.ts › shapes): the same drawing recomposed
// as a wide panoramic band (21:9, Night Out Scene's Square) and a tall box (4:5, its OG), with the same people.
// The light version is recomposed from the library file on green; a scene with people gets its white-hair
// version from that same drawing, so both tones match. Each goes through the raster's smudge rule and the
// illustration check (one more try when it fails). Files go next to the library's; the index gets `shapes`.
//   set -a; source .env.local; set +a; npx tsx --conditions=react-server scripts/illustration-shapes.ts <id>... [--all-ink] [--only=wide|tall] [--force] [--dry]
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { generateText } from 'ai';
import { createClient } from '@supabase/supabase-js';
import { rasterizePng } from '../lib/illustration-raster';
import { checkIllustration } from '../lib/illustration-check';
import type { Illustration, Shape } from '../lib/illustrations';

const OUT = path.join(process.cwd(), 'brand-kit/archy/illustrations.json');
const DRY = process.argv.includes('--dry');
const index = JSON.parse(await fs.readFile(OUT, 'utf8')) as { version: string; bucket: string; illustrations: Illustration[] };
const ids = process.argv.includes('--all-ink') ? index.illustrations.filter((i) => i.register === 'ink').map((i) => i.id) : process.argv.slice(2).filter((a) => !a.startsWith('--'));
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const pub = (p: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${index.bucket}/${p}`;

const SHAPES: Record<Shape, { ratio: string; ask: string }> = {
  wide: { ratio: '21:9', ask: 'Recompose this same illustration for a very wide, low panoramic frame, filling the whole width with the people kept large (filling most of the height of the frame). Only spread and extend what is already in the scene: the same people side by side in one row, the same furniture or setting stretched longer (a longer table, a longer lane, more of the same room). Add no new objects, equipment or props that are not in the original. A small green margin around.' },
  tall: { ratio: '4:5', ask: 'Recompose this same illustration for a frame a bit taller than wide. Bring the people closer together, larger, and arrange the scene so it fills the portrait frame, with a generous green margin around. Every object already in the scene stays fully visible, never hidden behind a person. Add no new people, objects or props that are not in the original: one person stays one person.' },
};
const KEEP = 'No background panel or coloured block behind the drawing: the green shows all around it. Keep the same people (same faces, hair, clothes), the same poses and moment, the same objects, the same drawing style, black line, dot shading and royal blue, and the same flat pure green #00FF00 background. Everything whole from head to feet, nothing cut by the image edge. Clothes stay white paper with a black outline and dot shading, never filled solid black. No text. The green stays perfectly clean outside the drawing.';
const HAIR = "Exactly the same image as this one, same drawing, same people, same pose, same colours and same green background, with one change only: every person's hair is now white paper with a black outline and a few black strand lines inside, instead of solid black hair. Do not change anything else.";

async function draw(src: Buffer, text: string, ratio: string): Promise<Buffer> {
  const r = await generateText({ model: 'google/gemini-3.1-flash-image', messages: [{ role: 'user', content: [{ type: 'file', data: src, mediaType: 'image/png' }, { type: 'text', text }] }], providerOptions: { google: { imageConfig: { aspectRatio: ratio, imageSize: '2K' } } }, abortSignal: AbortSignal.timeout(150_000) });
  const f = r.files.find((x) => x.mediaType?.startsWith('image/'));
  if (!f) throw new Error(r.text?.slice(0, 200) || 'no image');
  return Buffer.from(f.uint8Array);
}
async function put(png: Buffer, base: string) {
  // A new name per version: the bucket's files are cached for a year, so a file is never overwritten in place.
  const { createHash } = await import('node:crypto');
  const name = base.replace(/\.webp$/, `-${createHash('sha1').update(png).digest('hex').slice(0, 8)}.webp`);
  const key = `kit/illustrations/${index.version}/${name}`;
  const buf = await sharp(png).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 92 }).toBuffer();
  const meta = await sharp(buf).metadata();
  { const { error } = await db.storage.from(index.bucket).upload(key, buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: false }); if (error && !/exists/i.test(error.message)) throw new Error(`${name}: ${error.message}`); }
  return { path: key, width: meta.width!, height: meta.height! };
}

async function one(ill: Illustration, shape: Shape) {
  const src = await sharp(Buffer.from(await (await fetch(pub(ill.files.light.path))).arrayBuffer())).flatten({ background: '#00FF00' }).resize(1800, 1800, { fit: 'inside' }).png().toBuffer();
  let green: Buffer | null = null, light: Awaited<ReturnType<typeof rasterizePng>> | null = null, why = '';
  for (let i = 0; i < 2 && !light; i++) {
    const b = await draw(src, `${SHAPES[shape].ask} ${KEEP}`, SHAPES[shape].ratio);
    const r = await rasterizePng(b, { smudge: 0.12 });
    // It must really have the shape: a scene that cannot spread (two people and nothing around) comes back
    // as narrow as it was once cropped to the drawing. Measured before the check, which is paid.
    const ratio = r.width / r.height;
    if (shape === 'wide' ? ratio < 1.9 : ratio > 1 || ratio < 0.7) { why = `came back ${ratio.toFixed(2)}:1, not ${shape}`; continue; }
    const c = await checkIllustration(r.png, { subject: ill.about, register: ill.register, archy: ill.archy });
    if (c.pass) { green = b; light = r; } else why = c.problems.join('; ');
  }
  if (!green || !light) throw new Error(`${ill.id} ${shape}: failed twice (${why})`);
  const files: { light: { path: string; width: number; height: number }; dark?: { path: string; width: number; height: number } } = { light: await put(light.png, `${ill.id}-${shape}.webp`) };
  if (ill.people) {
    const hair = await rasterizePng(await draw(green, HAIR, SHAPES[shape].ratio), { smudge: 0.12 });
    files.dark = await put(hair.png, `${ill.id}-${shape}-dark.webp`);
  }
  ill.shapes = { ...ill.shapes, [shape]: files };
  console.log(`ok ${ill.id} ${shape} ${(light.width / light.height).toFixed(2)}${files.dark ? ' +dark' : ''}`);
}

const jobs = ids.flatMap((id) => { const ill = index.illustrations.find((i) => i.id === id); if (!ill) throw new Error(`Unknown illustration ${id}`); const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) as Shape | undefined;
  // A scene drawn narrower than about square (one or two standing people) never spread into a wide band:
  // it came back cloned or as narrow as before, two paid drawings each time. --force tries it anyway.
  // A single standing figure (about 0.3 to 0.4:1) already sits right in a tall slot; widening it to 4:5 means
  // adding people or props, so it came back cloned or unchanged (dentist-portrait). Every good tall came from 0.84 up.
  const ratio = ill.files.light.width / ill.files.light.height, force = process.argv.includes('--force');
  return ((only ? [only] : ['wide', 'tall']) as Shape[]).filter((s) => {
    if (s === 'wide' && ratio < 1.05 && !force) { console.log(`skip ${id} wide: the scene is too narrow to spread`); return false; }
    if (s === 'tall' && ratio < 0.6 && !force) { console.log(`skip ${id} tall: a single figure already fits a tall slot`); return false; }
    return true; }).map((s) => () => one(ill, s)); });
// --dry spends nothing: it lists what would be drawn and stops before any paid call.
if (DRY) { console.log(`${jobs.length} shapes would be drawn: up to ${jobs.length * 2} drawings and ${jobs.length * 2} checks, plus one hair drawing each for scenes with people (dry run, nothing drawn)`); process.exit(0); }
const failed: string[] = [];
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const j = jobs[next++]; await j().catch((e) => { failed.push((e as Error).message); console.log('FAIL', (e as Error).message); }); } }));
await fs.writeFile(OUT, JSON.stringify(index, null, 1) + '\n');
console.log(`${jobs.length - failed.length}/${jobs.length} shapes made`);
