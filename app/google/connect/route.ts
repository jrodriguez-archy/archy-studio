import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { authUrl, googleConfigured } from '@/lib/google/oauth';

// The link Claude gives when a person has not connected Google yet: to Google's consent (Drive files
// Studio creates), back to /api/google/callback. Outside /api so the sign-in sends them back here.
export async function GET(req: Request) {
  if (!googleConfigured()) return new NextResponse('Google is not set up for Studio yet.', { status: 503 });
  const { data } = await (await supabaseServer()).auth.getUser();
  const origin = new URL(req.url).origin;
  if (!data.user) return NextResponse.redirect(`${origin}/login?next=${encodeURIComponent('/google/connect')}`);
  return NextResponse.redirect(authUrl(origin, data.user.id, data.user.email ?? undefined));
}
