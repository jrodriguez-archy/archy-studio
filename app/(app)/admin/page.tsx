import { redirect } from 'next/navigation';
import { PageHeader } from '@/components/app-shell';
import { currentUser, listTeam } from '@/lib/team';
import { TeamManager } from './team-manager';

export const metadata = { title: 'Team' };

export default async function AdminPage() {
  const me = await currentUser();
  if (!me?.is_admin) redirect('/');
  // DOC access only exists for admins who have DOC themselves.
  // So does Studio 2.0, for admins who have it.
  const team = (await listTeam()).map(({ doc_access, studio_v2, ...m }) => ({ ...m, ...(me.doc ? { doc_access } : {}), ...(me.v2 ? { studio_v2 } : {}) }));
  return (
    <div className="max-w-3xl">
      <PageHeader title="Team" description="People on the list create their own password the first time they sign in." />
      <TeamManager team={team} me={me.email} canDoc={me.doc} canV2={me.v2} />
    </div>
  );
}
