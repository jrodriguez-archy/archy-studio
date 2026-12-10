#!/usr/bin/env node
// Every template's purpose must be one match_templates accepts (lib/match.ts PURPOSES).
// Usage: node scripts/check-purposes.mjs
import fs from 'node:fs';
import path from 'node:path';

const src = fs.readFileSync('lib/match.ts', 'utf8');
const list = src.match(/export const PURPOSES = \[([\s\S]*?)\] as const/)[1];
const purposes = new Set([...list.matchAll(/'([^']+)'/g)].map((m) => m[1]));
let bad = 0;
for (const id of fs.readdirSync('templates')) {
  const file = path.join('templates', id, 'template.config.json');
  if (!fs.existsSync(file)) continue;
  const c = JSON.parse(fs.readFileSync(file, 'utf8'));
  if (c.retired || !c.purpose) continue;
  if (!purposes.has(c.purpose)) { console.log(`✗ ${id}: purpose "${c.purpose}" is not in PURPOSES`); bad++; }
}
console.log(bad ? `${bad} template(s) cannot be matched` : '✓ every template purpose can be matched');
process.exitCode = bad ? 1 : 0;
