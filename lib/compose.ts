import 'server-only';
import { createHash } from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import type { Brand } from './brands';
import type { Edits, FillPlan } from './canvas-shared';
import { ORIGIN, resolveImage } from './fill';
import { UPLOAD_ROUTE } from './upload-links';
import { findAsset } from './asset-ids';
import { getAsset } from './assets';
import { iconMarkup } from './icons';
import { AGENTS, BLEEDS, EXPRESSIONS, EYES, HEAD, POSES, RAISE, bleedBox, mascotSvg, type Agent, type Bleed, type Expression, type MascotGround, type Pose } from './mascot';
import { publicFetch } from './public-fetch';
import { ROOT } from './templates';

// Explorations: a design for a brief no template covers, written by Claude as HTML in the brand kit
// (brand-kit/<brand>/) and drawn by the same renderer. Studio wraps it in the artboard, puts in the real
// logo, icons, textures and images, and scripts/explore-check.js checks it against the brand. A saved
// exploration keeps the HTML Claude wrote (renders.html) under the template id "exploration".

export const EXPLORATION = 'exploration';
export const EXPLORATION_BRANDS: Brand[] = ['archy'];
export const MAX_HTML = 60_000;
export const SIZE = { min: 200, max: 4000 };

// Sky is never a ground (Juan, 2026-10-09): its gradient is left out.
export const TEXTURES = ['navy', 'deep-blue', 'primary', 'royal-blue', 'ice', 'pure-white', 'white', 'mist'] as const;

const kitFile = (brand: Brand, file: string) => path.join(ROOT, 'brand-kit', brand, file);
const cache = new Map<string, Promise<string>>();
const read = (file: string) => {
  if (process.env.NODE_ENV !== 'production') return fs.readFile(file, 'utf8');
  let p = cache.get(file);
  if (!p) { p = fs.readFile(file, 'utf8'); cache.set(file, p); }
  return p;
};

/** The brand kit Claude reads before composing (get_brand_kit). */
export async function brandKit(brand: Brand): Promise<string> {
  if (!EXPLORATION_BRANDS.includes(brand)) throw new Error(`Explorations are for Archy only for now. For ${brand.toUpperCase()}, report the missing template.`);
  // The lessons approved in review (Admin › Lessons) close it: they reach every exploration at once.
  const { learnedSection } = await import('./lessons');
  const [kit, screens, elements, learned] = await Promise.all([read(kitFile(brand, 'kit.md')), productScreens(brand), productElements(brand), learnedSection(brand).catch(() => '')]);
  const list = Object.entries(screens).filter(([, sc]) => !sc.hidden).map(([id, sc]) => `- \`${id}\` (${sc.width}×${sc.height}): ${sc.about}${Object.values(sc.crops ?? {}).some((v) => v.start !== false) ? ` Window starts (data-start): ${Object.entries(sc.crops!).filter(([, v]) => v.start !== false).map(([c, v]) => `\`${c}\` (${v.about})`).join('; ')}.` : ''}`);
  const parts = Object.entries(elements).map(([id, el]) => `- \`${id}\` (${el.width}×${el.height}): ${el.about}`);
  return [kit, parts.length ? `## Product elements available (use these first)\n\n${parts.join('\n')}\n` : '', list.length ? `## Product screens available\n\n${list.join('\n')}\n` : '', learned].filter(Boolean).join('\n\n');
}

// The product (Master - Product in Paper), exported to brand-kit/<brand>/product: whole screens and named
// crops of them, in screen px.
// `hidden`: kept so saved designs still draw, but not offered (an older capture with gaps a newer one fills).
type Screen = { file: string; width: number; height: number; about: string; hidden?: boolean; crops?: Record<string, { box: number[]; about: string; start?: boolean }> };
async function productScreens(brand: Brand): Promise<Record<string, Screen>> {
  try { return JSON.parse(await read(kitFile(brand, 'product.json'))).screens ?? {}; } catch { return {}; }
}
// Elements: single pieces of the product (a card, a message, a table) cut out on transparency, drawn as
// they are, with no frame of their own. Width and height in CSS px.
// `tone`: light (the product's own light surfaces: wants a darker ground), text (dark text on transparency:
// wants a light ground or panel), dark (an x-ray viewer: either).
type Element = { file: string; width: number; height: number; about: string; tone?: 'light' | 'text' | 'dark' };
async function productElements(brand: Brand): Promise<Record<string, Element>> {
  try { return JSON.parse(await read(kitFile(brand, 'product.json'))).elements ?? {}; } catch { return {}; }
}

const esc = (v: string) => v.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

