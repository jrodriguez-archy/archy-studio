import { logosZip } from '@/lib/brand-files';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Brand › Logo › Download all: every mark and colour in SVG, PNG and JPG, in one ZIP.
export async function GET() {
  if (!(await currentUser())) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const zip = await logosZip();
  return new Response(new Uint8Array(zip), {
    headers: { 'Content-Type': 'application/zip', 'Content-Disposition': 'attachment; filename="archy-logos.zip"', 'Cache-Control': 'private, max-age=86400' },
  });
}
