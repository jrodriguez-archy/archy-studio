import { kitFile, type KitFormat } from '@/lib/brand-files';
import { currentUser } from '@/lib/team';

export const runtime = 'nodejs';
export const maxDuration = 60;

// Brand › 2D mascot, Illustrations, Backgrounds: a kit file as PNG, JPG or WebP. ?src=kit/…webp|texture:<name>
// &format=png|jpg|webp&size=&name=&ground=#hex (JPG). ?view=1 shows it (the page's previews) instead of downloading it.
export async function GET(req: Request) {
  if (!(await currentUser())) return Response.json({ error: 'Sign in again.' }, { status: 401 });
  const q = new URL(req.url).searchParams;
  const src = q.get('src') ?? '', format = (q.get('format') ?? 'png') as KitFormat;
  if (!['png', 'jpg', 'webp'].includes(format)) return Response.json({ error: 'format is png, jpg or webp.' }, { status: 400 });
  const size = Math.min(4000, Math.max(0, Number(q.get('size')) || 0)) || undefined;
  try {
    const file = await kitFile(src, format, { size, name: q.get('name') ?? undefined, ground: q.get('ground') ?? undefined });
    const view = !!q.get('view');
    return new Response(new Uint8Array(file.body), {
      headers: {
        'Content-Type': file.type,
        'Content-Disposition': `${view ? 'inline' : 'attachment'}; filename="${file.name}"`,
        // Kit files never change under the same name: previews are kept long.
        'Cache-Control': view ? 'public, max-age=31536000, immutable' : 'private, max-age=86400',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (e) {
    return Response.json({ error: (e as Error).message }, { status: 400 });
  }
}
