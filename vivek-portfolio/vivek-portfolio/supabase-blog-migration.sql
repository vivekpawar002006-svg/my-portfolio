-- ============================================================================
--  BLOG MIGRATION — AI Blog Agent (safe, additive, re-runnable)
--  Supabase Dashboard -> SQL Editor -> New query -> paste all -> Run
--
--  Ye script purane portfolio tables/data ko chhoota nahi hai. Sirf:
--    1. blog_posts table banata hai
--    2. publish / slug-lock / facts guard triggers lagata hai
--    3. owner-only RLS + public read (sirf Published) lagata hai
--    4. blog-images storage bucket banata hai
--    5. timezone-safe scheduled publishing function + pg_cron job lagata hai
--    6. blog_posts ko supabase_realtime me add karta hai
--
--  Zaroori: pehle supabase-lock-admin.sql chala hua hona chahiye, kyunki
--  ye policies public.vp_is_admin() use karti hain.
-- ============================================================================

-- 0) Safety: owner helper must exist -----------------------------------------
do $vp$
begin
  if to_regprocedure('public.vp_is_admin()') is null then
    raise exception 'Run supabase-lock-admin.sql first: public.vp_is_admin() is missing.';
  end if;
end
$vp$;

-- Refuse to alter an unrelated/pre-existing table with the same name.
do $vp$
declare
  existing_comment text;
begin
  if to_regclass('public.blog_posts') is not null then
    select obj_description('public.blog_posts'::regclass, 'pg_class') into existing_comment;
    if existing_comment is distinct from 'AI Blog Agent posts. Public can read Published rows only; owner can write.' then
      raise exception 'public.blog_posts already exists and is not identified as this Blog Agent table. Inspect it and back it up before proceeding.';
    end if;
  end if;
end
$vp$;

-- 1) Table -------------------------------------------------------------------
create table if not exists public.blog_posts (
  id                uuid primary key default gen_random_uuid(),
  created_at        timestamptz not null default now(),
  updated_at        timestamptz not null default now(),

  focus_keyword     text not null default '',
  experience_notes  jsonb not null default '[]'::jsonb,
  target_reader     text not null default '',
  language          text not null default 'English'
                    check (language in ('English','Hindi','Hinglish')),

  title             text not null default '',
  title_options     jsonb not null default '[]'::jsonb,
  slug              text unique,
  slug_locked       boolean not null default false,

  meta_title        text not null default '',
  meta_description  text not null default '',
  excerpt           text not null default '',
  category          text not null default 'Web Development'
                    check (category in ('Web Development','AI','Video Editing','Digital Marketing')),
  tags              text[] not null default '{}',

  cover_image_url   text,
  cover_image_alt   text not null default '',
  content_html      text not null default '',
  outline           jsonb not null default '[]'::jsonb,
  outline_approved  boolean not null default false,

  faqs              jsonb not null default '[]'::jsonb,
  internal_links    jsonb not null default '[]'::jsonb,
  facts             jsonb not null default '[]'::jsonb,

  status            text not null default 'Draft'
                    check (status in ('Draft','Scheduled','Published')),
  scheduled_for     timestamptz,
  facts_checked     boolean not null default false,
  noindex           boolean not null default false,
  readthrough_checked boolean not null default false,
  image_rights_checked boolean not null default false,

  author_name       text not null default 'Vivek Pawar',
  published_at      timestamptz,
  reading_time      integer not null default 1 check (reading_time >= 0),
  canonical_url     text not null default '',
  seo_score         integer not null default 0 check (seo_score between 0 and 100),
  workflow_stage    integer not null default 1 check (workflow_stage between 1 and 9),
  source            text not null default 'manual' check (source in ('manual','ai'))
);

alter table public.blog_posts
  add column if not exists readthrough_checked boolean not null default false,
  add column if not exists image_rights_checked boolean not null default false;

comment on table public.blog_posts is 'AI Blog Agent posts. Public can read Published rows only; owner can write.';

