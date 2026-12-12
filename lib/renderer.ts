import fs from 'node:fs/promises';
import path from 'node:path';
import type { Browser, BrowserContext } from 'playwright-core';
import type { Edits, PhotoFit, RenderReport, Suggestion } from './canvas-shared';
import { MIME, ORIGIN, prepareFill, type RenderInput } from './fill';
import { ROOT } from './templates';
import { fitLogosToPhotos } from './logo-on-photo';
import { edgeScreensOnLight } from './screen-edge';

export { MissingRequired, prepareFill, type RenderInput } from './fill';

let browserPromise: Promise<Browser> | null = null;
let current: Browser | null = null; // what browserPromise gave, once it did

// One browser per instance, shared by every render on it. Renders that find it gone start one new browser
// together (the first to notice launches it, the others wait for that one).
async function getBrowser(): Promise<Browser> {
  const seen = browserPromise;
  if (seen) {
    // A launch that failed is forgotten (the next render tries again), never kept as this instance's browser.
    const b = await seen.catch(() => null);
    if (b?.isConnected()) return b;
    if (browserPromise !== seen) return getBrowser();
  }
  const launching = (async () => {
    const { chromium } = await import('playwright-core');
    if (process.env.VERCEL || process.env.AWS_LAMBDA_FUNCTION_NAME) {
      const sparticuz = (await import('@sparticuz/chromium')).default;
      // --single-process leaves Chromium unusable once a context closes, which hangs the next
      // request on a reused (warm) function instance.
      const args = sparticuz.args.filter((a: string) => a !== '--single-process');
      return chromium.launch({ executablePath: await sparticuz.executablePath(), args, headless: true });
    }
    // Local: the Chromium downloaded by `npx playwright install chromium`.
    return chromium.launch({ headless: true });
  })();
  browserPromise = launching;
  current = null;
  launching.then((b) => { if (browserPromise === launching) current = b; }, () => { if (browserPromise === launching) browserPromise = null; });
  return launching;
}

// A browser that stopped answering: closed, and the next render starts a new one (unless one already has).
function retire(browser: Browser) {
  if (current === browser) { browserPromise = null; current = null; }
  browser.close().catch(() => {});
}

const fontFiles = new Map<string, Promise<{ body: Buffer; type: string }>>();
function fontshare(url: string) {
  let p = fontFiles.get(url);
  if (!p) {
    p = fetch(url, { signal: AbortSignal.timeout(10_000) }).then(async (r) => {
      if (!r.ok) throw new Error(`Fontshare ${r.status}`);
      return { body: Buffer.from(await r.arrayBuffer()), type: r.headers.get('content-type') ?? 'application/octet-stream' };
    });
    p.catch(() => fontFiles.delete(url));
    fontFiles.set(url, p);
  }
  return p;
}

// A fresh context. A warm instance can hold a dead browser: if it does not answer quickly, a new one starts.
// A browser busy with other renders (formats drawn side by side) is only slow: it gets more time instead,
// since closing it would end those renders too.
async function newContext(options: Parameters<Browser['newContext']>[0]) {
  return withNameHelper(await openContext(options));
}

// Functions handed to page.evaluate run in the page as compiled. Run with tsx (the scripts: warm-previews,
// template review), a named inner function comes wrapped in esbuild's __name helper, which the page does
// not have: every render failed with "__name is not defined". The page gets a do-nothing one.
async function withNameHelper(context: BrowserContext) {
  await context.addInitScript('globalThis.__name = globalThis.__name || ((f) => f);');
  return context;
}

async function openContext(options: Parameters<Browser['newContext']>[0]) {
  const browser = await getBrowser();
  const pending = browser.newContext(options);
  const context = await withTimeout(pending, 5000).catch(() => null);
  if (context) return context;
  if (browser.isConnected() && browser.contexts().length > 0) {
    const late = await withTimeout(pending, 20_000).catch(() => null);
    if (late) return late;
  }
  pending.then((c) => c.close(), () => {});
  retire(browser);
  return (await getBrowser()).newContext(options);
}

// In the page: every image it shows, loaded (or given up on after 15 s, so one stuck image never holds
// the render until the function's limit). Plain code only, no named inner functions: it runs in the page
// as written (a bundler's name helpers are not there).
async function imagesReady(selector: string) {
  await Promise.race([document.fonts.ready, new Promise((r) => setTimeout(r, 10_000))]);
  const urls = new Set<string>();
  for (const el of document.querySelectorAll<HTMLElement>(selector)) {
    const m = getComputedStyle(el).backgroundImage.match(/url\("?(.*?)"?\)/);
    if (m) urls.add(m[1]);
  }
  const waits: Promise<unknown>[] = [];
  for (const u of urls) {
    // decoded too, not only loaded: a large background could still be blank in the screenshot. One that
    // fails or stalls is asked for once more (a storage hiccup in a long run left a design without its art).
    const once = () => new Promise<boolean>((res) => { const t = setTimeout(() => res(false), 12_000); const i = new Image(); i.onload = () => { i.decode().catch(() => null).then(() => { clearTimeout(t); res(true); }); }; i.onerror = () => { clearTimeout(t); res(false); }; i.src = u; });
    waits.push(once().then((ok) => ok || once()));
  }
  for (const i of Array.from(document.images)) {
    if (!i.complete) waits.push(new Promise((res) => { const t = setTimeout(res, 15_000); i.onload = i.onerror = () => { clearTimeout(t); res(null); }; }));
  }
  await Promise.all(waits);
  // let the page paint what just arrived before the screenshot
  await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
}

