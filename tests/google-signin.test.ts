import { beforeAll, describe, expect, it, vi } from 'vitest';

vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }));

beforeAll(() => {
  process.env.GOOGLE_CLIENT_ID = 'client-1';
  process.env.GOOGLE_CLIENT_SECRET = 'secret';
  process.env.GOOGLE_TOKEN_KEY = Buffer.alloc(32, 7).toString('base64');
});

const jwt = (claims: Record<string, unknown>) => `h.${Buffer.from(JSON.stringify(claims)).toString('base64url')}.s`;
const good = { aud: 'client-1', iss: 'https://accounts.google.com', email: 'Maya@archy.com', email_verified: true, hd: 'archy.com', name: 'Maya Torres', exp: Math.floor(Date.now() / 1000) + 600 };

describe('Google sign-in', () => {
  it('reads a verified @archy.com account', async () => {
    const { identityOf } = await import('@/lib/google/oauth');
    expect(identityOf(jwt(good))).toEqual({ email: 'maya@archy.com', name: 'Maya Torres' });
  });
  it('refuses other domains, unverified emails and other apps', async () => {
    const { identityOf } = await import('@/lib/google/oauth');
    expect(() => identityOf(jwt({ ...good, email: 'maya@gmail.com', hd: undefined }))).toThrow(/archy\.com/);
    expect(() => identityOf(jwt({ ...good, email_verified: false }))).toThrow(/archy\.com/);
    expect(() => identityOf(jwt({ ...good, hd: 'other.com' }))).toThrow(/archy\.com/);
    expect(() => identityOf(jwt({ ...good, aud: 'someone-else' }))).toThrow(/not for Archy Studio/);
    expect(() => identityOf(undefined)).toThrow();
  });
  it('signs where to go after, and says when every permission was already asked', async () => {
    const { loginState, ofLoginState, isLoginState, userOfState } = await import('@/lib/google/oauth');
    const s = loginState('/library?tab=mine');
    expect(isLoginState(s)).toBe(true);
    expect(ofLoginState(s)).toEqual({ next: '/library?tab=mine', consent: false });
    expect(ofLoginState(loginState('/', Date.now(), true))).toEqual({ next: '/', consent: true });
    expect(ofLoginState(s.replace(/.$/, (c) => (c === 'A' ? 'B' : 'A')))).toBeNull();
    expect(ofLoginState(loginState('/', Date.now() - 16 * 60_000))).toBeNull();
    expect(userOfState(s)).toBeNull();
  });
  it('asks Google for identity and Drive files, archy.com accounts only', async () => {
    const { loginUrl } = await import('@/lib/google/oauth');
    const u = new URL(loginUrl('http://localhost:3001', '/', { consent: true, hint: 'maya@archy.com' }));
    expect(u.searchParams.get('scope')).toBe('openid email profile https://www.googleapis.com/auth/drive.file');
    expect(u.searchParams.get('hd')).toBe('archy.com');
    expect(u.searchParams.get('prompt')).toBe('consent select_account');
    expect(u.searchParams.get('redirect_uri')).toBe('http://localhost:3001/api/google/callback');
  });
});
