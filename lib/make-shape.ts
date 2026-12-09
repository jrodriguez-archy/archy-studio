import 'server-only';
import { aiLeft, createAsset, limitReached, readAsset, spendAi } from './assets';
import { findMadeIllustration } from './illustration-assets';
import { drawShape, libraryWebp, MOST_CALLS, shapeFileName, shapeRefusal, shapesDir } from './illustration-shapes';
import { forgetMadeShapes, illustrationIndex, illustrationUrl, type Shape } from './illustrations';
import { supabaseAdmin } from './supabase/admin';

// A scene's wide or tall version made when someone asks for it (the Canvas picker's button, make_illustration
// with `from`): never on its own, since each one is paid. Made once and kept for everyone: a library scene's
// next to the library's files, a made illustration's as child assets of it. While one is being drawn,
// asking for it again waits for that one instead of paying twice.

export type ShapeAsk = { ref: string; shape: Shape; requester: string; dry?: boolean };
export type ShapeAnswer =
  | { status: 'exists' }
  | { status: 'refused'; reason: string }
  | { status: 'busy' }
  | { status: 'would-make'; calls: number; left: number }
  | { status: 'limit'; reason: string }
  | { status: 'made'; width: number; height: number; dark: boolean; note?: string };

const LOCK_MINUTES = 6;

// One drawing at a time per scene and shape, across servers: a small file in the bucket, taken with
// upsert off (a second taker gets "exists"). A lock older than a drawing can take is stale.
async function lock(bucket: string, key: string): Promise<boolean> {
  const db = supabaseAdmin().storage.from(bucket);
  const take = () => db.upload(key, Buffer.from(new Date().toISOString()), { contentType: 'text/plain', upsert: false });
  const { error } = await take();
  if (!error) return true;
  if (!/exist|duplicate/i.test(error.message)) throw new Error(error.message);
  const dir = key.slice(0, key.lastIndexOf('/')), name = key.slice(key.lastIndexOf('/') + 1);
  const { data } = await db.list(dir, { search: name });
  const at = data?.find((f) => f.name === name)?.created_at;
  if (at && Date.now() - new Date(at).getTime() < LOCK_MINUTES * 60_000) return false;
  await db.remove([key]);
  return !(await take()).error;
}

export async function makeShape({ ref, shape, requester, dry }: ShapeAsk): Promise<ShapeAnswer> {
  const index = await illustrationIndex();
  const spend = () => spendAi(requester, 'explore');
  // The free first step says it before anything is drawn: none left, or fewer than it may take.
  const ask = async (calls: number): Promise<ShapeAnswer> => {
    const left = await aiLeft(requester, 'explore');
    if (!left) return { status: 'limit', reason: (await limitReached(requester, 'explore')).detail };
    return { status: 'would-make', calls, left };
  };

  if (ref.startsWith('asset:')) {
    const made = await findMadeIllustration(ref);
    if (!made) throw new Error(`Unknown illustration "${ref}".`);
    if (made.shapes[shape]) return { status: 'exists' };
    const no = shapeRefusal(made.register, made.light.width / made.light.height, shape);
    if (no) return { status: 'refused', reason: no };
    const people = !!made.dark;
    const archy = /\b(Archy|mascot|robot)\b/i.test(made.subject);
    if (dry) return ask(MOST_CALLS(people, archy));
    const key = `${shapesDir(index.version)}/locks/asset-${made.id}--${shape}.lock`;
    if (!(await lock(index.bucket, key))) return { status: 'busy' };
    try {
      const source = (await readAsset(made.light.path)).body;
      const drawn = await drawShape(source, { about: made.subject, register: made.register ?? 'ink', people, archy }, shape, spend);
      const name = `Illustration · ${made.subject.slice(0, 50)} · ${shape}`;
      await createAsset({ ownerId: made.owner, body: drawn.light.png, type: 'image/png', name, kind: 'generated', parentId: made.id, prompt: `illustration-shape:${shape}:light · ${made.subject}`, brand: 'archy' });
      if (drawn.dark) await createAsset({ ownerId: made.owner, body: drawn.dark.png, type: 'image/png', name: `${name} · dark ground`, kind: 'generated', parentId: made.id, prompt: `illustration-shape:${shape}:dark · ${made.subject}`, brand: 'archy' });
      return { status: 'made', width: drawn.light.width, height: drawn.light.height, dark: !!drawn.dark, ...(drawn.note ? { note: drawn.note } : {}) };
    } finally {
      await supabaseAdmin().storage.from(index.bucket).remove([key]).catch(() => {});
    }
  }

  const ill = index.illustrations.find((i) => i.id === ref);
  if (!ill) throw new Error(`Unknown illustration "${ref}" (find_illustrations lists the library).`);
  if (ill.retired) return { status: 'refused', reason: `${ill.id} is no longer used: ${ill.retired}` };
  if (ill.shapes?.[shape]) return { status: 'exists' };
  const no = shapeRefusal(ill.register, ill.files.light.width / ill.files.light.height, shape);
  if (no) return { status: 'refused', reason: no };
  if (dry) return ask(MOST_CALLS(ill.people, ill.archy));
  const key = `${shapesDir(index.version)}/locks/${ill.id}--${shape}.lock`;
  if (!(await lock(index.bucket, key))) return { status: 'busy' };
  try {
    const source = Buffer.from(await (await fetch(illustrationUrl(index, ill.files.light))).arrayBuffer());
    const drawn = await drawShape(source, ill, shape, spend);
    const db = supabaseAdmin().storage.from(index.bucket);
    const put = async (png: Buffer, tone: 'light' | 'dark') => {
      const f = await libraryWebp(png, `${ill.id}-${shape}${tone === 'dark' ? '-dark' : ''}`);
      const { error } = await db.upload(`${shapesDir(index.version)}/${shapeFileName(ill.id, shape, tone, f)}`, f.buf, { contentType: 'image/webp', cacheControl: '31536000', upsert: false });
      if (error && !/exist/i.test(error.message)) throw new Error(error.message);
      return f;
    };
    // The dark file first: a light file in the folder means the shape is whole.
    if (drawn.dark) await put(drawn.dark.png, 'dark');
    const light = await put(drawn.light.png, 'light');
    forgetMadeShapes();
    return { status: 'made', width: light.width, height: light.height, dark: !!drawn.dark, ...(drawn.note ? { note: drawn.note } : {}) };
  } finally {
    await supabaseAdmin().storage.from(index.bucket).remove([key]).catch(() => {});
  }
}
