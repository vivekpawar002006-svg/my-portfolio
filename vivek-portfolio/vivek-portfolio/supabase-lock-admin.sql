-- ============================================================================
--  LOCK THE ADMIN PANEL TO ONE ACCOUNT  (run once, safe to re-run)
--  Supabase Dashboard -> SQL Editor -> New query -> paste all -> Run
--
--  Admin email: vivekpawar002006@gmail.com
--
--  What it does:
--    1. Public READ stays open (the portfolio needs it).
--    2. Removes ALL old wide-open write policies.
--    3. All WRITES (insert / update / delete) on site_content, projects,
--       skills, education, tools + Storage bucket "portfolio" are allowed
--       ONLY for the owner's JWT.
--    4. Blocks new sign-ups, so nobody else can even create an account.
-- ============================================================================

-- 1) Helper: true only for the owner's session -------------------------------
create or replace function public.vp_is_admin()
returns boolean
language sql
stable
security definer
set search_path = public
as $vp$
  select lower(coalesce(auth.jwt() ->> 'email', '')) = 'vivekpawar002006@gmail.com';
$vp$;

revoke all on function public.vp_is_admin() from public;
grant execute on function public.vp_is_admin() to anon, authenticated;

-- 2) Tables: public read, owner-only write -----------------------------------
do $vp$
declare
  t text;
  a text;
begin
  foreach t in array array['site_content','projects','skills','education','tools']
  loop
    -- remove our own policies first (so re-running is clean)
    execute format('drop policy if exists %I on public.%I', 'vp_read_'  || t, t);
    execute format('drop policy if exists %I on public.%I', 'vp_write_' || t, t);

    -- remove legacy wide-open policies created by earlier setup / Supabase UI
    execute format('drop policy if exists %I on public.%I', 'Anyone can view ' || t, t);
    foreach a in array array['insert','update','delete'] loop
      execute format('drop policy if exists %I on public.%I',
                     'Authenticated users can ' || a || ' ' || t, t);
    end loop;

    -- public read
    execute format(
      'create policy %I on public.%I for select to anon, authenticated using (true)',
      'vp_read_' || t, t);

    -- owner-only write
    execute format(
      'create policy %I on public.%I for all to authenticated using (public.vp_is_admin()) with check (public.vp_is_admin())',
      'vp_write_' || t, t);
  end loop;
end
$vp$;

-- 3) Storage bucket "portfolio": public read, owner-only write ---------------
drop policy if exists "vp_read_photos" on storage.objects;
create policy "vp_read_photos" on storage.objects
  for select to anon, authenticated using (bucket_id = 'portfolio');

drop policy if exists "vp_insert_photos" on storage.objects;
create policy "vp_insert_photos" on storage.objects
  for insert to authenticated
  with check (bucket_id = 'portfolio' and public.vp_is_admin());

drop policy if exists "vp_update_photos" on storage.objects;
create policy "vp_update_photos" on storage.objects
  for update to authenticated
  using (bucket_id = 'portfolio' and public.vp_is_admin())
  with check (bucket_id = 'portfolio' and public.vp_is_admin());

drop policy if exists "vp_delete_photos" on storage.objects;
create policy "vp_delete_photos" on storage.objects
  for delete to authenticated
  using (bucket_id = 'portfolio' and public.vp_is_admin());

-- 3b) Drop legacy storage write policies that reference the portfolio bucket
do $vp$
declare p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename  = 'objects'
      and policyname not in ('vp_read_photos','vp_insert_photos','vp_update_photos','vp_delete_photos')
      and (coalesce(qual,'') like '%portfolio%' or coalesce(with_check,'') like '%portfolio%')
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
    raise notice 'Dropped legacy storage policy: %', p.policyname;
  end loop;
end
$vp$;

-- 4) Block every new sign-up except the owner --------------------------------
create or replace function public.vp_block_new_signups()
returns trigger
language plpgsql
security definer
set search_path = public
as $vp$
begin
  if lower(coalesce(new.email, '')) <> 'vivekpawar002006@gmail.com' then
    raise exception 'Sign-ups are disabled for this project.'
      using errcode = '42501';
  end if;
  return new;
end;
$vp$;

do $vp$
begin
  begin
    drop trigger if exists vp_block_new_signups on auth.users;
    create trigger vp_block_new_signups
      before insert on auth.users
      for each row execute function public.vp_block_new_signups();
    raise notice 'Sign-up trigger installed.';
  exception when insufficient_privilege then
    raise notice 'No permission for auth.users trigger. Disable sign-ups manually: Dashboard > Authentication > Sign In / Providers > Email > turn OFF "Allow new users to sign up".';
  end;
end
$vp$;

-- 5) VERIFY: this list must contain NO "Authenticated users can ..." rows ----
select tablename, policyname, cmd, roles::text
from pg_policies
where schemaname = 'public'
  and tablename in ('site_content','projects','skills','education','tools')
order by tablename, policyname;

-- 5b) Storage policies on the portfolio bucket
select policyname, cmd, roles::text
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

-- 5c) Sign-up blocker installed?  Expect one row: vp_block_new_signups
select tgname as signup_trigger
from pg_trigger
where tgrelid = 'auth.users'::regclass
  and tgname = 'vp_block_new_signups';

-- Optional: list existing auth accounts (must be only the owner)
-- select id, email, created_at, email_confirmed_at from auth.users order by created_at;
