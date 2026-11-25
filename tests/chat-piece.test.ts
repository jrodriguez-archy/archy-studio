import { describe, expect, it } from 'vitest';
import { checksFor, compose, withStableIds } from '@/lib/compose';
import { renderComposition } from '@/lib/renderer';

// The chat piece: the product's message bubbles drawn as layers (Master - Product › Studio Assets ›
// Messages), at the scale its width gives, with the day and times following the ground.

const chat = (on = '') => `<div data-piece="chat"${on} style="position: absolute; left: 80px; top: 560px; width: 920px">
  <p data-day>Friday</p>
  <p data-message="out" data-time="10:00 AM">Hey Mari, this is just a reminder of your appointment on Monday at 10:30 AM.</p>
  <p data-message="in" data-time="10:07 AM">Y</p>
</div>`;

describe('chat piece', () => {
  it('draws the bubbles, chips and times at the scale its width gives', async () => {
    const out = await compose({ html: withStableIds(chat()), width: 1080, height: 1350, brand: 'archy' });
    expect(out.problems).toEqual([]);
    const tag = out.page.match(/<div[^>]*data-kind="product"[^>]*>/)![0];
    expect(tag).toMatch(/data-tone="chat"/);
    expect(tag).toMatch(/data-scale="2\.396"/);
    expect(out.page).toMatch(/data-name="Chip Archy"/);
    expect(out.page).toMatch(/data-name="Message · Inbound"/);
    // 12 px product type at 920 / 384: about 28.8 px; the day and times semibold in light blue on dark.
    expect(out.page).toMatch(/font-size: 28\.8px/);
    expect(out.page).toMatch(/font-weight: 600; font-size: 24\.0px; line-height: 33\.5px; color: var\(--color-blue-tint-200\)/);
  });
  it('sets the day and times in the product grey on a light ground', async () => {
    const out = await compose({ html: withStableIds(chat(' data-on="light"')), width: 1080, height: 1350, brand: 'archy' });
    expect(out.page).toMatch(/font-weight: 600; font-size: 24\.0px; line-height: 33\.5px; color: #334155/);
  });
  it('keeps the message layer ids, so Canvas edits the text in place', async () => {
    const out = await compose({ html: withStableIds(chat()), width: 1080, height: 1350, brand: 'archy' });
    expect(out.page).toMatch(/<div data-node="[a-z0-9]+" data-name="Message"/);
  });
  it('names a chat with no width or no messages', async () => {
    const a = await compose({ html: withStableIds('<div data-piece="chat"><p data-message="out">Hi</p></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(a.problems.join(' ')).toMatch(/needs a width/);
    const b = await compose({ html: withStableIds('<div data-piece="chat" style="width: 600px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(b.problems.join(' ')).toMatch(/no messages/);
  });
  it('renders in Open Sans with no brand-check errors on Navy', async () => {
    const html = `<div data-name="Ground" style="position:absolute; inset:0; background: var(--color-blue-tint-800)"></div>
<h1 data-name="Headline" style="position:absolute; left:80px; top:100px; width:920px; margin:0; font: 600 120px/1.05 var(--font-heading); color: var(--color-white)">They reply Y. You skip the call.</h1>
${chat()}
<div data-piece="logo" style="position:absolute; left:105px; bottom:105px; width:234px"></div>`;
    const checks = await checksFor(1080, 1350, 'archy');
    const comp = await compose({ html: withStableIds(html), width: 1080, height: 1350, brand: 'archy' });
    const drawn = await renderComposition({ page: comp.page, images: comp.images, width: 1080, height: 1350, checks });
    expect(drawn.report.errors.map((e) => e.code)).toEqual([]);
  }, 60_000);
});

describe('chat and the logo', () => {
  it('keeps the logo clear of the bubbles', async () => {
    const html = `<div data-name="Ground" style="position:absolute; inset:0; background: var(--color-blue-tint-800)"></div>
<h1 data-name="Headline" style="position:absolute; left:80px; top:100px; width:920px; margin:0; font: 600 120px/1.05 var(--font-heading); color: var(--color-white)">They reply Y.</h1>
<div data-piece="chat" style="position: absolute; left: 80px; top: 1040px; width: 920px"><p data-message="in" data-time="10:07 AM">Y</p></div>
<div data-piece="logo" style="position:absolute; left:80px; top:1150px; width:234px"></div>`;
    const checks = await checksFor(1080, 1350, 'archy');
    const comp = await compose({ html: withStableIds(html), width: 1080, height: 1350, brand: 'archy' });
    const drawn = await renderComposition({ page: comp.page, images: comp.images, width: 1080, height: 1350, checks });
    expect(drawn.report.errors.map((e) => e.code)).toContain('logo-space');
  }, 60_000);
});