// The page scripts are read once in production; in dev they are read on every render, so an edit to
// scripts/*.js shows without restarting the server.
const DEV = process.env.NODE_ENV !== 'production';
let fitJs: string | null = null;
let editsJs: string | null = null;

// A component as Claude sees it: what it is, what it says, where it sits and where it aligns.
export type InspectedComp = {
  id: string; kind: string; name: string; parent: string | null; slot?: string; textId?: string; textSlot?: string; iconId?: string;
  text?: string; layout?: string; hidden: boolean; box: { x: number; y: number; w: number; h: number }; alignBox: { x: number; y: number; w: number; h: number; name?: string } | null;
};
let componentsJs: string | null = null;

export type { RenderReport };

export async function render({ template, format, design, theme, slots: given, scale = 1, fillDefaults = false, edits: handEdits = {}, framing, inspect = false, autofix = false, smallerText = false, exploration, capture }: RenderInput) {
  const plan = await prepareFill({ template, format, design, theme, slots: given, fillDefaults, edits: handEdits, smallerText, exploration });
  const { variant, slots, width, height } = plan;
  fitJs = (DEV ? null : fitJs) ?? await fs.readFile(path.join(ROOT, 'scripts', 'fit.js'), 'utf8');
  editsJs = (DEV ? null : editsJs) ?? await fs.readFile(path.join(ROOT, 'scripts', 'edits.js'), 'utf8');

  const t: Record<string, number> = {};
  let t0 = Date.now();
  const mark = (k: string) => { t[k] = Date.now() - t0; t0 = Date.now(); };
  const contextOptions = { viewport: { width, height }, deviceScaleFactor: Math.min(Math.max(scale, 1), 3) };
  const context = await newContext(contextOptions);
  mark('browser');
  try {
    const page = await context.newPage();
    await page.route(`${ORIGIN}/**`, async (route) => {
      const rel = decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, '');
      // An exploration's page is composed, not a file.
      if (plan.page && rel === '__exploration.html') return route.fulfill({ body: plan.page, contentType: 'text/html' });
      const file = path.resolve(ROOT, rel);
      const allowed = ['templates', 'fonts', 'library', 'brand-kit'].some((d) => file.startsWith(path.join(ROOT, d) + path.sep));
      if (!allowed) return route.fulfill({ status: 404 });
      try {
        const body = await fs.readFile(file);
        await route.fulfill({ body, contentType: MIME[path.extname(file)] ?? 'application/octet-stream' });
      } catch {
        await route.fulfill({ status: 404 });
      }
    });
    // DOC's Satoshi comes from Fontshare: fetched once per server instance, not on every render (and a
    // failed fetch is tried again next time instead of the PNG quietly using a fallback font).
    await page.route(/^https:\/\/(api|cdn)\.fontshare\.com\//, async (route) => {
      try {
        const got = await fontshare(route.request().url());
        await route.fulfill({ body: got.body, contentType: got.type, headers: { 'Access-Control-Allow-Origin': '*' } });
      } catch { await route.abort(); }
    });
    await page.goto(`${ORIGIN}/${plan.page ? '__exploration.html' : plan.html}`, { waitUntil: 'load' });
    mark('load');
    await page.addScriptTag({ content: fitJs });
    await page.evaluate(() => document.fonts.ready);

    const report = (await page.evaluate(
      // @ts-expect-error __fill is defined by fit.js inside the page
      (a) => window.__fill(a),
      plan.fill,
    )) as RenderReport;
    // Framing asked for by slot: worked out on the photos as drawn, kept as crop edits (what Canvas shows
    // and reframes), and where each photo sits (for "Generate content around").
    let edits = handEdits;
    let framed: Edits = {};
    let fits: Record<string, { node: string; fit: PhotoFit }> = {};
    const scripted = !!(framing && Object.keys(framing).length);
    if (scripted) {
      await page.addScriptTag({ content: editsJs });
      ({ framed, fits } = (await page.evaluate(frameSlots, framing!)) as { framed: Edits; fits: typeof fits });
      edits = { ...framed, ...handEdits };
    }
    // Inspecting needs edits.js even without edits: it keeps the design's baseline for the Inspector.
    if (Object.keys(edits).length || inspect || autofix) {
      if (!scripted) await page.addScriptTag({ content: editsJs });
      // @ts-expect-error __applyEdits is defined by edits.js inside the page
      await page.evaluate(([e, u, i]) => window.__applyEdits(e, u, i), [edits, plan.imageUrls, plan.iconSvgs] as const);
      await page.evaluate(() => document.fonts.ready);
    }
    let inspected: { comps: InspectedComp[]; tokens: Record<string, string>; review: Suggestion[] } | null = null;
    let fixed: Edits | null = null;
    if (inspect || autofix) {
      componentsJs = (DEV ? null : componentsJs) ?? await fs.readFile(path.join(ROOT, 'scripts', 'components.js'), 'utf8');
      await page.addScriptTag({ content: componentsJs });
    }
    if (autofix) {
      // @ts-expect-error __autofix is defined by components.js inside the page
      fixed = (await page.evaluate(([e, r, f, u, i]) => window.__autofix(e, r, f, u, i), [edits, plan.fill.rules, format, plan.imageUrls, plan.iconSvgs] as const)) as Edits;
      await page.evaluate(() => document.fonts.ready);
    }
    if (inspect) {
      // @ts-expect-error __inspect is defined by components.js inside the page
      const seen = (await page.evaluate(() => window.__inspect())) as { comps: InspectedComp[]; tokens: Record<string, string> };
      // @ts-expect-error __review is defined by components.js inside the page
      const review = (await page.evaluate(([e, r, f]) => window.__review(e, r, f), [fixed ?? edits, plan.fill.rules, format] as const)) as Suggestion[];
      inspected = { ...seen, review };
    }
    mark('fit');
    // People lifted over a shade: which layer each went after (null: no shade over the head there).
    // @ts-expect-error __lifts is set by edits.js inside the page
    const lifts = Object.values(edits).some((e) => e?.lift) ? ((await page.evaluate(() => window.__lifts ?? {})) as Record<string, string | null>) : {};

    await page.evaluate(imagesReady, '[style*="background-image"]');
    mark('images');
    // The Archy logo over a photo takes the colour that photo needs (Royal on light, white on dark).
    const logos = await fitLogosToPhotos(page, fixed ?? edits, width);
    if (exploration) await edgeScreensOnLight(page, width);
    const png = await page.locator('body > [data-node]').screenshot({ animations: 'disabled', type: 'png' });
    mark('screenshot');
    const captures = capture ? await photoCaptures(page, capture) : null;
    return { png, captures, report, design: plan.design, theme: plan.theme, variant, slots, width, height, timing: t, inspected, fixed, framed, fits, lifts, logos };
  } finally {
    await context.close();
  }
}

