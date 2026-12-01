-- ============================================================
-- SUPABASE SETUP for Vivek Pawar portfolio admin
--
-- !! ALREADY APPLIED to the live project - you do NOT need to run this.
-- !! It creates OPEN write policies (any authenticated user).
--    The real lock is supabase-lock-admin.sql.
--
-- If you ever re-run this file (fresh project / reset), you MUST run
-- supabase-lock-admin.sql again right after it, otherwise writes are open.
-- ============================================================

-- 1) GRANTS: the admin user signs in as role "authenticated".
--    By default this project's tables were created without granting
--    write privileges to that role, which caused HTTP 403 on save.
grant usage on schema public to anon, authenticated;
grant select on public.site_content, public.projects, public.skills,
              public.education, public.tools to anon, authenticated;
grant insert, update, delete on public.site_content, public.projects,
      public.skills, public.education, public.tools to authenticated;

-- 2) ROW LEVEL SECURITY: everyone reads, only logged-in admins write.
alter table public.site_content enable row level security;
alter table public.projects     enable row level security;
alter table public.skills       enable row level security;
alter table public.education    enable row level security;
alter table public.tools        enable row level security;

drop policy if exists "vp_read_site_content" on public.site_content;
create policy "vp_read_site_content" on public.site_content
  for select to anon, authenticated using (true);
drop policy if exists "vp_write_site_content" on public.site_content;
create policy "vp_write_site_content" on public.site_content
  for all to authenticated using (true) with check (true);

drop policy if exists "vp_read_projects" on public.projects;
create policy "vp_read_projects" on public.projects
  for select to anon, authenticated using (true);
drop policy if exists "vp_write_projects" on public.projects;
create policy "vp_write_projects" on public.projects
  for all to authenticated using (true) with check (true);

drop policy if exists "vp_read_skills" on public.skills;
create policy "vp_read_skills" on public.skills
  for select to anon, authenticated using (true);
drop policy if exists "vp_write_skills" on public.skills;
create policy "vp_write_skills" on public.skills
  for all to authenticated using (true) with check (true);

drop policy if exists "vp_read_education" on public.education;
create policy "vp_read_education" on public.education
  for select to anon, authenticated using (true);
drop policy if exists "vp_write_education" on public.education;
create policy "vp_write_education" on public.education
  for all to authenticated using (true) with check (true);

drop policy if exists "vp_read_tools" on public.tools;
create policy "vp_read_tools" on public.tools
  for select to anon, authenticated using (true);
drop policy if exists "vp_write_tools" on public.tools;
create policy "vp_write_tools" on public.tools
  for all to authenticated using (true) with check (true);

-- 3) Make sure the columns the admin panel writes actually exist.
alter table public.projects add column if not exists image_url text;
alter table public.projects add column if not exists sort_order integer default 0;
alter table public.tools    add column if not exists logo_url text;
alter table public.tools    add column if not exists sort_order integer default 0;
alter table public.skills   add column if not exists sort_order integer default 0;
alter table public.education add column if not exists sort_order integer default 0;

-- 4) Public Storage bucket for photos (the earlier setup created none).
insert into storage.buckets (id, name, public)
values ('portfolio', 'portfolio', true)
on conflict (id) do update set public = true;

grant usage on schema storage to anon, authenticated;
grant select, insert, update, delete on storage.objects to authenticated;

drop policy if exists "vp_read_photos" on storage.objects;
create policy "vp_read_photos" on storage.objects
  for select to anon, authenticated using (bucket_id = 'portfolio');
drop policy if exists "vp_insert_photos" on storage.objects;
create policy "vp_insert_photos" on storage.objects
  for insert to authenticated with check (bucket_id = 'portfolio');
drop policy if exists "vp_update_photos" on storage.objects;
create policy "vp_update_photos" on storage.objects
  for update to authenticated using (bucket_id = 'portfolio') with check (bucket_id = 'portfolio');
drop policy if exists "vp_delete_photos" on storage.objects;
create policy "vp_delete_photos" on storage.objects
  for delete to authenticated using (bucket_id = 'portfolio');

-- 5) Realtime: publish the tables so index.html gets live updates.
do $$
begin
  alter publication supabase_realtime add table public.site_content;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.projects;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.skills;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.education;
exception when duplicate_object then null;
end $$;
do $$
begin
  alter publication supabase_realtime add table public.tools;
exception when duplicate_object then null;
end $$;
