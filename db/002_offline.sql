-- Koban offline: two times on every entry. Run once, before or after the website that uses them; both orders work.
--   edited_at   when a person last changed it, on any phone, with or without signal. The later one wins a clash.
--   updated_at  when the server got that. A phone fetches only what is newer than its own copy.
-- Adds two columns, an index and a trigger. No entry's date, amount, category or note changes.
begin;
alter table public.rm_entries
  add column if not exists edited_at  timestamptz not null default now(),
  add column if not exists updated_at timestamptz not null default now();
create index if not exists rm_entries_updated on public.rm_entries (updated_at);

create or replace function public.rm_touch()
returns trigger
language plpgsql
set search_path = ''
as $$
begin
  new.updated_at := clock_timestamp();
  if tg_op = 'UPDATE' and new.edited_at is not distinct from old.edited_at then
    new.edited_at := new.updated_at; -- changed by something that does not say when
  end if;
  new.edited_at := least(coalesce(new.edited_at, new.updated_at), new.updated_at); -- a phone with a fast clock cannot win forever
  return new;
end $$;
revoke all on function public.rm_touch() from public, anon, authenticated;

drop trigger if exists rm_touch on public.rm_entries;
create trigger rm_touch before insert or update on public.rm_entries
  for each row execute function public.rm_touch();
commit;
notify pgrst, 'reload schema';

-- To undo: drop trigger rm_touch on public.rm_entries; drop function public.rm_touch();
--          alter table public.rm_entries drop column edited_at, drop column updated_at;