// In the page (edits.js loaded): each framed slot's photos, placed so the focus point sits at the frame's
// centre as far as the photo allows (never leaving a gap at zoom 1 or more).
function frameSlots(framing: Record<string, { focusX?: number; focusY?: number; zoom?: number }>) {
  type W = { __canCrop: (n: Element) => boolean; __photoWindow: (n: Element) => { x: number; y: number; w: number; h: number } };
  const w = window as unknown as W;
  const framed: Record<string, { crop: { x: number; y: number; zoom: number; src?: string } }> = {};
  const fits: Record<string, { node: string; fit: unknown }> = {};
  for (const [slot, f] of Object.entries(framing)) {
    for (const n of document.querySelectorAll<HTMLElement>(`[data-slot="${CSS.escape(slot)}"][data-slot-type="image"]`)) {
      if (!w.__canCrop(n) || !n.dataset.node) continue;
      const { x, y, w: ww, h } = w.__photoWindow(n), iw = +n.dataset.imgW!, ih = +n.dataset.imgH!;
      const zoom = Math.max(0.2, Math.min(5, f.zoom ?? 1));
      const k = Math.max(ww / iw, h / ih) * zoom, bw = iw * k, bh = ih * k;
      // As background-position %: where the focus lands at the centre, kept inside what the photo allows.
      const pos = (w0: number, size: number, img: number, focus: number) => {
        const room = size - img;
        if (Math.abs(room) < 0.5) return 50;
        const want = w0 + size / 2 - (focus / 100) * img;
        return Math.max(0, Math.min(100, ((want - w0) / room) * 100));
      };
      const cx = pos(x, ww, bw, f.focusX ?? 50), cy = pos(y, h, bh, f.focusY ?? 50);
      // Plain code only: this function runs in the page as written (no bundler helpers in scope).
      const crop: { x: number; y: number; zoom: number; src?: string } = { x: +cx.toFixed(2), y: +cy.toFixed(2), zoom: +zoom.toFixed(3) };
      if (n.dataset.slotSrc) crop.src = n.dataset.slotSrc;
      framed[n.dataset.node] = { crop };
      if (!fits[slot]) fits[slot] = { node: n.dataset.node, fit: { W: { x, y, w: ww, h }, iw, ih, bw, bh, px: x + (ww - bw) * (cx / 100), py: y + (h - bh) * (cy / 100) } };
    }
  }
  return { framed, fits };
}

function withTimeout<T>(p: Promise<T>, ms: number): Promise<T> {
  return Promise.race([p, new Promise<T>((_, reject) => setTimeout(() => reject(new Error('timeout')), ms))]);
}


