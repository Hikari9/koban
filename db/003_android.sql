-- Koban's Android app updates itself from here. One row a version: its number, its checksum and the APK in base64.
-- Only the people in rm_allowed can read it, and nobody can write to it through the API: android/release.py makes the SQL that adds a version.
begin;
create table if not exists public.rm_android (
  code   int primary key check (code > 0),
  name   text not null check (name ~ '^\d+(\.\d+){1,2}$'),
  notes  text not null default '',
  size   int not null check (size between 1 and 20971520),
  sha256 text not null check (sha256 ~ '^[0-9a-f]{64}$'),
  apk    text not null default '',
  ready  boolean not null default false, -- phones see a version only once all of it is here
  at     timestamptz not null default now(),
  constraint rm_android_whole check (not ready or (length(decode(apk, 'base64')) = size and encode(sha256(decode(apk, 'base64')), 'hex') = sha256))
);
alter table public.rm_android enable row level security;
revoke all on public.rm_android from anon, authenticated;
grant select on public.rm_android to authenticated;
drop policy if exists rm_android_two on public.rm_android;
create policy rm_android_two on public.rm_android
  for select to authenticated
  using (ready and (select public.rm_ok()));
commit;
notify pgrst, 'reload schema';

-- To undo: drop table public.rm_android;
