import { describe, expect, it } from 'vitest';
import { compose, fixCase, sanitize, withStableIds } from '@/lib/compose';
import { MissingRequired, prepareFill } from '@/lib/fill';

// Template files and the brand kit are read from disk; nothing here reaches Supabase.

describe('prepareFill', () => {
  it('fills a template with its sample copy', async () => {
    const plan = await prepareFill({ template: 'booth-invite-photo', format: 'post', slots: {}, fillDefaults: true });
    expect(plan.width).toBe(1080);
    expect(plan.html).toBe('templates/booth-invite-photo/post.html');
  });
  it('checks essential content without drawing (render checks every format before making any)', async () => {
    await expect(prepareFill({ template: 'ae-spotlight', format: 'post', slots: {} }, undefined, true)).rejects.toBeInstanceOf(MissingRequired);
    await expect(prepareFill({ template: 'ae-spotlight', format: 'banner', slots: {} }, undefined, true)).rejects.toThrow(/has no format "banner"/);
    const ok = await prepareFill({ template: 'booth-invite-photo', format: 'post', slots: {}, fillDefaults: true }, undefined, true);
    expect(Object.keys(ok.slots).length).toBeGreaterThan(0);
  });
  it('reads a logo only from the template folders', async () => {
    const ok = await prepareFill({ template: 'booth-invite-photo', format: 'post', slots: { 'logo-partner': '../../brand-kit/archy/logo.svg' }, fillDefaults: true });
    expect(String(ok.fill.values['logo-partner'])).toMatch(/^data:image\/svg\+xml;base64,/);
    for (const v of ['../../package.json', '../../.env.local', '../../lib/fill.ts']) {
      await expect(prepareFill({ template: 'booth-invite-photo', format: 'post', slots: { 'logo-partner': v }, fillDefaults: true })).rejects.toThrow(/Unknown logo/);
    }
  });
});

const ids = (page: string) => [...page.matchAll(/data-name="([^"]+)"[^>]*data-node="(x[0-9a-z]+)"|data-node="(x[0-9a-z]+)"[^>]*data-name="([^"]+)"/g)]
  .map((m) => [m[1] ?? m[4], m[2] ?? m[3]]);

describe('compose', () => {
  const piece = (icon: string) => `<div data-name="Ground" style="position:absolute; inset:0; background: var(--color-royal-blue-500)"></div>
<span data-icon="${icon}" style="width:48px; height:48px"></span>
<h1 data-name="Headline" style="font-size:80px">Hello</h1>
<p data-name="Subline">World</p>`;

  it('keeps layer ids when an icon is unknown, so saved edits stay on their layers', async () => {
    const good = await compose({ html: piece('Calendar03Icon'), width: 1080, height: 1350, brand: 'archy' });
    const bad = await compose({ html: piece('NoSuchIcon'), width: 1080, height: 1350, brand: 'archy' });
    expect(good.problems).toEqual([]);
    expect(bad.problems[0]).toMatch(/Unknown icon "NoSuchIcon"/);
    const want = Object.fromEntries(ids(good.page));
    expect(want.Headline).toBeDefined();
    expect(Object.fromEntries(ids(bad.page))).toMatchObject({ Headline: want.Headline, Subline: want.Subline });
  });

  it('with stable ids, the kit\'s drawings never move the ids of the layers Claude wrote', async () => {
    const page = async (extra: string) => (await compose({ html: withStableIds(`${extra}${piece('Calendar03Icon')}`), width: 1080, height: 1350, brand: 'archy' })).page;
    const plain = Object.fromEntries(ids(await page('')));
    const withMascot = Object.fromEntries(ids(await page('<div data-piece="mascot" data-name="Mascot" style="width:300px"></div><div data-piece="logo" style="width:200px"></div>')));
    // Two more layers of its own (mascot, logo) come first: Claude's later layers shift by exactly two, not by the drawings' parts.
    const n = (v: string) => parseInt(v.slice(1), 36);
    expect(n(withMascot.Headline) - n(plain.Headline)).toBe(2);
    expect(n(withMascot.Subline) - n(plain.Subline)).toBe(2);
    const bad = Object.fromEntries(ids((await compose({ html: withStableIds(piece('NoSuchIcon')), width: 1080, height: 1350, brand: 'archy' })).page));
    expect(bad.Headline).toBe(plain.Headline);
    expect((await page('')).match(/<svg data-node="x[0-9a-z]+i"/)).not.toBeNull();
  });

  it('strips scripts and event handlers from the HTML', async () => {
    const c = await compose({ html: '<div data-name="A" onclick="alert(1)">Hi<script>alert(2)</script></div>', width: 1080, height: 1080, brand: 'archy' });
    expect(c.page).not.toMatch(/onclick|<script>alert/);
  });
});

