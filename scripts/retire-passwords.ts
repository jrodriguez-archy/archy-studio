// Run once after Studio 2.0 is live (sign-in with Google only): every account's password is replaced
// by a random one nobody knows, so an old password no longer opens Studio through Supabase's API.
// Accounts, work and Google connections stay. Without --apply it only counts.
//   set -a && source .env.local && set +a && npx tsx scripts/retire-passwords.ts [--apply]
import { randomBytes } from 'node:crypto';
import { createClient } from '@supabase/supabase-js';

(async () => {
  const db = createClient(process.env.NEXT_PUBLIC_SUPABASE_URL!, process.env.SUPABASE_SECRET_KEY!, { auth: { persistSession: false } });
  const apply = process.argv.includes('--apply');
  const { data, error } = await db.auth.admin.listUsers({ perPage: 1000 });
  if (error) throw error;
  let done = 0;
  for (const u of data.users) {
    if (!apply) continue;
    const { error: e } = await db.auth.admin.updateUserById(u.id, { password: randomBytes(32).toString('base64url') });
    if (e) console.log(`${u.email}: ${e.message}`); else done++;
  }
  console.log(apply ? `Passwords retired: ${done} of ${data.users.length}.` : `${data.users.length} accounts. Run with --apply after the launch.`);
})();
