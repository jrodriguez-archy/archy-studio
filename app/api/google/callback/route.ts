import { supabaseServer } from '@/lib/supabase/server';
import { connect, userOfState } from '@/lib/google/oauth';

// Back from Google's consent: keep the connection and tell the person to return to Claude.
const esc = (s: string) => s.replace(/[&<>"']/g, (c) => `&#${c.charCodeAt(0)};`);
const page = (title: string, text: string, status = 200) => new Response(
  `<!doctype html><html><head><meta charset="utf-8"><meta name="viewport" content="width=device-width"><title>${title}</title>
<style>body{font-family:Inter,system-ui,sans-serif;color:#00004E;background:#fff;display:grid;place-items:center;min-height:100vh;margin:0}
main{max-width:420px;padding:32px}h1{font-size:22px;margin:0 0 8px}p{color:#666;line-height:1.5;margin:0}</style></head>
<body><main><h1>${title}</h1><p>${esc(text)}</p></main></body></html>`,
  { status, headers: { 'content-type': 'text/html; charset=utf-8' } },
);

export async function GET(req: Request) {
  const url = new URL(req.url);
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
