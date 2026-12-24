import { describe, expect, it, vi } from 'vitest';
vi.mock('server-only', () => ({}));
vi.mock('@/lib/supabase/admin', () => ({ supabaseAdmin: () => ({}) }));
import { canonicalLink, kindOf } from '@/lib/library-links';

describe('library link kinds', () => {
  it('reads the kind from the link', () => {
    expect(kindOf('https://docs.google.com/document/d/abc/edit')).toBe('google_doc');
    expect(kindOf('https://docs.google.com/presentation/d/abc/edit#slide=id.p')).toBe('google_slides');
    expect(kindOf('https://docs.google.com/spreadsheets/d/abc')).toBe('google_sheet');
    expect(kindOf('https://claude.ai/artifact/123')).toBe('artifact');
    expect(kindOf('https://claude.ai/code/artifact/0f1e')).toBe('artifact');
    expect(kindOf('https://archystudio.vercel.app/api/sets/1/pdf')).toBe('pdf');
    expect(kindOf('https://example.com/file.PDF')).toBe('pdf');
    expect(kindOf('https://notion.so/page')).toBe('link');
    expect(kindOf('not a link')).toBe('link');
  });
});

describe('library links', () => {
  it('keeps one link per Google file, whatever follows its id', () => {
    const doc = 'https://docs.google.com/document/d/1UG81ttm8x1cuO8AMvcIcgf_tgF1I09PjjM-BIrRum7o';
    expect(canonicalLink(`${doc}/edit?usp=drivesdk`)).toBe(`${doc}/edit`);
    expect(canonicalLink(`${doc}/edit`)).toBe(`${doc}/edit`);
    expect(canonicalLink('https://docs.google.com/presentation/d/1f3sIyJ8inmQjB5L8SFXICS2xrpE1ljMqGM-Z0h4X0eo/edit#slide=id.p3')).toBe('https://docs.google.com/presentation/d/1f3sIyJ8inmQjB5L8SFXICS2xrpE1ljMqGM-Z0h4X0eo/edit');
  });
  it('leaves any other link as it is', () => {
    expect(canonicalLink('https://claude.ai/artifact/abc?x=1')).toBe('https://claude.ai/artifact/abc?x=1');
  });
});
