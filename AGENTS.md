# agent.md — Vivek Pawar Portfolio + Supabase Admin Panel

This file tells any coding agent how this repository works and how to make safe changes.

## Goal
A static, single-file portfolio site plus a password-protected admin panel.
All content is edited in `admin.html` and stored in the existing Supabase
project. The public site reflects changes live via Supabase Realtime.

## Repo / links
- GitHub: https://github.com/vivekpawar002006-svg/my-portfolio
- Live public portfolio (root): https://vivekpawar002006-svg.github.io/my-portfolio/
- GitHub Pages source: `gh-pages` branch, root path `/`
- Vercel public portfolio: https://vivek-portfolio-umber.vercel.app/ (alias `/portfolio.html`).
  Admin is NOT deployed to Vercel.
- Admin panel (online, owner only): https://vivekpawar002006-svg.github.io/my-portfolio/admin.html
- Re-deploy Vercel after public-site changes:
  `npx vercel@latest deploy --prod --yes` run from
  `vivek-portfolio/vivek-portfolio` (after `vercel link --project vivek-portfolio`).
- Vercel canonical host is `https://vivek-portfolio-umber.vercel.app` — update canonical/OG/sitemap if it changes.

## Files
All app files live in `vivek-portfolio/vivek-portfolio/`:

| File | Purpose |
|---|---|
| `index.html` | Public portfolio at root `/`. Full copy of `portfolio.html` with canonical to root. Do NOT redirect to admin. |
| `admin.html` | Admin dashboard: Supabase Auth login, editing UI, image upload, settings, and AI Blog Manager. The login page is served by GitHub Pages but is not secret; owner auth/RLS protect data and writes. `noindex,nofollow`; excluded from Vercel. |
| `portfolio.html` | Public portfolio alias. Loads Supabase data and subscribes to realtime. Canonical points to root. Design must stay unchanged. |
| `blog-common.js` | UMD shared blog rules used by `admin.html` and the backend: limits, slugify, entity-safe `escapeHtml`, `sanitizeHtml`, word count, outline/facts helpers, SEO score, publish issues, `normalizePost`. Exposes `window.VPBlog` / `require()`. |
| `vercel.json` | Rewrites `/blog`, `/blog/:path*` and `/blog-sitemap.xml` to the Render backend. Only affects the Vercel public site. |
| `supabase-config.js` | Public config: Project URL, anon/publishable key, admin email, `apiBase` (Render), table names, bucket name. Safe to commit. |
| `supabase-setup.sql` | Base schema setup: grants, RLS, storage bucket, realtime publication. |
| `supabase-lock-admin.sql` | Run once after the setup: public read, owner-only write on all tables + Storage, and blocks new sign-ups. |
| `supabase-blog-migration.sql` | Run once: `blog_posts` table, indexes, publish/slug/facts triggers, owner RLS, `blog-images` bucket, `vp_publish_due_posts()` + pg_cron, realtime. |
| `start-admin.sh` | Serves the folder on `127.0.0.1` so the admin panel can be used locally. |
| `README.txt` | Human-readable setup/testing notes. |
| `.gitignore` | Blocks `.env*` and any `*service*role*` files. |

Outside that folder, at the repo root:

| File | Purpose |
|---|---|
| `backend/server.js` | Optional zero-dependency Node server: serves the site, a read-only JSON API (`/api/health`, `/api/content`), the server-rendered blog (`/blog`, `/blog/:slug`, `/blog-sitemap.xml`) and the blog admin/AI API. Uses only the public anon key + forwarded user tokens. Never add a `service_role` key. Lives outside the Vercel root directory, so it is not deployed to Vercel. |
| `backend/blog-api.js` | Blog routes: public SSR pages/sitemap, admin CRUD, publish/schedule/unpublish gates, AI + image validation. |
| `backend/blog-data.js` | Supabase REST helpers (anon key or forwarded user token), admin JWT verification, image URL probing, `publishDue()`. |
| `backend/blog-ai.js` | OpenAI-compatible AI actions (`titles`, `outline`, `full`, `seo`, `facts`, `field`, `check`) with strict no-invention rules. |
| `backend/blog-views.js` | SSR listing/post/404/setup/error pages + sitemap: one H1, OG/Twitter/canonical/robots, BlogPosting + BreadcrumbList + FAQPage JSON-LD. |
| `backend/README.md` | How to run/test the optional API server and the blog API/env vars. |

Release zip: `vivek-portfolio-admin-supabase.zip` at repo root. It must include
both `backend/` and `vivek-portfolio/`, and exclude local secrets/build output.
Regenerate it after any change with:

```bash
cd /workspaces/my-portfolio
zip -r -FS vivek-portfolio-admin-supabase.zip backend vivek-portfolio \
  -x "*/.env*" "*/node_modules/*" "*/.vercel/*" "*/.git/*" \
     "*service*role*" "*.pem" "*.DS_Store"
```

