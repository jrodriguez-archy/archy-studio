import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app-shell';
import { Table, TableBody, TableCell, TableFooter, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { DAILY, KINDS, aiUsage } from '@/lib/ai-usage';
import { currentUser } from '@/lib/team';

export const metadata = { title: 'AI usage' };
export const dynamic = 'force-dynamic';

const usd = (n: number) => `$${n < 10 ? n.toFixed(2) : Math.round(n)}`;

// The paid AI calls of the last 30 days, by person (lib/ai-usage.ts). The cost is an estimate.
export default async function UsagePage() {
  const me = await currentUser();
  if (!me?.is_admin) redirect('/');
  const u = await aiUsage(30);
  const peak = Math.max(1, ...u.daily.map((d) => d.count));
  return (
    <div className="max-w-5xl space-y-6">
      <PageHeader title="AI usage" description="Paid AI calls in the last 30 days. Costs are estimates." />

      <div className="grid grid-cols-3 gap-3">
        {[['Calls', String(u.total)], ['Estimated cost', usd(u.usd)], ['People', String(u.rows.length)]].map(([k, v]) => (
          <div key={k} className="rounded-lg border px-4 py-3">
            <p className="text-[12px] text-foreground/50">{k}</p>
            <p className="text-[22px] font-semibold tabular-nums">{v}</p>
          </div>
        ))}
      </div>

      <div>
        <p className="mb-2 text-[12px] text-foreground/50">Per day</p>
        <div className="flex h-16 items-end gap-[3px]" aria-label="Calls per day">
          {u.daily.map((d) => (
            <div key={d.day} title={`${d.day}: ${d.count}`} className="flex-1 rounded-sm bg-primary/80"
              style={{ height: `${Math.max(d.count ? 6 : 2, (d.count / peak) * 100)}%`, opacity: d.count ? 1 : 0.15 }} />
          ))}
        </div>
      </div>

      {u.rows.length ? (
        <Table>
          <TableHeader>
            <TableRow>
              <TableHead>Person</TableHead>
              {KINDS.map((k) => (
                <TableHead key={k.kind} className="text-right">
                  {k.label}
                  <span className="block font-normal text-foreground/40">{DAILY[k.kind]}/day</span>
                </TableHead>
              ))}
              <TableHead className="text-right">Total</TableHead>
              <TableHead className="text-right">Est.</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {u.rows.map((r) => (
              <TableRow key={r.userId}>
                <TableCell className="font-medium">{r.name}</TableCell>
                {KINDS.map((k) => (
                  <TableCell key={k.kind} className="text-right tabular-nums">
                    {r.counts[k.kind] ?? <span className="text-foreground/25">0</span>}
                  </TableCell>
                ))}
                <TableCell className="text-right font-medium tabular-nums">{r.total}</TableCell>
                <TableCell className="text-right tabular-nums">{usd(r.usd)}</TableCell>
              </TableRow>
            ))}
          </TableBody>
          <TableFooter>
            <TableRow>
              <TableCell>All</TableCell>
              {KINDS.map((k) => <TableCell key={k.kind} className="text-right tabular-nums">{u.totals[k.kind] ?? 0}</TableCell>)}
              <TableCell className="text-right tabular-nums">{u.total}</TableCell>
              <TableCell className="text-right tabular-nums">{usd(u.usd)}</TableCell>
            </TableRow>
          </TableFooter>
        </Table>
      ) : (
        <p className="text-foreground/50">No AI calls in the last 30 days.</p>
      )}
      <p className="text-[12px] text-foreground/45">
        Archy Style photos and Archybot run on Modal (GPU time) and are not in the estimate. The library scripts are not counted here.
      </p>
    </div>
  );
}
