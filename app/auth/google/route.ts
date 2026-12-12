import { NextResponse } from 'next/server';
import { googleConfigured, loginUrl } from '@/lib/google/oauth';
import { safeNext } from '@/lib/safe-next';

// "Continue with Google" on the login page: to Google's account picker (archy.com accounts), back to
// /api/google/callback, which signs the person in and returns them to where they were going.
export async function GET(req: Request) {
  const url = new URL(req.url);
  if (!googleConfigured()) return NextResponse.redirect(`${url.origin}/login?error=${encodeURIComponent('Google sign-in is not set up yet.')}`);
  return NextResponse.redirect(loginUrl(url.origin, safeNext(url.searchParams.get('next'))));
}
