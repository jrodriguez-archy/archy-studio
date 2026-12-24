import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }));
import { rankSets } from '@/lib/find-designs';

const row = (o: Partial<Parameters<typeof rankSets>[0][number]>) => ({ id: 'r', set_id: 's', set_title: null, template: 'photo-headline', format: 'post', design: null, theme: null, slots: {}, html: null, brand: 'archy', created_at: '2026-11-20T10:00:00Z', ...o });

describe('finding their designs', () => {
  const rows = [
    row({ id: 'a2', set_id: 'A', format: 'stories', slots: { headline: 'Less time on hold', 'image-photo': 'asset:crop1' }, created_at: '2026-11-20T12:00:00Z' }),
    row({ id: 'a1', set_id: 'A', format: 'post', slots: { headline: 'Less time on hold', 'image-photo': 'asset:crop1' }, created_at: '2026-11-20T11:00:00Z' }),
    row({ id: 'a0', set_id: 'A', format: 'post', slots: { headline: 'Older version' }, created_at: '2026-11-20T09:00:00Z' }),
    row({ id: 'b1', set_id: 'B', template: 'booth-icon-list', slots: { headline: 'See you in Chicago', city: 'Chicago, IL' } }),
    row({ id: 'c1', set_id: 'C', template: 'exploration', html: '<div data-image="asset:office9"></div><span>Banner copy</span>' }),
  ];
  const photos = (v: string) => ({ 'asset:crop1': 'archyphoto crop · Photo An office manager on the phone', 'asset:office9': 'An empty office interior' } as Record<string, string>)[v] ?? '';

  it('finds a design by the scene of its photo, one entry per set with its newest of each format', () => {
    const hits = rankSets(rows, photos, 'office manager');
    expect(hits.map((h) => h.setId)).toEqual(['A']);
    expect(hits[0].rows.map((r) => r.id)).toEqual(['a2', 'a1']);
  });
  it('finds by headline, template words and an exploration\'s photos', () => {
    expect(rankSets(rows, photos, 'chicago booth').map((h) => h.setId)).toEqual(['B']);
    expect(rankSets(rows, photos, 'empty office').map((h) => h.setId)).toEqual(['C']);
  });
  it('lists the latest without words, and nothing when nothing says it', () => {
    expect(rankSets(rows, photos).length).toBe(3);
    expect(rankSets(rows, photos, 'dinner gala')).toEqual([]);
  });
});
