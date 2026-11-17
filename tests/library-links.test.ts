import { describe, expect, it } from 'vitest';
import { kindOf } from '@/lib/library-links';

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
