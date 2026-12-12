'use client';

import { DAY, LocalDate } from '@/components/local-date';
import { useTransition } from 'react';
import { toast } from 'sonner';
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter,
  AlertDialogHeader, AlertDialogTitle, AlertDialogTrigger,
} from '@/components/ui/alert-dialog';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import type { Member } from '@/lib/team';
import { removeMemberAction, setAdminAction, setBlockedAction, setDocAccessAction, setV2AccessAction } from './actions';

export function TeamManager({ team, me, canDoc, canV2 }: { team: Member[]; me: string; canDoc: boolean; canV2: boolean }) {
  const [pending, start] = useTransition();

  const act = (fn: () => Promise<{ ok: boolean; error?: string }>, done: string) =>
    start(async () => {
      const res = await fn();
      if (res.ok) toast.success(done);
      else toast.error(res.error ?? 'Something went wrong');
    });

  return (
    <div className="mt-6 space-y-8 text-[13px]">
      <div className="border-t border-foreground/[0.06]">
        {team.map((m) => (
          <div key={m.email} className="flex flex-wrap items-center gap-x-3 gap-y-1 border-b border-foreground/[0.06] py-2.5">
            <span className={`size-1.5 shrink-0 rounded-full ${m.status === 'active' ? 'bg-emerald-500' : m.status === 'blocked' ? 'bg-destructive' : 'bg-foreground/20'}`} aria-hidden />
            <span className="min-w-0 truncate">{m.email}</span>
            <label className="flex items-center gap-1.5 text-foreground/40">
              <Checkbox checked={m.is_admin} disabled={pending || m.email === me} onCheckedChange={(v) => act(() => setAdminAction(m.email, v === true), v === true ? `${m.email} is an admin` : `${m.email} is no longer an admin`)} /> Admin
            </label>
            {canDoc && <label className="flex items-center gap-1.5 text-foreground/40">
              <Checkbox checked={!!m.doc_access} disabled={pending} onCheckedChange={(v) => act(() => setDocAccessAction(m.email, v === true), v === true ? `${m.email} sees DOC` : `DOC hidden for ${m.email}`)} /> DOC
            </label>}
            {canV2 && <label className="flex items-center gap-1.5 text-foreground/40">
              <Checkbox checked={!!m.studio_v2} disabled={pending} onCheckedChange={(v) => act(() => setV2AccessAction(m.email, v === true), v === true ? `${m.email} has Studio 2.0` : `Studio 2.0 off for ${m.email}`)} /> 2.0
            </label>}
            <span className="text-foreground/40">
              {m.status === 'blocked' ? 'Blocked' : m.last_sign_in ? <>Last in <LocalDate iso={m.last_sign_in} opts={DAY} /></> : 'Never signed in'}
            </span>
            {m.email !== me && (
              <span className="ml-auto flex gap-1">
                {m.status === 'blocked' ? (
                  <Button variant="ghost" size="sm" disabled={pending} className="text-foreground/60" onClick={() => act(() => setBlockedAction(m.email, false), `${m.email} can sign in again`)}>Unblock</Button>
                ) : (
                  <Confirm
                    trigger={<Button variant="ghost" size="sm" disabled={pending || m.status === 'never'} className="text-foreground/60">Block</Button>}
                    title={`Block ${m.email}?`}
                    description="They cannot sign in to Studio or use it from Claude. Their designs and projects stay as they are; you can unblock them anytime."
                    action="Block"
                    onConfirm={() => act(() => setBlockedAction(m.email, true), 'Blocked')}
                  />
                )}
                <Confirm
                  trigger={<Button variant="ghost" size="sm" disabled={pending} className="text-destructive">Remove</Button>}
                  title={`Remove ${m.email}?`}
                  description="Their account is deleted and their designs, projects and images pass to you. With an Archy Google account they could join again: block them to keep them out."
                  action="Remove"
                  onConfirm={() => act(() => removeMemberAction(m.email), 'Removed')}
                />
              </span>
            )}
          </div>
        ))}
      </div>
    </div>
  );
}

function Confirm({ trigger, title, description, action, onConfirm }: { trigger: React.ReactElement; title: string; description: string; action: string; onConfirm: () => void }) {
  return (
    <AlertDialog>
      <AlertDialogTrigger render={trigger} />
      <AlertDialogContent>
        <AlertDialogHeader>
          <AlertDialogTitle>{title}</AlertDialogTitle>
          <AlertDialogDescription>{description}</AlertDialogDescription>
        </AlertDialogHeader>
        <AlertDialogFooter>
          <AlertDialogCancel>Cancel</AlertDialogCancel>
          <AlertDialogAction onClick={onConfirm}>{action}</AlertDialogAction>
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  );
}