// ---- The photo map of a piece (archyphoto for a piece, lib/archybot) ----
// The page drawn three more times with the photo layer `sel` black, white, and black with every text
// hidden; the photo service reads from them where the photo shows clean, where text and the logo sit,
// and what covers it. Taken at the page's own size (scale 1), with `frame`: the layer's box on the page.
export type PhotoCaptures = { black: string; white: string; black_notext: string; frame: { x: number; y: number; width: number; height: number } };
async function photoCaptures(page: import('playwright-core').Page, sel: string): Promise<PhotoCaptures> {
  const fill = (c: '#000' | '#fff') => `${sel} { background-image: none !important; background-color: ${c} !important; }
img${sel}, ${sel} img, ${sel} video, ${sel} canvas, ${sel} svg image { filter: brightness(0)${c === '#fff' ? ' invert(1)' : ''} !important; opacity: 1 !important; }`;
  const noText = `* { color: transparent !important; -webkit-text-fill-color: transparent !important; text-shadow: none !important; caret-color: transparent !important; }
svg text, svg tspan { fill: transparent !important; stroke: transparent !important; }`;
  const artboard = page.locator('body > [data-node]');
  const shot = async (css: string) => {
    const tag = await page.addStyleTag({ content: css });
    await page.waitForTimeout(150);
    const png = await artboard.screenshot({ animations: 'disabled', type: 'png' });
    await tag.evaluate((n) => (n as Element).remove());
    return png.toString('base64');
  };
  const frame = await page.evaluate((s) => {
    const el = document.querySelector(s), root = document.querySelector('body > [data-node]');
    if (!el || !root) return null;
    const r = el.getBoundingClientRect(), o = root.getBoundingClientRect();
    return { x: r.left - o.left, y: r.top - o.top, width: r.width, height: r.height };
  }, sel);
  if (!frame || frame.width < 10 || frame.height < 10) throw new Error('That photo layer is not on the design (or too small to fill).');
  return { black: await shot(fill('#000')), white: await shot(fill('#fff')), black_notext: await shot(fill('#000') + '\n' + noText), frame };
}

// ---- Explorations (lib/compose.ts): a page Claude wrote in the brand kit, drawn and checked ----

let exploreJs: string | null = null;

export type ExploreIssue = { layer: string | null; code: string; message: string };
export type ExploreReport = { ok: boolean; errors: ExploreIssue[]; warnings: ExploreIssue[] };
export type ExploreChecks = { maskW: number; maskH: number; safe: { x: number; y: number; w: number; h: number }; palette: string[]; fonts: string[]; minText: number; minLogo: number; minHeadline: number; roomHeadline: number; smallText: number; maxGap: number; holeWarn: number; holeError: number; bigPhoto: number; document?: boolean; maxWords?: number };

// The page is cut off from everything but the kit, the fonts and the images it was given.
export async function renderComposition({ page: html, images, width, height, scale = 1, checks }: { page: string; images: string[]; width: number; height: number; scale?: number; checks: ExploreChecks }) {
  exploreJs = (DEV ? null : exploreJs) ?? await fs.readFile(path.join(ROOT, 'scripts', 'explore-check.js'), 'utf8');
  const context = await newContext({ viewport: { width, height }, deviceScaleFactor: Math.min(Math.max(scale, 1), 3) });
  try {
    const page = await context.newPage();
    const allowed = new Set(images);
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (url === `${ORIGIN}/__exploration.html`) return route.fulfill({ body: html, contentType: 'text/html' });
      if (url.startsWith(`${ORIGIN}/`)) {
        const file = path.resolve(ROOT, decodeURIComponent(new URL(url).pathname).replace(/^\/+/, ''));
        if (!['fonts', 'library', 'brand-kit'].some((d) => file.startsWith(path.join(ROOT, d) + path.sep))) return route.fulfill({ status: 404 });
        try { return route.fulfill({ body: await fs.readFile(file), contentType: MIME[path.extname(file)] ?? 'application/octet-stream' }); } catch { return route.fulfill({ status: 404 }); }
      }
      if (allowed.has(url)) return route.continue();
      return route.abort();
    });
    await page.goto(`${ORIGIN}/__exploration.html`, { waitUntil: 'load' });
    await page.evaluate(imagesReady, '[data-image], [data-kind="product"], [data-figure]');
    // The logo over a photo takes the colour that photo needs, before the checks read its contrast.
    await fitLogosToPhotos(page, {}, width);
    // A product screen on a white or Ice ground gets its subtle grey edge.
    await edgeScreensOnLight(page, width);
    await page.addScriptTag({ content: exploreJs });
    const seen = (await page.evaluate((o) => (window as unknown as { __exploreCheck: (o: unknown) => unknown }).__exploreCheck(o), checks)) as {
      errors: ExploreIssue[]; warnings: ExploreIssue[]; texts: SeenText[];
    };
    const artboard = page.locator('body > [data-node="root"]');
    // Contrast on the pixels behind each text: the text drawn transparent, the ground read where it sits.
    await page.evaluate(() => (window as unknown as { __hideText: (on: boolean) => void }).__hideText(true));
    const ground = await artboard.screenshot({ animations: 'disabled', type: 'png' });
    await page.evaluate(() => (window as unknown as { __hideText: (on: boolean) => void }).__hideText(false));
    const { issues: contrast, calm } = await contrastIssues(ground, seen.texts, width, checks.smallText);
    const png = await artboard.screenshot({ animations: 'disabled', type: 'png' });
    // A calm, even part of the photo that already reads (a dark sky, the inside of a mouth) is its own scrim.
    const onCalm = (e: ExploreIssue) => e.code === 'scrim' && calm.some((t) => t.layer === e.layer && e.message.includes(`"${t.text.slice(0, 40)}"`));
    const errors = [...seen.errors.filter((e) => !onCalm(e)), ...contrast];
    // A headline set in a calm area of the photo is as big as that area allows, not its column.
    const calmLayers = new Set(seen.errors.filter(onCalm).map((e) => e.layer));
    const warnings = seen.warnings.filter((w) => !(w.code === 'headline-room' && calmLayers.has(w.layer)));
    return { png, report: { ok: errors.length === 0, errors, warnings } as ExploreReport };
  } finally {
    await context.close();
  }
}

