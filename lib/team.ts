import 'server-only';
import { randomBytes } from 'node:crypto';
import { cache } from 'react';
import { supabaseAdmin } from './supabase/admin';
import { supabaseServer } from './supabase/server';

// Team access without email: an allowlist of @archy.com addresses. Each person creates their own
// password the first time; an admin can add or remove people and reset a password.

export const MIN_PASSWORD = 10;
const norm = (email: string) => email.trim().toLowerCase();

export type AccessStatus = 'not-allowed' | 'create-password' | 'sign-in';

async function userByEmail(email: string) {
  const db = supabaseAdmin();
  const { data } = await db.from('profiles').select('id, password_set, is_admin').eq('email', email).maybeSingle();
  return data as { id: string; password_set: boolean; is_admin: boolean } | null;
}

export async function accessStatus(rawEmail: string): Promise<AccessStatus> {
  const email = norm(rawEmail);
  const db = supabaseAdmin();
  const { data: allowed } = await db.from('allowed_emails').select('email').eq('email', email).maybeSingle();
  if (!allowed) return 'not-allowed';
  const user = await userByEmail(email);
  return user?.password_set ? 'sign-in' : 'create-password';
}

// First sign-in (or after a reset): set the person's own password.
export async function createPassword(rawEmail: string, password: string) {
  const email = norm(rawEmail);
  if (password.length < MIN_PASSWORD) throw new Error(`Use at least ${MIN_PASSWORD} characters.`);
  if ((await accessStatus(email)) !== 'create-password') throw new Error('This account already has a password, or the email is not on the team list.');
  const db = supabaseAdmin();
  const existing = await userByEmail(email);
  if (existing) {
    const { error } = await db.auth.admin.updateUserById(existing.id, { password, email_confirm: true });
    if (error) throw new Error(error.message);
  } else {
    const { error } = await db.auth.admin.createUser({ email, password, email_confirm: true });
    if (error) throw new Error(error.message);
  }
  await db.from('profiles').update({ password_set: true }).eq('email', email);
}

// Once per request (layout and page both ask).
export const currentUser = cache(async () => {
  const supabase = await supabaseServer();
  const { data } = await supabase.auth.getClaims();
  const id = data?.claims?.sub;
  if (!id) return null;
  const { data: profile } = await supabaseAdmin().from('profiles').select('id, email, full_name, is_admin').eq('id', id).maybeSingle();
  if (!profile) return null;
  const access = await accessOf(profile.email);
  return { ...(profile as { id: string; email: string; full_name: string | null; is_admin: boolean }), ...access };
});

// What an admin turned on for this person: DOC, and Studio 2.0 (private by default, sharing, the new
// tools). Until the studio_v2 column exists, nobody has 2.0.
export async function accessOf(rawEmail: string): Promise<{ doc: boolean; v2: boolean }> {
  const email = norm(rawEmail);
  const { data, error } = await supabaseAdmin().from('allowed_emails').select('doc_access, studio_v2').eq('email', email).maybeSingle();
  if (error) return { doc: await hasDocAccess(email), v2: false };
  return { doc: !!data?.doc_access, v2: !!data?.studio_v2 };
}

// DOC is only for the people an admin turns it on for; the rest see Archy alone (no switcher, no DOC
// in the Docs, the MCP refuses it). Until the doc_access column exists, admins keep it.
export async function hasDocAccess(rawEmail: string): Promise<boolean> {
  const email = norm(rawEmail);
  const { data, error } = await supabaseAdmin().from('allowed_emails').select('is_admin, doc_access').eq('email', email).maybeSingle();
  if (error) {
    const { data: a } = await supabaseAdmin().from('allowed_emails').select('is_admin').eq('email', email).maybeSingle();
    return !!a?.is_admin;
  }
  return !!data?.doc_access;
}

async function requireAdmin() {
  const me = await currentUser();
  if (!me?.is_admin) throw new Error('Only admins can manage the team.');
  return me;
}

export type Member = { email: string; is_admin: boolean; doc_access?: boolean; studio_v2?: boolean; status: 'active' | 'pending'; full_name: string | null; last_sign_in: string | null };

