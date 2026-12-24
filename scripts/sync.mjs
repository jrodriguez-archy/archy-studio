#!/usr/bin/env node
// Paper template → self-contained HTML per format, with slot annotations.
// Usage: node scripts/sync.mjs templates/<id> [--offline]
//   --offline rebuilds from source/*.json without calling Paper.
import fs from 'node:fs/promises';
import path from 'node:path';
import { call, callJSON } from './paper.mjs';
import { webpAssets } from './webp-assets.mjs';

const dir = path.resolve(process.argv[2] ?? '');
const offline = process.argv.includes('--offline');
const config = JSON.parse(await fs.readFile(path.join(dir, 'template.config.json'), 'utf8'));
const fileId = config.paperFileId;
// discover: find the artboards named `TPL · <family> · <Format> <W×H>` on a page, instead of listing ids.
if (config.discover && !offline) {
  const info = await callJSON('get_basic_info', { fileId });
  const page = info.pages.find((p) => p.name === config.discover.page);
  if (!page) throw new Error(`No page "${config.discover.page}" in the Paper file (pages: ${info.pages.map((p) => p.name).join(', ')}).`);
  const pi = await callJSON('get_basic_info', { fileId, pageId: page.id });
  config.formats = {};
  for (const a of pi.artboards) {
    const parts = a.name.split(' · ');
    if (parts[0] !== 'TPL' || parts.slice(1, -1).join(' · ') !== config.discover.family) continue;
    const label = parts.at(-1);
    config.formats[label.split(' ')[0].toLowerCase()] = { nodeId: a.id, label };
  }
  if (!Object.keys(config.formats).length) throw new Error(`No artboards for ${config.discover.family}`);
  // The event page cover always comes last: it is the extra format, offered after the social ones.
  const ORDER = ['post', 'square', 'stories', 'og', 'cover'];
  const rank = (k) => (ORDER.includes(k) ? ORDER.indexOf(k) : ORDER.length - 1);
  config.formats = Object.fromEntries(Object.entries(config.formats).sort(([a], [b]) => rank(a) - rank(b)));
  await fs.writeFile(path.join(dir, 'template.config.json'), JSON.stringify(config, null, 2) + '\n');
}
// Files are written together at the end (each to a temp name, then moved in place): a sync that stops
// halfway (Paper closed, a timeout) leaves the template as it was, never new pages next to an old manifest.
const staged = new Map();
const stage = (file, data) => staged.set(file, data);
async function writeStaged() {
  for (const [file, data] of staged) await fs.writeFile(`${file}.tmp`, data);
  for (const file of staged.keys()) await fs.rename(`${file}.tmp`, file);
}
const UA = 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/130.0 Safari/537.36';

// ---------- 1. Dump from Paper ----------
// Paper is read eight calls at a time (one at a time took minutes on a big artboard); the nodes are then
// put back in the tree's order, so the files written are the same as before.
const POOL = Number(process.env.PAPER_CONCURRENCY) || 8;
let active = 0;
const queue = [];
async function limited(fn) {
  if (active >= POOL) await new Promise((r) => queue.push(r));
  active++;
  try { return await fn(); } finally { active--; queue.shift()?.(); }
}

async function dump(rootId) {
  const found = {};
  const svgFound = {};
  async function walk(id) {
    const info = await limited(() => callJSON('get_node_info', { fileId, nodeId: id }));
    const node = {
      id, name: info.name, component: info.component, visible: info.isVisible,
      text: info.textContent ?? null, children: [],
    };
    found[id] = node;
    if (info.component === 'SVG') {
      svgFound[id] = await limited(() => call('get_jsx', { fileId, nodeId: id, format: 'inline-styles' }));
      return;
    }
    if (info.childCount > 0) {
      const { children } = await limited(() => callJSON('get_children', { fileId, nodeId: id }));
      node.children = children.map((c) => c.id);
      await Promise.all(node.children.map(walk));
    }
  }
  await walk(rootId);
  const nodes = {}, svgs = {};
  (function order(id) { nodes[id] = found[id]; if (id in svgFound) svgs[id] = svgFound[id]; for (const c of found[id].children) order(c); })(rootId);
  const { styles } = await callJSON('get_computed_styles', { fileId, nodeIds: Object.keys(nodes) });
  const tokensCss = await call('get_tokens', { fileId, format: 'css' });
  return { rootId, nodes, styles, svgs, tokensCss };
}