## Supabase
- Project: `https://kkcqhgllyhlnjcmidvpr.supabase.co`
- Key in config is the **anon/publishable** key — public by design.
- **Never** use or commit a `service_role` key.
- Admin email: `vivekpawar002006@gmail.com`. Password is only in Supabase Auth — never in a file.

### Existing schema (do not create a new `portfolio_content` table)
- `site_content` — one row (`id` uuid). JSON columns: `hero`, `about`, `contact`.
  The full admin snapshot is also stored at `hero._admin` so all fields survive.
- `projects` — `id`, `name`, `description`, `link`, `image_url`, `sort_order`, timestamps.
- `skills` — `id`, `name`, `sort_order`, timestamps.
- `education` — `id`, `degree`, `institution`, `sort_order`, timestamps.
- `tools` — `id`, `name`, `logo_url`, `sort_order`, timestamps.
- Storage bucket: `portfolio` (public read, authenticated write).

`admin.html` has an adapter (`fromTables`, `dFromSnap`, `syncRows`) between the
admin's `D` object and these tables. **Keep row `id` values when mapping** —
updates/deletes use them. Skills are strings in `D` but `{id,name}` in `SNAP`.

`supabase-setup.sql` must be run in the Supabase SQL Editor (needs service
rights) to grant writes to `authenticated`, enable RLS, create the bucket and
add the five tables to `supabase_realtime`. It is already run in the live project.

## Auth behaviour (important)
- `persistSession:false`, `autoRefreshToken:true`, `detectSessionInUrl:false`.
- Boot does **not** restore a Supabase session — every page load shows the login screen.
- `clearSavedSessions()` removes old `sb-*-auth-token` keys from localStorage.
- Log out calls `SB.auth.signOut()`.
- Reason: so nobody else can use the panel from the same browser without the password.
- Do not re-enable session persistence or auto-unlock on boot.

## Data flow
1. Admin edits update `D` and call `scheduleSave()` → `persist()` → `remoteSave()`.
2. `remoteSave()` upserts `site_content` and diff-syncs projects/skills/education/tools via `syncRows`.
3. Photos are canvas-compressed, uploaded to Storage `portfolio`, and only the public URL goes into JSON.
4. Public site (`index.html` / `portfolio.html`) loads `GET {apiBase}/api/content` from the
   Render backend, maps `site_content`/`projects`/`skills`/`education`/`tools` to a `D`-like
   object and calls `window.__VP_APPLY(data)`.
5. If the API is down/slow (9s timeout, one retry) it falls back to a direct Supabase read of
   the same five tables, then to the `vp_portfolio_v1` localStorage cache.
6. Realtime channels on all five tables (Supabase) trigger a fresh direct read so edits appear
   without refresh. The API response is cached 15s server-side, so realtime never reads it.
7. `apiBase` lives in `supabase-config.js`; set it to `''` to skip the API entirely.

## Blog (AI Blog Agent)
- Table `blog_posts` (see `supabase-blog-migration.sql`). Statuses: `Draft`,
  `Scheduled`, `Published`. Public (anon) can only read `Published`.
- Admin flow: `admin.html` → `BLOG` state → `blogReq()` → Render `/api/blog/*`
  with the signed-in Supabase access token → Supabase REST (RLS is the guard).
- AI flow: `POST /api/blog/ai` with an action (`titles`, `outline`, `full`,
  `seo`, `facts`, `field`, `check`). AI only drafts; the human approves the
  outline and presses Publish/Schedule. Never add server-side auto-publish.
- Publish gate: `facts_checked` + every fact ticked + valid slug + unique
  keyword/slug. Enforced in admin, API and a DB trigger (`vp_blog_guard`).
- Slug is immutable after the first publish (`slug_locked` + trigger + API).
- Scheduling: `pg_cron` job `vp_publish_due_posts()` every minute is primary;
  Render interval fallback is idempotent (`BLOG_SCHEDULER=off` disables it).
  Both only publish already-`Scheduled`, due, facts-checked rows.
- Public blog is SSR by Render (`/blog`, `/blog/:slug`, `/blog-sitemap.xml`)
  and Vercel rewrites those paths via `vercel.json`. Blog text must stay in
  the HTML source — do not convert it to client-only rendering.
- AI env: `AI_API_KEY` (required), `AI_BASE_URL`, `AI_MODEL`, `AI_TIMEOUT_MS`,
  `PUBLIC_SITE_URL`. Missing key → `ai_not_configured` (manual editing works).

### Blog migration (manual; never run from the app)
- The additive SQL is `vivek-portfolio/vivek-portfolio/supabase-blog-migration.sql`.
  It creates/extends only `blog_posts`, the `blog-images` bucket/policies,
  Realtime membership, and the due-post scheduler. It does not create or
  replace portfolio tables and does not delete blog rows.
