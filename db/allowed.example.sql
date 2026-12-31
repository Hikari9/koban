-- Who may sign up, read and write. Copy this file to db/allowed.sql, which git ignores, put the real emails there in small
-- letters, and run that copy in Supabase after 001_schema.sql. Never commit real emails: this repo is public.
insert into public.rm_allowed (email, name) values
  ('you@example.com', 'You'),
  ('someone@example.com', 'Someone')
on conflict (email) do nothing;
-- To take someone out: delete from public.rm_allowed where email = 'someone@example.com';
