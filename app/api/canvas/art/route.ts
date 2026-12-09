import { artOptions } from '@/lib/art-options';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';

// Canvas art picker: what an art slot of a template accepts, drawn for its ground (lib/art-options.ts).
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const template = q.get('template'), format = q.get('format'), slot = q.get('slot');
  if (!template || !format || !slot) return Response.json({ error: 'template, format and slot are needed.' }, { status: 400 });
  try {
    const options = await artOptions({ template, format, slot, design: q.get('design'), theme: q.get('theme') });
    return Response.json(options, { headers: { 'Cache-Control': 'private, max-age=600' } });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