// WCAG contrast of each text against the ground under it, at its worst tenth (a photo or a texture is
// not one colour). Under 3:1 is refused; small text needs 4.5:1. `calm`: the texts whose ground is even
// (all but its lightest and darkest 2% within 2:1: a soft gradient is calm, a tooth or an edge is not) and
// reads at its size's contrast at its worst.
type Box = { x: number; y: number; w: number; h: number };
type SeenText = { layer: string; text: string; box: Box; lines?: Box[]; color: number[] | null; size: number };
async function contrastIssues(png: Buffer, texts: SeenText[], width: number, smallText: number): Promise<{ issues: ExploreIssue[]; calm: SeenText[] }> {
  const sharp = (await import('sharp')).default;
  const { data, info } = await sharp(png).removeAlpha().raw().toBuffer({ resolveWithObject: true });
  const k = info.width / width;
  const lum = (r: number, g: number, b: number) => {
    const f = (v: number) => { v /= 255; return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4; };
    return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b);
  };
  const out: ExploreIssue[] = [];
  const calm: SeenText[] = [];
  for (const t of texts) {
    if (!t.color) continue;
    const x0 = Math.max(0, Math.floor(t.box.x * k)), y0 = Math.max(0, Math.floor(t.box.y * k));
    const x1 = Math.min(info.width, Math.ceil((t.box.x + t.box.w) * k)), y1 = Math.min(info.height, Math.ceil((t.box.y + t.box.h) * k));
    if (x1 <= x0 || y1 <= y0) continue;
    const step = Math.max(1, Math.round(Math.sqrt(((x1 - x0) * (y1 - y0)) / 4000)));
    const ground: number[][] = [];
    for (let y = y0; y < y1; y += step) for (let x = x0; x < x1; x += step) { const i = (y * info.width + x) * 3; ground.push([data[i], data[i + 1], data[i + 2]]); }
    if (!ground.length) continue;
    // A see-through text colour lands on the ground: blend it over the ground's middle tone.
    const mid = ground.map((c) => lum(c[0], c[1], c[2])).sort((a, b) => a - b)[Math.floor(ground.length / 2)];
    const midPx = ground.find((c) => lum(c[0], c[1], c[2]) === mid) ?? ground[0];
    const a = t.color[3] ?? 1;
    const ink = [0, 1, 2].map((i) => a * t.color![i] + (1 - a) * midPx[i]);
    const li = lum(ink[0], ink[1], ink[2]);
    const ratios = ground.map((c) => { const lg = lum(c[0], c[1], c[2]); return (Math.max(li, lg) + 0.05) / (Math.min(li, lg) + 0.05); }).sort((x, y) => x - y);
    const worst = ratios[Math.floor(ratios.length * 0.1)];
    const need = t.size < smallText ? 4.5 : 3;
    // Calm is read under the lines' letters (not the corners of a ragged block), at a finer step.
    const lums: number[] = [];
    for (const b of t.lines?.length ? t.lines : [t.box]) {
      const lx0 = Math.max(0, Math.floor(b.x * k)), ly0 = Math.max(0, Math.floor(b.y * k));
      const lx1 = Math.min(info.width, Math.ceil((b.x + b.w) * k)), ly1 = Math.min(info.height, Math.ceil((b.y + b.h) * k));
      const st = Math.max(1, Math.round(Math.sqrt(((lx1 - lx0) * (ly1 - ly0)) / 3000)));
      for (let y = ly0; y < ly1; y += st) for (let x = lx0; x < lx1; x += st) { const i = (y * info.width + x) * 3; lums.push(lum(data[i], data[i + 1], data[i + 2])); }
    }
    lums.sort((x, y) => x - y);
    // Nearly all of it: a few teeth or an edge under a line of copy make it not calm.
    const lo = lums[Math.floor(lums.length * 0.02)], hi = lums[Math.min(lums.length - 1, Math.floor(lums.length * 0.98))];
    if ((hi + 0.05) / (lo + 0.05) < 2 && worst >= need) calm.push(t);
    if (worst < need && t.size === 999) out.push({ layer: t.layer, code: 'contrast', message: `The Archy logo is hard to see: contrast ${worst.toFixed(1)}:1 with what is behind it (needs 3:1). Use data-on="light" on a light ground, or move it onto a solid area or a shade.` });
    else if (worst < need) out.push({ layer: t.layer, code: 'contrast', message: `"${t.text.slice(0, 40)}" is hard to read: contrast ${worst.toFixed(1)}:1 with what is behind it (needs ${need}:1). Change its colour, or put it on a solid ground or a shade.` });
  }
  return { issues: out, calm };
}

