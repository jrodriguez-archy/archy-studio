import { supabaseAdmin, supabaseConfigured } from './supabase/admin';

// Who sees a design or an image. Designs and images carry `shared`: shared ones are the team's, private
// ones are their owner's alone. People with Studio 2.0 (Admin › Team) make private things and share what
// they choose; everyone else's are shared, as before. An admin with 2.0 sees everything, private
// included. Designs filed in someone else's personal project stay hidden too, as before.

export type Viewer = { id: string; is_admin: boolean; v2?: boolean };

/** The admin with 2.0: every design and image, private ones included. */
export const seesAll = (v: Viewer) => !!(v.is_admin && v.v2);

/** An account as a viewer (by id; the MCP, saves and lists know the id). Kept for a minute per account. */
const known = new Map<string, { at: number; v: Viewer }>();
export async function viewerOf(userId: string): Promise<Viewer> {
  const hit = known.get(userId);
  if (hit && Date.now() - hit.at < 60_000) return hit.v;
  const db = supabaseAdmin();
  const { data: p } = await db.from('profiles').select('email, is_admin').eq('id', userId).maybeSingle();
  let v2 = false;
  if (p?.email) {
    const { data, error } = await db.from('allowed_emails').select('studio_v2').eq('email', p.email).maybeSingle();
    v2 = !error && !!data?.studio_v2;
  }
  const v = { id: userId, is_admin: !!p?.is_admin, v2 };
  known.set(userId, { at: Date.now(), v });
  return v;
}

/** Studio 2.0 for an account. */
export async function hasV2(userId: string | null | undefined): Promise<boolean> {
  if (!userId || !supabaseConfigured()) return false;
  return !!(await viewerOf(userId)).v2;
}

/** Whether something new by this person starts private: with 2.0 it does, unless it goes into a shared
 *  project (filing in a team project is sharing it). */
export async function startsShared(userId: string | null | undefined, projectId?: string | null): Promise<boolean> {
  if (!(await hasV2(userId))) return true;
  if (!projectId) return false;
  const { data } = await supabaseAdmin().from('projects').select('shared').eq('id', projectId).maybeSingle();
  return !!data?.shared;
}

/** One design or image, for someone opening it by its link. */
export async function canSee(v: Viewer, row: { owner: string | null; shared?: boolean | null; project_id?: string | null }): Promise<boolean> {
  if (row.owner === v.id || seesAll(v)) return true;
  if (row.shared === false) return false;
  if (!row.project_id) return true;
  const { data } = await supabaseAdmin().from('projects').select('shared, owner_id').eq('id', row.project_id).maybeSingle();
  return !data || data.shared || data.owner_id === v.id;
}
