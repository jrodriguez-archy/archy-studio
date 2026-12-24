import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkSlides, describeSlides, type SlideItem } from '@/lib/google/slide-check';

// A real Google export of the Lakeside test deck (7 slides, every slot within its lines).
const pdf = new Uint8Array(readFileSync(path.join(__dirname, 'fixtures/google-slides/lakeside.pdf')));
const item = (x: number, top: number, size: number, w: number, text: string): SlideItem => ({ x, top, bottom: top + size, w, size, text });

describe('slide check of a Google deck', () => {
  it('finds nothing to fix in a deck that fits', async () => {
    const { slides, issues } = await checkSlides(pdf);
    expect(slides).toBe(7);
    expect(issues).toEqual([]);
  });

  it('finds a headline that wrapped into the text under it, and text off the slide', () => {
    const issues = describeSlides([[
      item(96, 180, 96, 1200, 'A headline that wrapped'),
      item(96, 270, 96, 900, 'onto a third line'),
      item(96, 300, 40, 700, 'The subhead under it'),
      item(1700, 600, 30, 400, 'A label past the edge'),
    ]]);
    expect(issues.map((i) => i.kind)).toEqual(['off-slide', 'overlap']);
    expect(issues[1].text).toContain('onto a third line');
  });
});
