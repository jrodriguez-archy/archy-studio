// Promote an illustration made with make_illustration (someone's Assets) to the library everyone finds
// with find_illustrations: its files (light, and the dark-ground one with white hair) go to the public
// bucket next to the library's, and an entry is added to brand-kit/archy/illustrations.json. Commit the
// index after; Studio serves it from the next deploy.
//   set -a; source .env.local; set +a; npx tsx scripts/promote-illustration.ts <asset id> <library id> ["what it shows"] [--dry]
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const args = process.argv.slice(2).filter((a) => !a.startsWith('--'));
const DRY = process.argv.includes('--dry');
const [ref, id, aboutArg] = args;
if (!ref || !id || !/^[a-z0-9-]+$/.test(id)) throw new Error('Usage: promote-illustration.ts <asset id> <library id, kebab-case> ["what it shows"] [--dry]');
const OUT = path.join(process.cwd(), 'brand-kit/archy/illustrations.json');
const index = JSON.parse(await fs.readFile(OUT, 'utf8')) as { version: string; bucket: string; illustrations: Record<string, unknown>[] };
if (index.illustrations.some((i) => i.id === id)) throw new Error(`The library already has "${id}".`);

const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
const hex = ref.replace(/^asset:/, '').toLowerCase();
const pad = (c: string) => (hex.replace(/-/g, '') + c.repeat(32)).slice(0, 32).replace(/^(.{8})(.{4})(.{4})(.{4})(.{12})$/, '$1-$2-$3-$4-$5');
const { data: rows } = await db.from('assets').select('id, path, prompt').is('deleted_at', null).gte('id', pad('0')).lte('id', pad('f')).limit(2);
if (rows?.length !== 1) throw new Error(`Asset "${ref}" not found (or not unique): give more of its id.`);
const asset = rows[0];
const m = String(asset.prompt ?? '').match(/^illustration:(ink|sticker|fine) · (.*)$/s);
if (!m) throw new Error('That asset was not made with make_illustration.');
const [, register, subject] = m;
const { data: kids } = await db.from('assets').select('path').eq('parent_id', asset.id).is('deleted_at', null).like('name', '% · dark ground').limit(1);

async function put(file: string, name: string) {
  const { data, error } = await db.storage.from('uploads').download(file);
  if (error || !data) throw new Error(`${file}: ${error?.message}`);
  const buf = await sharp(Buffer.from(await data.arrayBuffer())).resize(1600, 1600, { fit: 'inside', withoutEnlargement: true }).webp({ quality: 86, alphaQuality: 92 }).toBuffer();
  const meta = await sharp(buf).metadata();
  const key = `kit/illustrations/${index.version}/${name}`;
  if (!DRY) {
    const { error: up } = await db.storage.from(index.bucket).upload(key, buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
    if (up) throw new Error(`${name}: ${up.message}`);
  }
  return { path: key, width: meta.width!, height: meta.height! };
}
const light = await put(asset.path, `${id}.webp`);
const dark = kids?.[0] ? await put(kids[0].path, `${id}-dark.webp`) : undefined;
const entry = { id, register, about: aboutArg ?? subject, people: !!dark, archy: /\bArchy\b/.test(subject), files: dark ? { light, dark } : { light } };
index.illustrations.push(entry);
if (!DRY) await fs.writeFile(OUT, JSON.stringify(index, null, 1) + '\n');
console.log(`${DRY ? '(dry run) ' : ''}Added "${id}" (${register}${dark ? ', with its dark-ground file' : ''}): ${entry.about}`);
