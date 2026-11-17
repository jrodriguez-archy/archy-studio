-- Studio 2.0: the library also keeps what people make outside Studio's designs with Claude (a Google Doc,
-- a Slides deck, an artifact, a PDF), as a link. Private to its owner until shared, like designs; the
-- admin with 2.0 sees all.
create table if not exists public.library_links (
  id uuid primary key default gen_random_uuid(),
  owner_id uuid references public.profiles (id) on delete set null,
  title text not null,
  url text not null,
  kind text not null default 'link',
  project_id uuid references public.projects (id) on delete set null,
  brand text not null default 'archy',
  shared boolean not null default false,
  created_at timestamptz not null default now(),
  archived_at timestamptz
);
create index if not exists library_links_owner_idx on public.library_links (owner_id, created_at desc);

alter table public.library_links enable row level security;
create policy "Team reads shared links and their own" on public.library_links for select to authenticated using (
  shared or owner_id = (select auth.uid())
  or exists (select 1 from public.profiles p join public.allowed_emails a on a.email = p.email where p.id = (select auth.uid()) and p.is_admin and a.studio_v2)
);
