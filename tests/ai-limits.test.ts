import { describe, expect, it } from 'vitest';
import { DAILY, LimitReached, freesUpIn, limitResponse, limitText } from '@/lib/assets';
import { placeholderNote } from '@/lib/placeholders';

// A daily limit reached is said plainly (which limit, how many, when one frees up), never as a generic error.
describe('daily AI limits', () => {
  const now = new Date('2026-12-09T15:00:00Z');
  it('says when the next one frees up', () => {
    expect(freesUpIn(new Date('2026-12-09T18:10:00Z'), now)).toBe('in about 3 hours');
    expect(freesUpIn(new Date('2026-12-09T15:20:00Z'), now)).toBe('in 20 minutes');
    expect(freesUpIn(new Date('2026-12-09T15:00:20Z'), now)).toBe('in 1 minute');
    expect(limitText('explore', new Date('2026-12-09T16:00:00Z'), now)).toBe(`You have used all ${DAILY.explore} AI images for explorations and illustrations a person can make in 24 hours. One more frees up in about 1 hour.`);
  });
  it('answers the app with 429 and the limit, so it shows a notice instead of an error', async () => {
    const e = new LimitReached('generate', limitText('generate', null), null);
    expect(e.message).toMatch(/^Daily limit reached\. You have used all 15 generated images/);
    const res = limitResponse(e);
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: e.detail, limit: { kind: 'generate', max: DAILY.generate, resetsAt: null } });
  });
  it('a placeholder not made with AI because of the limit is said', () => {
    const note = placeholderNote([{ slot: 'image-photo', value: 'x', source: 'unsplash', query: 'a dentist', limit: 'You have used all 15 generated images a person can make in 24 hours. One more frees up in about 2 hours.' }]);
    expect(note).toMatch(/The AI photo for image-photo was not made: daily limit reached\. You have used all 15/);
  });
});

describe('AI usage estimate', () => {
  it('prices the counted calls, leaving the GPU ones out', async () => {
    const { costOf } = await import('@/lib/ai-usage');
    expect(costOf({ explore: 10, cutout: 10, plate: 5 })).toBeCloseTo(1.1);
  });
});
