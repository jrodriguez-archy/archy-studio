// The illustration library (Diseño › Paper › _scripts › illustration › library) into Studio: each approved
// raster (generated on green, upscaled, keyed to transparent; lines over Royal white) as WebP at most
// 1600 px, uploaded to the public bucket under kit/illustrations/<version>/, and an index written to
// brand-kit/archy/illustrations.json (what each piece shows, its register, whether it has people or Archy,
// and the file for light and for dark grounds). People pieces have a dark-ground file with white hair
// (navy/ras); the rest use one file on every ground. Files already uploaded are skipped.
//   set -a; source .env.local; set +a; npx tsx scripts/upload-illustrations.ts [library dir] [--dry]
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const LIB = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) ?? path.join(process.env.HOME!, 'Documents/Claude/Diseño/Paper/_scripts/illustration/library');
const DRY = process.argv.includes('--dry');
const VERSION = 'v1'; // v1 (2026-12-04): batches 1 and 2, 120 pieces, 71 with a white-hair dark-ground file
const BUCKET = 'thumbs';
const MAX = 1600;
const OUT = path.join(process.cwd(), 'brand-kit/archy/illustrations.json');
const BATCHES = ['batch1', 'batch2'];
const REGISTER = { A: 'ink', B: 'sticker', C: 'fine' } as const;

type File = { path: string; width: number; height: number };
type Entry = { id: string; register: 'ink' | 'sticker' | 'fine'; about: string; people: boolean; archy: boolean; files: { light: File; dark?: File } };

const db = DRY ? null : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function existing(): Promise<Set<string>> {
  if (!db) return new Set();
  const seen = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(BUCKET).list(`kit/illustrations/${VERSION}`, { limit: 1000, offset });
    if (error) throw error;
    data.forEach((f) => seen.add(f.name));
    if (data.length < 1000) return seen;
  }
}

// The generation prompt's subject, as a line for Claude: no notes meant for the image model.
const about = (subject: string) => subject
  .replace(/\s*\((?:no text|no numbers)[^)]*\)/gi, '')
  .replace(/[,;:]\s*(?:the figure fills|shown large|whole hand|the background is|the guests wear|full body standing)[^]*$/i, '')
  .replace(/, shown large/i, '')
  .trim();

const have = await existing();
let uploaded = 0;
async function put(src: string, name: string): Promise<File> {
  const key = `kit/illustrations/${VERSION}/${name}`;
  const buf = await sharp(src).resize(MAX, MAX, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 92 }).toBuffer();
  const meta = await sharp(buf).metadata();
  if (db && !have.has(name)) {
    const { error } = await db.storage.from(BUCKET).upload(key, buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: true });
    if (error) throw new Error(`${name}: ${error.message}`);
    uploaded++;
    if (uploaded % 40 === 0) console.log(`${uploaded} uploaded…`);
  }
  return { path: key, width: meta.width!, height: meta.height! };
}

const list: Entry[] = [];
for (const batch of BATCHES) {
  const catalog = JSON.parse(await fs.readFile(path.join(LIB, batch, 'catalog.json'), 'utf8')) as Record<'A' | 'B' | 'C', [string, string][]>;
  for (const reg of ['B', 'A', 'C'] as const) {
    for (const [key, subject] of catalog[reg]) {
      const light = await put(path.join(LIB, batch, 'ras', `${reg}-${key}.png`), `${key}.webp`);
      const darkSrc = path.join(LIB, 'navy', 'ras', `${batch}-${reg}-${key}.png`);
      const dark = await fs.access(darkSrc).then(() => put(darkSrc, `${key}-dark.webp`), () => undefined);
      list.push({ id: key, register: REGISTER[reg], about: about(subject), people: !!dark, archy: /\bArchy\b/.test(subject), files: dark ? { light, dark } : { light } });
    }
  }
}
await fs.writeFile(OUT, JSON.stringify({ version: VERSION, bucket: BUCKET, illustrations: list }, null, 1) + '\n');
console.log(`${list.length} illustrations (${list.filter((e) => e.files.dark).length} with a dark-ground file), ${uploaded} files uploaded${DRY ? ' (dry run)' : ''}.`);
