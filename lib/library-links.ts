import 'server-only';
import type { Brand } from './brands';
import { supabaseAdmin } from './supabase/admin';
import { seesAll, type Viewer } from './visibility';

// Work made outside Studio's designs (a Google Doc, a Slides deck, an artifact, a PDF), kept in the
// person's library as a link. Private until shared; the admin with 2.0 sees all.

export type LinkKind = 'google_doc' | 'google_slides' | 'google_sheet' | 'artifact' | 'pdf' | 'link';
export type LibraryLink = { id: string; title: string; url: string; kind: LinkKind; owner_id: string | null; author: string; shared: boolean; project_id: string | null; created_at: string };

export function kindOf(url: string): LinkKind {
  try {
    const u = new URL(url);
    if (u.hostname === 'docs.google.com') {
      if (u.pathname.startsWith('/document')) return 'google_doc';
      if (u.pathname.startsWith('/presentation')) return 'google_slides';
      if (u.pathname.startsWith('/spreadsheets')) return 'google_sheet';
    }
    if (/(^|\.)claude\.ai$/.test(u.hostname) && /\/artifact\//.test(u.pathname)) return 'artifact';
    if (/\.pdf$/i.test(u.pathname) || /\/pdf$/.test(u.pathname)) return 'pdf';
  } catch {}
  return 'link';
}

// A Google file is the same file whatever its link says after its id (/edit, ?usp=drivesdk, #slide=…):
// kept as one canonical link and found by its id.
const GOOGLE = /^https:\/\/docs\.google\.com\/(document|presentation|spreadsheets)\/d\/([\w-]{20,})/;
export function canonicalLink(href: string): string {
  const g = href.match(GOOGLE);
  return g ? `https://docs.google.com/${g[1]}/d/${g[2]}/edit` : href;
}
export async function findOwnLink(ownerId: string, href: string): Promise<{ id: string } | null> {
  const g = href.match(GOOGLE);
  const q = supabaseAdmin().from('library_links').select('id').eq('owner_id', ownerId).is('archived_at', null).order('created_at', { ascending: false }).limit(1);
  const { data } = await (g ? q.like('url', `https://docs.google.com/${g[1]}/d/${g[2]}%`) : q.eq('url', href)).maybeSingle();
  return (data as { id: string } | null) ?? null;
}

export async function saveLink(me: Viewer, input: { title: string; url: string; projectId?: string | null; brand?: Brand; shared?: boolean }): Promise<LibraryLink> {
  const title = input.title.trim().replace(/\s+/g, ' ').slice(0, 120);
  if (!title) throw new Error('Give it a name.');
  let url: URL;
  try { url = new URL(input.url.trim()); } catch { throw new Error('That is not a link.'); }
  if (url.protocol !== 'https:') throw new Error('Use an https link.');
  const db = supabaseAdmin();
  const href = canonicalLink(url.href);
  // The same link again: renamed, not doubled.
  const same = await findOwnLink(me.id, href);
  const row = { owner_id: me.id, title, url: href, kind: kindOf(href), project_id: input.projectId ?? null, brand: input.brand ?? 'archy', ...(input.shared != null ? { shared: input.shared } : {}) };
  const q = same ? db.from('library_links').update(row).eq('id', same.id) : db.from('library_links').insert(row);
  const { data, error } = await q.select('id, title, url, kind, owner_id, shared, project_id, created_at').single();
  if (error || !data) throw new Error(`Could not save it: ${error?.message}`);
  return { ...(data as Omit<LibraryLink, 'author'>), author: '' };
}

// `view`: mine (the person's own), shared (what the team sees), all (the admin with 2.0: everything).
export async function listLinks(me: Viewer, view: 'mine' | 'shared' | 'all', brand: Brand = 'archy'): Promise<LibraryLink[]> {
  let q = supabaseAdmin().from('library_links').select('id, title, url, kind, owner_id, shared, project_id, created_at, profiles(full_name, email)')
    .eq('brand', brand).is('archived_at', null).order('created_at', { ascending: false }).limit(60);
  if (view === 'mine') q = q.eq('owner_id', me.id);
  else if (view === 'shared' || !seesAll(me)) q = q.eq('shared', true);
  const { data, error } = await q;
  if (error) return []; // before the table exists
  type Row = Omit<LibraryLink, 'author'> & { profiles: { full_name: string | null; email: string } | null };
  return ((data ?? []) as unknown as Row[]).map(({ profiles, ...r }) => ({ ...r, author: profiles?.full_name || profiles?.email?.split('@')[0] || 'Studio' }));
}

async function owned(me: Viewer, id: string) {
  const { data } = await supabaseAdmin().from('library_links').select('owner_id').eq('id', id).maybeSingle();
  if (!data) throw new Error('Not found.');
  if (data.owner_id !== me.id && !me.is_admin) throw new Error('Only the person who saved it or an admin can change this.');
}

export async function shareLink(me: Viewer, id: string, shared: boolean) {
  await owned(me, id);
  const { error } = await supabaseAdmin().from('library_links').update({ shared }).eq('id', id);
  if (error) throw new Error(error.message);
}

export async function removeLink(me: Viewer, id: string) {
  await owned(me, id);
  const { error } = await supabaseAdmin().from('library_links').update({ archived_at: new Date().toISOString() }).eq('id', id);
  if (error) throw new Error(error.message);
}
