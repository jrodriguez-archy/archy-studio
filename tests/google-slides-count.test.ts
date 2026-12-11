import { describe, expect, it } from 'vitest';
import { buildDeck } from '@/lib/google-slides/build';

describe('make_google_slides divider counts', () => {
  it('flags a divider whose slide count does not match its part', async () => {
    const slide = (layout: string, text: Record<string, string>) => ({ layout, text });
    const built = await buildDeck({ title: 'Count', slides: [
      slide('Section Divider+', { 'Section Number': '01', 'Section Title': 'Results', Eyebrow: 'Part 1 of 2 · 3 slides' }),
      slide('Statement', { Statement: 'One\nTwo' }),
      slide('Statement', { Statement: 'Three\nFour' }),
      slide('Section Divider+', { 'Section Number': '02', 'Section Title': 'Next', Eyebrow: 'Part 2 of 2 · 1 slide' }),
      slide('Statement', { Statement: 'Five\nSix' }),
      slide('Closing', { Title: 'Thank you.' }),
    ] });
    expect(built.slides[0].slot_notes.some((t) => /says 3 slides, but its part has 2/.test(t))).toBe(true);
    expect(built.slides[3].slot_notes.some((t) => /says/.test(t))).toBe(false);
  });
});
