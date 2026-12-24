import { describe, expect, it } from 'vitest';
import { checksFor, compose, withStableIds } from '@/lib/compose';
import { renderComposition } from '@/lib/renderer';

// The hierarchy notes of the exploration check (scripts/explore-check.js), in Chromium as compose runs it.
// Needs Chromium: `npx playwright install chromium`.

const HIERARCHY = new Set(['hierarchy', 'hierarchy-flat', 'levels', 'cta-small', 'cta-crowd', 'long-copy', 'placeholder', 'case', 'off-centre', 'quote-marks']);

async function notes(html: string, width = 1080, height = 1350) {
  const checks = await checksFor(width, height, 'archy');
  const comp = await compose({ html: withStableIds(html), width, height, brand: 'archy' });
  const drawn = await renderComposition({ page: comp.page, images: comp.images, width, height, checks });
  return [...drawn.report.errors, ...drawn.report.warnings].filter((n) => HIERARCHY.has(n.code)).map((n) => n.code);
}

const ground = `<div data-name="Ground" style="position:absolute; inset:0; background: var(--color-blue-tint-800)"></div>`;
const logo = `<div data-piece="logo" data-name="Logo Archy" style="width:234px"></div>`;

describe('exploration hierarchy notes', () => {
  it('stay quiet on a piece with a clear hierarchy', async () => {
    const html = `${ground}
<div data-name="Content" style="position:absolute; left:105px; top:140px; right:105px; bottom:140px; display:flex; flex-direction:column; justify-content:space-between">
  <div style="display:flex; flex-direction:column; gap:32px">
    <h1 data-name="Headline" style="margin:0; font: 600 150px/1.02 var(--font-heading); color: var(--color-white)">Out the door by five.</h1>
    <p data-name="Subline" style="margin:0; font: 400 40px/1.3 var(--font-body); color: var(--color-white)">Archy posts the payments, so the front desk leaves on time.</p>
  </div>
  <div style="display:flex; align-items:center; justify-content:space-between">
    ${logo}
    <div data-name="CTA" style="display:flex; align-items:center; height:72px; padding:0 32px; border-radius:8px; background: var(--color-white)"><span style="font: 500 28px var(--font-body); color: var(--color-royal-blue-500)">Book a demo</span></div>
  </div>
</div>`;
    expect(await notes(html)).toEqual([]);
  }, 60_000);

  it('let a quote be the hero when the Headline still reads as one', async () => {
    const html = `${ground}
<div data-name="Content" style="position:absolute; left:105px; top:140px; right:105px; bottom:140px; display:flex; flex-direction:column; justify-content:space-between">
  <p data-name="Quote" style="margin:0; font: 400 72px/1.2 var(--font-body); color: var(--color-white)">“Weave went up. Dentrix went up. Since when?”</p>
  <p data-name="Headline" style="margin:0; font: 600 56px/1.1 var(--font-heading); color: var(--color-white)">One platform. One bill.</p>
  ${logo}
</div>`;
    expect(await notes(html)).not.toContain('hierarchy');
  }, 60_000);

  it('name a quote over the headline, small print by the CTA, a placeholder and lowercase copy', async () => {
    const html = `${ground}
<div data-name="Content" style="position:absolute; left:105px; top:140px; right:105px; bottom:140px; display:flex; flex-direction:column; justify-content:space-between">
  <div style="display:flex; flex-direction:column; gap:32px">
    <p data-name="Headline" style="margin:0; font: 600 40px/1.1 var(--font-heading); color: var(--color-white)">One platform. One bill.</p>
    <p data-name="Quote" style="margin:0; font: 400 72px/1.2 var(--font-body); color: var(--color-white)">weave went up. the backup thing renewed. we pay for that?</p>
    <p data-name="Offer" style="margin:0; font: 400 40px/1.3 var(--font-body); color: var(--color-white)">Plus [Black Friday offer]</p>
  </div>
  <div style="display:flex; align-items:center; gap:24px">
    <div data-name="CTA" style="display:flex; align-items:center; height:56px; padding:0 20px; border-radius:8px; background: var(--color-white)"><span style="font: 500 26px var(--font-body); color: var(--color-royal-blue-500)">Book a demo</span></div>
    <p data-name="Note" style="margin:0; font: 400 19px/1.3 var(--font-body); color: var(--color-white)">For practice owners and office managers.</p>
  </div>
  ${logo}
</div>`;
    const got = await notes(html);
    for (const code of ['hierarchy', 'placeholder', 'case', 'cta-crowd', 'quote-marks']) expect(got).toContain(code);
  }, 60_000);
});

describe('product and leading notes', () => {
  const all = async (html: string) => {
    const checks = await checksFor(1080, 1350, 'archy');
    const comp = await compose({ html: withStableIds(html), width: 1080, height: 1350, brand: 'archy' });
    const drawn = await renderComposition({ page: comp.page, images: comp.images, width: 1080, height: 1350, checks });
    return [...drawn.report.errors, ...drawn.report.warnings].map((n) => n.code);
  };
  it('flag light product UI on a light ground and loose headline leading', async () => {
    const got = await all(`<div data-name="Ground" data-texture="ice" style="position:absolute; inset:0"></div>
<h1 data-name="Headline" style="position:absolute; left:105px; top:105px; width:870px; margin:0; font: 600 140px/160px var(--font-heading)">Fewer no-shows.</h1>
<div data-piece="product" data-element="appointment-popover" style="position:absolute; left:105px; top:600px; width:400px"></div>`);
    expect(got).toContain('product-contrast');
    expect(got).toContain('leading');
  }, 60_000);
  it('accept light product UI on Navy', async () => {
    const got = await all(`<div data-name="Ground" data-texture="navy" style="position:absolute; inset:0"></div>
<div data-piece="product" data-element="clinical-note" style="position:absolute; left:105px; top:700px; width:600px"></div>`);
    expect(got).not.toContain('product-contrast');
  }, 60_000);
  it('flag a message with loose grey text on a dark ground', async () => {
    const got = await all(`<div data-name="Ground" data-texture="navy" style="position:absolute; inset:0"></div>
<h1 data-name="Headline" style="position:absolute; left:105px; top:105px; width:870px; margin:0; color:white; font: 600 120px/126px var(--font-heading)">Text them first.</h1>
<div data-piece="product" data-element="message-scheduled" style="position:absolute; left:105px; top:700px; width:600px"></div>`);
    expect(got).toContain('product-contrast');
  }, 60_000);
});
