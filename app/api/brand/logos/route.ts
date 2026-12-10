import { logosZip } from '@/lib/brand-files';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Brand › Logo › Download all: every mark and colour in SVG, PNG and JPG, in one ZIP.
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const brand = new URL(req.url).searchParams.get('brand') === 'doc' ? 'doc' : 'archy';
  if (brand === 'doc' && !me.doc) return Response.json({ error: 'Not found.' }, { status: 404 });
  const zip = await logosZip(brand);
  return new Response(new Uint8Array(zip), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': `attachment; filename="${brand}-logos.zip"`, 'Cache-Control': 'private, max-age=86400' },
  });
}
