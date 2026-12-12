// Run once at the launch, after the merge: everyone already on the team gets Studio 2.0, the way new
// people do when they sign in. As with Admin › Team's 2.0 switch, what they made becomes private (they
// share what they choose); team projects still show what is filed in them. Without --apply it only counts.
//   set -a && source .env.local && set +a && npx tsx scripts/launch-v2.ts [--apply]
import { createClient } from '@supabase/supabase-js';

(async () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const apply = process.argv.includes('--apply');
  const { data: off, error } = await db.from('allowed_emails').select('email').eq('studio_v2', false);
  if (error) throw error;
  const { data: profiles } = await db.from('profiles').select('id, email').in('email', (off ?? []).map((m) => m.email));
  let designs = 0, images = 0;
  for (const p of profiles ?? []) {
    const r = await db.from('renders').select('id', { count: 'exact', head: true }).eq('user_id', p.id).eq('shared', true);
    const a = await db.from('assets').select('id', { count: 'exact', head: true }).eq('owner_id', p.id).eq('shared', true);
    designs += r.count ?? 0; images += a.count ?? 0;
    if (!apply) continue;
    for (const { error: e } of await Promise.all([
      db.from('renders').update({ shared: false }).eq('user_id', p.id),
      db.from('assets').update({ shared: false }).eq('owner_id', p.id),
    ])) if (e) throw e;
  }
  if (apply) { const { error: e } = await db.from('allowed_emails').update({ studio_v2: true }).eq('studio_v2', false); if (e) throw e; }
  console.log(`${off?.length ?? 0} people without 2.0 (${profiles?.length ?? 0} have signed in); ${designs} shared designs and ${images} shared images become private.${apply ? ' Done.' : ' Run with --apply at the launch.'}`);
})();
