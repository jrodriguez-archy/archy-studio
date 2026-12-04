import 'server-only';
import { findAsset } from './asset-ids';
import type { Register } from './illustrations';
import { supabaseAdmin } from './supabase/admin';

// An illustration someone made with make_illustration lives in their Assets (lib/make-illustration.ts):
// `asset:<id>` of the light file, its dark-ground file (white hair) a child asset named "… · dark ground".
// Used wherever a library id goes (data-piece="illustration" data-id, an art slot's illustration:).

export type MadeIllustration = { id: string; register: Register | null; light: { path: string; width: number; height: number }; dark: { path: string; width: number; height: number } | null };

export async function findMadeIllustration(ref: string): Promise<MadeIllustration | null> {
  const found = await findAsset(ref.replace(/^asset:/, ''));
  if (!found) return null;
  const db = supabaseAdmin();
  const { data: row } = await db.from('assets').select('id, path, width, height, prompt').eq('id', found.id).maybeSingle();
  if (!row) return null;
  const register = (String(row.prompt ?? '').match(/^illustration(?:-dark)?:(ink|sticker|fine)\b/)?.[1] ?? null) as Register | null;
  const { data: kids } = await db.from('assets').select('path, width, height, name').eq('parent_id', row.id).is('deleted_at', null).like('name', '% · dark ground').limit(1);
  const kid = kids?.[0];
  return { id: row.id, register, light: { path: row.path, width: row.width ?? 1000, height: row.height ?? 1000 }, dark: kid ? { path: kid.path, width: kid.width ?? 1000, height: kid.height ?? 1000 } : null };
}