create index if not exists vp_blog_status_published_idx
  on public.blog_posts (status, published_at desc nulls last);
create index if not exists vp_blog_updated_idx
  on public.blog_posts (updated_at desc);
create index if not exists vp_blog_scheduled_idx
  on public.blog_posts (scheduled_for)
  where status = 'Scheduled';
create index if not exists vp_blog_tags_idx
  on public.blog_posts using gin (tags);
do $vp$
begin
  if exists (
    select 1 from public.blog_posts
    where btrim(coalesce(focus_keyword, '')) <> ''
    group by lower(btrim(focus_keyword)) having count(*) > 1
  ) then
    raise exception 'Duplicate focus keywords exist. Resolve them before creating the unique index; no rows were changed.';
  end if;
  if exists (
    select 1 from public.blog_posts
    where btrim(coalesce(meta_description, '')) <> ''
    group by lower(btrim(meta_description)) having count(*) > 1
  ) then
    raise exception 'Duplicate meta descriptions exist. Resolve them before creating the unique index; no rows were changed.';
  end if;
end
$vp$;
create unique index if not exists vp_blog_focus_keyword_all_unique
  on public.blog_posts (lower(btrim(focus_keyword)))
  where btrim(focus_keyword) <> '';
create unique index if not exists vp_blog_meta_description_unique
  on public.blog_posts (lower(btrim(meta_description)))
  where btrim(meta_description) <> '';

-- 2) Timestamps + publish guards --------------------------------------------
create or replace function public.vp_blog_touch()
returns trigger
language plpgsql
set search_path = public
as $vp$
begin
  new.updated_at := now();
  return new;
end
$vp$;

create or replace function public.vp_blog_guard()
returns trigger
language plpgsql
security definer
set search_path = public
as $vp$
declare
  unchecked integer := 0;
