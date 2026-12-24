import { redirect } from 'next/navigation';
import { followRecord } from '@/lib/brand';
import { loadSource } from '@/lib/canvas';
import { titleFromSlots } from '@/lib/gallery-shared';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { currentUser } from '@/lib/team';
import { canSee } from '@/lib/visibility';
import { OpenPiece } from '../open-piece';

export const dynamic = 'force-dynamic';
export const maxDuration = 60;

export async function generateMetadata({ params }: { params: Promise<{ id: string }> }) {
  const piece = await loadSource((await params).id);
  return { title: `${piece ? piece.set_title ?? titleFromSlots(piece.slots) ?? 'Canvas' : 'Canvas'}` };
}

export default async function CanvasPiece({ params, searchParams }: { params: Promise<{ id: string }>; searchParams: Promise<{ latest?: string }> }) {
  const { id } = await params;
  const me = await currentUser();
  if (!me) redirect(`/login?next=/canvas/${id}`);
  // Saved elsewhere as a new version: open the newest version of this design.
  if ((await searchParams).latest) {
    let at = id;
    for (let i = 0; i < 5; i++) {
      const { data } = await supabaseAdmin().from('renders').select('id').eq('parent_id', at).is('archived_at', null).order('created_at', { ascending: false }).limit(1).maybeSingle();
      if (!data) break;
      at = data.id;
    }
    redirect(`/canvas/${at}`);
  }
  // Someone else's private design does not open (as if it were not there).
  if (/^[0-9a-f-]{36}$/i.test(id)) {
    const { data } = await supabaseAdmin().from('renders').select('user_id, shared, project_id').eq('id', id).maybeSingle();
    if (data && !(await canSee(me, { owner: data.user_id, shared: data.shared, project_id: data.project_id }))) redirect('/canvas');
  }
  await followRecord('renders', id, `/canvas/${id}`);
  return <OpenPiece pieceRef={id} me={me} />;
}
