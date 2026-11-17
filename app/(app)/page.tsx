import Link from 'next/link';
import { redirect } from 'next/navigation';
import { PageHeader, Pills, Segmented } from '@/components/app-shell';
import { GalleryEmpty } from '@/components/gallery-empty';
import { GalleryFeed } from '@/components/gallery-feed';
import { GetStarted } from '@/components/get-started';
import { LibraryLinks } from '@/components/library-links';
import { listLinks } from '@/lib/library-links';
import { EXAMPLE_BRIEFS } from '@/lib/example-briefs';
import { onboardingState } from '@/lib/onboarding';
import { TYPES, loadPieces } from '@/lib/gallery';
import { currentBrand, followRecord } from '@/lib/brand';
import { BRANDS } from '@/lib/brands';
import { listProjects } from '@/lib/projects';
import { currentUser } from '@/lib/team';

// Same segment as the (app) layout, so its title template does not reach this page.
export async function generateMetadata() {
  const me = await currentUser();
  return { title: { absolute: `${me?.v2 ? 'Designs' : 'Gallery'} · ${BRANDS[await currentBrand()].studio}` } };
}
export const dynamic = 'force-dynamic';

export default async function GalleryPage({ searchParams }: { searchParams: Promise<{ all?: string; shared?: string; type?: string; made?: string; set?: string; preview?: string }> }) {
  const { all: rawAll, shared: rawShared, type, made: rawMade, set, preview } = await searchParams;
  // Made from a template, or an exploration (designed in the brand kit when no template fits).
  const made = rawMade === 'template' || rawMade === 'exploration' ? rawMade : undefined;
  // ?preview=welcome: the Gallery as someone new sees it (nothing done, no designs), changing nothing.
  const welcome = preview === 'welcome';
  // A shared set link (?set=) of the other brand switches to it first.
  if (set) await followRecord('renders', set, `/?${new URLSearchParams({ ...(rawAll ? { all: rawAll } : {}), ...(rawShared ? { shared: rawShared } : {}), ...(type ? { type } : {}), ...(made ? { made } : {}), set })}`, true);
  const me = (await currentUser())!;
  // Studio 2.0: Mine, Shared (what the team sees) and, for the admin, Everyone (private included).
  // Without 2.0, Team is everything shared, as before.
  const sharedOnly = me.v2 && (!!rawShared || (!!rawAll && !me.is_admin));
  const all = rawAll ?? (sharedOnly ? '1' : undefined);
  const everyone = me.v2 && !!rawAll && me.is_admin;
  const mine = !all; // default: the signed-in person's own pieces
  const kind = TYPES.find((t) => t.key === type);
  const brand = await currentBrand();
  const [loaded, projects, real, links] = await Promise.all([
    welcome ? [] : loadPieces({ userId: mine ? me.id : undefined, made, sharedOnly, viewerId: me.id }),
    listProjects(me).catch(() => []),
    welcome ? null : onboardingState(me),
    me.v2 && !welcome && !made ? listLinks(me, sharedOnly ? 'shared' : all ? 'all' : 'mine', brand) : [],
  ]);
  // A set link (Copy link, a proposal, Canvas's way back) opens that set even when it is older than the
  // first page, or someone else's in Mine; an archived one opens in Archive.
  let pieces = loaded;
  if (set && /^[0-9a-f-]{36}$/i.test(set) && !welcome && !loaded.some((p) => p.set_id === set || p.id === set)) {
    const extra = await loadPieces({ setId: set, viewerId: me.id }, 50);
    if (extra.length) pieces = [...loaded, ...extra];
    else if ((await loadPieces({ setId: set, viewerId: me.id, archived: true }, 1)).length) redirect(`/archive?set=${set}`);
  }
  const onboarding = real ?? { show: true, complete: false, steps: { claude: false, design: false, canvas: false }, latestPieceId: null };

  const view = sharedOnly ? 'shared' : all ? 'all' : 'mine';
  const href = (p: { all?: boolean; type?: string; made?: string; view?: string }) => {
    const s = new URLSearchParams();
    const v = p.view ?? (p.all ? (me.v2 ? view : 'all') : 'mine');
    if (v === 'shared') s.set('shared', '1');
    else if (v === 'all') s.set('all', '1');
    if (p.type) s.set('type', p.type);
    if (p.made) s.set('made', p.made);
    return s.size ? `/?${s}` : '/';
  };

  return (
    <>
      <PageHeader title={me.v2 ? 'Designs' : 'Gallery'} description={me.v2 ? (mine ? 'Yours. Private until you share them.' : everyone ? 'Everyone’s, private included.' : 'Shared with the team.') : mine ? 'The designs you made with Studio.' : 'Every design the team made with Studio.'}>
        <div className="flex flex-wrap items-center gap-x-4 gap-y-3">
          <Segmented
            items={me.v2 ? [
              { href: href({ view: 'mine', type, made }), label: 'Mine', active: mine },
              { href: href({ view: 'shared', type, made }), label: 'Shared', active: sharedOnly },
              ...(me.is_admin ? [{ href: href({ view: 'all', type, made }), label: 'Everyone', active: everyone }] : []),
            ] : [
              { href: href({ type, made }), label: 'Mine', active: mine },
              { href: href({ all: true, type, made }), label: 'Team', active: !mine },
            ]}
          />
          <Segmented
            items={[
              { href: href({ all: !mine, type }), label: 'All', active: !made },
              { href: href({ all: !mine, type, made: 'template' }), label: 'Templates', active: made === 'template' },
              { href: href({ all: !mine, type, made: 'exploration' }), label: 'Explorations', active: made === 'exploration' },
            ]}
          />
          <span className="hidden h-5 w-px bg-foreground/10 sm:block" aria-hidden />
          <Pills
            items={[
              { href: href({ all: !mine, made }), label: 'All types', active: !kind },
              ...TYPES.map((t) => ({ href: href({ all: !mine, type: t.key, made }), label: t.label, active: kind?.key === t.key })),
            ]}
          />
        </div>
      </PageHeader>

      {onboarding.show && <GetStarted state={onboarding} brief={EXAMPLE_BRIEFS[brand][0]} preview={welcome} />}

      <LibraryLinks links={links} me={me} />

      <GalleryFeed
        initial={pieces} filter={{ userId: mine ? me.id : undefined, made, sharedOnly }} leadFormats={kind?.formats} projects={projects} me={me}
        empty={made === 'exploration' ? (
          <div className="rounded-xl bg-foreground/[0.03] px-6 py-24 text-center">
            <p className="font-medium">No explorations yet</p>
            <p className="mt-1 text-muted-foreground">New designs when no template fits. <Link href="/docs/explorations" className="text-foreground underline underline-offset-4">How to ask for one</Link></p>
          </div>
        ) : mine ? <GalleryEmpty brand={brand} claudeConnected={onboarding.steps.claude} /> : (
          <div className="rounded-xl bg-foreground/[0.03] px-6 py-24 text-center">
            <p className="font-medium">Nothing here yet</p>
            <p className="mt-1 text-muted-foreground">Designs the team makes show up here. <Link href="/docs/make-designs" className="text-foreground underline underline-offset-4">How to make one</Link></p>
          </div>
        )}
      />
    </>
  );
}