export async function listTeam(): Promise<Member[]> {
  await requireAdmin();
  const db = supabaseAdmin();
  const [{ data: allowed }, { data: profiles }, { data: users }] = await Promise.all([
    db.from('allowed_emails').select('*').order('created_at'),
    db.from('profiles').select('email, full_name, password_set'),
    db.auth.admin.listUsers({ perPage: 1000 }),
  ]);
  const prof = new Map((profiles ?? []).map((p) => [p.email, p]));
  const last = new Map((users?.users ?? []).map((u) => [u.email?.toLowerCase(), u.last_sign_in_at ?? null]));
  return (allowed ?? []).map((a) => ({
    email: a.email, is_admin: a.is_admin, doc_access: !!a.doc_access, studio_v2: !!a.studio_v2, full_name: prof.get(a.email)?.full_name ?? null,
    status: prof.get(a.email)?.password_set ? 'active' : 'pending', last_sign_in: last.get(a.email) ?? null,
  }));
}

export async function addMember(rawEmail: string, isAdmin = false) {
  const me = await requireAdmin();
  const email = norm(rawEmail);
  if (!/^[^@\s]+@archy\.com$/.test(email)) throw new Error('Use an @archy.com address.');
  const { error } = await supabaseAdmin().from('allowed_emails').upsert({ email, is_admin: isAdmin, added_by: me.id });
  if (error) throw new Error(error.message);
}

export async function setDocAccess(rawEmail: string, on: boolean) {
  const me = await requireAdmin();
  if (!me.doc) throw new Error('Only admins can manage the team.');
  const { error } = await supabaseAdmin().from('allowed_emails').update({ doc_access: on }).eq('email', norm(rawEmail));
  if (error) throw new Error(error.message);
}

// Turning 2.0 on makes what the person already made private (they share what they choose); turning it
// off leaves it as it is.
export async function setV2Access(rawEmail: string, on: boolean) {
  const me = await requireAdmin();
  if (!me.v2) throw new Error('Only admins can manage the team.');
  const email = norm(rawEmail);
  const db = supabaseAdmin();
  const { error } = await db.from('allowed_emails').update({ studio_v2: on }).eq('email', email);
  if (error) throw new Error(error.message);
  if (!on) return;
  const user = await userByEmail(email);
  if (!user) return;
  for (const { error: e } of await Promise.all([
    db.from('renders').update({ shared: false }).eq('user_id', user.id),
    db.from('assets').update({ shared: false }).eq('owner_id', user.id),
  ])) if (e) throw new Error(e.message);
}

export async function removeMember(rawEmail: string) {
  const me = await requireAdmin();
  const email = norm(rawEmail);
  if (email === me.email) throw new Error('You cannot remove yourself.');
  const db = supabaseAdmin();
  const user = await userByEmail(email);
  if (user) {
    // Everything they made passes to the admin who removes them, before the account goes (its projects
    // would go with it, shared ones included). Personal projects stay personal, now the admin's.
    const moves = [
      db.from('renders').update({ user_id: me.id }).eq('user_id', user.id),
      db.from('projects').update({ owner_id: me.id }).eq('owner_id', user.id),
      db.from('assets').update({ owner_id: me.id }).eq('owner_id', user.id),
      db.from('asset_folders').update({ created_by: me.id }).eq('created_by', user.id),
      db.from('canvas_drafts').update({ user_id: me.id }).eq('user_id', user.id),
      db.from('library_links').update({ owner_id: me.id }).eq('owner_id', user.id),
      db.from('template_proposals').update({ proposed_by: me.id }).eq('proposed_by', user.id),
      // A review comment with no one behind it would read as Claude's suggestion.
      db.from('review_comments').update({ user_id: me.id }).eq('user_id', user.id),
    ];
    for (const { error } of await Promise.all(moves)) if (error) throw new Error(`Could not pass their work to you: ${error.message}`);
    const { error } = await db.auth.admin.deleteUser(user.id);
    if (error) throw new Error(`Could not remove the account: ${error.message}`);
  }
  const { error } = await db.from('allowed_emails').delete().eq('email', email);
  if (error) throw new Error(error.message);
}

// The person's next sign-in asks for a new password; the old one stops working right away
// (sessions already open expire with their token, within the hour).
export async function resetPassword(rawEmail: string) {
  await requireAdmin();
  const email = norm(rawEmail);
  const db = supabaseAdmin();
  const user = await userByEmail(email);
  if (!user) return;
  await db.auth.admin.updateUserById(user.id, { password: randomBytes(24).toString('base64url') });
  await db.from('profiles').update({ password_set: false }).eq('email', email);
}
