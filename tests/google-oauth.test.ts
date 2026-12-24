import { describe, expect, it, beforeAll } from 'vitest';
import { randomBytes } from 'node:crypto';

beforeAll(() => { process.env.GOOGLE_TOKEN_KEY = randomBytes(32).toString('base64'); });

describe('Google connection secrets', () => {
  it('seals and opens a refresh token, and refuses a changed one', async () => {
    const { seal, open } = await import('@/lib/google/oauth');
    const s = seal('1//refresh-token');
    expect(s).not.toContain('refresh');
    expect(open(s)).toBe('1//refresh-token');
    const [iv, tag, body] = s.split('.');
    expect(() => open([iv, tag, body.slice(0, -2) + 'AA'].join('.'))).toThrow();
  });

  it('signs the state for 15 minutes and for that person only', async () => {
    const { stateFor, userOfState } = await import('@/lib/google/oauth');
    const now = Date.now();
    const st = stateFor('user-1', now);
    expect(userOfState(st, now + 60_000)).toBe('user-1');
    expect(userOfState(st, now + 16 * 60_000)).toBeNull();
    expect(userOfState(st.replace('user-1', 'user-2'), now)).toBeNull();
    expect(userOfState(null)).toBeNull();
  });
});
