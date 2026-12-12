import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkPages, describePages } from '@/lib/google/pages';

// Two real exports of the Senoia recap made by make_google_doc: the first had every section on a new
// page (page 2 a third full) and its closing spilling onto page 7; the second is the fixed one.
const pdf = (name: string) => new Uint8Array(readFileSync(path.join(__dirname, 'fixtures/google-docs', name)));

describe('page check of a Google Doc', () => {
  it('finds the short page and the spilled closing in the first recap', async () => {
    const { pages, issues } = await checkPages(pdf('senoia-first.pdf'));
    expect(pages).toHaveLength(7);
    expect(pages[0].kind).toBe('cover');
    expect(pages[1].first).toBe('What we heard');
    expect(issues.map((i) => [i.page, i.kind])).toEqual([[2, 'short'], [4, 'gap'], [7, 'spill']]);
  });

  it('passes the second recap', async () => {
    const { pages, issues } = await checkPages(pdf('senoia-second.pdf'));
    expect(pages).toHaveLength(6);
    expect(issues).toEqual([]);
  });

  it('reads a cover whose footer line has an archy.com address as a cover', async () => {
    const { pages, issues } = await checkPages(pdf('welcome-guide.pdf'));
    expect(pages.map((p) => p.kind)).toEqual(['cover', 'interior', 'interior', 'interior', 'cover']);
    // Read from its text alone (no picture measure here), pages 3 and 4 end early: empty bottoms.
    expect(issues.map((i) => [i.page, i.kind])).toEqual([[3, 'gap'], [4, 'gap']]);
  });

  it('flags a nearly empty page right before the closing', () => {
    const footer = { y: 733, size: 9, text: 'archy.com' };
    const { issues } = describePages([
      [{ y: 120, size: 11, text: 'Body' }, { y: 690, size: 11, text: 'More' }, footer],
      [{ y: 90, size: 15, text: '30 days' }, { y: 140, size: 11, text: 'One short paragraph.' }, footer],
      [{ y: 90, size: 30, text: 'Next steps' }, { y: 300, size: 11, text: 'Step' }, footer],
    ]);
    expect(issues.map((i) => [i.page, i.kind])).toEqual([[2, 'short']]);
  });

  it('flags an empty bottom, counting pictures through the measured ink', () => {
    const footer = { y: 733, size: 9, text: 'archy.com' };
    const pages = [
      [{ y: 120, size: 22, text: 'Nothing restarts' }, { y: 380, size: 11, text: 'Body' }, footer],
      [{ y: 120, size: 22, text: 'Your day' }, { y: 640, size: 11, text: 'Body' }, footer],
      [{ y: 90, size: 30, text: 'Next steps' }, footer],
    ];
    // Text alone ends page 1 at 45%: an empty bottom before page 2.
    expect(describePages(pages).issues.map((i) => [i.page, i.kind])).toEqual([[1, 'gap']]);
    // A picture under the text reaches 90% of the page: no gap.
    expect(describePages(pages, [0.9, 0.87]).issues).toEqual([]);
  });

  it('flags a blank page and a heading left at the bottom', () => {
    const footer = { y: 733, size: 9, text: 'archy.com' };
    const { issues } = describePages([
      [{ y: 120, size: 11, text: 'Body' }, { y: 700, size: 15, text: 'Pricing' }, footer],
      [footer],
      [{ y: 120, size: 11, text: 'Text' }, footer],
    ]);
    expect(issues.map((i) => [i.page, i.kind])).toEqual([[1, 'heading-alone'], [2, 'blank']]);
  });
});
