-- Studio 2.0: a person's Google connection, so Studio can put a Google Doc in their own Drive
-- (make_google_doc). Scope drive.file only: Studio sees the files it creates, nothing else.
-- The refresh token is encrypted by the app (GOOGLE_TOKEN_KEY) before it is stored; only the
-- server (service role) reads this table.
create table if not exists public.google_tokens (
  user_id uuid primary key references public.profiles (id) on delete cascade,
  refresh_token text not null,
  scope text not null default '',
  updated_at timestamptz not null default now()
);

alter table public.google_tokens enable row level security;
-- No policies: browsers never read or write it.
