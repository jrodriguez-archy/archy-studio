'use client';

import { useTransition } from 'react';
import { toast } from 'sonner';
import { HugeiconsIcon } from '@hugeicons/react';
import { Delete02Icon, GoogleDocIcon, GoogleSheetIcon, Link01Icon, LinkSquare02Icon, Pdf01Icon, Presentation01Icon, SourceCodeIcon, SquareLock02Icon, UserGroupIcon } from '@hugeicons/core-free-icons';
import { ContextActions, MoreActions, type Action } from '@/components/action-menu';
import { DAY, LocalDate } from '@/components/local-date';
import type { LibraryLink } from '@/lib/library-links';
import { removeLinkAction, shareLinkAction } from '@/app/(app)/links-actions';

const ICONS = { google_doc: GoogleDocIcon, google_slides: Presentation01Icon, google_sheet: GoogleSheetIcon, artifact: SourceCodeIcon, pdf: Pdf01Icon, link: Link01Icon };
const KINDS = { google_doc: 'Google Doc', google_slides: 'Slides', google_sheet: 'Sheet', artifact: 'Artifact', pdf: 'PDF', link: 'Link' };

// Docs, decks and artifacts made with Claude outside Studio's designs, kept as links (Studio 2.0).
export function LibraryLinks({ links, me }: { links: LibraryLink[]; me: { id: string; is_admin: boolean } }) {
  const [, start] = useTransition();
  if (!links.length) return null;
  const run = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) => start(async () => { const r = await fn(); if (r.ok) toast.success(done); else toast.error(r.error ?? 'Something went wrong'); });
  return (
    <section className="mb-8">
      <h2 className="mb-2 text-[13px] text-foreground/45">Docs & links</h2>
      <div className="grid gap-2 sm:grid-cols-2 xl:grid-cols-3">
        {links.map((l) => {
          const mine = l.owner_id === me.id || me.is_admin;
          const actions: Action[] = [
            { label: 'Open', icon: LinkSquare02Icon, onSelect: () => window.open(l.url, '_blank', 'noopener') },
            ...(mine ? [
              l.shared
                ? { label: 'Make private', icon: SquareLock02Icon, onSelect: () => run(() => shareLinkAction(l.id, false), 'Private') }
                : { label: 'Share with team', icon: UserGroupIcon, onSelect: () => run(() => shareLinkAction(l.id, true), 'Shared with the team') },
              { separator: true } as const,
              { label: 'Remove from library', icon: Delete02Icon, destructive: true, onSelect: () => run(() => removeLinkAction(l.id), 'Removed') },
            ] : []),
          ];
          return (
            <ContextActions key={l.id} actions={actions} className="group relative flex items-center gap-3 rounded-lg bg-foreground/[0.03] px-3 py-2.5 ring-1 ring-foreground/[0.06] transition-colors hover:bg-foreground/[0.05]">
              <span className="flex size-8 shrink-0 items-center justify-center rounded-md bg-background ring-1 ring-foreground/[0.06]">
                <HugeiconsIcon icon={ICONS[l.kind] ?? Link01Icon} className="size-4 text-primary" strokeWidth={1.6} />
              </span>
              <a href={l.url} target="_blank" rel="noopener noreferrer" className="min-w-0 flex-1 text-[13px] after:absolute after:inset-0">
                <span className="block truncate">{l.title}</span>
                <span className="block truncate text-foreground/40">{KINDS[l.kind] ?? 'Link'} · {l.author} · <LocalDate iso={l.created_at} opts={DAY} />{l.shared ? '' : ' · Private'}</span>
              </a>
              <MoreActions actions={actions} className="relative z-10 flex size-7 shrink-0 items-center justify-center rounded-full text-foreground/50 opacity-0 transition-opacity group-hover:opacity-100 hover:bg-foreground/[0.06] max-lg:opacity-100" />
            </ContextActions>
          );
        })}
      </div>
    </section>
  );
}
