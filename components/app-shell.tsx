import { cookies } from 'next/headers';
import Link from 'next/link';
import { MobileNav } from '@/components/mobile-nav';
import type { NavIcon } from '@/components/nav-link';
import type { ProjectLink } from '@/components/projects-nav';
import { ShellFrame, Sidebar } from '@/components/sidebar';
import { currentBrand } from '@/lib/brand';
import { BRAND_IDS } from '@/lib/brands';
import { listProjects } from '@/lib/projects';
import { displayName } from '@/lib/names';
import { currentUser } from '@/lib/team';
import { launchVideoPending } from '@/lib/onboarding';
import { LaunchVideo } from '@/components/launch-video';

export type NavItem = { href: string; label: string; icon: NavIcon };
export type NavSection = { label: string; items: NavItem[] };

// The app: left rail (components/sidebar.tsx) and the page.
export async function AppShell({ children }: { children: React.ReactNode }) {
  const me = await currentUser();
  // Studio 2.0: the app is the person's library (the work happens in Claude); Canvas stays for hand edits.
  const sections: NavSection[] = me?.v2 ? [
    { label: 'Library', items: [{ href: '/', label: 'Designs', icon: 'gallery' }, { href: '/assets', label: 'Assets', icon: 'assets' }, { href: '/templates', label: 'Templates', icon: 'templates' }, { href: '/brand', label: 'Brand', icon: 'brand' }, { href: '/archive', label: 'Archive', icon: 'archive' }] },
    { label: 'Edit', items: [{ href: '/canvas', label: 'Canvas', icon: 'canvas' }] },
  ] : [
    { label: 'Library', items: [{ href: '/', label: 'Gallery', icon: 'gallery' }, { href: '/templates', label: 'Templates', icon: 'templates' }, { href: '/brand', label: 'Brand', icon: 'brand' }, { href: '/archive', label: 'Archive', icon: 'archive' }] },
    { label: 'Create', items: [{ href: '/canvas', label: 'Canvas', icon: 'canvas' }, { href: '/assets', label: 'Assets', icon: 'assets' }] },
  ];
  // Less used, at the bottom of the rail: Install, Admin (admins only, in a menu) and the account.
  const admin: NavItem[] | null = me?.is_admin ? [{ href: '/admin', label: 'Team', icon: 'team' }, { href: '/admin/review', label: 'Review', icon: 'review' }, { href: '/admin/lessons', label: 'Lessons', icon: 'lessons' }, { href: '/admin/usage', label: 'AI usage', icon: 'usage' }, { href: '/admin/missing', label: 'Missing templates', icon: 'missing' }, { href: '/admin/proposals', label: 'Template proposals', icon: 'proposals' }] : null;
  const name = me ? displayName(me.full_name, me.email) : '';
  const [list, jar, video] = await Promise.all([me ? listProjects(me).catch(() => []) : [], cookies(), me?.v2 ? launchVideoPending(me).catch(() => false) : false]);
  const projects: ProjectLink[] = list.map(({ id, name, shared, count, owner_id }) => ({ id, name, shared, count, owner_id }));
  const who = me ? { id: me.id, is_admin: me.is_admin, v2: me.v2 } : undefined;
  const collapsed = jar.get('sidebar')?.value === 'collapsed';
  const width = Number(jar.get('sidebar-w')?.value) || undefined;
  const brand = await currentBrand();
  // Only people with DOC get the brand switcher.
  const brands = me?.doc ? [...BRAND_IDS] : null;
  return (
    <ShellFrame initialCollapsed={collapsed} initialWidth={width} sidebar={<Sidebar sections={sections} admin={admin} projects={projects} me={who} email={me?.email ?? ''} name={name} brand={brand} brands={brands} />}>
      <MobileNav sections={sections} admin={admin} projects={projects} me={who} email={me?.email ?? ''} brand={brand} brands={brands} />
      {/* Full-screen tools (Canvas) mark themselves data-fullbleed and take the whole content area. */}
      <LaunchVideo show={video} />
      <main className="min-w-0 px-4 pt-5 pb-16 sm:px-6 md:pt-8 lg:px-10 has-[[data-fullbleed]]:p-0">{children}</main>
    </ShellFrame>
  );
}

export function PageHeader({ title, description, aside, children }: { title: string; description?: string; aside?: React.ReactNode; children?: React.ReactNode }) {
  return (
    <div className="mb-6 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div className="min-w-0 space-y-1">
          <h1 className="text-[26px] leading-tight font-medium tracking-[-0.02em] break-words">{title}</h1>
          {description && <p className="text-[15px] text-muted-foreground">{description}</p>}
        </div>
        {aside && <div className="shrink-0 pt-1">{aside}</div>}
      </div>
      {children}
    </div>
  );
}

// Filters: small squared chips like the Marketing label; the active one lifted onto white with Archy blue text.
export function Pills({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="-mx-4 flex gap-1.5 overflow-x-auto px-4 pb-1 [scrollbar-width:none] sm:mx-0 sm:flex-wrap sm:px-0 sm:pb-0">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          className={`flex h-7 shrink-0 items-center rounded-[4px] px-2.5 text-[13px] transition-colors ${
            i.active ? 'bg-[#E6F4FF] font-medium text-primary' : 'bg-foreground/[0.04] text-foreground/60 hover:bg-foreground/[0.07] hover:text-foreground'
          }`}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}

// Two-way switch (whose designs): a grey track with the chosen option lifted onto white.
export function Segmented({ items }: { items: { href: string; label: string; active: boolean }[] }) {
  return (
    <div className="inline-flex h-7 shrink-0 items-center rounded-[5px] bg-foreground/[0.05] p-0.5">
      {items.map((i) => (
        <Link
          key={i.href}
          href={i.href}
          aria-current={i.active ? 'page' : undefined}
          className={`flex h-6 items-center rounded-[4px] px-2.5 text-[13px] transition-colors ${
            i.active ? 'bg-background font-medium text-foreground shadow-[0_0_0_1px_rgba(0,0,0,0.06),0_1px_2px_rgba(0,0,0,0.04)]' : 'text-foreground/55 hover:text-foreground'
          }`}
        >
          {i.label}
        </Link>
      ))}
    </div>
  );
}
