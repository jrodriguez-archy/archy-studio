-- Studio 2.0, per person (Admin › Team), like DOC access: only the people an admin turns it on for see it.
-- With 2.0, what someone makes is private until they share it with the team, and the admin with 2.0 sees
-- everything. Designs and images get a `shared` flag; everyone without 2.0 keeps today's behaviour
-- (shared, the default). Turning 2.0 on for someone makes what they already made private.
alter table public.allowed_emails add column if not exists studio_v2 boolean not null default false;
alter table public.renders add column if not exists shared boolean not null default true;
alter table public.assets add column if not exists shared boolean not null default true;

update public.allowed_emails set studio_v2 = true where email = 'jrodriguez@archy.com';
update public.renders set shared = false where user_id in (select p.id from public.profiles p join public.allowed_emails a on a.email = p.email where a.studio_v2);
update public.assets set shared = false where owner_id in (select p.id from public.profiles p join public.allowed_emails a on a.email = p.email where a.studio_v2);

-- The table policies follow the same rule as the server (which reads with the secret key): what is
-- shared, your own, or everything for an admin with 2.0.
drop policy if exists "Team can read renders" on public.renders;
create policy "Team can read renders" on public.renders for select to authenticated using (
  shared or user_id = (select auth.uid())
  or exists (select 1 from public.profiles p join public.allowed_emails a on a.email = p.email where p.id = (select auth.uid()) and p.is_admin and a.studio_v2)
);
drop policy if exists "Team can read assets" on public.assets;
create policy "Team can read assets" on public.assets for select to authenticated using (
  shared or owner_id = (select auth.uid())
  or exists (select 1 from public.profiles p join public.allowed_emails a on a.email = p.email where p.id = (select auth.uid()) and p.is_admin and a.studio_v2)
);
