#!/usr/bin/env node
// Phase 3 templates, after sync: which slots are essential or optional (a slot inside an optional-* block
// is optional), their facts, and a first rules.json (text fitting by kind of slot, the art slot). Kept
// where a template already has them: run it again after a sync without losing hand-tuned rules.
// Usage: node scripts/phase3-slots.mjs [id …]
import fs from 'node:fs/promises';
import path from 'node:path';

const spec = JSON.parse(await fs.readFile('docs/phase3/spec.json', 'utf8'));
const ids = process.argv.slice(2).length ? process.argv.slice(2) : Object.entries(spec).filter(([k]) => !k.startsWith('_')).map(([, s]) => s.id);
// First rules by the slot's name: how many lines and how far it may shrink.
const LINES = [[/^(headline|question|title)$/, 3, 0.75], [/^(quote|myth|fact)(-\d)?$/, 5, 0.8], [/^(stat|number|offer|price|reward|day|stat-\d|metric-\d)$/, 1, 0.6],
  [/^(subline|detail|detail-\d|update-detail-\d|give-detail|get-detail|fine-print|when)$/, 2, 0.85], [/^message-\d$/, 4, 0.85], [/^(cta|badge|eyebrow|kicker|event|name|name-\d|practice|role|handle|initials|label-\d|.*-label|.*label.*|time.*|month|weekday|place.*|city|venue|plan|unit|offer-unit|source|prompt|stamp|number|badge-tag)$/, 1, 0.85]];
const ruleFor = (role) => {
  for (const [re, maxLines, minScale] of LINES) if (re.test(role)) return { maxLines, minScale };
  return { maxLines: 2, minScale: 0.85 };
};

// Small spaces made for the half-body 2D mascot: a pose asked for becomes its face.
const EXPR = { 'event-thanks': ['peek-mascot-2d'], holiday: ['peek-mascot-2d'], hiring: ['one-role'], milestone: ['thank-you'], referral: ['celebrate'], 'feature-launch': ['agent-product'] };
const MUST = { 'social-quote': ['headline', 'eyebrow'], holiday: ['subline'], milestone: ['subline'], integration: ['subline'] };
const HEAD_BLEED = { 'event-thanks': ['peek'], holiday: ['peek', 'corner'], referral: ['give-get'], integration: ['lockup'], 'offer-product': ['big-offer-peek'], 'feature-launch': ['agent-peek', 'agent-quote-peek'] };

for (const id of ids) {
  const dir = path.join('templates', id);
  const manifest = JSON.parse(await fs.readFile(path.join(dir, 'manifest.json'), 'utf8'));
  const config = JSON.parse(await fs.readFile(path.join(dir, 'template.config.json'), 'utf8'));
  const inOptional = new Set(Object.values(manifest.optionals ?? {}).flatMap((o) => o.contains ?? []));
  const slots = Object.entries(manifest.slots);
  const chosen = slots.filter(([, s]) => s.type === 'art' || s.type === 'icon').map(([k]) => k);
  config.optional = [...new Set([...slots.filter(([k]) => inOptional.has(k)).map(([k]) => k), ...chosen])];
  // A piece is never left bare: these stay essential even inside an optional block (Template review).
  config.optional = config.optional.filter((k) => !(MUST[id] ?? []).includes(k));
  config.essential = slots.filter(([k]) => !config.optional.includes(k)).map(([k]) => k);
  config.facts = Object.fromEntries(slots.filter(([, s]) => s.type !== 'art' && s.type !== 'icon').map(([k, s]) => [k, config.facts?.[k] ?? (s.type === 'image' ? (/qr/.test(k) ? 'qr-code' : /host|person|photo-person/.test(k) ? 'person-photo' : 'ad-photo') : s.type === 'logo' ? 'partner-logo' : null)]));
  await fs.writeFile(path.join(dir, 'template.config.json'), JSON.stringify(config, null, 2) + '\n');

  const rulesFile = path.join(dir, 'rules.json');
  const rules = await fs.readFile(rulesFile, 'utf8').then(JSON.parse).catch(() => ({ _comment: 'First rules from scripts/phase3-slots.mjs (by slot name); tune by hand after Template review.', slots: {} }));
  for (const [k, s] of slots) if (s.type === 'text' && !rules.slots[k]) rules.slots[k] = ruleFor(k);
  for (const [k, s] of slots) if (s.type === 'art' && !rules.art?.[k]) (rules.art ??= {})[k] = {
    about: 'Archy for this message: the face and pose carry the mood. Any 2D render, the flat mascot or an agent; an illustration later.',
  };
  // A head that peeks in off an edge takes the flat mascot only (a 2D render is never cut by the trim).
  // Only the art slots that design has (its combos are named <format>--<design>--<theme>).
  for (const d of HEAD_BLEED[id] ?? []) for (const [k, s] of slots) if (s.type === 'art' && (!s.perFormat || Object.keys(s.perFormat).some((f) => f.includes(`--${d}--`)))) {
    ((rules.designs ??= {})[d] ??= {}).art ??= {};
    rules.designs[d].art[k] ??= { accepts: ['mascot'], form: 'head', about: 'Archy peeks in off the edge: choose his face for the message (happy, joyful, love, neutral).' };
  }
  for (const d of EXPR[id] ?? []) for (const [k, s] of slots) if (s.type === 'art') { const a = ((((rules.designs ??= {})[d] ??= {}).art ??= {})[k] ??= {}); a.group = 'expr'; }
  await fs.writeFile(rulesFile, JSON.stringify(rules, null, 2) + '\n');
  console.log(id, 'essential', config.essential.length, 'optional', config.optional.length, 'art', Object.keys(rules.art ?? {}).length);
}