// What never belongs in a design: scripts, frames, forms, outside stylesheets and handlers. The page is
// also cut off from the network (the renderer serves only the kit, the fonts and the resolved images).
export function sanitize(html: string): string {
  return html
    .replace(/<!--[\s\S]*?-->/g, '')
    .replace(/<(script|style|iframe|object|embed|form|template|noscript)\b[\s\S]*?<\/\1\s*>/gi, '')
    .replace(/<\/?(script|style|iframe|object|embed|link|meta|base|form|input|button|textarea|select|template|noscript|html|head|body|animate|set)\b[^>]*>/gi, '')
    // A handler after a space, a slash or a quote (<img src="x"/onerror=…> is a handler too).
    .replace(/[\s/"'](on[a-z]+|srcdoc|formaction)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (m) => (/^["']/.test(m) ? m[0] : ''))
    // A link that is javascript: once its entities and spaces are read (java&#x73;cript:).
    .replace(/\s((?:xlink:)?href|src|action)\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, (m, _a: string, v: string) =>
      /^javascript:/i.test(v.replace(/^["']|["']$/g, '').replace(/&#x([0-9a-f]+);?/gi, (_e, h: string) => String.fromCodePoint(parseInt(h, 16))).replace(/&#(\d+);?/g, (_e, d: string) => String.fromCodePoint(Number(d))).replace(/&[a-z]+;?|[\s\0]/gi, '')) ? '' : m)
    // What an image is (generated, Pixel Tone) is read from Assets, never taken from the HTML.
    .replace(/\sdata-kind\s*=\s*("[^"]*"|'[^']*'|[^\s>]+)/gi, '')
    .replace(/javascript:/gi, '')
    .replace(/@import/gi, '')
    .replace(/expression\s*\(/gi, '(');
}

export type Composition = {
  /** The whole page: the artboard with Claude's HTML, the kit's tokens, fonts and pieces filled in. */
  page: string;
  /** The image URLs the page may load (the renderer lets only these and the kit through). */
  images: string[];
  /** Problems found before drawing (an unknown icon, an image that does not open). */
  problems: string[];
};

// Layer ids. Pieces saved with this mark at the start of their HTML number only the layers Claude wrote,
// before the kit's drawings go in (the logo, icons, the mascot), so a change to a drawing in the kit never
// moves the ids that saved edits point to. Pieces saved before it keep the old numbering (drawings counted).
export const STABLE_IDS = '<!--studio-ids:2-->';
export const withStableIds = (html: string) => (html.trimStart().startsWith(STABLE_IDS) ? html : `${STABLE_IDS}${html}`);
const SVG_PARTS = /^(path|g|circle|rect|line|polyline|polygon|ellipse|defs|clippath|lineargradient|stop|use|mask)$/i;
function numberLayers(html: string): string {
  let n = 0;
  return html.replace(/<([a-z][a-z0-9]*)\b(?![^>]*\bdata-node=)/gi, (m, tag: string) => {
    // A line break is not a layer (it still counts, so ids stay what they were for pieces already edited).
    if (/^br$/i.test(tag)) { n++; return m; }
    return SVG_PARTS.test(tag) ? m : `<${tag} data-node="x${(n++).toString(36)}"`;
  });
}

// Figures in a design's copy, by kind: "$899/mo" and "$899" are the same price; a format that leaves one
// out is shorter, not different. Two formats differ when each has a figure of a kind the other lacks.
const FIGURE = /(\$\s?\d[\d,]*(?:\.\d+)?)|(\d[\d,]*(?:\.\d+)?\s?%)|(\d{1,2}:\d{2})|(\d[\d,]*(?:\.\d+)?)/g;
export function figuresOf(html: string): Record<string, Set<string>> {
  const text = html.replace(/<style[\s\S]*?<\/style>/gi, ' ').replace(/<[^>]+>/g, ' ').replace(/&[a-z#0-9]+;/gi, ' ');
  const out: Record<string, Set<string>> = { price: new Set(), percent: new Set(), time: new Set(), number: new Set() };
  for (const m of text.matchAll(FIGURE)) {
    const [kind, v] = m[1] ? ['price', m[1]] : m[2] ? ['percent', m[2]] : m[3] ? ['time', m[3]] : ['number', m[4]];
    out[kind].add(v.replace(/[\s,]/g, ''));
  }
  return out;
}
export function differingFigures(a: string, b: string): string[] {
  const fa = figuresOf(a), fb = figuresOf(b);
  return Object.keys(fa).flatMap((k) => {
    const onlyA = [...fa[k]].filter((v) => !fb[k].has(v)), onlyB = [...fb[k]].filter((v) => !fa[k].has(v));
    return onlyA.length && onlyB.length ? [`${onlyA.join(', ')} vs ${onlyB.join(', ')}`] : [];
  });
}

/** Each layer's id → its data-name (or its tag), as numbered when the piece is drawn: what an edit points to. */
export function layerNames(html: string): Record<string, string> {
  const out: Record<string, string> = {};
  for (const m of numberLayers(html.replace(STABLE_IDS, '')).matchAll(/<([a-z][a-z0-9]*)\b[^>]*\bdata-node="([^"]+)"[^>]*>/gi)) {
    out[m[2]] = m[0].match(/\bdata-name="([^"]+)"/)?.[1] ?? m[1];
  }
  return out;
}

// The artboard page for one format. `origin` is where the page reads the repo files (the renderer's).
export async function compose(input: { html: string; width: number; height: number; brand: Brand; title?: string }, origin = ORIGIN): Promise<Composition> {
  const { width, height, brand } = input;
  if (!EXPLORATION_BRANDS.includes(brand)) throw new Error(`Explorations are for Archy only for now.`);
  if (input.html.length > MAX_HTML) throw new Error(`The HTML is ${input.html.length} characters; keep it under ${MAX_HTML}.`);
  for (const [k, v] of [['width', width], ['height', height]] as const) {
    if (!Number.isFinite(v) || v < SIZE.min || v > SIZE.max) throw new Error(`The ${k} must be ${SIZE.min}–${SIZE.max} px.`);
  }
  const problems: string[] = [];
  const images = new Set<string>();
  const stable = input.html.trimStart().startsWith(STABLE_IDS);
  let html = sanitize(input.html);
  if (stable) html = numberLayers(html);

  // The logo: the real wordmark, coloured for its ground (white unless data-on="light").
  const logo = (await read(kitFile(brand, 'logo.svg'))).replace('<svg ', '<svg width="100%" height="100%" preserveAspectRatio="xMinYMid meet" style="display:block" ');
  html = html.replace(/<(div|span)\b([^>]*\bdata-piece="logo"[^>]*)>\s*<\/\1>/gi, (_m, tag: string, attrs: string) => {
    const light = /\bdata-on="light"/i.test(attrs);
    const style = (attrs.match(/\bstyle="([^"]*)"/i)?.[1] ?? '').replace(/(^|;)\s*(height|aspect-ratio|color)\s*:[^;]*/gi, '');
    const rest = attrs.replace(/\bstyle="[^"]*"/i, '');
    const name = /\bdata-name=/.test(rest) ? '' : ' data-name="Logo Archy"';
    return `<${tag}${rest}${name} style="${style}; display: block; aspect-ratio: 18 / 7; flex-shrink: 0; color: ${light ? 'var(--color-royal-blue-500)' : 'var(--color-white)'}">${logo}</${tag}>`;
  });

  // Icons by their Hugeicons name, stroked in the layer's colour (stroke 1.5, round caps).
  const iconTags = [...html.matchAll(/<(span|div|i)\b([^>]*\bdata-icon="([A-Za-z0-9]+)"[^>]*)>\s*<\/\1>/g)];
  for (const [whole, tag, attrs, name] of iconTags) {
    const inner = await iconMarkup(name);
    // An icon gone from the set still takes its place (an empty drawing): every later layer keeps its id,
    // so the edits saved on them stay where they were.
    if (!inner) { problems.push(`Unknown icon "${name}" (use a Hugeicons export name, e.g. Calendar03Icon).`); html = html.replace(whole, `<${tag}${attrs}><svg data-missing="icon" viewBox="0 0 24 24" width="100%" height="100%"></svg></${tag}>`); continue; }
    const svg = `<svg viewBox="0 0 24 24" width="100%" height="100%" fill="none" stroke="currentColor" stroke-width="1.5" stroke-linecap="round" stroke-linejoin="round" xmlns="http://www.w3.org/2000/svg">${inner.replace(/stroke-width="[^"]*"/g, 'stroke-width="1.5"')}</svg>`;
    const named = /\bdata-name=/.test(attrs) ? '' : ` data-name="Icon ${name.replace(/Icon$/, '')}"`;
    // With stable ids the drawing takes its holder's id plus "i" (Canvas edits the icon by it).
    const host = stable ? attrs.match(/\bdata-node="([^"]+)"/)?.[1] : undefined;
    html = html.replace(whole, `<${tag}${attrs}${named}>${host ? svg.replace('<svg ', `<svg data-node="${host}i" `) : svg}</${tag}>`);
  }

  // Pixel Dissolve and Pixels Behind (Archy - Brand › Textures › Pixel Effects): the grain as square cells
  // in brand tokens, drawn over a person's lower body (dissolve) or behind a tight headshot (behind).
  html = html.replace(/<(div|span)\b([^>]*\bdata-piece="(pixel-dissolve|pixels-behind)"[^>]*)>\s*<\/\1>/gi, (_m, tag: string, attrs: string, kind: string) => {
    const style = attrs.match(/\bstyle="([^"]*)"/i)?.[1] ?? '';
    const px = (k: string) => Number(style.match(new RegExp(`(?:^|;)\\s*${k}\\s*:\\s*([\\d.]+)px`, 'i'))?.[1]);
    const w = px('width'), h = px('height');
    if (!w || !h) { problems.push(`The ${kind} needs a width and a height in px.`); return ''; }
    const ground = (attrs.match(/\bdata-ground="([a-z-]+)"/i)?.[1] ?? 'royal') as keyof typeof CELL_COLOURS;
    // Cells read as pixels, not noise: 16 px for a dissolve and 20 behind a headshot on a 1080 piece.
    const cell = Number(attrs.match(/\bdata-cell="([\d.]+)"/i)?.[1]) || Math.round((kind === 'pixels-behind' ? 20 : 16) * Math.max(0.5, width / 1080));
    const name = /\bdata-name=/.test(attrs) ? '' : ` data-name="${kind === 'pixel-dissolve' ? 'Pixel Dissolve' : 'Pixels Behind'}"`;
    const colours = kind === 'pixels-behind' ? BEHIND_COLOURS[ground] ?? BEHIND_COLOURS.royal : CELL_COLOURS[ground] ?? CELL_COLOURS.royal;
    return `<${tag}${attrs}${name}>${cells(kind as 'pixel-dissolve' | 'pixels-behind', w, h, cell, colours)}</${tag}>`;
  });

  // Archy the mascot (lib/mascot.ts): the master drawing in one of his four expressions. Off an edge he is
  // placed by Studio (rotated so the antenna points in, about two thirds showing, eyes raised and whole);
  // with data-bleed="none" he stands where the style puts him.
  let mascots = 0;
  for (const [whole, tag, attrs] of [...html.matchAll(/<(div|span)\b([^>]*\bdata-piece="mascot"[^>]*)>\s*<\/\1>/gi)]) {
    const attr = (k: string) => attrs.match(new RegExp(`\\bdata-${k}="([^"]+)"`, 'i'))?.[1];
    // An agent is the full body with the objects of its job; a pose moves his parts. Each brings its face
    // unless one is asked for.
    const agent = attr('agent') as Agent | undefined;
    const pose = attr('pose') as Pose | undefined;
    if (agent && !AGENTS[agent]) { problems.push(`Unknown agent "${agent}" (${Object.keys(AGENTS).join(', ')}).`); html = html.replace(whole, ''); continue; }
    if (pose && !POSES[pose]) { problems.push(`Unknown pose "${pose}" (${Object.keys(POSES).join(', ')}).`); html = html.replace(whole, ''); continue; }
    const expression = (attr('expression') ?? (agent ? AGENTS[agent].face : pose ? POSES[pose].face : 'neutral')) as Expression;
    const bleed = (attr('bleed') ?? 'none') as Bleed;
    const form = attr('form') === 'body' || agent ? 'body' : 'head';
    if (pose && form !== 'body') { problems.push('Poses are for the full-body mascot (data-form="body"); off the top or a side his head stays as drawn.'); html = html.replace(whole, ''); continue; }
    const props = agent ? (await read(kitFile(brand, `mascot/props-${agent}.svg`))).replace(/^[\s\S]*?<svg[^>]*>/, '').replace(/<\/svg>\s*$/, '') : undefined;
    const ground = (attr('ground') ?? 'royal') as MascotGround;
    if (!EXPRESSIONS.includes(expression)) { problems.push(`Unknown mascot expression "${expression}" (${EXPRESSIONS.join(', ')}).`); html = html.replace(whole, ''); continue; }
    if (!BLEEDS.includes(bleed)) { problems.push(`Unknown mascot bleed "${bleed}" (${BLEEDS.join(', ')}).`); html = html.replace(whole, ''); continue; }
    if (form === 'body' && bleed !== 'none' && bleed !== 'bottom') { problems.push('The full-body mascot stands on the piece or rises from the bottom; off the top or a side use his head (data-form="head").'); html = html.replace(whole, ''); continue; }
    const style = attrs.match(/\bstyle="([^"]*)"/i)?.[1] ?? '';
    const sideways = bleed === 'left' || bleed === 'right';
    const w = Number(style.match(/(?:^|;)\s*width\s*:\s*([\d.]+)px/i)?.[1]) || Math.round(sideways ? height * 0.85 : width * 0.64);
    const svg = mascotSvg({ id: `m${mascots++}`, form, expression, ground, raise: bleed !== 'none', pose, look: attr('look') === 'left' ? 'left' : 'right', props: props && `<g data-part="props">${props}</g>` });
    let place: string;
    let eyes: { x: number; y: number }[] = [];
    if (bleed === 'none') {
      place = `${style}; width: ${w}px; aspect-ratio: ${HEAD.w} / ${form === 'body' ? 644 : HEAD.h}`;
    } else {
      const at = Number(attr('at')) || (sideways ? height / 2 : width / 2);
      const b = bleedBox({ bleed, size: w, at, show: Number(attr('show')) || 0.66, artboard: { width, height }, form });
      place = `position: absolute; left: ${b.left.toFixed(1)}px; top: ${b.top.toFixed(1)}px; width: ${b.width.toFixed(1)}px; height: ${b.height.toFixed(1)}px; transform: rotate(${b.rotate}deg)`;
      // His eyes on the artboard: whole, never touched by the trim.
      const k = b.width / HEAD.w, cx = b.left + b.width / 2, cy = b.top + b.height / 2, a = (b.rotate * Math.PI) / 180;
      eyes = EYES.xs.map((ex) => {
        const dx = (ex - HEAD.w / 2) * k, dy = (EYES.y - RAISE - (form === 'body' ? 644 : HEAD.h) / 2) * k;
        return { x: cx + dx * Math.cos(a) - dy * Math.sin(a), y: cy + dx * Math.sin(a) + dy * Math.cos(a) };
      });
      const r = EYES.r * k;
      if (eyes.some((e) => e.x - r < 0 || e.y - r < 0 || e.x + r > width || e.y + r > height)) problems.push(`The mascot's eyes would be cut by the edge: move him along it (data-at) or show more of him (data-show, up to 0.8).`);
    }
    const named = /\bdata-name=/.test(attrs) ? '' : ` data-name="${agent ? `Agent ${agent[0].toUpperCase()}${agent.slice(1)}` : 'Mascot'}"`;
    html = html.replace(whole, `<${tag}${attrs.replace(/\bstyle="[^"]*"/i, '')}${named} data-kind="mascot" style="${place}">${svg}</${tag}>`);
  }

  // The product: a whole screen as a window (it may bleed off the artboard) or a crop of it as a card.
  // Drawn from the kit's export of Master - Product, never redrawn.
  const [screens, elements] = await Promise.all([productScreens(brand), productElements(brand)]);
  // A screen that cannot be drawn leaves an empty layer in its place (not nothing), so later ids hold.
  const missing = (tag: string) => `<${tag} data-missing="product" style="display: none"></${tag}>`;
  for (const [whole, tag, attrs] of [...html.matchAll(/<(div|span)\b([^>]*\bdata-piece="product"[^>]*)>\s*<\/\1>/gi)]) {
    const elementId = attrs.match(/\bdata-element="([a-z0-9-]+)"/i)?.[1];
    if (elementId) {
      // An element: the piece as it is, on transparency, no card, padding or radius of Studio's own.
      const el = elements[elementId];
      if (!el) { problems.push(`Unknown product element "${elementId}". Elements: ${Object.keys(elements).join(', ') || 'none yet'}.`); html = html.replace(whole, missing(tag)); continue; }
      const style = attrs.match(/\bstyle="([^"]*)"/i)?.[1] ?? '';
      const w = Number(style.match(/(?:^|;)\s*width\s*:\s*([\d.]+)px/i)?.[1]);
      if (!w) { problems.push(`The product element "${elementId}" needs a width in px.`); html = html.replace(whole, missing(tag)); continue; }
      const url = `${origin}/brand-kit/${brand}/product/${el.file}`;
      images.add(url);
      const k = w / el.width;
      const look = [`background-image: url(&quot;${esc(url)}&quot;)`, `background-size: 100% 100%`, `background-repeat: no-repeat`, `height: ${(el.height * k).toFixed(1)}px`].join('; ');
      const named = /\bdata-name=/.test(attrs) ? '' : ` data-name="Product ${elementId}"`;
      html = html.replace(whole, `<${tag}${attrs.replace(/\bstyle="[^"]*"/i, '')}${named} data-kind="product" data-tone="${el.tone ?? 'light'}" data-scale="${k.toFixed(3)}" style="${style.replace(/(?:^|;)\s*height\s*:[^;]*/i, '')}; ${look}"></${tag}>`);
      continue;
    }
    const id = attrs.match(/\bdata-screen="([a-z0-9-]+)"/i)?.[1] ?? '';
    const sc = screens[id];
    if (!sc) { problems.push(`Unknown product screen "${id}". Screens: ${Object.keys(screens).join(', ') || 'none yet'}.`); html = html.replace(whole, missing(tag)); continue; }
    const style = attrs.match(/\bstyle="([^"]*)"/i)?.[1] ?? '';
    const w = Number(style.match(/(?:^|;)\s*width\s*:\s*([\d.]+)px/i)?.[1]);
    if (!w) { problems.push(`The product "${id}" needs a width in px.`); html = html.replace(whole, missing(tag)); continue; }
    // data-start: a window that begins at a named region and runs on to the screen's right and bottom
    // edges (bleeding off the artboard), so the product is never cut at random. data-crop (a card of a
    // region, or free x,y,w,h) stays for saved designs only.
    const startRef = attrs.match(/\bdata-start="([a-z0-9-]+)"/i)?.[1];
    if (startRef) {
      const box = sc.crops?.[startRef]?.box;
      if (!box) { problems.push(`Unknown window start "${startRef}" of ${id}. Starts: ${Object.keys(sc.crops ?? {}).join(', ') || 'none'}.`); html = html.replace(whole, missing(tag)); continue; }
      const url = `${origin}/brand-kit/${brand}/product/${sc.file}`;
      images.add(url);
      const k = w / (sc.width - box[0]);
      const radius = Math.round(Math.max(10, 14 * Math.min(width, height) / 1080));
      const look = [`background-color: var(--color-white)`, `background-image: url(&quot;${esc(url)}&quot;)`, `background-size: ${(sc.width * k).toFixed(1)}px auto`, `background-position: ${(-box[0] * k).toFixed(1)}px ${(-box[1] * k).toFixed(1)}px`, `background-repeat: no-repeat`, `border-radius: ${radius}px`, `overflow: hidden`, ...(/(?:^|;)\s*height\s*:/i.test(style) ? [] : [`height: ${((sc.height - box[1]) * k).toFixed(1)}px`])].join('; ');
      const named = /\bdata-name=/.test(attrs) ? '' : ` data-name="Product ${id} · ${startRef}"`;
      html = html.replace(whole, `<${tag}${attrs.replace(/\bstyle="[^"]*"/i, '')}${named} data-kind="product" data-tone="light" data-scale="${k.toFixed(3)}" style="${style}; ${look}"></${tag}>`);
      continue;
    }
    const cropRef = attrs.match(/\bdata-crop="([^"]+)"/i)?.[1];
    if (cropRef) problems.push(`data-crop cuts a piece of a screen into a card; use an element (data-element) for one piece of the product, or a window with data-start for a region.`);
    const crop = cropRef ? (sc.crops?.[cropRef]?.box ?? (/^[\d.]+(,[\d.]+){3}$/.test(cropRef) ? cropRef.split(',').map(Number) : null)) : [0, 0, sc.width, sc.height];
    if (!crop) { problems.push(`Unknown crop "${cropRef}" of ${id}. Crops: ${Object.keys(sc.crops ?? {}).join(', ') || 'none'} (or x,y,w,h in screen px).`); html = html.replace(whole, missing(tag)); continue; }
    const [cx, cy, cw, ch] = crop;
    const url = `${origin}/brand-kit/${brand}/product/${sc.file}`;
    images.add(url);
    const hasHeight = /(?:^|;)\s*height\s*:/i.test(style);
    const radius = Math.round(Math.max(10, 14 * Math.min(width, height) / 1080));
    // A crop is a card: white around the piece of the product, as wide as the corner's curve, so the
    // rounded corners never cut into it (a crop drawn edge to edge lost its bubble's corners) and nothing
    // around the crop shows. A whole screen is a window: drawn to its edges.
    const pad = cropRef ? radius : 0;
    const k = (w - 2 * pad) / cw;
    const size = `${(sc.width * k).toFixed(1)}px auto`, at = `${(-cx * k).toFixed(1)}px ${(-cy * k).toFixed(1)}px`;
    const look = (pad
      // Two layers: the screen, painted only inside the margin, and white across the whole card.
      ? [`box-sizing: border-box`, `padding: ${pad}px`, `background-color: var(--color-white)`, `background-image: url(&quot;${esc(url)}&quot;), linear-gradient(var(--color-white), var(--color-white))`, `background-size: ${size}, auto`, `background-position: ${at}, 0 0`, `background-repeat: no-repeat, no-repeat`, `background-origin: content-box, border-box`, `background-clip: content-box, border-box`]
      : [`background-color: var(--color-white)`, `background-image: url(&quot;${esc(url)}&quot;)`, `background-size: ${size}`, `background-position: ${at}`, `background-repeat: no-repeat`])
      .concat([`border-radius: ${radius}px`, `overflow: hidden`, ...(hasHeight ? [] : [`height: ${(ch * k + 2 * pad).toFixed(1)}px`])]).join('; ');
    const named = /\bdata-name=/.test(attrs) ? '' : ` data-name="Product ${id}${cropRef ? ` · ${cropRef}` : ''}"`;
    html = html.replace(whole, `<${tag}${attrs.replace(/\bstyle="[^"]*"/i, '')}${named} data-kind="product" data-scale="${k.toFixed(3)}" style="${style}; ${look}"></${tag}>`);
  }

  // Images: data-image on a block (its background), or <img src>. asset:, upload: and https values.
  const resolve = async (v: string) => {
    if (v.startsWith('placeholder:')) return `${origin}/library/placeholders/${v.slice(12) === 'person' ? 'person' : 'scene'}.png`;
    if (!/^(asset:|upload:|https:\/\/)/.test(v)) throw new Error(`"${v}" is not an image Studio can open (use asset:<id>, upload:<path> or an https link).`);
    return resolveImage(EXPLORATION, v, origin);
  };
  for (const [whole, before, value, after] of [...html.matchAll(/<([a-z]+\b[^>]*?)\bdata-image="([^"]+)"([^>]*)>/gi)]) {
    try {
      const url = await resolve(value.replace(/&amp;/g, '&'));
      images.add(url);
      // Generated images and Pixel Tone photos are marked: the checks hold them to their own rules.
      const info = await imageInfo(value.replace(/&amp;/g, '&'), url, origin);
      const marks = `${info.kind ? ` data-kind="${info.kind}"` : ''}${info.subject ? ` data-subject="${info.subject.join(',')}" data-mask="${info.mask}" data-iw="${info.w}" data-ih="${info.h}"` : ''}`;
      const attrs = `${before}data-image="${value}"${marks}${after}`;
      const style = attrs.match(/\bstyle="([^"]*)"/i)?.[1];
      const bg = `background-image: url(&quot;${esc(url)}&quot;)`;
      const next = style != null ? attrs.replace(/\bstyle="([^"]*)"/i, `style="$1; ${bg}"`) : `${attrs} style="${bg}"`;
      html = html.replace(whole, `<${next}>`);
    } catch (e) { problems.push((e as Error).message); }
  }
  for (const [whole, value] of [...html.matchAll(/<img\b[^>]*?\bsrc="([^"]+)"[^>]*>/gi)]) {
    try {
      const url = await resolve(value.replace(/&amp;/g, '&'));
      images.add(url);
      html = html.replace(whole, whole.replace(`src="${value}"`, `src="${esc(url)}" data-src="${value}"`));
    } catch (e) { problems.push((e as Error).message); }
  }
  // Any other url() would reach outside the page: only the kit's textures, the images above and references
  // inside the page (the mascot's gradients) draw.
  html = html.replace(/url\(\s*(&quot;|"|'|)(.*?)\1\s*\)/gi, (m, _q: string, u: string) => (u.startsWith('#') || images.has(u.replace(/&amp;/g, '&')) ? m : 'none'));

  // Every layer gets an id (the checks, the Inspector and Canvas address layers by it).
  if (!stable) html = numberLayers(html);
  // A text broken with <br> becomes one text with its line breaks kept, so Canvas reads and edits it
  // as a text (an element child would make it a frame with nothing inside).
  html = html.replace(/<([a-z][a-z0-9]*)(\s[^>]*)?>([^<]*(?:<br\s*\/?>[^<]*)+)<\/\1>/gi, (m, tag: string, attrs = '', body: string) => {
    const lines = body.split(/<br\s*\/?>/i).map((l) => l.replace(/\s+/g, ' ').trim());
    const ws = 'white-space: pre-line';
    const open = /\bstyle="/i.test(attrs) ? attrs.replace(/\bstyle="([^"]*)"/i, (_s: string, st: string) => `style="${st.replace(/;?\s*$/, '')}; ${ws}"`) : `${attrs} style="${ws}"`;
    return `<${tag}${open}>${lines.join('\n')}</${tag}>`;
  });

  const tokens = await read(kitFile(brand, 'tokens.css'));
  const textures = TEXTURES.map((t) => `[data-texture="${t}"] { background-image: url("${origin}/brand-kit/${brand}/textures/${t}.png") !important; background-size: 2000px 2000px !important; background-position: center !important; background-repeat: no-repeat !important; }`).join('\n');
  const root = `width: ${width}px; height: ${height}px; position: relative; overflow: clip; background: var(--color-white)`;
  const page = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${esc(input.title ?? 'Exploration')}</title>
<link rel="stylesheet" href="${origin}/fonts/fonts.css">
<style>
${tokens}
html, body { margin: 0; padding: 0; background: transparent; }
* { box-sizing: border-box; }
[data-node="root"], [data-node="root"] * {
  font-synthesis: none; overflow-wrap: break-word; font-optical-sizing: none;
  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
}
[data-node="root"] { font-family: var(--font-body), system-ui, sans-serif; color: var(--color-blue-tint-800); }
[data-image] { background-repeat: no-repeat; }
${textures}
</style>
</head>
<body>
<div data-node="root" data-name="Exploration · ${width}×${height}" style="${root}">
${html}
</div>
</body>
</html>`;
  return { page, images: [...images], problems };
}

// Safe areas of the formats the kit names (brand-kit/<brand>/kit.md); any other size keeps about 7% of
// its short side.
const SAFE: Record<string, { x: number; y: number; w: number; h: number }> = {
  '1080x1350': { x: 105, y: 105, w: 870, h: 1140 },
  '1080x1080': { x: 105, y: 105, w: 870, h: 870 },
  '1080x1920': { x: 105, y: 250, w: 870, h: 1420 },
  '1200x630': { x: 60, y: 54, w: 1080, h: 522 },
  '1584x396': { x: 72, y: 48, w: 1440, h: 300 },
  '1200x627': { x: 60, y: 54, w: 1080, h: 519 },
  '1200x400': { x: 56, y: 48, w: 1088, h: 304 },
};

/** What the brand check holds one format to (scripts/explore-check.js). */
// `document`: a page of a document (lib/documents.ts) is read up close, like a printed page: body-sized
// type, a smaller logo, and white space at the end of a page is not a hole.
export async function checksFor(width: number, height: number, brand: Brand, document = false) {
  const m = Math.max(40, Math.round(Math.min(width, height) * 0.07));
  const safe = SAFE[`${width}x${height}`] ?? { x: m, y: m, w: width - 2 * m, h: height - 2 * m };
  const tokens = await read(kitFile(brand, 'tokens.css'));
  // Every token hex, and the one sanctioned computed tint (the Ruler on royal blue).
  const palette = [...new Set([...tokens.matchAll(/#[0-9a-f]{6}\b/gi)].map((x) => x[0].toUpperCase()).concat(['#2A5DF6', '#4D77F8']))];
  // Type and logo scale with the piece: its width, but a wide, short banner is read like a post as tall as
  // it is (a 1584×396 banner holds about the type of a 500 px post).
  const s = Math.min(Math.max(Math.min(width, height * 1.25) / 1080, 0.55), 1.5);
  if (document) {
    const d = width / 1275; // a letter page at 150 dpi
    return { maskW: MASK_W, maskH: MASK_H, safe: { x: Math.round(80 * d), y: Math.round(80 * d), w: width - Math.round(160 * d), h: height - Math.round(160 * d) }, palette, fonts: ['Onest', 'Inter'], minText: 16 * d, minLogo: 90 * d, minHeadline: 44 * d, roomHeadline: 64 * d, smallText: 18 * d, maxGap: 220 * d, holeWarn: 0.5, holeError: 0.8, bigPhoto: 0.4, document: true };
  }
  return { maskW: MASK_W, maskH: MASK_H, safe, palette, fonts: ['Onest', 'Inter'], minText: Math.max(14, 18 * s), minLogo: Math.max(110, 200 * s), minHeadline: 110 * s, roomHeadline: 160 * s, smallText: 24 * s, maxGap: 160 * s, holeWarn: 0.22, holeError: 0.3, bigPhoto: 0.25, maxWords: height < 700 ? 30 : 50 };
}

// What an image is, for the checks: an AI image (generated), a Pixel Tone photo (tone) or a person
// without background (cutout: it has no edge to cut across the piece). For a cut-out, where the person
// actually is inside the image (`subject`: left, top, right, bottom as fractions), so the checks can keep
// the copy and the logo clear of the person rather than of a transparent rectangle.
type ImageInfo = { kind: 'generated' | 'tone' | 'cutout' | null; subject?: number[]; mask?: string; w?: number; h?: number };
const infos = new Map<string, Promise<ImageInfo>>();
function imageInfo(v: string, url: string, origin: string): Promise<ImageInfo> {
  let p = infos.get(v);
  if (!p) {
    // A read that failed (a blip, a slow link) is not remembered: the next compose reads it again.
    const read: Promise<ImageInfo> = readImageInfo(v, url, origin).catch(() => { if (infos.get(v) === read) infos.delete(v); return { kind: null }; });
    p = read;
    if (infos.size > 200) infos.delete(infos.keys().next().value!);
    infos.set(v, p);
  }
  return p;
}
async function readImageInfo(v: string, url: string, origin: string): Promise<ImageInfo> {
  let kind: ImageInfo['kind'] = null;
  if (v.startsWith('asset:')) {
    const hit = await findAsset(v.slice(6)).catch(() => null);
    const a = hit ? await getAsset(hit.id).catch(() => null) : null;
    if (a?.kind === 'generated') return { kind: 'generated' };
    if (a?.kind === 'pixel') return { kind: /tone/i.test(a.name) ? 'tone' : null };
    if (a?.kind === 'cutout') kind = 'cutout';
  }
  // The pixels: a placeholder from the library, anything else from its (signed) link. Canvas gets an
  // upload by the app's address, which needs a session: read here by the renderer's signed link.
  if (url.startsWith(`${UPLOAD_ROUTE}/`)) url = await resolveImage(EXPLORATION, v, ORIGIN);
  const body = url.startsWith(`${origin}/library/`)
    ? await fs.readFile(path.join(ROOT, decodeURIComponent(url.slice(origin.length + 1))))
    : /^https:\/\//.test(url) ? await publicFetch(url, { signal: AbortSignal.timeout(15_000) }).then(async (r) => { if (!r.ok) throw new Error(`Image ${r.status}`); return Buffer.from(await r.arrayBuffer()); }) : null;
  if (!body) return { kind };
  const box = await cutoutBox(body);
  return box ? { kind: 'cutout', ...box } : { kind };
}

// The mask's grid: where the person is, cell by cell (MASK_W across, MASK_H down), as hex.
export const MASK_W = 48, MASK_H = 64;

/** A cut-out's subject (where its opaque pixels are, as fractions), its mask and size; null for an opaque image. */
export async function cutoutBox(body: Buffer): Promise<{ subject: number[]; mask: string; w: number; h: number } | null> {
  const sharp = (await import('sharp')).default;
  const meta = await sharp(body).metadata();
  if (!meta.hasAlpha || !meta.width || !meta.height) return null;
  const { data, info } = await sharp(body).ensureAlpha().extractChannel(3).resize({ width: 256, height: 256, fit: 'inside' }).raw().toBuffer({ resolveWithObject: true });
  let l = info.width, t = info.height, r = -1, b = -1, clear = 0;
  for (let y = 0; y < info.height; y++) for (let x = 0; x < info.width; x++) {
    if (data[y * info.width + x] > 32) { if (x < l) l = x; if (x > r) r = x; if (y < t) t = y; if (y > b) b = y; } else clear++;
  }
  // Mostly opaque: a photo with a few transparent pixels, not a cut-out.
  if (r < 0 || clear < info.width * info.height * 0.1) return null;
  const f = (n: number, d: number) => +(n / d).toFixed(3);
  const grid = await sharp(body).ensureAlpha().extractChannel(3).resize(MASK_W, MASK_H, { fit: 'fill' }).raw().toBuffer();
  let bits = '';
  for (let i = 0; i < MASK_W * MASK_H; i += 4) bits += ((grid[i] > 64 ? 8 : 0) | (grid[i + 1] > 64 ? 4 : 0) | (grid[i + 2] > 64 ? 2 : 0) | (grid[i + 3] > 64 ? 1 : 0)).toString(16);
  return { subject: [f(l, info.width), f(t, info.height), f(r + 1, info.width), f(b + 1, info.height)], mask: bits, w: meta.width, h: meta.height };
}

// The cell colours per ground, as in Paper. Pixel Dissolve: light blues on blue and dark grounds, darks on
// light ones. Pixels Behind (BEHIND_COLOURS): three tokens, the darkest lowest.
const CELL_COLOURS = {
  royal: ['--color-blue-tint-300', '--color-white', '--color-sky-blue-400', '--color-blue-tint-200'],
  primary: ['--color-blue-tint-300', '--color-white', '--color-sky-blue-400', '--color-blue-tint-200'],
  navy: ['--color-royal-blue-500', '--color-sky-blue-400', '--color-blue-tint-300', '--color-white'],
  ice: ['--color-blue-tint-800', '--color-royal-blue-500', '--color-sky-blue-400', '--color-blue-tint-300'],
};

// Whole square cells anchored to the bottom edge (the bleed): sparse at the top of the band, denser toward
// the bottom. A fixed pseudo-random pattern, so the same piece always draws the same cells.
const BEHIND_COLOURS = {
  royal: ['--color-blue-tint-800', '--color-primary-blue-600', '--color-sky-blue-400'],
  primary: ['--color-blue-tint-800', '--color-royal-blue-500', '--color-sky-blue-400'],
  navy: ['--color-primary-blue-600', '--color-royal-blue-500', '--color-sky-blue-400'],
  ice: ['--color-blue-tint-800', '--color-royal-blue-500', '--color-blue-tint-300'],
};

function cells(kind: 'pixel-dissolve' | 'pixels-behind', w: number, h: number, cell: number, colours: string[]): string {
  const cols = Math.ceil(w / cell), rows = Math.floor(h / cell);
  const rand = (x: number, y: number, k: number) => { const v = Math.sin(x * 127.1 + y * 311.7 + k * 74.7) * 43758.5453; return v - Math.floor(v); };
  const out: string[] = [];
  for (let r = 0; r < rows; r++) {
    const f = 1 - r / Math.max(1, rows); // r = 0 is the bottom row
    const density = kind === 'pixel-dissolve' ? Math.pow(f, 1.6) : Math.min(1, Math.pow(f, 1.1) * 1.15);
    for (let c = 0; c < cols; c++) {
      if (rand(c, r, 1) > density) continue;
      let colour: string;
      if (kind === 'pixels-behind') {
        // Three bands, darkest lowest, with a little mixing at their edges.
        const band = Math.min(2, Math.floor((1 - f) * 3 + (rand(c, r, 2) - 0.5) * 0.6));
        colour = colours[Math.max(0, band)];
      } else {
        colour = colours[Math.floor(rand(c, r, 3) * colours.length)];
      }
      out.push(`<rect x="${c * cell}" y="${h - (r + 1) * cell}" width="${cell}" height="${cell}" fill="var(${colour})"/>`);
    }
  }
  return `<svg viewBox="0 0 ${w} ${h}" width="${w}" height="${h}" shape-rendering="crispEdges" xmlns="http://www.w3.org/2000/svg" style="display:block">${out.join('')}</svg>`;
}

// An exploration as a fill plan (lib/fill.ts): the page itself instead of a template file, no slots
// (all of its copy and images are layers, changed in Canvas as hand edits), and the edited images and
// icons resolved like a template's.
export async function explorationPlan(input: { html: string; width: number; height: number; brand?: Brand; format: string; edits: Edits }, origin = ORIGIN): Promise<FillPlan> {
  const { width, height, format, edits } = input;
  const comp = await compose({ html: input.html, width, height, brand: input.brand ?? 'archy' }, origin);
  const imageUrls: Record<string, string> = {};
  const iconSvgs: Record<string, string> = {};
  const images = [...new Set(Object.values(edits).flatMap((e) => [e.image, e.lift?.image]).filter(Boolean) as string[])];
  const icons = [...new Set(Object.values(edits).map((e) => e.icon).filter(Boolean) as string[])];
  await Promise.all([
    ...images.map(async (i) => { imageUrls[i] = await resolveImage(EXPLORATION, i, origin); }),
    ...icons.map(async (i) => { const svg = await iconMarkup(i); if (!svg) throw new Error(`Unknown icon: ${i}`); iconSvgs[i] = svg; }),
  ]);
  const key = createHash('sha1').update(input.html).digest('hex').slice(0, 12);
  return {
    template: EXPLORATION, format, design: null, theme: null, variant: null, slots: {}, placeholders: [],
    html: `exploration/${format}-${key}`, page: comp.page, width, height,
    fill: { format, formats: [format], values: {}, rules: { slots: {} }, limits: {} }, imageUrls, iconSvgs,
  };
}

/** All-lowercase is not an Archy voice: the start of every sentence and a lone "i" get their capital,
 *  every word kept. Text is read in order across tags, so the second colour of a two-tone headline
 *  ("…switch to Archy <span>say it was easy.</span>") is not a new sentence; a new named block is. */
export function fixCase(html: string): { html: string; count: number } {
  let count = 0;
  let open = true; // at the start of a sentence
  let raw = false; // inside <style> or <script>
  const up = (c: string) => { count++; return c.toUpperCase(); };
  const out = html.replace(/(<[^>]+>)|([^<]+)/g, (whole, tag: string | undefined, text: string | undefined) => {
    if (tag) {
      if (/^<(style|script)\b/i.test(tag)) raw = true;
      else if (/^<\/(style|script)\b/i.test(tag)) raw = false;
      // A named block or a paragraph starts fresh; inline spans continue the sentence. Scripts and styles are left alone.
      if (/^<(?:div|p|h[1-6]|li)\b[^>]*\bdata-name=/i.test(tag) || /^<(?:p|h[1-6]|li)\b/i.test(tag)) open = true;
      return tag;
    }
    let t = text!;
    if (raw || !t.trim()) return t;
    // Entities stay as they are: only letters change.
    t = t.replace(/(^|[.!?]\s+)([“"'‘(]*)([a-z])(?=[a-z'’-]*(?![A-Za-z]))/g, (m, pre: string, q: string, c: string) => (pre || open ? `${pre}${q}${up(c)}` : m));
    t = t.replace(/(^|[\s“"'(])i(?=[\s'’,.!?;:]|$)/g, (m, pre: string) => { count++; return `${pre}I`; });
    // Punctuation alone (a quotation mark in its own colour span) neither opens nor closes a sentence.
    if (/[A-Za-z0-9]/.test(t)) open = /[.!?][”"’')]*\s*$/.test(t);
    return t;
  });
  return { html: out, count };
}
