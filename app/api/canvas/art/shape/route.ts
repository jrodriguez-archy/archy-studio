import { LimitReached, limitResponse } from '@/lib/assets';
import { makeShape } from '@/lib/make-shape';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';
// Two drawings, two checks and the white-hair drawing can take a few minutes.
export const maxDuration = 300;

// The Canvas picker's "Make a wide / tall version": one scene's shape, drawn when the person asks (paid,
// never on its own) and kept for everyone (lib/make-shape.ts). { id, shape, dry? }
export async function POST(req: Request) {
  const me = await currentUser();
  if (!me) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const body = await req.json().catch(() => null) as { id?: string; shape?: string; dry?: boolean } | null;
  const id = body?.id?.replace(/^illustration:/, '');
  if (!id || (body?.shape !== 'wide' && body?.shape !== 'tall')) return Response.json({ error: 'id and shape (wide or tall) are needed.' }, { status: 400 });
  try {
    return Response.json(await makeShape({ ref: id, shape: body.shape, requester: me.id, dry: !!body.dry }));
  } catch (e) {
    if (e instanceof LimitReached) return limitResponse(e);
    const msg = (e as Error).message;
    return Response.json({ error: /auth|oidc|api key|unauthorized|403|401/i.test(msg) ? 'Image generation is not set up yet (AI Gateway).' : msg }, { status: 400 });
  }
}
