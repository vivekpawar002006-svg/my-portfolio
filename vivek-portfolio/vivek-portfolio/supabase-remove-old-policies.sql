-- ============================================================================
--  STEP 2 - REMOVE OLD WIDE-OPEN POLICIES
--  Supabase Dashboard -> SQL Editor -> New query -> paste -> Run
--  Safe to re-run. Owner email: vivekpawar002006@gmail.com
--
--  Why: RLS policies are OR-ed. Old policies such as
--  "Authenticated users can insert projects" let ANY logged-in user write,
--  even though vp_write_* is owner-only. This removes everything that is
--  not a vp_* policy, so only these remain:
--      vp_read_*   -> public read  (portfolio needs it)
--      vp_write_*  -> owner write  (only vivekpawar002006@gmail.com)
-- ============================================================================

-- 1) Public tables -----------------------------------------------------------
do $vp$
declare
  p record;
begin
  for p in
    select tablename, policyname
    from pg_policies
    where schemaname = 'public'
      and tablename in ('site_content','projects','skills','education','tools')
      and left(policyname, 3) <> 'vp_'
  loop
    execute format('drop policy if exists %I on public.%I', p.policyname, p.tablename);
    raise notice 'Dropped: %.%', p.tablename, p.policyname;
  end loop;
end
$vp$;

-- 2) Storage bucket "portfolio" ----------------------------------------------
do $vp$
declare
  p record;
begin
  for p in
    select policyname
    from pg_policies
    where schemaname = 'storage'
      and tablename  = 'objects'
      and left(policyname, 3) <> 'vp_'
      and (coalesce(qual,'') like '%portfolio%' or coalesce(with_check,'') like '%portfolio%')
  loop
    execute format('drop policy if exists %I on storage.objects', p.policyname);
    raise notice 'Dropped storage: %', p.policyname;
  end loop;
end
$vp$;

-- 3) VERIFY ------------------------------------------------------------------
-- Must show ONLY vp_read_* (SELECT) and vp_write_* (ALL).
select tablename, policyname, cmd, roles::text
from pg_policies
where schemaname = 'public'
  and tablename in ('site_content','projects','skills','education','tools')
order by tablename, policyname;

-- Must show ONLY vp_* rows.
select policyname, cmd, roles::text
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

-- Must return exactly one row: vp_block_new_signups
select tgname as signup_trigger
from pg_trigger
where tgrelid = 'auth.users'::regclass
  and tgname = 'vp_block_new_signups';
