import { MASCOT_GROUNDS, mascotFile, type MascotGroundKey } from '@/lib/brand-files';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';

// Brand › Mascot: the flat mascot drawn for a ground. ?form=head|body&expression=&pose=&agent=
// &ground=white|ice|royal|navy&format=svg|png|jpg&size=512..4096. ?view=1 shows it instead of downloading it.
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const ground = (q.get('ground') ?? 'white') as MascotGroundKey;
  const format = q.get('format') ?? 'svg';
  if (!(ground in MASCOT_GROUNDS) || !['svg', 'png', 'jpg'].includes(format)) return Response.json({ error: 'ground (white, ice, royal or navy) and format (svg, png or jpg) are needed.' }, { status: 400 });
  const file = await mascotFile({
    form: q.get('form') === 'body' ? 'body' : 'head', expression: q.get('expression') ?? undefined, pose: q.get('pose') ?? undefined, agent: q.get('agent') ?? undefined,
    ground, format: format as 'svg' | 'png' | 'jpg', size: Number(q.get('size')) || undefined,
  });
  return new Response(new Uint8Array(file.body), {
    headers: {
      'Content-Type': file.type,
      'Content-Disposition': `${q.get('view') ? 'inline' : 'attachment'}; filename="${file.name}"`,
      'Cache-Control': 'private, max-age=86400',
      'X-Content-Type-Options': 'nosniff',
      ...(format === 'svg' ? { 'Content-Security-Policy': "default-src 'none'; style-src 'unsafe-inline'; sandbox" } : {}),
    },
  });
}
