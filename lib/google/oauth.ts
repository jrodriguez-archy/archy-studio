import 'server-only';
import { createCipheriv, createDecipheriv, createHmac, randomBytes, timingSafeEqual } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

// A person's Google connection (OAuth, scope drive.file): Studio creates Docs in their own Drive and
// sees only the files it created. The refresh token is kept encrypted (AES-256-GCM, GOOGLE_TOKEN_KEY).

export const GOOGLE_SCOPE = 'https://www.googleapis.com/auth/drive.file';
const AUTH = 'https://accounts.google.com/o/oauth2/v2/auth';
const TOKEN = 'https://oauth2.googleapis.com/token';

export const googleConfigured = () => !!(process.env.GOOGLE_CLIENT_ID && process.env.GOOGLE_CLIENT_SECRET && process.env.GOOGLE_TOKEN_KEY);
const key = () => {
  const k = Buffer.from(process.env.GOOGLE_TOKEN_KEY ?? '', 'base64');
  if (k.length !== 32) throw new Error('GOOGLE_TOKEN_KEY must be 32 bytes in base64.');
  return k;
};

export function seal(plain: string): string {
  const iv = randomBytes(12);
  const c = createCipheriv('aes-256-gcm', key(), iv);
  const body = Buffer.concat([c.update(plain, 'utf8'), c.final()]);
  return [iv, c.getAuthTag(), body].map((b) => b.toString('base64url')).join('.');
}
export function open(sealed: string): string {
  const [iv, tag, body] = sealed.split('.').map((s) => Buffer.from(s, 'base64url'));
  const d = createDecipheriv('aes-256-gcm', key(), iv);
  d.setAuthTag(tag);
  return Buffer.concat([d.update(body), d.final()]).toString('utf8');
}

// The state carries who started the connection, for 15 minutes, signed.
export function stateFor(userId: string, now = Date.now()): string {
  const body = `${userId}.${now + 15 * 60_000}`;
  return `${body}.${createHmac('sha256', key()).update(body).digest('base64url')}`;
}
export function userOfState(state: string | null, now = Date.now()): string | null {
  const [id, exp, sig] = (state ?? '').split('.');
  if (!id || !exp || !sig || +exp < now) return null;
  const want = createHmac('sha256', key()).update(`${id}.${exp}`).digest();
  const got = Buffer.from(sig, 'base64url');
  return got.length === want.length && timingSafeEqual(got, want) ? id : null;
}

export const redirectUri = (origin: string) => `${origin}/api/google/callback`;
export function authUrl(origin: string, userId: string, email?: string) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(origin), response_type: 'code',
    scope: GOOGLE_SCOPE, access_type: 'offline', prompt: 'consent', include_granted_scopes: 'true',
    state: stateFor(userId), hd: 'archy.com', ...(email ? { login_hint: email } : {}),
  });
  return `${AUTH}?${q}`;
}

type Tokens = { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; id_token?: string; error_description?: string };
async function exchange(origin: string, code: string): Promise<Tokens & { ok: boolean }> {
  const r = await fetch(TOKEN, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(origin), grant_type: 'authorization_code' }),
  });
  return { ...((await r.json()) as Tokens), ok: r.ok };
}

// The Drive connection kept for this person (the refresh token, encrypted).
async function keep(userId: string, t: Tokens) {
  if (t.refresh_token) {
    const { error } = await supabaseAdmin().from('google_tokens').upsert({ user_id: userId, refresh_token: seal(t.refresh_token), scope: t.scope ?? '', updated_at: new Date().toISOString() });
    if (error) throw new Error(`Could not keep the Google connection: ${error.message}`);
  }
  if (t.access_token) cache.set(userId, { token: t.access_token, until: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000 });
}

export async function connect(origin: string, userId: string, code: string) {
  const t = await exchange(origin, code);
  if (!t.ok || !t.refresh_token) throw new Error(t.error_description ?? 'Google did not give access.');
  if (!(t.scope ?? '').includes(GOOGLE_SCOPE)) throw new Error('Google access was given without Drive files.');
  await keep(userId, t);
}

