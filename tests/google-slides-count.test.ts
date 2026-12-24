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
  it('flags three dark slides in a row, on the third', async () => {
    const built = await buildDeck({ title: 'Rhythm', slides: [
      { layout: 'Agenda', text: { Headline: 'One\nTwo', 'Item 01 No': '01', 'Item 01 Title': 'A' } },
      { layout: 'Manifesto', text: { 'Line 1': 'One', 'Line 2': 'Two', 'Line 3': 'Three' } },
      { layout: 'Big Number', text: { Headline: 'One\nTwo', 'Hero Value': '82%' } },
      { layout: 'Two Numbers', text: { 'Half 1 Value': '1', 'Half 2 Value': '2' } },
      { layout: 'Agenda', text: { Headline: 'One\nTwo', 'Item 01 No': '01', 'Item 01 Title': 'A' } },
    ] });
    expect(built.slides[3].slot_notes.some((t) => /Slides 2–4 are all dark/.test(t))).toBe(true);
    expect(built.slides.filter((s) => s.slot_notes.some((t) => /all dark/.test(t)))).toHaveLength(1);
  });
});
