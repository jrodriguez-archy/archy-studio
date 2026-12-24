import { LimitReached, getAsset, limitResponse } from '@/lib/assets';
import { maskFor } from '@/lib/photo-effects';
import { supabaseAdmin } from '@/lib/supabase/admin';
import { currentUser } from '@/lib/team';
import { canSee } from '@/lib/visibility';

export const runtime = 'nodejs';
export const maxDuration = 60;

// The person of a photo on transparency, the photo's own size (not trimmed), so an effect can lay it
// back over the treated background pixel for pixel. Made once per photo and kept (lib/photo-effects.ts).
export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const me = await currentUser();
  if (!me) return new Response('Sign in again.', { status: 401 });
  const asset = await getAsset((await params).id);
  if (!asset || !(await canSee(me, { owner: asset.ownerId, shared: asset.shared }))) return Response.json({ error: 'Image not found.' }, { status: 404 });
  let png: Buffer;
  try {
    const { data } = await supabaseAdmin().from('assets').select('brand').eq('id', asset.id).maybeSingle();
    png = await maskFor(me, { id: asset.id, path: asset.path, name: asset.name, width: asset.width, height: asset.height, folderId: asset.folderId, brand: data?.brand ?? 'archy' });
  } catch (e) {
    if (e instanceof LimitReached) return limitResponse(e);
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
  return new Response(new Uint8Array(png), { headers: {
    'Content-Type': 'image/png', 'Cache-Control': 'private, max-age=31536000, immutable',
    'X-Content-Type-Options': 'nosniff', 'Content-Security-Policy': "default-src 'none'; sandbox",
  } });
}
