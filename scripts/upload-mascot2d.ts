// The 2D mascot library (Blender renders, Diseño › ComfyUI › Mascota 3D › Ronda 23 - Libreria 2D) into
// Studio: each render trimmed to the figure, WebP at most 1000 px, uploaded to the public bucket under
// kit/mascot2d/<version>/, and an index written to brand-kit/archy/mascot2d.json (what each figure is and
// which file suits each ground). Files already uploaded are skipped; run it again after new renders.
//   set -a; source .env.local; set +a; npx tsx scripts/upload-mascot2d.ts [library dir] [--dry]
import fs from 'node:fs/promises';
import path from 'node:path';
import sharp from 'sharp';
import { createClient } from '@supabase/supabase-js';

const LIB = process.argv.find((a, i) => i > 1 && !a.startsWith('--')) ?? path.join(process.env.HOME!, 'Documents/Claude/Diseño/ComfyUI/Mascota 3D/Ronda 23 - Libreria 2D');
const DRY = process.argv.includes('--dry');
const VERSION = 'v3'; // v3 (2026-11-26): Royal renders with a thicker dark body edge (v2, a light edge, was rejected and is unused)
const BUCKET = 'thumbs';
const MAX = 1000;
const OUT = path.join(process.cwd(), 'brand-kit/archy/mascot2d.json');

// The face each body pose is drawn with (render_library.py / build_archy.py).
const POSE_FACE: Record<string, string> = {
  still: 'neutral', listen: 'neutral', look: 'neutral', lookr: 'neutral', tilt: 'happy', laugh: 'joyful', jump: 'joyful',
  crush: 'love', float: 'neutral', wink: 'wink', think: 'thinking', worry: 'worried', bounce: 'joyful', hop: 'happy',
  cheer: 'love', peek: 'neutral', nod: 'happy', lookup: 'happy', shrug: 'thinking',
};
// Where he faces on the page for each camera (q3l shows his right side: he looks to the right of the piece).
const FACING: Record<string, 'front' | 'left' | 'right'> = { front: 'front', high: 'front', q3l: 'right', low: 'right', q3r: 'left', dutch: 'left', side: 'left' };
const GROUNDS = ['plain', 'shell', 'navy', 'royal'] as const;

type Entry = { id: string; group: 'body' | 'expr' | 'head'; expression: string; pose?: string; move?: string; camera: string; facing: string; files: Record<string, { path: string; width: number; height: number }> };

const db = DRY ? null : createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });

async function existing(): Promise<Set<string>> {
  if (!db) return new Set();
  const seen = new Set<string>();
  for (let offset = 0; ; offset += 1000) {
    const { data, error } = await db.storage.from(BUCKET).list(`kit/mascot2d/${VERSION}`, { limit: 1000, offset });
    if (error) throw error;
    data.forEach((f) => seen.add(f.name));
    if (data.length < 1000) return seen;
  }
}

function describe(name: string): Omit<Entry, 'files'> | null {
  const [group, ...rest] = name.split('-');
  if (group === 'body') { const [pose, camera] = rest; return { id: name, group, pose, camera, expression: POSE_FACE[pose] ?? 'neutral', facing: FACING[camera] ?? 'front' }; }
  if (group === 'expr') { const [expression, camera] = rest; return { id: name, group, expression, camera, facing: FACING[camera] ?? 'front' }; }
  if (group === 'head') { const [expression, camera, move] = rest; return { id: name, group, expression, camera, move, facing: FACING[camera] ?? 'front' }; }
  return null;
}

const entries = new Map<string, Entry>();
const have = await existing();
let uploaded = 0;
for (const group of ['body', 'expr', 'head']) {
  const files = (await fs.readdir(path.join(LIB, 'renders', group))).filter((f) => f.endsWith('-alpha.png')).sort();
  for (const f of files) {
    const m = f.match(/^(.*)-(plain|shell|navy|royal)-alpha\.png$/);
    if (!m) continue;
    const [, id, ground] = m;
    const info = describe(id);
    if (!info) continue;
    const name = `${id}-${ground}.webp`;
    const key = `kit/mascot2d/${VERSION}/${name}`;
    const img = sharp(path.join(LIB, 'renders', group, f)).trim({ threshold: 1 }).resize(MAX, MAX, { fit: 'inside', withoutEnlargement: true });
    const buf = await img.webp({ quality: 82, alphaQuality: 90 }).toBuffer();
    const meta = await sharp(buf).metadata();
    if (db && !have.has(name)) {
      const { error } = await db.storage.from(BUCKET).upload(key, buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: true });
      if (error) throw new Error(`${name}: ${error.message}`);
      uploaded++;
      if (uploaded % 50 === 0) console.log(`${uploaded} uploaded…`);
    }
    const e = entries.get(id) ?? { ...info, files: {} };
    e.files[ground] = { path: key, width: meta.width!, height: meta.height! };
    entries.set(id, e);
  }
}
const list = [...entries.values()].filter((e) => GROUNDS.every((g) => e.files[g]));
await fs.writeFile(OUT, JSON.stringify({ version: VERSION, bucket: BUCKET, figures: list }, null, 1) + '\n');
console.log(`${list.length} figures (${entries.size - list.length} missing a ground), ${uploaded} files uploaded${DRY ? ' (dry run)' : ''}.`);