begin
  if new.slug is not null and btrim(new.slug) <> ''
     and new.slug !~ '^[a-z0-9]+(-[a-z0-9]+)*$' then
    raise exception 'slug_invalid: use lowercase letters, numbers and hyphens only'
      using errcode = '22023';
  end if;

  -- Slug is permanent after the first publication (even if unpublished later).
  if tg_op = 'UPDATE' and coalesce(old.slug_locked, false)
     and new.slug is distinct from old.slug then
    raise exception 'slug_locked: the slug cannot change after publication'
      using errcode = '22023';
  end if;

  if new.status = 'Published' then
    if not coalesce(new.facts_checked, false) then
      raise exception 'facts_checked_required: tick the Facts Checked box first'
        using errcode = '22023';
    end if;

    if jsonb_typeof(coalesce(new.facts, '[]'::jsonb)) <> 'array' then
      raise exception 'facts_invalid: facts must be a JSON array'
        using errcode = '22023';
    end if;

    if jsonb_array_length(coalesce(new.facts, '[]'::jsonb)) = 0 then
      raise exception 'facts_required: add at least one fact to check before publishing'
        using errcode = '22023';
    end if;

    select count(*) into unchecked
    from jsonb_array_elements(coalesce(new.facts, '[]'::jsonb)) f
    where coalesce((f ->> 'checked')::boolean, false) = false;

    if unchecked > 0 then
      raise exception 'facts_review_required: tick every item in the Facts to Check list'
        using errcode = '22023';
    end if;

    if btrim(coalesce(new.cover_image_url, '')) = '' or btrim(coalesce(new.cover_image_alt, '')) = '' then
      raise exception 'cover_image_required: add a cover image and descriptive alt text'
        using errcode = '22023';
    end if;
    if not coalesce(new.image_rights_checked, false) then
      raise exception 'image_rights_required: confirm image usage rights before publishing'
        using errcode = '22023';
    end if;
    if not coalesce(new.readthrough_checked, false) then
      raise exception 'readthrough_required: read the full blog before publishing'
        using errcode = '22023';
    end if;

    if btrim(coalesce(new.title, '')) = '' or btrim(coalesce(new.content_html, '')) = ''
       or new.slug is null or btrim(new.slug) = '' then
      raise exception 'publish_incomplete: title, slug and content are required'
        using errcode = '22023';
    end if;

    new.published_at := coalesce(new.published_at, now());
    new.slug_locked := true;
    if btrim(coalesce(new.canonical_url, '')) = '' then
      new.canonical_url := 'https://vivek-portfolio-umber.vercel.app/blog/' || new.slug;
    end if;
  end if;

  if new.status = 'Scheduled' then
    if new.scheduled_for is null then
      raise exception 'schedule_required: choose a date and time'
        using errcode = '22023';
    end if;
    if not coalesce(new.facts_checked, false) then
      raise exception 'facts_checked_required: tick the Facts Checked box before scheduling'
        using errcode = '22023';
    end if;
    if jsonb_typeof(coalesce(new.facts, '[]'::jsonb)) <> 'array' then
      raise exception 'facts_invalid: facts must be a JSON array'
        using errcode = '22023';
    end if;
    if jsonb_array_length(coalesce(new.facts, '[]'::jsonb)) = 0 then
      raise exception 'facts_required: add at least one fact to check before scheduling'
        using errcode = '22023';
    end if;
    select count(*) into unchecked
    from jsonb_array_elements(coalesce(new.facts, '[]'::jsonb)) f
    where coalesce((f ->> 'checked')::boolean, false) = false;
    if unchecked > 0 then
      raise exception 'facts_review_required: tick every fact before scheduling'
        using errcode = '22023';
    end if;
    if btrim(coalesce(new.cover_image_url, '')) = '' or btrim(coalesce(new.cover_image_alt, '')) = '' then
      raise exception 'cover_image_required: add a cover image and descriptive alt text before scheduling'
        using errcode = '22023';
    end if;
    if not coalesce(new.image_rights_checked, false) then
      raise exception 'image_rights_required: confirm image usage rights before scheduling'
        using errcode = '22023';
    end if;
    if not coalesce(new.readthrough_checked, false) then
      raise exception 'readthrough_required: read the full blog before scheduling'
        using errcode = '22023';
    end if;
  end if;

  if new.status <> 'Scheduled' then
    new.scheduled_for := null;
  end if;

  new.updated_at := now();
  return new;
end
$vp$;

drop trigger if exists vp_blog_touch on public.blog_posts;
create trigger vp_blog_touch
  before insert or update on public.blog_posts
  for each row execute function public.vp_blog_touch();

drop trigger if exists vp_blog_guard on public.blog_posts;
create trigger vp_blog_guard
  before insert or update on public.blog_posts
  for each row execute function public.vp_blog_guard();

-- 3) RLS: public reads Published only, owner writes -------------------------
alter table public.blog_posts enable row level security;

drop policy if exists vp_blog_public_read on public.blog_posts;
create policy vp_blog_public_read
  on public.blog_posts for select
  to anon, authenticated
  using (status = 'Published');

drop policy if exists vp_blog_owner_write on public.blog_posts;
create policy vp_blog_owner_write
  on public.blog_posts for all
  to authenticated
  using (public.vp_is_admin())
  with check (public.vp_is_admin());

revoke all on public.blog_posts from anon;
grant select on public.blog_posts to anon, authenticated;
grant insert, update, delete on public.blog_posts to authenticated;

-- 4) Storage bucket: blog-images (public read, owner write) ----------------
insert into storage.buckets (id, name, public)
values ('blog-images', 'blog-images', true)
on conflict (id) do nothing;

do $vp$
declare
  bucket_public boolean;
begin
  select public into bucket_public from storage.buckets where id = 'blog-images';
  if bucket_public is distinct from true then
    raise exception 'The existing blog-images bucket is not public. Inspect it before changing its visibility.';
  end if;
end
$vp$;

drop policy if exists vp_blog_read_images on storage.objects;
create policy vp_blog_read_images
  on storage.objects for select
  to anon, authenticated
  using (bucket_id = 'blog-images');

