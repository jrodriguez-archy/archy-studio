import { directPdfOk, documentPdf } from '@/lib/documents';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { currentUser } from '@/lib/team';
import { canSee } from '@/lib/visibility';

export const runtime = 'nodejs';
export const maxDuration = 120;

// A document (an exploration in pages) as one PDF, drawn from its pages now. Signed in (and allowed to
// see it), or with the direct link Claude gives (a few days, no sign-in).
export async function GET(req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  if (!/^[0-9a-f-]{36}$/i.test(id)) return new Response('Not found.', { status: 404 });
  const q = new URL(req.url).searchParams;
  if (!directPdfOk(id, q.get('exp'), q.get('sig'))) {
    const me = await currentUser();
    if (!me) return new Response('Sign in first.', { status: 401 });
    const { data } = await supabaseAdmin().from('renders').select('user_id, shared, project_id').eq('set_id', id).limit(1).maybeSingle();
    if (!data || !(await canSee(me, { owner: data.user_id, shared: data.shared, project_id: data.project_id }))) return new Response('Not found.', { status: 404 });
  }
  try {
    const { pdf, name } = await documentPdf(id);
    return new Response(new Uint8Array(pdf), { headers: {
      'Content-Type': 'application/pdf', 'Cache-Control': 'private, no-store',
      'Content-Disposition': `${q.has('download') ? 'attachment' : 'inline'}; filename="${name}"`,
    } });
  } catch (e) {
    return new Response((e as Error).message, { status: 404 });
  }
}
