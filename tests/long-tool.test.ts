import { describe, expect, it, vi } from 'vitest';

const files = new Map<string, string>();
vi.mock('server-only', () => ({}));
vi.mock('next/server', () => ({ after: (f: () => unknown) => { void f(); } }));
vi.mock('@/lib/supabase/admin', () => ({
  supabaseAdmin: () => ({ storage: { from: () => ({
    upload: async (p: string, b: Buffer) => { files.set(p, b.toString()); return { error: null }; },
    download: async (p: string) => (files.has(p) ? { data: new Blob([files.get(p)!]), error: null } : { data: null, error: { message: 'not found' } }),
  }) } }),
}));
import { longResult, longTool } from '@/lib/long-tool';

const answer = (text: string) => ({ content: [{ type: 'text' as const, text }] });

describe('long steps outlive the client\'s 60 s', () => {
  it('answers directly when the step is quick', async () => {
    expect(await longTool('u1', 'The photo', async () => answer('done'), 200)).toEqual(answer('done'));
  });

  it('keeps a late answer and hands it over by its id', async () => {
    let finish!: () => void;
    const work = () => new Promise<ReturnType<typeof answer>>((ok) => { finish = () => ok(answer('the photo, late')); });
    const first = await longTool('u1', 'The photo', work, 20);
    const id = first.content[0].type === 'text' ? first.content[0].text.match(/id "([^"]+)"/)![1] : '';
    expect(first.content[0]).toMatchObject({ text: expect.stringContaining('still working') });
    expect(await longResult('u1', id, 10)).toBeNull();
    finish();
    await new Promise((ok) => setTimeout(ok, 10));
    expect(await longResult('u1', id, 10)).toEqual(answer('the photo, late'));
    expect(await longResult('u2', id, 10)).toBeNull(); // only for the person who started it
  });

  it('keeps an error as the answer', async () => {
    const first = await longTool('u1', 'The photo', () => new Promise((_, no) => setTimeout(() => no(new Error('Comfy is down')), 30)), 5);
    const id = first.content[0].type === 'text' ? first.content[0].text.match(/id "([^"]+)"/)![1] : '';
    await new Promise((ok) => setTimeout(ok, 60));
    expect(await longResult('u1', id, 10)).toMatchObject({ isError: true, content: [{ text: 'Comfy is down' }] });
  });
});