// ---------- 2. Helpers ----------
// React semantics: a bare number means px, except for these unitless properties.
const UNITLESS = new Set(['opacity', 'zIndex', 'fontWeight', 'lineHeight', 'flex', 'flexGrow', 'flexShrink', 'order',
  'zoom', 'orphans', 'widows', 'columnCount', 'fillOpacity', 'strokeOpacity', 'stopOpacity', 'strokeMiterlimit',
  'aspectRatio', 'animationIterationCount', 'gridRow', 'gridColumn', 'tabSize', 'lineClamp', 'scale']);
const kebab = (s) => s.replace(/^(Webkit|Moz)/, (m) => `-${m.toLowerCase()}`).replace(/[A-Z]/g, (m) => `-${m.toLowerCase()}`);
const esc = (s) => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

// Paper writes face aliases ("Inter-Regular_Medium"); the weight already lives in fontWeight.
function normalizeFontFamily(v) {
  const fams = v.split(',').map((f) => f.trim());
  const keep = fams.filter((f) => !/^"[^"]+[-_][^"]+"$/.test(f) || !fams.some((g) => g !== f && f.startsWith(g.replace(/"$/, ''))));
  return keep.join(', ');
}

function cssText(style, { root = false } = {}) {
  const out = [];
  for (let [k, v] of Object.entries(style)) {
    if (root && ['position', 'left', 'top'].includes(k)) continue;
    if (typeof v === 'number' && !UNITLESS.has(k)) v = `${v}px`;
    if (k === 'fontFamily') v = normalizeFontFamily(v);
    out.push(`${kebab(k)}: ${v}`);
  }
  if (root) out.push('position: relative');
  return out.join('; ');
}

const SVG_CAMEL_OK = new Set(['viewBox', 'preserveAspectRatio', 'gradientUnits', 'gradientTransform', 'patternUnits',
  'patternContentUnits', 'patternTransform', 'clipPathUnits', 'maskUnits', 'maskContentUnits', 'spreadMethod',
  'stdDeviation', 'baseFrequency', 'numOctaves', 'filterUnits', 'primitiveUnits', 'textLength', 'lengthAdjust',
  'startOffset', 'markerWidth', 'markerHeight', 'refX', 'refY', 'pathLength']);

// get_jsx SVG → plain SVG markup. var() in presentation attributes is resolved to the token value.
function svgFromJsx(jsx, tokens, extraAttrs, computedStyle) {
  let s = jsx.trim().replace(/^\(\s*/, '').replace(/\s*\)\s*$/, '');
  let svgStyle = {};
  let first = true;
  // The root <svg> style merges with the computed one; inner elements (a <g> with opacity) keep theirs.
  s = s.replace(/style=\{\{(.*?)\}\}/gs, (_, obj) => {
    const st = Function(`return ({${obj}})`)();
    if (first) { first = false; svgStyle = st; return '__STYLE__'; }
    return `style="${esc(cssText(st))}"`;
  });
  s = s.replace(/\s([a-z]+[A-Z][A-Za-z]*)=/g, (m, a) => (SVG_CAMEL_OK.has(a) ? m : ` ${kebab(a)}=`));
  s = s.replace(/="var\((--[\w-]+)\)"/g, (m, t) => (tokens[t] ? `="${tokens[t]}"` : m));
  s = s.replace(/\{'(\s*)'\}/g, '$1');
  const style = cssText({ ...computedStyle, ...svgStyle });
  s = s.replace('__STYLE__', `style="${esc(style)}" ${extraAttrs}`);
  return s;
}

const urlOf = (bg) => bg?.match(/url\(([^)]+)\)/)?.[1];

// ---------- 3. Build HTML ----------
async function build(key, label, d) {
  const tokens = Object.fromEntries([...d.tokensCss.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map((m) => [m[1], m[2].trim()]));
  const slots = {};
  const optionals = {};

  // Image slots: the photo is the image inside the `slot-image-*` frame; every node showing the same
  // picture (e.g. Stories "Photo Pop-out") is bound to the same slot.
  const imageSlotByUrl = {};
  for (const n of Object.values(d.nodes)) {
    const m = n.name.match(/^slot-image-([\w-]+)/);
    if (!m) continue;
    // Preferred: the image layer itself is named slot-image-<role>. Legacy: a frame holding it.
    const own = urlOf(d.styles[n.id]?.backgroundImage);
    if (own) { imageSlotByUrl[own] = m[1]; continue; }
    const stack = [...n.children];
    while (stack.length) {
      const c = d.nodes[stack.shift()];
      const u = urlOf(d.styles[c.id]?.backgroundImage);
      if (c.component === 'Rectangle' && u) { imageSlotByUrl[u] = m[1]; break; }
      stack.push(...c.children);
    }
  }

  // Localize every image asset.
  const assetMap = {};
  for (const st of Object.values(d.styles)) {
    const u = urlOf(st.backgroundImage);
    if (u && !assetMap[u]) assetMap[u] = `assets/${path.basename(new URL(u).pathname)}`;
  }
  if (!offline) {
    for (const [u, rel] of Object.entries(assetMap)) {
      const dest = path.join(dir, rel);
      try { await fs.access(dest); continue; } catch {}
      const res = await fetch(u, { headers: { 'User-Agent': UA }, signal: AbortSignal.timeout(60_000) });
      if (!res.ok) throw new Error(`Asset ${u}: ${res.status}`);
      await fs.writeFile(dest, Buffer.from(await res.arrayBuffer()));
    }
  }

  function render(id, depth) {
    const n = d.nodes[id];
    // A hidden layer is left out, except a spare optional block (a fifth table row, a sixth list item):
    // it ships hidden and fit.js shows it when its slot is given.
    const spare = !n.visible && /^optional-/.test(n.name);
    if (!n.visible && !spare) return '';
    const st = { ...(d.styles[id] ?? {}) };
    // Its own display is kept (flex, block), so it shows as designed when filled.
    if (spare) { st.spareDisplay = st.display ?? 'block'; st.display = 'none'; }
    const u = urlOf(st.backgroundImage);
    if (u) st.backgroundImage = `url(${assetMap[u]})`;
    const attrs = [`data-node="${id}"`, `data-name="${esc(n.name)}"`];
    if (st.spareDisplay) { attrs.push(`data-spare-display="${st.spareDisplay}"`); delete st.spareDisplay; }
    let m;
    if ((m = n.name.match(/^slot-text-([\w-]+)/))) {
      attrs.push(`data-slot="${m[1]}"`, 'data-slot-type="text"');
      slots[m[1]] = { type: 'text', default: n.text, style: pick(st, ['fontFamily', 'fontSize', 'fontWeight', 'lineHeight', 'letterSpacing']) };
    }
    // An art slot: the graphic the piece shows (the mascot, an illustration), chosen per piece (lib/art.ts).
    // What the design shows is its sample; it stays when nothing is chosen.
    if ((m = n.name.match(/^slot-art-([\w-]+)/))) {
      const role = `art-${m[1]}`;
      attrs.push(`data-slot="${role}"`, 'data-slot-type="art"');
      slots[role] ??= { type: 'art', default: null };
    }
    // An icon slot: the Hugeicons icon of an item (a feature), chosen per piece; empty keeps the design's.
    if ((m = n.name.match(/^slot-icon-([\w-]+)/))) {
      const role = `icon-${m[1]}`;
      attrs.push(`data-slot="${role}"`, 'data-slot-type="icon"');
      slots[role] ??= { type: 'icon', default: null };
    }
    if ((m = n.name.match(/^slot-logo-([\w-]+)/))) {
      const role = `logo-${m[1]}`;
      attrs.push(`data-slot="${role}"`, 'data-slot-type="logo"');
      slots[role] ??= { type: 'logo', default: null };
    }
    // A layer named slot-image-<role> is that slot even when another slot shows the same picture (three
    // speakers with one placeholder); other layers showing a slot's picture follow it by URL.
    const own = u && n.name.match(/^slot-image-([\w-]+)/)?.[1];
    if (u && (own || imageSlotByUrl[u])) {
      const role = `image-${own ?? imageSlotByUrl[u]}`;
      attrs.push(`data-slot="${role}"`, 'data-slot-type="image"');
      slots[role] ??= { type: 'image', default: assetMap[u], nodes: 0 };
      slots[role].nodes++;
    }
    if ((m = n.name.match(/^optional-([\w-]+)/))) {
      attrs.push(`data-optional="${m[1]}"`);
      optionals[m[1]] = { contains: [] };
    }
    const pad = '  '.repeat(depth);
    if (n.component === 'SVG') {
      return pad + svgFromJsx(d.svgs[id], tokens, attrs.join(' '), d.styles[id] ?? {}) + '\n';
    }
    const style = cssText(st, { root: id === d.rootId });
    if (n.component === 'Text') {
      return `${pad}<div ${attrs.join(' ')} style="${esc(style)}">${esc(n.text ?? '')}</div>\n`;
    }
    const kids = n.children.map((c) => render(c, depth + 1)).join('');
    return `${pad}<div ${attrs.join(' ')} style="${esc(style)}">\n${kids}${pad}</div>\n`;
  }

  const body = render(d.rootId, 2);
  // Which slots live inside each optional block (so the renderer knows what removing it means).
  for (const n of Object.values(d.nodes)) {
    const m = n.name.match(/^optional-([\w-]+)/);
    if (!m) continue;
    const stack = [...n.children];
    while (stack.length) {
      const c = d.nodes[stack.shift()];
      const s = c.name.match(/^slot-text-([\w-]+)/);
      if (s) optionals[m[1]].contains.push(s[1]);
      stack.push(...c.children);
    }
  }

  const rootStyle = d.styles[d.rootId];
  // Fonts by brand: Archy's are self-hosted (Inter, Onest); DOC's Satoshi comes from Fontshare, as its
  // licence lets it be used but not redistributed (never commit it).
  const doc = config.brand === 'doc';
  const fontLink = doc ? 'https://api.fontshare.com/v2/css?f[]=satoshi@400,500,700,900&display=block' : '../../fonts/fonts.css';
  const html = `<!doctype html>
<html>
<head>
<meta charset="utf-8">
<title>${esc(config.title)} · ${esc(label)}</title>
<link rel="stylesheet" href="${fontLink}">
<style>
${d.tokensCss.trim()}
html, body { margin: 0; padding: 0; background: transparent; }
* { box-sizing: border-box; }
[data-node="${d.rootId}"], [data-node="${d.rootId}"] * {
  font-synthesis: none; overflow-wrap: anywhere;
${doc ? '' : `  /* Paper does not apply optical sizing (Inter 4 renders at opsz 14 at every size). */
  font-optical-sizing: none;
`}  -webkit-font-smoothing: antialiased; -moz-osx-font-smoothing: grayscale;
}
</style>
</head>
<body>
${body}</body>
</html>
`;
  stage(path.join(dir, `${key}.html`), html);
  return { width: parseInt(rootStyle.width), height: parseInt(rootStyle.height), slots, optionals };
}

function pick(o, keys) {
  return Object.fromEntries(keys.filter((k) => o[k] != null).map((k) => [k, o[k]]));
}

// ---------- main ----------
// Each format of the base template, plus each variant (e.g. "no-photo") as `<format>--<variant>`, plus
// each design × theme combo the requester can choose (`<format>--<design>--<theme>`). The base formats
// are the default combo.
const manifest = { id: config.id, title: config.title, description: config.description, formats: {}, variants: {}, slots: {}, optionals: {} };
const jobs = Object.entries(config.formats).map(([format, f]) => ({ key: format, format, variant: null, ...f }));
for (const [variant, v] of Object.entries(config.variants ?? {})) {
  manifest.variants[variant] = { label: v.label, when: v.when, formats: {} };
  for (const [format, f] of Object.entries(v.formats)) jobs.push({ key: `${format}--${variant}`, format, variant, ...f });
}
if (config.combos) {
  Object.assign(manifest, { designs: config.designs, themes: config.themes, default: config.default, combos: {} });
  for (const [combo, c] of Object.entries(config.combos)) {
    manifest.combos[combo] = { design: c.design, theme: c.theme, formats: {} };
    for (const [format, f] of Object.entries(c.formats)) jobs.push({ key: `${format}--${combo}`, format, combo, ...f });
  }
}
// Every artboard is read from Paper side by side (the calls share one pool), then built in order.
const dumps = offline ? null : await Promise.all(jobs.map((j) => dump(j.nodeId)));
for (const [i, { key, format, variant, combo, nodeId, label }] of jobs.entries()) {
  const srcFile = path.join(dir, 'source', `${key}.json`);
  let d;
  if (offline) d = JSON.parse(await fs.readFile(srcFile, 'utf8'));
  else {
    d = dumps[i];
    stage(srcFile, JSON.stringify(d, null, 2));
  }
  const r = await build(key, label, d);
  const entry = { label, width: r.width, height: r.height, html: `${key}.html` };
  if (variant) manifest.variants[variant].formats[format] = entry;
  else if (combo) manifest.combos[combo].formats[format] = entry;
  else manifest.formats[format] = entry;
  for (const [role, s] of Object.entries(r.slots)) {
    manifest.slots[role] ??= { type: s.type, default: s.default, perFormat: {} };
    manifest.slots[role].perFormat[key] = s.style ?? { nodes: s.nodes };
    // A format whose own sample differs (the cover's "Booth #1039" next to the post's "#1039") keeps it.
    if (s.type === 'text' && s.default != null && s.default !== manifest.slots[role].default) manifest.slots[role].perFormat[key].sample = s.default;
  }
  // Designs of one template may name their optional blocks alike (row-1 in two tables): what each holds adds up.
  for (const [k, o] of Object.entries(r.optionals)) manifest.optionals[k] = { contains: [...new Set([...(manifest.optionals[k]?.contains ?? []), ...o.contains])] };
  console.log(`${key}: ${r.width}×${r.height}, slots: ${Object.keys(r.slots).join(', ')}`);
}
// The length limits measured by `render.mjs --calibrate` are kept for the slots and formats that are still
// there (recalibrate after a change to the design: they may no longer be right).
const before = await fs.readFile(path.join(dir, 'manifest.json'), 'utf8').then(JSON.parse).catch(() => null);
let kept = 0;
for (const [role, slot] of Object.entries(manifest.slots)) {
  const old = before?.slots?.[role]?.limits;
  if (!old) continue;
  const still = Object.fromEntries(Object.entries(old).filter(([k]) => k in slot.perFormat));
  if (Object.keys(still).length) { slot.limits = still; kept++; }
}
stage(path.join(dir, 'manifest.json'), JSON.stringify(manifest, null, 2));
await writeStaged();
// Template images are served as WebP (same look, a fraction of the weight).
await webpAssets(dir);
console.log(`manifest.json written${kept ? ` (length limits kept for ${kept} slots: run render.mjs --calibrate if the design changed)` : ''}`);