// Signing in with Google (Studio 2.0): who the person is (openid email profile) and the Drive files
// Studio creates, in one consent. The state carries where to go after, signed, for 15 minutes.
export const LOGIN_SCOPE = `openid email profile ${GOOGLE_SCOPE}`;
export function loginState(next: string, now = Date.now(), consent = false): string {
  const body = `${consent ? 'loginc' : 'login'}.${Buffer.from(next).toString('base64url')}.${now + 15 * 60_000}`;
  return `${body}.${createHmac('sha256', key()).update(body).digest('base64url')}`;
}
export const isLoginState = (state: string | null) => /^loginc?\./.test(state ?? '');
/** Where to go after the sign-in, and whether Google was already asked for every permission. */
export function ofLoginState(state: string | null, now = Date.now()): { next: string; consent: boolean } | null {
  const [tag, next, exp, sig] = (state ?? '').split('.');
  if ((tag !== 'login' && tag !== 'loginc') || !next || !exp || !sig || +exp < now) return null;
  const want = createHmac('sha256', key()).update(`${tag}.${next}.${exp}`).digest();
  const got = Buffer.from(sig, 'base64url');
  return got.length === want.length && timingSafeEqual(got, want) ? { next: Buffer.from(next, 'base64url').toString('utf8'), consent: tag === 'loginc' } : null;
}
/** consent: ask again for every permission (the first time, or when Drive access is missing). */
export function loginUrl(origin: string, next: string, opts: { consent?: boolean; hint?: string } = {}) {
  const q = new URLSearchParams({
    client_id: process.env.GOOGLE_CLIENT_ID!, redirect_uri: redirectUri(origin), response_type: 'code',
    scope: LOGIN_SCOPE, access_type: 'offline', prompt: opts.consent ? 'consent select_account' : 'select_account', include_granted_scopes: 'true',
    state: loginState(next, Date.now(), !!opts.consent), hd: 'archy.com', ...(opts.hint ? { login_hint: opts.hint } : {}),
  });
  return `${AUTH}?${q}`;
}

export type GoogleIdentity = { email: string; name: string | null };
/** The person behind a sign-in: Google's verified @archy.com account. The ID token comes straight from
 *  Google's token endpoint over TLS, so its claims are read without a signature check (OpenID Connect 3.1.3.7). */
export function identityOf(idToken: string | undefined): GoogleIdentity {
  if (!idToken) throw new Error('Google did not say who you are.');
  const claims = JSON.parse(Buffer.from(idToken.split('.')[1] ?? '', 'base64url').toString('utf8')) as { aud?: string; iss?: string; email?: string; email_verified?: boolean; hd?: string; name?: string; exp?: number };
  if (claims.aud !== process.env.GOOGLE_CLIENT_ID || !/^(https:\/\/)?accounts\.google\.com$/.test(claims.iss ?? '')) throw new Error('That sign-in was not for Archy Studio.');
  if ((claims.exp ?? 0) * 1000 < Date.now()) throw new Error('That sign-in expired. Try again.');
  const email = (claims.email ?? '').toLowerCase();
  if (!claims.email_verified || claims.hd !== 'archy.com' || !email.endsWith('@archy.com')) throw new Error('Archy Studio is for @archy.com Google accounts.');
  return { email, name: claims.name ?? null };
}

/** Back from a Google sign-in: the identity, and the tokens to keep once the account is known. */
export async function signInCode(origin: string, code: string): Promise<{ identity: GoogleIdentity; drive: boolean; refresh: boolean; keepFor: (userId: string) => Promise<void> }> {
  const t = await exchange(origin, code);
  if (!t.ok) throw new Error(t.error_description ?? 'Google did not sign you in.');
  const identity = identityOf(t.id_token);
  const drive = (t.scope ?? '').includes(GOOGLE_SCOPE);
  return { identity, drive, refresh: !!t.refresh_token, keepFor: (userId) => (drive ? keep(userId, t) : Promise.resolve()) };
}

/** Whether Studio already keeps a Drive connection for this person. */
export async function hasDrive(userId: string): Promise<boolean> {
  return (await googleAccess(userId).catch(() => null)) !== null;
}

const cache = new Map<string, { token: string; until: number }>();

// A fresh access token for this person, or null when they have not connected Google (or took it back).
export async function googleAccess(userId: string): Promise<string | null> {
  const hit = cache.get(userId);
  if (hit && hit.until > Date.now()) return hit.token;
  const { data } = await supabaseAdmin().from('google_tokens').select('refresh_token').eq('user_id', userId).maybeSingle();
  if (!data) return null;
  // A token sealed with another key (made on another deployment) cannot be read: the person connects again.
  let refresh: string;
  try { refresh = open(data.refresh_token as string); } catch { await supabaseAdmin().from('google_tokens').delete().eq('user_id', userId); return null; }
  const r = await fetch(TOKEN, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: refresh, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: 'refresh_token' }),
  });
  const t = (await r.json()) as { access_token?: string; expires_in?: number; error?: string };
  if (!r.ok || !t.access_token) {
    // Revoked or expired: the person connects again.
    if (t.error === 'invalid_grant') await supabaseAdmin().from('google_tokens').delete().eq('user_id', userId);
    return null;
  }
  cache.set(userId, { token: t.access_token, until: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000 });
  return t.access_token;
}

export async function disconnect(userId: string) {
  cache.delete(userId);
  await supabaseAdmin().from('google_tokens').delete().eq('user_id', userId);
}
