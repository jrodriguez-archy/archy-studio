import 'server-only';
import { randomUUID } from 'node:crypto';
import { after } from 'next/server';
import { supabaseAdmin } from '@/lib/supabase/admin';

// The MCP client gives up on a tool call after about 60 s, while some steps take longer (a photo when
// Comfy's queue is busy, the person cut out on a cold GPU, Archy placed). A long step answers within
// 50 s when it can; otherwise it keeps working after the reply (next/server `after`), keeps its whole
// answer as a private JSON file next to the person's uploads, and Claude asks for it with
// studio_result. Nothing is lost or made twice because a call was cut.

export type ToolAnswer = { content: ({ type: 'text'; text: string } | { type: 'image'; data: string; mimeType: string })[]; isError?: boolean };
const pathOf = (owner: string, id: string) => `${owner}/tool-results/${id}.json`;
export const ANSWER_WITHIN = 50_000;

async function keep(owner: string, id: string, answer: ToolAnswer) {
  await supabaseAdmin().storage.from('uploads').upload(pathOf(owner, id), Buffer.from(JSON.stringify(answer)), { contentType: 'application/json', upsert: true });
}

export async function longTool(owner: string, what: string, work: () => Promise<ToolAnswer>, within = ANSWER_WITHIN): Promise<ToolAnswer> {
  const running = work().catch((e): ToolAnswer => ({ isError: true, content: [{ type: 'text', text: (e as Error).message }] }));
  let timer: ReturnType<typeof setTimeout> | undefined;
  const late = new Promise<'late'>((ok) => { timer = setTimeout(() => ok('late'), within); });
  const first = await Promise.race([running, late]);
  clearTimeout(timer);
  if (first !== 'late') return first;
  const id = randomUUID().slice(0, 12);
  const finish = running.then((answer) => keep(owner, id, answer)).catch(() => {});
  try { after(() => finish); } catch { /* outside a request (tests): the promise still runs */ }
  return { content: [{ type: 'text', text: `${what} is still working (it can take a few minutes). Call studio_result with id "${id}" now; it waits about 45 s each time. Do not start it again: it would be made twice.` }] };
}

// What a long step answered, waiting up to `waitMs` for it.
export async function longResult(owner: string, id: string, waitMs = 45_000): Promise<ToolAnswer | null> {
  if (!/^[0-9a-f-]{6,40}$/i.test(id)) return null;
  const end = Date.now() + waitMs;
  for (;;) {
    const { data } = await supabaseAdmin().storage.from('uploads').download(pathOf(owner, id));
    if (data) { try { return JSON.parse(await data.text()) as ToolAnswer; } catch { return null; } }
    if (Date.now() + 3_000 > end) return null;
    await new Promise((ok) => setTimeout(ok, 3_000));
  }
}
