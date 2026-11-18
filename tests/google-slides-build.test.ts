import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { strFromU8, unzipSync } from 'fflate';
import { deckInput } from '@/lib/google-slides/contract';
import { buildDeck, fitScale, layoutGuide } from '@/lib/google-slides/build';

// A short sales deck through the Deck Master: cover, agenda, divider, stats, table, testimonial
// with a photo, closing.
const photo = `data:image/jpeg;base64,${readFileSync(path.join(__dirname, '../brand-kit/archy/doc-master/bg-cover-photo-band.jpg')).toString('base64')}`;
export const SAMPLE = deckInput.parse({
  title: 'Lakeside Family Dental: Archy Proposal',
  slides: [
    { layout: 'Cover', text: { Title: 'Lakeside Family\nDental', Date: 'November 2026', 'Presenter 1 Name': 'Jordan Ellis', 'Presenter 1 Role': 'Account Executive' } },
    { layout: 'Agenda', text: { Eyebrow: 'Contents', Headline: 'What we will cover,\nin four parts.', 'Item 01 No': '01', 'Item 01 Title': 'Where you are', 'Item 02 No': '02', 'Item 02 Title': 'What changes', 'Item 03 No': '03', 'Item 03 Title': 'The move', 'Item 04 No': '04', 'Item 04 Title': 'Pricing' } },
    { layout: 'Section Divider', text: { 'Section Number': '02', 'Section Title': 'What changes' } },
    { layout: 'Metrics 3-up', text: { Eyebrow: 'Results', Headline: 'Practices like yours,\nsix months in.', 'Stat 1 Value': '38%', 'Stat 1 Label': 'Fewer denials', 'Stat 1 Meta': 'across 40 practices in the first quarter', 'Stat 2 Value': '9 hrs', 'Stat 2 Label': 'Back each week', 'Stat 2 Meta': 'front desk time once eligibility runs on its own', 'Stat 3 Value': '2 days', 'Stat 3 Label': 'Eligibility ahead', 'Stat 3 Meta': 'verified before every visit' } },
    { layout: 'Comparison Table', text: { Eyebrow: 'The move', Headline: 'How each step works today,\nand with Archy.', 'Label Stage': 'Stage', 'Label Today': 'Today', 'Label With Archy': 'With Archy', 'Row 1 No': '01', 'Row 1 Title': 'Eligibility', 'Row 1 Timing': 'Week 2', 'Row 1 Today': 'Calls each morning and two portals.', 'Row 1 Archy': 'Verified 48 hours ahead; only exceptions flagged.', 'Row 2 No': '02', 'Row 2 Title': 'Claims', 'Row 2 Timing': 'Week 4', 'Row 2 Today': 'A weekly batch, checked by hand.', 'Row 2 Archy': 'Scrubbed and sent daily.' } },
    { layout: 'Hero Testimonial', text: { Eyebrow: 'Customer voice', Quote: 'We stopped calling insurance companies in the morning. The front desk finally talks to patients again, and our claims go out the same day.', 'Attribution Name': 'Dr. Ana Ruiz', 'Attribution Practice': 'Lakeside Family Dental · Austin, TX' }, photos: { Portrait: photo } },
    { layout: 'Closing', text: { Title: 'Thank you.', 'Contact Name': 'Jordan Ellis', 'Contact Detail': 'jordan@archy.com · archy.com' } },
  ],
});

