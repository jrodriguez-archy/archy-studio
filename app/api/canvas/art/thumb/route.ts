import sharp from 'sharp';
import { publicFile } from '@/lib/mascot2d';
import { illustrationIndex } from '@/lib/illustrations';

export const runtime = 'nodejs';

// A small picture of a library file (illustrations, the 2D mascot) for the art picker: the files are
// 1600 px, the picker shows them at about 100. Library files never change in place (new names per
// version), so the thumbnail is cached for good.
const LIBRARY = /^kit\/(illustrations|mascot2d)\/[a-z0-9/._-]+\.webp$/i;

export async function GET(req: Request) {
  const p = new URL(req.url).searchParams.get('p') ?? '';
  if (!LIBRARY.test(p) || p.includes('..')) return new Response('Not found', { status: 404 });
  const { bucket } = await illustrationIndex();
  const res = await fetch(publicFile(bucket, p));
  if (!res.ok) return new Response('Not found', { status: 404 });
  const out = await sharp(Buffer.from(await res.arrayBuffer())).resize(240, 240, { fit: 'inside' }).webp({ quality: 80, alphaQuality: 90 }).toBuffer();
  return new Response(new Uint8Array(out), { headers: { 'Content-Type': 'image/webp', 'Cache-Control': 'public, max-age=31536000, immutable' } });
}
