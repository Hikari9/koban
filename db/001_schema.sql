-- Koban: tables, row-level security and an allowlist.
-- Only the emails in rm_allowed can sign up, read or write.

create table if not exists public.rm_allowed (
  email text primary key,
  name  text not null
);
alter table public.rm_allowed enable row level security; -- no policies: only rm_ok() reads it
-- Who may come in is not in this repo: db/allowed.example.sql says how to add them. Until then nobody can sign up.

create or replace function public.rm_ok()
returns boolean
language sql stable security definer
set search_path = ''
as $$
  select exists (
    select 1 from public.rm_allowed a
    where a.email = lower(coalesce(auth.jwt() ->> 'email', ''))
  );
$$;
revoke all on function public.rm_ok() from public, anon;
grant execute on function public.rm_ok() to authenticated;

create table if not exists public.rm_entries (
  id         text primary key default gen_random_uuid()::text,
  d          date not null,
  cat        text not null,
  amount     numeric(14,2) not null,
  note       text not null default '',
  account    text not null default '',
  cur        text not null default 'PHP',
  orig       numeric(14,2),
  by_email   text not null default lower(coalesce(auth.jwt() ->> 'email', '')),
  source     text not null default 'app' check (source in ('app','monefy')),
  created_at timestamptz not null default now()
);
create index if not exists rm_entries_d on public.rm_entries (d);

create table if not exists public.rm_config (
  id         text primary key,
  data       jsonb not null,
  updated_at timestamptz not null default now(),
  updated_by text
);

alter table public.rm_entries enable row level security;
alter table public.rm_config  enable row level security;

revoke all on public.rm_entries, public.rm_config, public.rm_allowed from anon;
grant select, insert, update, delete on public.rm_entries, public.rm_config to authenticated;

drop policy if exists rm_entries_two on public.rm_entries;
create policy rm_entries_two on public.rm_entries
  for all to authenticated
  using ((select public.rm_ok())) with check ((select public.rm_ok()));

drop policy if exists rm_config_two on public.rm_config;
create policy rm_config_two on public.rm_config
  for all to authenticated
  using ((select public.rm_ok())) with check ((select public.rm_ok()));

-- Live sync between the two phones
do $$ begin
  alter publication supabase_realtime add table public.rm_entries, public.rm_config;
exception when others then null; end $$;

-- Refuse any sign-up that is not on the allowlist (dedicated project only).
create or replace function public.rm_block_signup()
returns trigger
language plpgsql security definer
set search_path = ''
as $$
begin
  if not exists (select 1 from public.rm_allowed a where a.email = lower(new.email)) then
    raise exception 'This email cannot use Koban';
  end if;
  return new;
end $$;
revoke all on function public.rm_block_signup() from public, anon, authenticated;

drop trigger if exists rm_block_signup on auth.users;
create trigger rm_block_signup
  before insert on auth.users
  for each row execute function public.rm_block_signup();
