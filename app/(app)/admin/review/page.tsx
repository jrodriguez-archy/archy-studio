import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app-shell';
import { ReviewBoard } from '@/components/review/review-board';
import { listRounds, loadRound } from '@/lib/review';
import { currentUser } from '@/lib/team';

export const metadata = { title: 'Review' };
export const dynamic = 'force-dynamic';

// Review: template rounds (every template × format × case, made by Claude). Approve, or comment on a
// spot; Claude works through the comments. Explorations are no longer reviewed here (see lib/review.ts).
export default async function ReviewPage({ searchParams }: { searchParams: Promise<{ round?: string }> }) {
  const me = await currentUser();
  if (!me?.is_admin) redirect('/');
  const { round: wanted } = await searchParams;
  const rounds = await listRounds();
  const round = rounds.find((r) => r.id === wanted) ?? rounds[0];
  const items = round ? await loadRound(round) : [];
  return (
    <div>
      <PageHeader title="Review" description="New templates, in every format. Approve, or click a design to comment." />
      {round ? <ReviewBoard key={round.id} rounds={rounds} round={round} items={items} /> : (
        <div className="mx-auto max-w-md py-20 text-center text-[13px]">
          <p className="text-[15px] font-medium">No template in review</p>
          <p className="mt-1.5 text-foreground/55">Ask Claude: “review the template booth-icon-list”.</p>
        </div>
      )}
    </div>
  );
}
