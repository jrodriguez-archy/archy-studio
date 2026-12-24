import { isLogo, logoFile, type LogoFormat } from '@/lib/brand-files';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';

// Brand › Logo: one logo file, drawn from the brand's master. ?brand=archy|doc&kind&color (lib/brand-files.ts LOGOS)
// &format=svg|png|jpg&size=512|1024|2048|4096&ground (JPG). ?view=1 shows it instead of downloading it.
export async function GET(req: Request) {
  const me = await currentUser();
  if (!me) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const brand = q.get('brand') ?? 'archy', kind = q.get('kind') ?? '', color = q.get('color') ?? '', format = q.get('format') as LogoFormat;
  if (!isLogo(brand, kind, color) || !['svg', 'png', 'jpg'].includes(format)) {
    return Response.json({ error: 'A brand logo (kind and color of the Brand page) and a format (svg, png or jpg) are needed.' }, { status: 400 });
  }
  // DOC's files only for people with DOC access (it is invisible to the others).
  if (brand === 'doc' && !me.doc) return Response.json({ error: 'Not found.' }, { status: 404 });
  const file = await logoFile({ brand, kind, color, format, size: Number(q.get('size')) || undefined, ground: q.get('ground') ?? undefined });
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
