import 'server-only';
import { randomUUID } from 'node:crypto';
import { supabaseAdmin } from '@/lib/supabase/admin';

// A photo made in more than one step (a plate, then the faces Claude marks on it, then the crop) keeps
// its state between MCP calls as a private JSON file next to the person's uploads.
export type Job = { id: string; owner: string; kind: 'photo' | 'archybot'; createdAt: string; [k: string]: unknown };
const pathOf = (owner: string, id: string) => `${owner}/photo-jobs/${id}.json`;

export async function saveJob(owner: string, kind: Job['kind'], data: Record<string, unknown>, id: string = randomUUID().slice(0, 12)): Promise<Job> {
  const job: Job = { ...data, id, owner, kind, createdAt: new Date().toISOString() };
  const { error } = await supabaseAdmin().storage.from('uploads').upload(pathOf(owner, id), Buffer.from(JSON.stringify(job)), { contentType: 'application/json', upsert: true });
  if (error) throw new Error(`Could not keep the photo's progress: ${error.message}`);
  return job;
}

export async function readJob(owner: string, id: string): Promise<Job | null> {
  if (!/^[0-9a-f-]{6,40}$/i.test(id)) return null;
  const { data, error } = await supabaseAdmin().storage.from('uploads').download(pathOf(owner, id));
  if (error || !data) return null;
  try { return JSON.parse(await data.text()) as Job; } catch { return null; }
}
