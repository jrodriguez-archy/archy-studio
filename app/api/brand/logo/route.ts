import { LOGO_COLORS, LOGO_KINDS, logoFile, type LogoColor, type LogoFormat, type LogoKind } from '@/lib/brand-files';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';

// Brand › Logo: one logo file, drawn from the master. ?kind=wordmark|symbol&color=royal|white&format=svg|png|jpg
// &size=512|1024|2048|4096&ground=white|navy|royal (JPG). ?view=1 shows it instead of downloading it.
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const kind = q.get('kind') as LogoKind, color = q.get('color') as LogoColor, format = q.get('format') as LogoFormat;
  if (!(kind in LOGO_KINDS) || !(color in LOGO_COLORS) || !['svg', 'png', 'jpg'].includes(format)) {
    return Response.json({ error: 'kind (wordmark or symbol), color (royal or white) and format (svg, png or jpg) are needed.' }, { status: 400 });
  }
  const file = await logoFile({ kind, color, format, size: Number(q.get('size')) || undefined, ground: q.get('ground') ?? undefined });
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
