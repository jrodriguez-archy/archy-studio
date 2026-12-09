// Library scenes in the shapes a slot may ask for (lib/illustrations.ts › shapes): the same drawing recomposed
// as a wide panoramic band (21:9, Night Out Scene's Square) and a tall box (4:5, its OG), with the same people.
// The light version is recomposed from the library file on green; a scene with people gets its white-hair
// version from that same drawing, so both tones match. Each goes through the raster's smudge rule and the
// illustration check (one more try when it fails). Files go next to the library's; the index gets `shapes`.
//   set -a; source .env.local; set +a; npx tsx --conditions=react-server scripts/illustration-shapes.ts <id>... [--all-ink] [--only=wide|tall] [--force] [--dry]
import fs from 'node:fs/promises';
import path from 'node:path';
import { createClient } from '@supabase/supabase-js';
import { drawShape, libraryWebp, shapeRefusal } from '../lib/illustration-shapes';
import type { Illustration, Shape } from '../lib/illustrations';

const OUT = path.join(process.cwd(), 'brand-kit/archy/illustrations.json');
const DRY = process.argv.includes('--dry');
const index = JSON.parse(await fs.readFile(OUT, 'utf8')) as { version: string; bucket: string; illustrations: Illustration[] };
const ids = process.argv.includes('--all-ink') ? index.illustrations.filter((i) => i.register === 'ink').map((i) => i.id) : process.argv.slice(2).filter((a) => !a.startsWith('--'));
const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const pub = (p: string) => `${process.env.NEXT_PUBLIC_SUPABASE_URL}/storage/v1/object/public/${index.bucket}/${p}`;

async function put(png: Buffer, base: string) {
  // A new name per version: the bucket's files are cached for a year, so a file is never overwritten in place.
  const f = await libraryWebp(png, base.replace(/\.webp$/, ''));
  const key = `kit/illustrations/${index.version}/${f.name}`;
  { const { error } = await db.storage.from(index.bucket).upload(key, f.buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: false }); if (error && !/exists/i.test(error.message)) throw new Error(`${f.name}: ${error.message}`); }
  return { path: key, width: f.width, height: f.height };
}

async function one(ill: Illustration, shape: Shape) {
  const src = Buffer.from(await (await fetch(pub(ill.files.light.path))).arrayBuffer());
  const drawn = await drawShape(src, ill, shape);
  const files: { light: { path: string; width: number; height: number }; dark?: { path: string; width: number; height: number } } = { light: await put(drawn.light.png, `${ill.id}-${shape}.webp`) };
  if (drawn.dark) files.dark = await put(drawn.dark.png, `${ill.id}-${shape}-dark.webp`);
  ill.shapes = { ...ill.shapes, [shape]: files };
  console.log(`ok ${ill.id} ${shape} ${(drawn.light.width / drawn.light.height).toFixed(2)}${files.dark ? ' +dark' : ''}`);
}

const jobs = ids.flatMap((id) => { const ill = index.illustrations.find((i) => i.id === id); if (!ill) throw new Error(`Unknown illustration ${id}`); const only = process.argv.find((a) => a.startsWith('--only='))?.slice(7) as Shape | undefined;
  // The same refusals as on demand (lib/illustration-shapes.ts › shapeRefusal); --force tries it anyway.
  const ratio = ill.files.light.width / ill.files.light.height, force = process.argv.includes('--force');
  return ((only ? [only] : ['wide', 'tall']) as Shape[]).filter((s) => {
    const no = shapeRefusal(ill.register, ratio, s);
    if (no && !force) { console.log(`skip ${id} ${s}: ${no}`); return false; }
    return true; }).map((s) => () => one(ill, s)); });
// --dry spends nothing: it lists what would be drawn and stops before any paid call.
if (DRY) { console.log(`${jobs.length} shapes would be drawn: up to ${jobs.length * 2} drawings and ${jobs.length * 2} checks, plus one hair drawing each for scenes with people (dry run, nothing drawn)`); process.exit(0); }
const failed: string[] = [];
let next = 0;
await Promise.all(Array.from({ length: 4 }, async () => { while (next < jobs.length) { const j = jobs[next++]; await j().catch((e) => { failed.push((e as Error).message); console.log('FAIL', (e as Error).message); }); } }));
await fs.writeFile(OUT, JSON.stringify(index, null, 1) + '\n');
console.log(`${jobs.length - failed.length}/${jobs.length} shapes made`);