describe('sanitize', () => {
  it('drops handlers and javascript: links however they are written', () => {
    for (const bad of [
      '<img src="x" onerror="alert(1)">',
      '<img src="x"/onerror="alert(1)">',
      '<img src="x"onerror="alert(1)">',
      "<svg/onload=alert(1)>",
      '<a href="java&#x73;cript:alert(1)">x</a>',
      '<a href="&#106;avascript:alert(1)">x</a>',
      '<a href=" java\tscript:alert(1)">x</a>',
      '<svg><a xlink:href="javascript:alert(1)">x</a></svg>',
      '<svg><animate attributeName="href" to="javascript:alert(1)"/></svg>',
      '<iframe srcdoc="<script>alert(1)</script>"></iframe>',
    ]) {
      const out = sanitize(bad);
      expect(out, bad).not.toMatch(/\bon[a-z]+\s*=|javascript|&#|<animate|<iframe|<script/i);
    }
  });
  it('keeps the design', () => {
    const ok = '<div data-name="Headline" style="color: red">Book a demo — online now</div><img data-image="asset:abc12345" src="https://example.com/a.png">';
    expect(sanitize(ok)).toBe(ok);
  });
});

describe('product elements', () => {
  it('draws an element as it is, sized from its width, with no card around it', async () => {
    const out = await compose({ html: withStableIds('<div data-piece="product" data-element="appointment-card-green" style="position: absolute; left: 100px; top: 600px; width: 758px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(out.problems).toEqual([]);
    expect(out.page).toMatch(/product\/elements\/appointment-card-green\.webp/);
    const tag = out.page.match(/<div[^>]*data-kind="product"[^>]*>/)![0];
    expect(tag).toMatch(/height: 190\.0px/);
    expect(tag).not.toMatch(/border-radius|padding/);
  });
  it('names an unknown element', async () => {
    const out = await compose({ html: withStableIds('<div data-piece="product" data-element="nope" style="width: 400px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(out.problems.join(' ')).toMatch(/Unknown product element "nope"/);
  });
});

describe('product windows', () => {
  it('starts a window at a named region and runs it on to the screen edges', async () => {
    const out = await compose({ html: withStableIds('<div data-piece="product" data-screen="schedule-full-day" data-start="day" style="position: absolute; left: 105px; top: 640px; width: 1700px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(out.problems).toEqual([]);
    const tag = out.page.match(/<div[^>]*data-kind="product"[^>]*>/)![0];
    expect(tag).toMatch(/background-position: -356\.0px -230\.0px/);
    expect(tag).toMatch(/height: 930\.0px/);
    expect(tag).not.toMatch(/padding/);
  });
  it('steers a crop card toward an element or a window', async () => {
    const out = await compose({ html: withStableIds('<div data-piece="product" data-screen="charting" data-crop="10,10,300,200" style="width: 600px"></div>'), width: 1080, height: 1350, brand: 'archy' });
    expect(out.problems.join(' ')).toMatch(/data-element|data-start/);
  });
});

describe('fixCase', () => {
  it('capitalises sentence starts and a lone i, keeping every word', () => {
    expect(fixCase('<div data-name="Quote">“already in bed. just remembered i wanted to check.”</div>')).toEqual({ html: '<div data-name="Quote">“Already in bed. Just remembered I wanted to check.”</div>', count: 3 });
  });
  it('capitalises the first word after a quotation mark set in its own span', () => {
    expect(fixCase('<div data-name="Body"><span style="color: red">“</span>already in bed. two minutes?<span>”</span></div>')).toEqual({ html: '<div data-name="Body"><span style="color: red">“</span>Already in bed. Two minutes?<span>”</span></div>', count: 2 });
  });
  it('leaves web addresses and emails as written', () => {
    const h = '<div data-name="Footer">archy.com · 2 of 4</div><div data-name="Contact">maya@archy.com</div>';
    expect(fixCase(h)).toEqual({ html: h, count: 0 });
  });
  it('leaves the second colour of a headline, brand casing and styles alone', () => {
    const h = '<style>p. a{}</style><div data-name="Headline">Dentists who switch to Archy <span>say it was easy.</span></div><div data-name="Note">iPhone and the i-9 form</div>';
    expect(fixCase(h)).toEqual({ html: h, count: 0 });
  });
});