- Before applying it, make a Supabase backup and inspect the SQL in the
  Dashboard SQL Editor. Run it only with the owner's explicit approval; do not
  run it as part of tests or deployment.
- The SQL requires the existing `public.vp_is_admin()` helper from
  `supabase-lock-admin.sql`. Do not edit or rerun that lock file as part of this
  Blog Agent change.
- It intentionally stops if an existing `blog_posts` table is not identified
  as this Blog Agent's table, if focus keywords/meta descriptions are already
  duplicated, or if an existing `blog-images` bucket is private. Inspect and
  resolve these cases manually; never drop/overwrite existing tables or rows.
- After approved execution, verify `blog_posts` RLS policies, public-read-only
  behavior, the public `blog-images` bucket and owner-only writes, Realtime
  publication membership, and `vp_publish_due_posts()`/`pg_cron`. If Supabase
  does not permit `pg_cron`, configure the Render scheduler fallback.
- Configure and deploy the backend only after migration approval. Required
  hosting values include `HOST=0.0.0.0`, `SUPABASE_URL`, `SUPABASE_ANON_KEY`,
  `ADMIN_EMAIL` (or `SUPABASE_ADMIN_EMAIL`) and `PUBLIC_SITE_URL`. AI is
  optional and server-only: `AI_API_KEY`, `AI_BASE_URL`, `AI_MODEL`,
  `AI_TIMEOUT_MS`. Scheduling options: `BLOG_SCHEDULER` and
  `BLOG_SCHEDULE_INTERVAL_MS`; Render supplies `PORT`.
- Set the public frontend's `apiBase` to the backend URL and verify Vercel
  rewrites `/blog`, `/blog/:slug` and `/blog-sitemap.xml` to that backend.
  Never place an AI key or service-role key in frontend config.

## Design constraint
Do not change the visual design/layout of `portfolio.html` or `admin.html`.
Only backend wiring, data fields and bug fixes are allowed. CSS additions must
be minimal and only for newly added data (e.g. tool logo image).

## Known gotcha
Tool inputs may decode HTML entities (`&amp;` → `&`, `&#39;` → `'`). The `esc()`
helpers in both HTML files therefore build entities with
`String.fromCharCode(38, 34, 39)` style concatenation. Do not replace them with
literal entity strings.

## Local development
```bash
cd /workspaces/my-portfolio/vivek-portfolio/vivek-portfolio
./start-admin.sh
```
Then open `http://127.0.0.1:8080/admin.html` (private admin) or
`http://127.0.0.1:8080/` (public site). Never bind the server to `0.0.0.0`
when the admin panel is served.

## Testing checklist
1. Syntax: extract every inline `<script>` and run `node --check` on each;
   run `node --check` for backend modules.
2. Local mocks: stub `window.supabase` + `window.SUPA_CONFIG`, then verify:
   boot shows login, wrong password rejected, correct login unlocks,
   hero edit upserts `site_content`, skill add/delete uses correct row ids,
   password change calls `auth.updateUser`, portfolio renders 3 projects + More button,
   5 realtime channels subscribe. Test Blog AI actions with mocked provider
   responses and SSR with fixture posts; never use production data for fixtures.
3. Live REST (only with explicit approval and temporary test data):
   auth, INSERT/UPDATE/DELETE on `skills`, `site_content` PATCH, Storage upload/public GET/delete,
   realtime callback after an INSERT.
4. Always clean up temporary test rows/objects and restore `site_content`;
   never run the production Blog Agent migration or deploy without approval.

## Deploy / push
- `main` is the source of truth. `gh-pages` branch holds the public files only.
- After any change: commit to `main`, push, then copy the public files to a
  `gh-pages` worktree, commit and push. Regenerate the zip and commit it too.
- `gh-pages` contains: `index.html`, `portfolio.html`, `admin.html`, `blog-common.js`,
  `images/`, `supabase-config.js`, `robots.txt`, `sitemap.xml`, `README.txt`.
  Never copy the `.sql` files, `start-admin.sh`, `vercel.json` or `.env*` there.
- Vercel contains only the public site; `.vercelignore` excludes `admin.html`,
  the `.sql` files, `start-admin.sh` and `README.txt`.
- GitHub Pages builds automatically from `gh-pages`. Verify with curl that the
  public root, `portfolio.html` and `admin.html` return 200.
- Verify Vercel: root and `portfolio.html` return 200, `/admin.html` returns 404,
  `/supabase-lock-admin.sql` returns 404.

## Security
- The anon/publishable key is fine in the browser; RLS policies are the real guard.
- `supabase-lock-admin.sql` is required: without it any authenticated user
  (public sign-up is enabled by default) could write to the tables and bucket.
  With it, only the owner email can write and new sign-ups are blocked.
- `admin.html` also refuses to unlock for any email other than `adminEmail`.
- No service-role key, no password, no tokens in any committed file.
- README intentionally does not contain the admin password.