// Paper sizes a document's pages can print at, by the page's proportions (CSS px at 96 per inch).
const PAPER = [{ name: 'letter', w: 816, h: 1056 }, { name: 'a4', w: 794, h: 1123 }];

// A document as one PDF: its pages (each an exploration page from lib/compose.ts, same size) one after
// another, text kept as text (selectable, sharp at any zoom). Pages in letter or A4 proportions print at
// that paper size; any other size (a 16:9 slide) keeps its own.
/** In the page: text that is a web address (archy.com, www.…, https://…) or an email becomes a link
 *  that looks like the text around it. Runs inside Chromium. */
function linkify() {
  const re = /\b((?:https?:\/\/)?(?:www\.)?[a-z0-9-]+(?:\.[a-z0-9-]+)*\.(?:com|org|net|io|co|us|dental|health|app)(?:\/[^\s<>"')]*)?|[\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi;
  const walker = document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT);
  const texts: Text[] = [];
  for (let t = walker.nextNode(); t; t = walker.nextNode()) if (!t.parentElement?.closest('a, svg, style, script') && new RegExp(re.source, 'i').test(t.textContent ?? '')) texts.push(t as Text);
  for (const t of texts) {
    const frag = document.createDocumentFragment();
    let last = 0;
    const s = t.textContent ?? '';
    for (const m of s.matchAll(re)) {
      const word = m[0].replace(/[.,;:]+$/, '');
      frag.append(s.slice(last, m.index));
      const a = document.createElement('a');
      a.href = word.includes('@') && !/^https?:/i.test(word) ? `mailto:${word}` : /^https?:/i.test(word) ? word : `https://${word}`;
      a.textContent = word;
      a.style.cssText = 'color: inherit; text-decoration: none';
      frag.append(a);
      last = (m.index ?? 0) + word.length;
    }
    frag.append(s.slice(last));
    t.replaceWith(frag);
  }
}

export async function renderDocumentPdf(pages: { page: string; images: string[] }[], width: number, height: number): Promise<Buffer> {
  if (!pages.length) throw new Error('The document has no pages.');
  const paper = PAPER.find((p) => Math.abs(p.w / p.h - width / height) < 0.01);
  const zoom = paper ? paper.w / width : 1;
  const size = paper ? `${paper.w}px ${paper.h}px` : `${width}px ${height}px`;
  // Every page shares the kit's head (fonts, tokens, textures): the first page's, then each page's artboard.
  const head = pages[0].page.slice(0, pages[0].page.indexOf('<body>'));
  const bodies = pages.map((p) => p.page.slice(p.page.indexOf('<body>') + 6, p.page.lastIndexOf('</body>')));
  const html = `${head.replace('</head>', `<style>@page { size: ${size}; margin: 0; } .__page { zoom: ${zoom}; break-after: page; overflow: hidden; } .__page:last-child { break-after: auto; } html, body { -webkit-print-color-adjust: exact; print-color-adjust: exact; }</style></head>`)}<body>${bodies.map((b) => `<div class="__page">${b}</div>`).join('')}</body></html>`;
  const context = await newContext({ viewport: { width, height } });
  try {
    const page = await context.newPage();
    const allowed = new Set(pages.flatMap((p) => p.images));
    await page.route('**/*', async (route) => {
      const url = route.request().url();
      if (url === `${ORIGIN}/__document.html`) return route.fulfill({ body: html, contentType: 'text/html' });
      if (url.startsWith(`${ORIGIN}/`)) {
        const file = path.resolve(ROOT, decodeURIComponent(new URL(url).pathname).replace(/^\/+/, ''));
        if (!['fonts', 'library', 'brand-kit'].some((d) => file.startsWith(path.join(ROOT, d) + path.sep))) return route.fulfill({ status: 404 });
        try { return route.fulfill({ body: await fs.readFile(file), contentType: MIME[path.extname(file)] ?? 'application/octet-stream' }); } catch { return route.fulfill({ status: 404 }); }
      }
      if (allowed.has(url)) return route.continue();
      return route.abort();
    });
    await page.goto(`${ORIGIN}/__document.html`, { waitUntil: 'load' });
    await page.evaluate(imagesReady, '[data-image], [data-texture]');
    // Web addresses and emails written in the copy open from the PDF (they keep their look).
    await page.evaluate(linkify);
    await page.emulateMedia({ media: 'screen' });
    return Buffer.from(await page.pdf({ printBackground: true, preferCSSPageSize: true }));
  } finally {
    await context.close().catch(() => {});
  }
}

// ---- Where a photo will sit: its window in each format and the part of it left clean ----
// Measured on the design as it will print (the copy given, sample photos), before a placeholder is made,
// so the photo is composed for its space: what covers it (a pixel fade, a label, the logo, the CTA) and how
// each format crops it. clean: [left, top, right, bottom] as fractions of the window.
export type PhotoSpace = { format: string; w: number; h: number; clean: number[] };
export async function photoSpaces(input: { template: string; formats: string[]; design?: string | null; theme?: string | null; slots: Record<string, string | null>; only: string[] }): Promise<Record<string, PhotoSpace[]>> {
  const out: Record<string, PhotoSpace[]> = {};
  fitJs = (DEV ? null : fitJs) ?? await fs.readFile(path.join(ROOT, 'scripts', 'fit.js'), 'utf8');
  await Promise.all(input.formats.map(async (format) => {
    const given = Object.fromEntries(Object.entries(input.slots).filter(([k, v]) => v && !input.only.includes(k)));
    const plan = await prepareFill({ template: input.template, format, design: input.design ?? undefined, theme: input.theme ?? undefined, slots: given, fillDefaults: true });
    const context = await newContext({ viewport: { width: plan.width, height: plan.height } });
    try {
      const page = await context.newPage();
      await page.route(`${ORIGIN}/**`, async (route) => {
        const file = path.resolve(ROOT, decodeURIComponent(new URL(route.request().url()).pathname).replace(/^\/+/, ''));
        if (!['templates', 'fonts', 'library', 'brand-kit'].some((d) => file.startsWith(path.join(ROOT, d) + path.sep))) return route.fulfill({ status: 404 });
        try { await route.fulfill({ body: await fs.readFile(file), contentType: MIME[path.extname(file)] ?? 'application/octet-stream' }); } catch { await route.fulfill({ status: 404 }); }
      });
      await page.goto(`${ORIGIN}/${plan.html}`, { waitUntil: 'load' });
      await page.addScriptTag({ content: fitJs! });
      await page.evaluate(() => document.fonts.ready);
      // @ts-expect-error __fill is defined by fit.js inside the page
      await page.evaluate((a) => window.__fill(a), plan.fill);
      const got = (await page.evaluate(`(${MEASURE})(${JSON.stringify(input.only)})`)) as Record<string, { w: number; h: number; clean: number[] }>;
      for (const [slot, s] of Object.entries(got)) (out[slot] ??= []).push({ format, ...s });
    } finally {
      await context.close();
    }
  }));
  return out;
}

// In the page: each photo slot's window (clipped by its frames) and the largest band of it nothing covers.
// A string, run as written in the page (a bundled function would carry helpers the page does not have).
const MEASURE = `(only) => {
  const res = {};
  const style = document.createElement('style');
  style.textContent = '* { pointer-events: auto !important; }';
  document.head.appendChild(style);
  for (const slot of only) {
    const n = document.querySelector(\`[data-slot="\${CSS.escape(slot)}"][data-slot-type="image"]\`);
    if (!n) continue;
    const E = n.getBoundingClientRect();
    let V = { left: E.left, top: E.top, right: E.right, bottom: E.bottom };
    for (let p = n.parentElement; p && p !== document.body; p = p.parentElement) {
      const cs = getComputedStyle(p);
      if (/(hidden|clip)/.test(cs.overflow + cs.overflowX + cs.overflowY)) {
        const b = p.getBoundingClientRect();
        V = { left: Math.max(V.left, b.left), top: Math.max(V.top, b.top), right: Math.min(V.right, b.right), bottom: Math.min(V.bottom, b.bottom) };
      }
    }
    const w = V.right - V.left, h = V.bottom - V.top;
    if (w < 2 || h < 2) continue;
    const N = 24;
    const ok = [];
    for (let j = 0; j < N; j++) {
      ok.push([]);
      for (let i = 0; i < N; i++) {
        // Covered when something above the photo paints there (an image, a fill, text, a mark); a shade
        // (a gradient) or an empty box over it leaves it seen.
        let clean = true;
        for (const el of document.elementsFromPoint(V.left + ((i + 0.5) / N) * w, V.top + ((j + 0.5) / N) * h)) {
          if (el === n || n.contains(el) || el.contains(n)) break;
          const cs = getComputedStyle(el);
          const img = cs.backgroundImage !== 'none' && !/^(linear|radial)-gradient/.test(cs.backgroundImage);
          const fill = !/rgba\\(0, 0, 0, 0\\)|transparent/.test(cs.backgroundColor);
          const text = [...el.childNodes].some((c) => c.nodeType === 3 && c.textContent.trim());
          if (img || fill || text || /^(svg|img|canvas|path|g)$/i.test(el.tagName)) { clean = false; break; }
        }
        ok[j].push(clean);
      }
    }
    const longest = (flags) => {
      let best = [0, flags.length], start = -1, len = 0;
      flags.forEach((f, k) => {
        if (f) { if (start < 0) start = k; if (k - start + 1 > len) { len = k - start + 1; best = [start, k + 1]; } } else start = -1;
      });
      return len ? best : [0, flags.length];
    };
    const [t, b] = longest(ok.map((r) => r.filter(Boolean).length >= N * 0.7));
    const [l, r] = longest(Array.from({ length: N }, (_, i) => ok.slice(t, b).filter((row) => row[i]).length >= (b - t) * 0.7));
    res[slot] = { w: Math.round(w), h: Math.round(h), clean: [l / N, t / N, r / N, b / N].map((x) => +x.toFixed(3)) };
  }
  style.remove();
  return res;
}`;

// ---- A Google Doc or deck as Claude can look at it ----
// Google's own PDF export drawn with pdf.js inside the shared Chromium (no canvas package on the server),
// every page side by side on one grey sheet: what the requester will see, so the agent can check it.
const PDFJS = path.join(ROOT, 'node_modules/pdfjs-dist/build');
/** The sheet, and per page how far down its drawing reaches inside `band` (fractions of the page height,
 *  [top, bottom]): 0 at the band's top, 1 at its bottom. Text and pictures count alike. */
export async function pdfContactSheet(pdf: Uint8Array, opts: { cols?: number; width?: number; maxPages?: number; band?: [number, number] } = {}): Promise<{ image: Buffer; ink: number[] } | null> {
  const [lib, worker] = await Promise.all([fs.readFile(path.join(PDFJS, 'pdf.min.mjs'), 'utf8'), fs.readFile(path.join(PDFJS, 'pdf.worker.min.mjs'), 'utf8')]).catch(() => [null, null]);
  if (!lib || !worker) return null;
  const context = await newContext({ viewport: { width: 800, height: 600 } });
  try {
    const page = await context.newPage();
    await page.setContent('<!doctype html><html><body style="margin:0"></body></html>');
    const got = await page.evaluate(async ({ lib, worker, data, cols, width, maxPages, band }) => {
      const url = (code: string) => URL.createObjectURL(new Blob([code], { type: 'text/javascript' }));
      const pdfjs = await import(/* webpackIgnore: true */ url(lib));
      pdfjs.GlobalWorkerOptions.workerSrc = url(worker);
      const doc = await pdfjs.getDocument({ data: Uint8Array.from(atob(data), (c) => c.charCodeAt(0)) }).promise;
      const n = Math.min(doc.numPages, maxPages);
      const gap = 12, tile = Math.floor((width - gap * (cols + 1)) / cols);
      const canvases: HTMLCanvasElement[] = [];
      const ink: number[] = [];
      for (let i = 1; i <= n; i++) {
        const p = await doc.getPage(i);
        const vp = p.getViewport({ scale: tile / p.getViewport({ scale: 1 }).width });
        const c = document.createElement('canvas');
        c.width = Math.round(vp.width); c.height = Math.round(vp.height);
        const g = c.getContext('2d', { willReadFrequently: true })!;
        await p.render({ canvasContext: g, viewport: vp }).promise;
        canvases.push(c);
        // The lowest row inside the band that is not the page's own ground (its top-left colour).
        const top = Math.round(band[0] * c.height), bottom = Math.round(band[1] * c.height);
        const px = g.getImageData(0, 0, c.width, c.height).data;
        const bg = [px[0], px[1], px[2]];
        let low = top;
        for (let y = bottom; y > top; y--) {
          let hit = 0;
          for (let x = 0; x < c.width; x += 2) { const o = (y * c.width + x) * 4; if (Math.abs(px[o] - bg[0]) + Math.abs(px[o + 1] - bg[1]) + Math.abs(px[o + 2] - bg[2]) > 60) hit++; }
          if (hit > 2) { low = y; break; }
        }
        ink.push((low - top) / Math.max(1, bottom - top));
      }
      const rowH = Math.max(...canvases.map((c) => c.height));
      const rows = Math.ceil(n / cols);
      const sheet = document.createElement('canvas');
      sheet.width = width; sheet.height = rows * rowH + gap * (rows + 1);
      const g = sheet.getContext('2d')!;
      g.fillStyle = '#8a8f99'; g.fillRect(0, 0, sheet.width, sheet.height);
      canvases.forEach((c, i) => g.drawImage(c, gap + (i % cols) * (tile + gap), gap + Math.floor(i / cols) * (rowH + gap)));
      return { url: sheet.toDataURL('image/jpeg', 0.72), ink };
    }, { lib, worker, data: Buffer.from(pdf).toString('base64'), cols: opts.cols ?? 4, width: opts.width ?? 1600, maxPages: opts.maxPages ?? 16, band: opts.band ?? [0, 1] });
    return { image: Buffer.from(got.url.split(',')[1], 'base64'), ink: got.ink };
  } catch (e) {
    console.error('pdfContactSheet:', (e as Error).message);
    return null;
  } finally {
    await context.close().catch(() => {});
  }
}
