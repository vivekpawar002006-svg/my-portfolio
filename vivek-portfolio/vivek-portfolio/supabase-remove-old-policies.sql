-- ============================================================================
--  STEP 2 - REMOVE OLD WIDE-OPEN POLICIES
--  Run once in: Supabase Dashboard -> SQL Editor -> New query -> Run
--  Safe to re-run. Owner email: vivekpawar002006@gmail.com
--
--  Why: earlier policies like "Authenticated users can insert projects"
--  are permissive, and RLS policies are OR-ed. So ANY logged-in user could
--  still write even after the vp_write_* lock was added.
--  This file removes them; only vp_read_* (public) and vp_write_* (owner)
--  remain from supabase-lock-admin.sql.
-- ============================================================================

-- 1) Public tables: drop legacy wide-open policies ---------------------------
do $vp$
declare
  t text;
  a text;
begin
  foreach t in array array['site_content','projects','skills','education','tools']
  loop
    execute format('drop policy if exists %I on public.%I',
                   'Anyone can view ' || t, t);

    foreach a in array array['insert','update','delete']
    loop
      execute format('drop policy if exists %I on public.%I',
                     'Authenticated users can ' || a || ' ' || t, t);
    end loop;
  end loop;
end
$vp$;

-- 2) Storage: drop legacy policies that touch bucket "portfolio" ------------
do $vp$
declare
  p record;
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

-- 3) VERIFY -----------------------------------------------------------------
-- Must show ONLY vp_read_* (SELECT) and vp_write_* (ALL) rows.
select tablename, policyname, cmd, roles::text
from pg_policies
where schemaname = 'public'
  and tablename in ('site_content','projects','skills','education','tools')
order by tablename, policyname;

-- Must show ONLY vp_* storage policies.
select policyname, cmd, roles::text
from pg_policies
where schemaname = 'storage' and tablename = 'objects'
order by policyname;

-- Must return exactly one row: vp_block_new_signups
select tgname as signup_trigger
from pg_trigger
where tgrelid = 'auth.users'::regclass
  and tgname = 'vp_block_new_signups';
