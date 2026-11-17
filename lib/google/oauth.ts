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

export async function connect(origin: string, userId: string, code: string) {
  const r = await fetch(TOKEN, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ code, client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, redirect_uri: redirectUri(origin), grant_type: 'authorization_code' }),
  });
  const t = (await r.json()) as { access_token?: string; refresh_token?: string; expires_in?: number; scope?: string; error_description?: string };
  if (!r.ok || !t.refresh_token) throw new Error(t.error_description ?? 'Google did not give access.');
  if (!(t.scope ?? '').includes(GOOGLE_SCOPE)) throw new Error('Google access was given without Drive files.');
  const { error } = await supabaseAdmin().from('google_tokens').upsert({ user_id: userId, refresh_token: seal(t.refresh_token), scope: t.scope ?? '', updated_at: new Date().toISOString() });
  if (error) throw new Error(`Could not keep the Google connection: ${error.message}`);
  if (t.access_token) cache.set(userId, { token: t.access_token, until: Date.now() + ((t.expires_in ?? 3600) - 120) * 1000 });
}

const cache = new Map<string, { token: string; until: number }>();

// A fresh access token for this person, or null when they have not connected Google (or took it back).
export async function googleAccess(userId: string): Promise<string | null> {
  const hit = cache.get(userId);
  if (hit && hit.until > Date.now()) return hit.token;
  const { data } = await supabaseAdmin().from('google_tokens').select('refresh_token').eq('user_id', userId).maybeSingle();
  if (!data) return null;
  const r = await fetch(TOKEN, {
    method: 'POST', headers: { 'content-type': 'application/x-www-form-urlencoded' },
    body: new URLSearchParams({ refresh_token: open(data.refresh_token as string), client_id: process.env.GOOGLE_CLIENT_ID!, client_secret: process.env.GOOGLE_CLIENT_SECRET!, grant_type: 'refresh_token' }),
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
