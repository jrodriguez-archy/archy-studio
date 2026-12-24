#!/usr/bin/env node
// Phase 3 templates (Paper › Master - Ads): writes templates/<id>/template.config.json for each family in
// docs/phase3/spec.json, from the artboards named `TPL · <Family> · <Design> · <Theme> · <Format WxH>`.
// The default design is the spec's first; its default theme is the one it was designed in (the artboards
// left of x 3480, before the theme rows). New templates are in preview (Studio 2.0 only) until approved.
// Usage: node scripts/phase3-configs.mjs [Family …]   (then: node scripts/sync.mjs templates/<id>)
import fs from 'node:fs/promises';
import path from 'node:path';
import { callJSON } from './paper.mjs';

const FILE = '01M4697421B4576AVJ6RKSRGE3';
const spec = JSON.parse(await fs.readFile('docs/phase3/spec.json', 'utf8'));
const only = process.argv.slice(2);
const THEME = { White: 'white', 'Royal Blue': 'royal', Navy: 'navy', Ice: 'ice', 'Deep Blue': 'deep' };
const THEME_FOR = {
  white: 'Light and calm, like the website: the most brand-faithful choice; good for product screens and long copy.',
  royal: 'Energetic, daytime: the default tone for product and benefit messages.',
  navy: 'Serious, premium or night tone; also when a photo or screen reads better on dark.',
  ice: 'Soft and light, between White and Royal: warm, friendly messages.',
  deep: 'Deep blue: strong and focused.',
};
const kebab = (s) => s.toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');
const ORDER = ['post', 'square', 'stories'];

const info = await callJSON('get_basic_info', { fileId: FILE });
for (const [family, s] of Object.entries(spec)) {
  if (family.startsWith('_') || (only.length && !only.includes(family))) continue;
  const page = info.pages.find((p) => p.name === family);
  if (!page) { console.log('no page', family); continue; }
  const boards = (await callJSON('get_children', { fileId: FILE, nodeId: `root_node_${page.id}` })).children;
  const found = {}; // design → theme → format → { nodeId, label, x }
  for (const a of boards) {
    const p = a.name.split(' · ');
    if (p[0] !== 'TPL' || p.length < 5) continue;
    const design = p.slice(2, -2).join(' · '), theme = THEME[p.at(-2)], label = p.at(-1);
    if (!theme || !s.designs[design]) continue;
    ((found[design] ??= {})[theme] ??= {})[label.split(' ')[0].toLowerCase()] = { nodeId: a.id, label, x: a.x };
  }
  const designs = Object.keys(s.designs).filter((d) => found[d]);
  const missing = Object.keys(s.designs).filter((d) => !found[d]);
  if (missing.length) console.log(family, 'designs not found:', missing.join(', '));
  const first = designs[0];
  const original = Object.entries(found[first]).find(([, f]) => Object.values(f).some((b) => b.x < 3480))?.[0] ?? Object.keys(found[first])[0];
  const fmt = (f) => Object.fromEntries(ORDER.filter((k) => f[k]).map((k) => [k, { nodeId: f[k].nodeId, label: f[k].label }]));
  const themes = [...new Set(designs.flatMap((d) => Object.keys(found[d])))];
  const dir = path.join('templates', s.id);
  await fs.mkdir(path.join(dir, 'assets'), { recursive: true });
  await fs.mkdir(path.join(dir, 'source'), { recursive: true });
  const before = await fs.readFile(path.join(dir, 'template.config.json'), 'utf8').then(JSON.parse).catch(() => ({}));
  const config = {
    id: s.id,
    title: family,
    category: 'ads',
    preview: before.preview ?? true,
    description: `${family}: ${s.useWhen} ${designs.length} designs (${designs.join(', ')}) in ${themes.length} themes.`,
    paperFileId: FILE,
    paperPage: family,
    formats: fmt(found[first][original]),
    designs: Object.fromEntries(designs.map((d) => [kebab(d), { label: d, bestFor: s.designs[d] }])),
    themes: Object.fromEntries(themes.map((t) => [t, { label: Object.keys(THEME).find((k) => THEME[k] === t), bestFor: THEME_FOR[t] }])),
    default: { design: kebab(first), theme: original },
    combos: Object.fromEntries(designs.flatMap((d) => Object.entries(found[d])
      .filter(([t]) => !(d === first && t === original))
      .map(([t, f]) => [`${kebab(d)}--${t}`, { design: kebab(d), theme: t, formats: fmt(f) }]))),
    useWhen: s.useWhen,
    ...(s.notWhen ? { notWhen: s.notWhen } : {}),
    guidance: [
      `Designs: ${designs.map((d) => `${kebab(d)} (${s.designs[d]})`).join(' ')} Themes: ${themes.join(', ')}. Choose by the content (bestFor); for options, render two or three designs in the same set.`,
      ...(s.art ? ['art-mascot: Archy, chosen for the message (see the slot): a 2D render, the flat mascot or an agent; Studio draws the version for the ground. Empty keeps the design\'s.'] : []),
      ...(s.guidance ?? []),
      'Copy is the requester\'s or written from the brief; facts (numbers, prices, dates, names) only as given.',
    ],
    purpose: s.purpose,
    // essential / optional / facts are filled from the manifest after sync (scripts/phase3-slots.mjs).
    essential: before.essential ?? [],
    optional: before.optional ?? [],
    facts: before.facts ?? {},
    choosing: 'Pick the design and theme that best fit the content (bestFor), not the default by habit. Within one campaign, every piece keeps the same theme. Respect a design or theme the requester asks for.',
  };
  await fs.writeFile(path.join(dir, 'template.config.json'), JSON.stringify(config, null, 2) + '\n');
  console.log(s.id, designs.length, 'designs', themes.join('/'), 'default', config.default.design, config.default.theme, Object.keys(config.combos).length, 'combos');
}
