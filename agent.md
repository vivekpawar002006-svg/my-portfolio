# agent.md — Vivek Pawar Portfolio + Supabase Admin Panel

This file tells any coding agent how this repository works and how to make safe changes.

## Goal
A static, single-file portfolio site plus a password-protected admin panel.
All content is edited in `admin.html` and stored in the existing Supabase
project. The public site reflects changes live via Supabase Realtime.

## Repo / links
- GitHub: https://github.com/vivekpawar002006-svg/my-portfolio
- Live admin (root redirects here): https://vivekpawar002006-svg.github.io/my-portfolio/
- Live public portfolio: https://vivekpawar002006-svg.github.io/my-portfolio/portfolio.html
- GitHub Pages source: `gh-pages` branch, root path `/`
- Vercel production (deployed via CLI from `vivek-portfolio/vivek-portfolio`):
  https://vivek-portfolio-kappa-ruby.vercel.app/ (admin at root, portfolio at `/portfolio.html`)
  Re-deploy after site changes:
  `VERCEL_TOKEN=<token> npx vercel@latest deploy --prod --yes --name vivek-portfolio`
  run from `vivek-portfolio/vivek-portfolio`.

## Files
All app files live in `vivek-portfolio/vivek-portfolio/`:

| File | Purpose |
|---|---|
| `index.html` | Root entry. Immediately redirects to `admin.html`. Do NOT put the portfolio here. |
| `admin.html` | Admin dashboard: Supabase Auth login, all editing UI, autosave, image upload, settings. |
| `portfolio.html` | Public portfolio. Loads Supabase data and subscribes to realtime. Design must stay unchanged. |
| `supabase-config.js` | Public config: Project URL, anon/publishable key, admin email, table names, bucket name. Safe to commit. |
| `supabase-setup.sql` | Run once in Supabase SQL Editor: grants, RLS, storage bucket, realtime publication. |
| `README.txt` | Human-readable setup/testing notes. |
| `.gitignore` | Blocks `.env*` and any `*service*role*` files. |
| `sitemap.xml`, `robots.txt` | Public SEO crawl files. Only `portfolio.html` is in the sitemap; admin/root redirect are disallowed. |
| `vivek-pawar-profile*.webp`, `durga-pharma-project*.webp`, `og-image.jpg` | Optimized WebP photos + social share image. Keep these when editing markup. |
| `.vercelignore` | Keeps `.env`, docs and SQL out of Vercel uploads. |

SEO: public `portfolio.html` has the exact SEO title, 154-char description,
canonical `https://vivek-portfolio-kappa-ruby.vercel.app/portfolio.html`,
Open Graph/Twitter tags and Person JSON-LD for Vivek Pawar. `admin.html` and
root `index.html` are `noindex`. Do not invent social URLs; only the existing
GitHub URL is in `sameAs`. Do not re-insert inline base64 photos.

Release zip: `vivek-portfolio-admin-supabase.zip` at repo root. Regenerate it
after any change with:

```bash
cd /workspaces/my-portfolio/vivek-portfolio
zip -r ../vivek-portfolio-admin-supabase.zip vivek-portfolio -x "*.DS_Store"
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
4. `portfolio.html` fetches all five tables, builds a `D`-like object and calls `window.__VP_APPLY(data)`.
5. Realtime channels on all five tables debounce a reload so edits appear without refresh.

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
python3 -m http.server 8000 --bind 0.0.0.0
```
Then open `http://localhost:8000/` (admin) or `/portfolio.html` (public site).

## Testing checklist
1. Syntax: extract every inline `<script>` and run `node --check` on each.
2. jsdom: stub `window.supabase` + `window.SUPA_CONFIG`, then verify:
   boot shows login, wrong password rejected, correct login unlocks,
   hero edit upserts `site_content`, skill add/delete uses correct row ids,
   password change calls `auth.updateUser`, portfolio renders 3 projects + More button,
   5 realtime channels subscribe.
3. Live REST (with anon key for reads, user token for writes):
   auth, INSERT/UPDATE/DELETE on `skills`, `site_content` PATCH, Storage upload/public GET/delete,
   realtime callback after an INSERT.
4. Always clean up temporary test rows/objects and restore `site_content`.

## Deploy / push
- `main` is the source of truth. `gh-pages` branch holds the same site files at root.
- After any change: commit to `main`, push, then copy the folder contents to a
  `gh-pages` worktree, commit and push. Regenerate the zip and commit it too.
- GitHub Pages builds automatically from `gh-pages`. Verify with curl that
  `admin.html`, `portfolio.html` and `supabase-config.js` return 200 and contain the change.

## Security
- The anon/publishable key is fine in the browser; RLS policies are the real guard.
- No service-role key, no password, no tokens in any committed file.
- README intentionally does not contain the admin password.
