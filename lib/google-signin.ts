import 'server-only';
import { supabaseAdmin } from './supabase/admin';
import { supabaseServer } from './supabase/server';
import type { GoogleIdentity } from './google/oauth';

// Signing in with Google (Studio 2.0): anyone with a verified @archy.com Google account joins by
// themselves; an existing account (made with a password before) is the same account, found by email.
// New people get Studio 2.0 and no DOC. A person an admin blocked (a Supabase ban) stays out.

export class BlockedError extends Error {}

export async function accountFor(identity: GoogleIdentity): Promise<{ id: string; created: boolean }> {
  const db = supabaseAdmin();
  const { email, name } = identity;
  const { data: profile } = await db.from('profiles').select('id').eq('email', email).maybeSingle();
  let id = profile?.id as string | undefined;
  let created = false;
  if (id) {
    const { data } = await db.auth.admin.getUserById(id);
    const until = data.user?.banned_until ? Date.parse(data.user.banned_until) : 0;
    if (until > Date.now()) throw new BlockedError('Your access to Archy Studio is paused. Ask an admin.');
  } else {
    const { data, error } = await db.auth.admin.createUser({ email, email_confirm: true, user_metadata: { full_name: name ?? email.split('@')[0] } });
    if (error || !data.user) throw new Error(`Could not create your account: ${error?.message ?? 'unknown error'}`);
    id = data.user.id;
    created = true;
  }
  // On the team list (the list Admin › Team shows): new people with Studio 2.0, everyone else as they were.
  const { data: listed } = await db.from('allowed_emails').select('email').eq('email', email).maybeSingle();
  if (!listed) {
    const { error } = await db.from('allowed_emails').insert({ email, is_admin: false, studio_v2: true });
    if (error) throw new Error(`Could not add you to the team: ${error.message}`);
  }
  const patch: Record<string, unknown> = { password_set: true };
  if (name) patch.full_name = name;
  await db.from('profiles').update(created ? patch : { password_set: true }).eq('id', id);
  return { id, created };
}

/** A Studio session for this account in this browser: a one-time sign-in link made and used on the
 *  server (nothing is emailed), which sets the session cookies. */
export async function startSession(email: string) {
  const { data, error } = await supabaseAdmin().auth.admin.generateLink({ type: 'magiclink', email });
  const token = data?.properties?.hashed_token;
  if (error || !token) throw new Error(`Could not sign you in: ${error?.message ?? 'no link'}`);
  const { error: e } = await (await supabaseServer()).auth.verifyOtp({ token_hash: token, type: 'email' });
  if (e) throw new Error(`Could not sign you in: ${e.message}`);
}