describe('make_google_slides builder', () => {
  it('builds the deck from the master: only the requested slides, filled, numbered, photo swapped', async () => {
    const { buffer, slides } = await buildDeck(SAMPLE);
    if (process.env.KEEP_PPTX) writeFileSync(process.env.KEEP_PPTX, buffer);
    const files = unzipSync(new Uint8Array(buffer));
    const slideFiles = Object.keys(files).filter((f) => /^ppt\/slides\/slide\d+\.xml$/.test(f));
    expect(slideFiles).toHaveLength(7);
    expect(Object.keys(files).some((f) => f.startsWith('ppt/notesSlides/'))).toBe(false);
    const s1 = strFromU8(files['ppt/slides/slide1.xml']);
    expect(s1).toContain('<a:t>Lakeside Family</a:t>');
    expect(s1).not.toContain('Jonathan Rat');                 // sample copy never leaks
    expect(s1).not.toContain('Presenter 2 Name');             // slots left out leave
    expect(strFromU8(files['ppt/slides/slide4.xml'])).not.toContain('Stat 4 Value');
    expect(strFromU8(files['ppt/slides/slide6.xml'])).toContain('“'); // the quote mark stays
    expect(strFromU8(files['ppt/presentation.xml']).match(/<p:sldId /g)).toHaveLength(7);
    // Each slide's meta carries its own position, not the master's number.
    const meta = (n: number) => strFromU8(files[`ppt/slides/slide${n}.xml`]).match(/name="Meta Page"[\s\S]*?<a:t>([^<]*)<\/a:t>/)?.[1];
    expect([2, 4, 5].map(meta)).toEqual(['02', '04', '05']);
    expect(Object.keys(files).some((f) => /^ppt\/media\/studio-6-\d+\.jpg$/.test(f))).toBe(true);
    expect(slides[3].slot_notes.join(' ')).toContain('Stat 4 Value');
    // Stats in one row: the rules under it and above the (absent) footer leave; columns reach the bottom.
    const s4 = strFromU8(files['ppt/slides/slide4.xml']);
    expect(s4).not.toContain('name="Ruler H 5"');
    expect(s4).not.toContain('name="Ruler H 3"');
  });

  it('fills the container with the rows kept, and adds rows past the layout', async () => {
    const row = (n: number) => ({ [`Row ${n} No`]: String(n).padStart(2, '0'), [`Row ${n} Title`]: `Step ${n}`, [`Row ${n} Today`]: 'Today it is done by hand.', [`Row ${n} Archy`]: 'With Archy it runs on its own.' });
    const deck = deckInput.parse({ title: 't', slides: [
      { layout: 'Comparison Table', text: { Headline: 'Two rows,\nfull height.', ...row(1), ...row(2) } },
      { layout: 'Comparison Table', text: { Headline: 'Seven rows,\nsharing the space.', ...Object.assign({}, ...[1, 2, 3, 4, 5, 6, 7].map(row)) } },
      { layout: 'Agenda', text: { Headline: 'Four items,\none column.', 'Item 01 No': '01', 'Item 01 Title': 'A', 'Item 02 No': '02', 'Item 02 Title': 'B', 'Item 03 No': '03', 'Item 03 Title': 'C', 'Item 04 No': '04', 'Item 04 Title': 'D' } },
    ] });
    const { buffer, slides } = await buildDeck(deck);
    if (process.env.KEEP_ROWS) writeFileSync(process.env.KEEP_ROWS, buffer);
    const files = unzipSync(new Uint8Array(buffer));
    const geo = (n: number, name: string) => { const x = strFromU8(files[`ppt/slides/slide${n}.xml`]); const i = x.indexOf(`name="${name}"`); if (i < 0) return null; const m = x.slice(i).match(/<a:off x="(-?\d+)" y="(-?\d+)"\s*\/>\s*<a:ext cx="(\d+)" cy="(\d+)"/)!; return m.slice(1).map((v) => Math.round(+v / 8572.5)); };
    // Two rows, no column labels: the empty label band joins the rows, so one new rule sits halfway
    // down 344 to 1056; the column rules reach the bottom.
    expect(geo(1, 'Ruler Row 1')?.[1]).toBeGreaterThan(692);
    expect(geo(1, 'Ruler Row 1')?.[1]).toBeLessThan(708);
    expect(geo(1, 'Ruler H 5')).toBeNull();
    const v = geo(1, 'Ruler V 2')!; expect(v[1] + v[3]).toBeGreaterThan(1050);
    // Seven rows: rows 6 and 7 made from row 5, six rules between them.
    expect(strFromU8(files['ppt/slides/slide2.xml'])).toContain('<a:t>Step 7</a:t>');
    expect(geo(2, 'Ruler Row 6')).not.toBeNull();
    expect(slides[1].slot_notes.join(' ')).not.toMatch(/No text slot/);
    // Agenda with its first column only: no rule between the columns, rules across the full width.
    expect(geo(3, 'Ruler V 2')).toBeNull();
    expect(geo(3, 'Ruler Row 1')?.[2]).toBeGreaterThan(1700);
  });

  it('styles every row like most rows, not like the master sample highlighted one', async () => {
    const text = Object.assign({ Headline: 'Five rows.' }, ...[1, 2, 3, 4, 5].map((n) => ({ [`Row ${n} Title`]: `Step ${n}`, [`Row ${n} Timing`]: `When ${n}` })));
    const { buffer } = await buildDeck(deckInput.parse({ title: 't', slides: [{ layout: 'Comparison Table', text }] }));
    const x = strFromU8(unzipSync(new Uint8Array(buffer))['ppt/slides/slide1.xml']);
    const color = (name: string) => x.slice(x.indexOf(`name="${name}"`)).match(/<p:txBody>[\s\S]*?srgbClr val="(\w+)"/)?.[1];
    expect(color('Row 3 Timing')).toBe(color('Row 1 Timing'));
    expect(color('Row 3 Timing')).toBe('666666');
  });

  it('refuses a layout that does not exist and names the real ones', async () => {
    await expect(buildDeck(deckInput.parse({ title: 'x', slides: [{ layout: 'Pie Chart', text: {} }] }))).rejects.toThrow(/Layouts: Cover/);
  });

  it('shrinks text that runs past its lines and gives Claude a guide of slots', async () => {
    const slot = { name: 'Headline', kind: 'text' as const, x: 0, y: 0, w: 1200, h: 200, size: 96, line: 104, font: 'Onest SemiBold', lines: 2 };
    expect(fitScale(slot, 'Short line\nand another')).toBe(1);
    expect(fitScale(slot, 'A much longer headline that keeps going well past the box\nand a second line too')).toBeLessThan(1);
    const guide = await layoutGuide();
    expect(guide).toHaveLength(77);
    expect(guide.find((g) => g.layout === 'Hero Testimonial')?.images).toEqual(['Portrait']);
  });
});
