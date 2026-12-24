import { describe, expect, it } from 'vitest';
import { balanceColumns, type Shape } from '@/lib/google-slides/reflow';

// An Agenda-like list: 8 items numbered down two columns of four.
const cell = (n: number): Shape[] => {
  const c = n <= 4 ? 0 : 1, r = (n - 1) % 4, id = String(n).padStart(2, '0');
  return ['No', 'Title'].map((part, i) => ({ xml: '', name: `Item ${id} ${part}`, x: 100 + c * 900 + i * 80, y: 300 + r * 180, w: 60, h: 40, text: true }));
};
const master = [1, 2, 3, 4, 5, 6, 7, 8].flatMap(cell);
const items = (n: number) => Object.fromEntries([...Array(n)].flatMap((_, i) => { const id = String(i + 1).padStart(2, '0'); return [[`Item ${id} No`, id], [`Item ${id} Title`, `Topic ${i + 1}`]]; }));

describe('balanceColumns', () => {
  it('spreads five items as three and two', () => {
    const out = balanceColumns(master, { Eyebrow: 'Today', ...items(5) })!;
    expect(out.Eyebrow).toBe('Today');
    expect(['Item 01 Title', 'Item 02 Title', 'Item 03 Title', 'Item 05 Title', 'Item 06 Title'].map((k) => out[k])).toEqual(['Topic 1', 'Topic 2', 'Topic 3', 'Topic 4', 'Topic 5']);
    expect(out['Item 05 No']).toBe('04');
    expect(out['Item 04 Title']).toBeUndefined();
  });
  it('leaves a list that already fits alone', () => {
    expect(balanceColumns(master, items(4))).toBeNull(); // one column
    expect(balanceColumns(master, items(7))).toBeNull(); // four and three already
    expect(balanceColumns(master, items(8))).toBeNull();
  });
});
