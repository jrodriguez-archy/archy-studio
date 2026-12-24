import 'server-only';
import { findAsset } from './asset-ids';
import type { IllustrationFile, Register, Shape } from './illustrations';
import { supabaseAdmin } from './supabase/admin';

// An illustration someone made with make_illustration lives in their Assets (lib/make-illustration.ts):
// `asset:<id>` of the light file, its dark-ground file (white hair) a child asset (prompt illustration-dark:),
// and the shapes made from it child assets too (prompt illustration-shape:<shape>:<light|dark>).
// Used wherever a library id goes (data-piece="illustration" data-id, an art slot's illustration:).

type Files = { light: IllustrationFile; dark?: IllustrationFile };
export type MadeIllustration = { id: string; owner: string; subject: string; register: Register | null; light: IllustrationFile; dark: IllustrationFile | null; shapes: Partial<Record<Shape, Files>> };

export async function findMadeIllustration(ref: string): Promise<MadeIllustration | null> {
  const found = await findAsset(ref.replace(/^asset:/, ''));
  if (!found) return null;
  const db = supabaseAdmin();
  const { data: row } = await db.from('assets').select('id, owner_id, path, width, height, prompt').eq('id', found.id).maybeSingle();
  if (!row) return null;
  const prompt = String(row.prompt ?? '');
  const register = (prompt.match(/^illustration(?:-dark)?:(ink|sticker|fine)\b/)?.[1] ?? null) as Register | null;
  const { data: kids } = await db.from('assets').select('path, width, height, prompt').eq('parent_id', row.id).is('deleted_at', null).like('prompt', 'illustration-%').limit(12);
  const file = (k: { path: string; width: number | null; height: number | null }) => ({ path: k.path, width: k.width ?? 1000, height: k.height ?? 1000 });
  const dark = kids?.find((k) => String(k.prompt).startsWith('illustration-dark:'));
  const shapes: MadeIllustration['shapes'] = {};
  const parts: Partial<Record<Shape, Partial<Files>>> = {};
  for (const k of kids ?? []) {
    const m = String(k.prompt).match(/^illustration-shape:(wide|tall):(light|dark)\b/);
    if (m) (parts[m[1] as Shape] ??= {})[m[2] as 'light' | 'dark'] = file(k);
  }
  for (const [s, f] of Object.entries(parts)) if (f?.light) shapes[s as Shape] = f as Files;
  return { id: row.id, owner: row.owner_id as string, subject: prompt.replace(/^illustration(?:-dark)?:[a-z]*\s*·\s*/, ''), register, light: file(row), dark: dark ? file(dark) : null, shapes };
}
