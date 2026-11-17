'use server';

import { revalidatePath } from 'next/cache';
import { removeLink, shareLink } from '@/lib/library-links';
import { currentUser } from '@/lib/team';

type Result = { ok: true } | { ok: false; error: string };
async function run(fn: (me: NonNullable<Awaited<ReturnType<typeof currentUser>>>) => Promise<void>): Promise<Result> {
  try {
    const me = await currentUser();
    if (!me) throw new Error('Sign in again.');
    await fn(me);
    revalidatePath('/');
    return { ok: true };
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }
}

export async function shareLinkAction(id: string, shared: boolean) { return run((me) => shareLink(me, id, shared)); }
export async function removeLinkAction(id: string) { return run((me) => removeLink(me, id)); }