drop policy if exists vp_blog_insert_images on storage.objects;
create policy vp_blog_insert_images
  on storage.objects for insert
  to authenticated
  with check (bucket_id = 'blog-images' and public.vp_is_admin());

drop policy if exists vp_blog_update_images on storage.objects;
create policy vp_blog_update_images
  on storage.objects for update
  to authenticated
  using (bucket_id = 'blog-images' and public.vp_is_admin())
  with check (bucket_id = 'blog-images' and public.vp_is_admin());

drop policy if exists vp_blog_delete_images on storage.objects;
create policy vp_blog_delete_images
  on storage.objects for delete
  to authenticated
  using (bucket_id = 'blog-images' and public.vp_is_admin());

-- 5) Reliable scheduled publishing -----------------------------------------
-- SECURITY DEFINER is required because the scheduler has no user session.
-- It can ONLY publish rows that are already Scheduled, past due, facts-checked
-- and fully reviewed. It can never publish a draft or change content.
create or replace function public.vp_publish_due_posts()
returns integer
language plpgsql
security definer
set search_path = public
as $vp$
declare
  n integer := 0;
begin
  update public.blog_posts
     set status = 'Published',
         published_at = coalesce(published_at, scheduled_for, now()),
         scheduled_for = null,
         canonical_url = case
           when btrim(coalesce(canonical_url, '')) = ''
             then 'https://vivek-portfolio-umber.vercel.app/blog/' || slug
           else canonical_url
         end,
         updated_at = now()
   where status = 'Scheduled'
     and scheduled_for is not null
     and scheduled_for <= now()
     and facts_checked = true
     and not exists (
       select 1
       from jsonb_array_elements(coalesce(facts, '[]'::jsonb)) f
       where coalesce((f ->> 'checked')::boolean, false) = false
     );

  get diagnostics n = row_count;
  return n;
end
$vp$;

revoke all on function public.vp_publish_due_posts() from public;
grant execute on function public.vp_publish_due_posts() to anon, authenticated;

-- pg_cron is the primary scheduler (runs even when Render is asleep).
do $vp$
begin
  begin
    create extension if not exists pg_cron;
  exception when others then
    raise notice 'pg_cron could not be enabled: %', sqlerrm;
  end;

  begin
    perform cron.unschedule('vp_publish_due_posts');
  exception when others then
    null;
  end;

  begin
    perform cron.schedule(
      'vp_publish_due_posts',
      '* * * * *',
      'select public.vp_publish_due_posts();'
    );
    raise notice 'pg_cron job installed: vp_publish_due_posts (every minute).';
  exception when others then
    raise notice 'pg_cron job not installed (%). Render fallback will publish due posts.', sqlerrm;
  end;
end
$vp$;

-- 6) Realtime (admin dashboard can refresh live) ---------------------------
do $vp$
begin
  alter publication supabase_realtime add table public.blog_posts;
exception
  when duplicate_object then null;
  when undefined_object then null;
end
$vp$;

-- 7) Ask PostgREST to reload the schema immediately ------------------------
notify pgrst, 'reload schema';

-- 8) Verify -----------------------------------------------------------------
select table_name
from information_schema.tables
where table_schema = 'public' and table_name = 'blog_posts';

select policyname, cmd, roles::text
from pg_policies
where schemaname = 'public' and tablename = 'blog_posts'
order by policyname;

do $vp$
declare
  j record;
begin
  if to_regclass('cron.job') is not null then
    select jobname, schedule, command into j
    from cron.job where jobname = 'vp_publish_due_posts' limit 1;
    if found then
      raise notice 'pg_cron job ready: % (%)', j.jobname, j.schedule;
    else
      raise notice 'pg_cron job not found. Render scheduler fallback is active.';
    end if;
  else
    raise notice 'pg_cron is not installed. Render scheduler fallback is active.';
  end if;
end
$vp$;
