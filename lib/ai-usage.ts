import 'server-only';
import { DAILY, type AiKind } from './assets';
import { displayName } from './names';
import { supabaseAdmin } from './supabase/admin';

// Admin › AI usage: the paid AI calls Studio counted (ai_usage) in the last days, by person and kind, with
// a rough cost. Prices are estimates (Dec 2026) to see the size of things, never a bill: the AI Gateway,
// fal and Modal dashboards have the real amounts.

export const KINDS: { kind: AiKind; label: string; usd: number | null }[] = [
  { kind: 'explore', label: 'Explore & illustr.', usd: 0.1 }, // Nano Banana 2 at 2K, about $0.10 an image
  { kind: 'generate', label: 'Generated', usd: 0.1 },
  { kind: 'outpaint', label: 'Extended', usd: 0.04 },
  { kind: 'cutout', label: 'Cutouts', usd: 0.01 },
  { kind: 'plate', label: 'archyphoto', usd: null }, // GPU time on Modal
  { kind: 'archybot', label: 'Archybot', usd: null },
];

export type UsageRow = { userId: string; name: string; counts: Partial<Record<AiKind, number>>; total: number; usd: number };
export type Usage = { days: number; rows: UsageRow[]; totals: Partial<Record<AiKind, number>>; total: number; usd: number; daily: { day: string; count: number }[] };

/** Cost of some counted calls, from the estimates above (archyphoto and Archy in photos are left out). */
export const costOf = (counts: Partial<Record<AiKind, number>>) => KINDS.reduce((s, k) => s + (k.usd ?? 0) * (counts[k.kind] ?? 0), 0);

export async function aiUsage(days = 30): Promise<Usage> {
  const db = supabaseAdmin();
  const since = new Date(Date.now() - days * 24 * 3600 * 1000).toISOString();
  let rows: { user_id: string; kind: AiKind; created_at: string }[] = [];
  for (let from = 0; ; from += 1000) {
    const { data, error } = await db.from('ai_usage').select('user_id, kind, created_at').gte('created_at', since).order('created_at').range(from, from + 999);
    if (error) throw new Error(error.message);
    rows = rows.concat(data as typeof rows);
    if (data.length < 1000) break;
  }
  const ids = [...new Set(rows.map((r) => r.user_id))];
  const { data: profiles } = ids.length ? await db.from('profiles').select('id, full_name, email').in('id', ids) : { data: [] };
  const nameOf = new Map((profiles ?? []).map((p) => [p.id, displayName(p.full_name, p.email)]));
  const by = new Map<string, UsageRow>();
  const totals: Partial<Record<AiKind, number>> = {};
  const perDay = new Map<string, number>();
  for (const r of rows) {
    const row = by.get(r.user_id) ?? { userId: r.user_id, name: nameOf.get(r.user_id) ?? 'Former member', counts: {}, total: 0, usd: 0 };
    row.counts[r.kind] = (row.counts[r.kind] ?? 0) + 1;
    row.total++;
    by.set(r.user_id, row);
    totals[r.kind] = (totals[r.kind] ?? 0) + 1;
    const day = r.created_at.slice(0, 10);
    perDay.set(day, (perDay.get(day) ?? 0) + 1);
  }
  const list = [...by.values()].map((r) => ({ ...r, usd: costOf(r.counts) })).sort((a, b) => b.total - a.total);
  const daily = Array.from({ length: days }, (_, i) => {
    const day = new Date(Date.now() - (days - 1 - i) * 24 * 3600 * 1000).toISOString().slice(0, 10);
    return { day, count: perDay.get(day) ?? 0 };
  });
  return { days, rows: list, totals, total: rows.length, usd: costOf(totals), daily };
}

export { DAILY };
