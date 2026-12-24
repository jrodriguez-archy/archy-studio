import 'server-only';
import { currentBrand } from './brand';
import { titleOf } from './catalog';
import { proposedSets } from './proposals';
import { displayName } from './names';
import { fileLink, largeUrl, thumbUrl } from './images';
import { supabaseAdmin } from './supabase/admin';
import { seesAll, viewerOf } from './visibility';

import { PAGE, type Piece, type PieceFilter } from './gallery-shared';

export { PAGE, TYPES, canManageSet, formatLabel, groupSets, type Piece, type PieceFilter, type PieceSet } from './gallery-shared';


// Designs filed in someone else's personal project are theirs alone: they never show to anyone else.
async function othersPrivateProjects(viewerId: string): Promise<string[]> {
  const { data } = await supabaseAdmin().from('projects').select('id').eq('shared', false).neq('owner_id', viewerId);
  return (data ?? []).map((p) => p.id as string);
}

export async function loadPieces(filter: PieceFilter & { viewerId: string; before?: string; setId?: string }, limit = PAGE): Promise<Piece[]> {
  // The admin with 2.0 sees everything; everyone else what is shared, their own, outside others' personal projects.
  const all = seesAll(await viewerOf(filter.viewerId));
  // Shared is what the team sees: never what sits in someone's personal project, even for the admin.
  const hidden = all && !filter.sharedOnly ? [] : await othersPrivateProjects(filter.viewerId);
  let q = supabaseAdmin()
    .from('renders')
    .select('id, set_id, set_title, archived_at, edited_at, template, format, design, theme, storage_path, width, height, scale, slots, created_at, user_id, project_id, shared, profiles!renders_user_id_fkey(email, full_name)')
    .order('created_at', { ascending: false })
    .eq('brand', filter.brand ?? (await currentBrand()))
    .limit(limit);
  q = filter.archived ? q.not('archived_at', 'is', null) : q.is('archived_at', null);
  if (filter.userId) q = q.eq('user_id', filter.userId);
  if (filter.projectId) q = q.eq('project_id', filter.projectId);
  if (filter.formats) q = q.in('format', filter.formats);
  if (filter.made === 'exploration') q = q.eq('template', 'exploration');
  else if (filter.made === 'template') q = q.neq('template', 'exploration');
  if (filter.before) q = q.lt('created_at', filter.before);
  if (filter.setId) q = q.or(`set_id.eq.${filter.setId},id.eq.${filter.setId}`);
  if (filter.sharedOnly) q = q.eq('shared', true);
  else if (!all) q = q.or(`shared.eq.true,user_id.eq.${filter.viewerId}`);
  if (hidden.length) q = q.or(`project_id.is.null,project_id.not.in.(${hidden.join(',')})`);
  type Row = { id: string; set_id: string | null; set_title: string | null; archived_at: string | null; edited_at: string | null; template: string; format: string; design: string | null; theme: string | null; storage_path: string; width: number; height: number; scale: number; slots: Record<string, string | null>; created_at: string; user_id: string | null; project_id: string | null; shared: boolean | null; profiles: { email: string; full_name: string | null } | null };
  const rows = ((await q).data ?? []) as unknown as Row[];
  const titles = Object.fromEntries(await Promise.all([...new Set(rows.map((r) => r.template))].map(async (t) => [t, await titleOf(t)])));
  // Explorations already proposed as templates (their set menu says so).
  const proposed = rows.some((r) => r.template === 'exploration') ? await proposedSets([...new Set(rows.filter((r) => r.template === 'exploration').map((r) => r.set_id ?? r.id))]) : new Set<string>();
  return rows.map((r) => ({
    id: r.id, set_id: r.set_id ?? r.id, set_title: r.set_title, archived_at: r.archived_at, edited_at: r.edited_at, template: r.template, title: titles[r.template], format: r.format, design: r.design, theme: r.theme, width: r.width, height: r.height, scale: r.scale, slots: r.slots ?? {}, created_at: r.created_at,
    ...(r.template === 'exploration' ? { proposed: proposed.has(r.set_id ?? r.id) } : {}),
    user_id: r.user_id, author: r.profiles ? displayName(r.profiles.full_name, r.profiles.email) : 'Studio', project_id: r.project_id, shared: r.shared !== false,
    // Stable links: the same URL on every visit, so the browser keeps them (no signing per page view).
    thumb: thumbUrl(r.storage_path), large: largeUrl(r.storage_path), file: fileLink(r.id) + (r.archived_at ? '?archived=1' : ''),
  }));
}

