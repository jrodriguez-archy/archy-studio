import { NextResponse } from 'next/server';
import { supabaseServer } from '@/lib/supabase/server';
import { connect, hasDrive, isLoginState, loginUrl, ofLoginState, signInCode, userOfState } from '@/lib/google/oauth';
import { accountFor, startSession } from '@/lib/google-signin';
import { safeNext } from '@/lib/safe-next';

// Back from Google's consent: keep the connection and tell the person to return to Claude.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (title: string, text: string, status = 200) => new Response(
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
<style>body{font-family:Inter,system-ui,sans-serif;color:#00004E;background:#fff;display:grid;place-items:center;min-height:100vh;margin:0}
main{max-width:420px;padding:32px}h1{font-size:22px;margin:0 0 8px}p{color:#666;line-height:1.5;margin:0}</style></head>
<body><main><h1>${title}</h1><p>${esc(text)}</p></main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
);

// Back from a Google sign-in: the account (made the first time), the Drive connection, the session.
async function signIn(url: URL) {
  const back = (error: string) => NextResponse.redirect(`${url.origin}/login?error=${encodeURIComponent(error)}`);
  if (url.searchParams.get('error')) return back('Google sign-in was cancelled.');
  const st = ofLoginState(url.searchParams.get('state'));
  if (!st) return back('That sign-in expired. Try again.');
  const next = safeNext(st.next);
  try {
    const got = await signInCode(url.origin, url.searchParams.get('code') ?? '');
    const { id } = await accountFor(got.identity);
    // Drive access comes with the sign-in. Without a refresh token kept (Google gives it only on a full
    // consent), ask once more for every permission; never twice in a row.
    if ((!got.drive || !got.refresh) && !st.consent && !(await hasDrive(id))) return NextResponse.redirect(loginUrl(url.origin, next, { consent: true, hint: got.identity.email }));
    await got.keepFor(id);
    await startSession(got.identity.email);
    return NextResponse.redirect(`${url.origin}${next}`);
  } catch (e) {
    return back((e as Error).message);
  }
}

export async function GET(req: Request) {
  const url = new URL(req.url);
  if (isLoginState(url.searchParams.get('state'))) return signIn(url);
  if (url.searchParams.get('error')) return page('Google was not connected', 'You can close this tab. Ask Claude again when you want to connect Google.', 400);
  const id = userOfState(url.searchParams.get('state'));
  const { data } = await (await supabaseServer()).auth.getUser();
  if (!id || !data.user || data.user.id !== id) return page('That link expired', 'Ask Claude for a new connect link and open it in this browser.', 400);
  try {
    await connect(url.origin, id, url.searchParams.get('code') ?? '');
  } catch (e) {
    return page('Google was not connected', (e as Error).message, 400);
  }
  return page('Google is connected', 'Studio can now put Google Docs in your Drive. Go back to Claude and say you are done.');
}
