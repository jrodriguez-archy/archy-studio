// Fixed benchmark of eight real briefs (bench/recreations.json): what the team made with Studio 1.x, what
// 2.0 delivered for the same brief, and the 2.0 template design rendered again with today's engine (plus the
// same copy in the other designs listed in `also`). Run it after a change to the engine or the templates and
// compare. Read-only: nothing is saved in Studio.
// Usage: set -a; source .env.local; set +a; NODE_OPTIONS="--conditions=react-server --require ./scripts/benchmark-shim.cjs" npx tsx scripts/benchmark.ts [outDir]
import { mkdir, readFile, writeFile } from 'node:fs/promises';
import path from 'node:path';
import { render } from '../lib/renderer';
import { supabaseAdmin } from '../lib/supabase/admin';

// slotsFor: per design (the base one or one in `also`), copy or art for that design's own slots (a quote into its quote card, an illustration into its art slot).
type Case = { name: string; v1: string; v2: string; template?: string; also?: string[]; slotsFor?: Record<string, Record<string, string | null>>; theme?: string };
// theme: the theme today's renders use, when the one 2.0 chose then cannot take the art (illustrations never sit on Royal).
const out = path.resolve(process.argv[2] ?? 'bench/out');
await mkdir(out, { recursive: true });
const { cases } = JSON.parse(await readFile('bench/recreations.json', 'utf8')) as { cases: Case[] };
const db = supabaseAdmin();

async function row(id: string) {
  const { data, error } = await db.from('renders').select('id,template,design,theme,format,slots,edits,smaller_text,storage_path').eq('id', id).single();
  if (error || !data) throw new Error(`No render ${id}: ${error?.message}`);
  return data;
}
async function stored(r: { storage_path: string }, file: string) {
  const { data, error } = await db.storage.from('renders').download(r.storage_path);
  if (error || !data) return null;
  await writeFile(path.join(out, file), Buffer.from(await data.arrayBuffer()));
  return file;
}
// What the engine says about a render: the smallest copy, numbered copy matched to one size, the biggest hole.
function notes(report: { slots?: Record<string, { status?: string; scale?: number; matched?: boolean }>; hole?: { share: number } | null; ok?: boolean }) {
  const scales = Object.values(report.slots ?? {}).filter((s) => s.status !== 'removed' && s.scale).map((s) => s.scale as number);
  const smallest = scales.length ? Math.min(...scales) : 1;
  return { smallest: Math.round(smallest * 100), hole: Math.round((report.hole?.share ?? 0) * 100), matched: Object.values(report.slots ?? {}).some((s) => s.matched), ok: report.ok !== false };
}

const results = [];
for (const [i, c] of cases.entries()) {
  const n = String(i + 1).padStart(2, '0');
  const v1 = await row(c.v1), v2 = await row(c.v2);
  const entry: Record<string, unknown> = { name: c.name, v1: await stored(v1, `${n}-v1.png`), v2: await stored(v2, `${n}-v2.png`), v2Template: v2.template, now: [] as unknown[] };
  const base = c.template ? await row(c.template) : v2.template !== 'exploration' ? v2 : null;
  if (base) {
    for (const design of [base.design, ...(c.also ?? [])]) {
      try {
        const r = await render({ template: base.template, format: base.format, design, theme: c.theme ?? base.theme, slots: { ...(base.slots ?? {}), ...(c.slotsFor?.[design] ?? {}) }, edits: design === base.design ? base.edits ?? {} : {}, smallerText: base.smaller_text, scale: 1 });
        const file = `${n}-now-${design ?? 'default'}.png`;
        await writeFile(path.join(out, file), r.png);
        (entry.now as unknown[]).push({ design: design ?? 'default', file, ...notes(r.report as never) });
      } catch (e) {
        (entry.now as unknown[]).push({ design, error: (e as Error).message });
      }
    }
  }
  results.push(entry);
  console.log(n, c.name, JSON.stringify(entry.now));
}
await writeFile(path.join(out, 'results.json'), JSON.stringify(results, null, 2));

// A contact sheet to look at: v1, what 2.0 delivered, and today's renders.
const esc = (s: string) => s.replace(/[&<>"]/g, (ch) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[ch]!);
const img = (f: unknown, label: string) => (f ? `<figure><img src="${esc(String(f))}"><figcaption>${esc(label)}</figcaption></figure>` : '');
const html = `<!doctype html><meta charset="utf-8"><title>Studio benchmark</title><style>body{font:14px Inter,system-ui,sans-serif;margin:24px;background:#f4f6fb;color:#0a0f3c}section{background:#fff;border-radius:12px;padding:16px;margin:0 0 20px}h2{margin:0 0 12px;font-size:18px}.row{display:flex;gap:12px;flex-wrap:wrap}figure{margin:0;width:260px}img{width:100%;border-radius:6px;border:1px solid #e1e5f2}figcaption{font-size:12px;color:#5a6286;margin-top:4px}</style>
<h1>Studio benchmark: eight real briefs</h1>${results.map((r) => `<section><h2>${esc(String(r.name))}</h2><div class="row">${img(r.v1, 'v1 (team, Studio 1.x)')}${img(r.v2, `2.0 delivered (${r.v2Template})`)}${(r.now as { design: string; file?: string; smallest?: number; hole?: number; matched?: boolean; error?: string }[]).map((x) => x.file ? img(x.file, `now · ${x.design} · smallest copy ${x.smallest}% · empty ${x.hole}%${x.matched ? ' · matched sizes' : ''}`) : `<p>${esc(x.design)}: ${esc(x.error ?? '')}</p>`).join('')}</div></section>`).join('')}`;
await writeFile(path.join(out, 'index.html'), html);
console.log('wrote', path.join(out, 'index.html'));
process.exit(0);
