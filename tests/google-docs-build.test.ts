import { writeFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';
import { unzipSync, strFromU8 } from 'fflate';
import { docInput } from '@/lib/google-docs/contract';
import { buildDoc, fitSize, linesOf } from '@/lib/google-docs/build';

// A demo recap like the Senoia one, through every kind of block.
export const SAMPLE = docInput.parse({
  title: 'Senoia Dental + Archy: Demo Recap',
  cover: {
    design: 'navy-pixel', kicker: 'Demo recap · Senoia Dental', title: ['Senoia Dental + Archy:', 'Demo Recap'],
    subtitle: 'Hi Jamie, thanks for the time on Thursday. Here is what we heard and what comes next.',
    meta: { prepared_for: 'Jamie, Senoia Dental', prepared_by: 'Jay Becker, Archy', date: 'November 5, 2026' },
  },
  sections: [
    { eyebrow: '01 · What we heard', heading: 'What we heard', blocks: [
      { type: 'bullets', items: [{ lead: 'The driver:', text: 'your Eaglesoft server expires in January.' }, 'Two locations share one billing team.'] },
      { type: 'paragraph', text: 'We also covered **imaging** and the [demo recording](https://www.archy.com).' },
      { type: 'subheading', text: 'Open questions' },
      { type: 'numbered', items: ['Out-of-network UCR fees.', 'Sensor compatibility.'] },
      { type: 'checklist', items: ['Send the fee schedule', 'Book the walkthrough'] },
    ] },
    { eyebrow: '02 · Pricing', heading: 'What it costs', blocks: [
      { type: 'table', columns: ['Item', 'Price', 'Notes'], rows: [['Conversion and onboarding', '$750 one-time', '75% off this month'], ['Archy', '$399 / month', 'per location']], widths: [150, 96, 222], accent_column: 1 },
      { type: 'callout', label: 'Also shown', text: 'Smart forms that land in the chart.' },
      { type: 'stats', items: [{ value: '4', label: 'tools today' }, { value: '1', label: 'with Archy' }, { value: '48h', label: 'eligibility ahead' }] },
      { type: 'stat_band', value: '38%', label: 'Fewer denied claims', text: 'in the first quarter, across 40 practices.' },
      { type: 'quote', text: 'The front desk finally talks to patients again.', by: 'Dr. Ana Ruiz · Owner, Lakeside Family Dental' },
      { type: 'band', number: '03', label: 'Section three', title: 'The move to Archy' },
      { type: 'tip', text: 'Turn on two-day eligibility checks first.' },
    ] },
  ],
  closing: { design: 'next-steps', steps: [{ title: 'Jaylin', text: 'Send sandbox login details.' }, { title: 'Jamie', text: 'Share the payer list.' }], callout: { title: 'Questions before Thursday?', text: 'Just reply to my email.' } },
});

describe('make_google_doc builder', () => {
  it('guesses lines and shrinks a long title to its box', () => {
    expect(linesOf('Welcome', 124, 975, 'Onest SemiBold')).toBe(1);
    expect(linesOf('A much longer title that cannot possibly fit on one line', 124, 975, 'Onest SemiBold')).toBeGreaterThan(2);
    expect(fitSize(['Welcome', 'to Archy.'], 124, 1, 975, 270)).toBe(124);
    expect(fitSize(['A very long first line for a cover title', 'and a second one'], 124, 1, 975, 270)).toBeLessThan(124);
  });

  it('builds a .docx with the cover, the sections, the closing and the checklist lines', async () => {
    const { buffer, checklists, notes } = await buildDoc(SAMPLE);
    if (process.env.KEEP_DOCX) writeFileSync(process.env.KEEP_DOCX, buffer);
    const files = unzipSync(new Uint8Array(buffer));
    const xml = strFromU8(files['word/document.xml']);
    expect(xml).toContain('Senoia Dental + Archy:');
    expect(xml).toContain('What it costs');
    expect(xml).toContain('Questions before Thursday?');
    expect((xml.match(/<w:sectPr/g) ?? []).length).toBe(3);       // cover, interior, closing
    expect(xml).toContain('behindDoc="1"');                         // the cover art
    expect(checklists).toEqual(['Send the fee schedule', 'Book the walkthrough']);
    expect(notes).toEqual([]);
    expect(strFromU8(files['word/styles.xml'])).toContain('Onest SemiBold');
  });
});
