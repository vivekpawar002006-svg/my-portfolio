# Backend server (`backend/server.js`)

Chhota sa Node.js server jo portfolio ki files serve karta hai aur Supabase ka
data JSON API ki tarah deta hai.

**Ye optional hai.** Aapki live site Vercel + GitHub Pages par bina iske chalti
hai — asli backend Supabase hi hai. Ye file tab kaam aati hai jab aap apne
computer ya kisi VPS par site ko "normal server" ki tarah chalana chahein.

## Zaroorat

- Node.js **18 ya usse naya** (built-in `fetch` ke liye)
- Koi `npm install` nahi — **zero dependencies**

## Chalana

```bash
cd /workspaces/my-portfolio
node backend/server.js
```

Phir kholiye:

| URL | Kya milega |
|---|---|
| `http://127.0.0.1:8090/` | Public portfolio |
| `http://127.0.0.1:8090/admin.html` | Admin panel (login) |
| `http://127.0.0.1:8090/blog` | Public blog (server-rendered) |
| `http://127.0.0.1:8090/blog/<slug>` | Ek blog post (server-rendered) |
| `http://127.0.0.1:8090/blog-sitemap.xml` | Blog sitemap |
| `http://127.0.0.1:8090/api/health` | Server status |
| `http://127.0.0.1:8090/api/content` | Saara data (5 tables) ek JSON me |
| `http://127.0.0.1:8090/api/content/projects` | Sirf ek table |

Port badalna ho:

```bash
PORT=3000 node backend/server.js
```

## API

```
GET /api/health                  -> { ok, service, time, node, supabase, readOnly }
GET /api/content                 -> { site_content, projects, skills, education, tools }
GET /api/content/<table>         -> ek table ka array
```

- 15 second ka in-memory cache (Supabase ko baar-baar hit nahi karta).
- CORS open hai (`Access-Control-Allow-Origin: *`) taaki koi bhi frontend
  `/api/content` padh sake.

## Blog (AI Blog Agent)

Public pages (server-rendered HTML, isliye Google ko poora text milta hai):

```
GET  /blog                       -> listing (search, category, tag, page)
GET  /blog/<slug>                -> post (Published only)
GET  /blog-sitemap.xml           -> published + indexable posts
```

Admin API (owner ka Supabase access token `Authorization: Bearer ...`):

```
GET    /api/blog/ai/status
POST   /api/blog/ai                         { action, input }
GET    /api/blog/admin/posts
POST   /api/blog/admin/posts
GET    /api/blog/admin/posts/<id>
PUT    /api/blog/admin/posts/<id>
DELETE /api/blog/admin/posts/<id>
POST   /api/blog/admin/posts/<id>/publish
POST   /api/blog/admin/posts/<id>/schedule  { scheduled_for }
POST   /api/blog/admin/posts/<id>/unpublish
POST   /api/blog/admin/validate-image       { url }
GET    /api/blog/admin/internal-links
```

- Admin routes `verifyAdmin()` se guzarte hain: Supabase `/auth/v1/user` se
  token verify hota hai aur email `ADMIN_EMAIL` se match hona chahiye.
- Writes usi user token ke saath Supabase REST par jaate hain, isliye
  owner-only RLS hi asli guard hai. **Koi service_role key nahi.**
- Publish/schedule server par bhi gate hota hai: Facts Checked + saare facts
  tick + valid slug + duplicate keyword/slug check.
- Reject codes: `auth_required`, `not_owner`, `publish_blocked`,
  `duplicate_slug`, `duplicate_keyword`, `slug_locked`, `blog_table_missing`.

## AI (optional)

AI OpenAI-compatible `chat/completions` endpoint se chalta hai. Key sirf
server par:

```bash
AI_API_KEY=sk-... \
AI_BASE_URL=https://api.openai.com/v1 \
AI_MODEL=gpt-4o-mini \
AI_TIMEOUT_MS=90000 \
node backend/server.js
```

Key na ho to AI endpoints `503 ai_not_configured` dete hain; admin me manual
likhna/ publish karna phir bhi chalta hai. AI kabhi khud publish/schedule
nahi karta — wo sirf draft text deta hai.

## Scheduling

`pg_cron` primary scheduler hai (`vp_publish_due_posts()`, har minute,
Supabase me). Render par ek idempotent fallback bhi chalta hai
(`BLOG_SCHEDULE_INTERVAL_MS`, default 60000; `BLOG_SCHEDULER=off` se band).
Dono sirf wahi posts publish karte hain jo `Scheduled`, time past, facts
checked aur fully reviewed hain — duplicate publish nahi hota.

## Supabase migration (manual, approval required)

Production migration is **not** run by this server or by the release build.
The SQL file is `vivek-portfolio/vivek-portfolio/supabase-blog-migration.sql`.

1. Make a Supabase backup and review the complete SQL in the Dashboard SQL
   Editor before running it. Run it only after the owner approves.
2. The existing `public.vp_is_admin()` helper from
   `supabase-lock-admin.sql` is required. Do not edit or rerun that lock file
   for this feature.
3. The script adds only the Blog Agent schema, policies, `blog-images` bucket,
   Realtime membership and scheduled-publish function. It does not replace
   portfolio tables or delete existing blog rows.
4. It deliberately aborts if an existing `blog_posts` table is not marked as
   this Blog Agent schema, if focus keywords/meta descriptions are duplicated,
   or if an existing `blog-images` bucket is private. Investigate these
   conditions manually; do not drop tables, rows or buckets to bypass them.
5. After approved execution, verify table policies (anon reads Published
   only; owner-only writes), Storage public read/owner-only writes, Realtime
   membership and the `vp_publish_due_posts()` cron job. If `pg_cron` is
   unavailable, use the Render interval scheduler described above.

## Env vars (optional)

```bash
SUPABASE_URL=https://xxxx.supabase.co \
SUPABASE_ANON_KEY=eyJ... \
ADMIN_EMAIL=vivekpawar002006@gmail.com \
PUBLIC_SITE_URL=https://vivek-portfolio-umber.vercel.app \
HOST=127.0.0.1 PORT=8090 \
node backend/server.js
```

`SUPABASE_ADMIN_EMAIL` is accepted instead of `ADMIN_EMAIL`. If Supabase URL/key
are omitted, the local server reads them from
`vivek-portfolio/vivek-portfolio/supabase-config.js`; production should set
them explicitly. `PUBLIC_SITE_URL` controls canonical and OG URLs. For Render,
set `HOST=0.0.0.0`; Render supplies `PORT`.

Optional AI configuration (server-side only):

```text
AI_API_KEY       Required to enable AI; never put it in frontend config.
AI_BASE_URL      Defaults to https://api.openai.com/v1
AI_MODEL         Defaults to gpt-4o-mini
AI_TIMEOUT_MS    Defaults to 90000
```

Optional scheduler configuration:

```text
BLOG_SCHEDULER              Defaults to on; set off to disable Render fallback.
BLOG_SCHEDULE_INTERVAL_MS   Defaults to 60000; minimum 30000.
```

## Security (important)

- **Sirf public anon key** use hoti hai — wahi jo pehle se browser me jaati hai.
- **`service_role` key kabhi nahi.** Wo commit karne par poora database kisi ke
  haath me chala jayega. Blog writes bhi user ke apne token se hote hain.
- Portfolio content endpoints read-only hain. Blog admin endpoints ke liye
  owner ka Supabase login + RLS zaroori hai.
- AI key (`AI_API_KEY`) sirf server env me rehti hai, kabhi browser me nahi.
- `.env*`, `*.sql` aur `*.sh` files kabhi serve nahi hoti (`404`).
- Path traversal (`../`) block hai.
- Default bind `127.0.0.1` — sirf aapka computer. `HOST=0.0.0.0` sirf tab
  dena jab aapko network par share karna ho (admin panel bhi khul jayega).

## Deploy notes

- Vercel par ye file **deploy nahi hoti** — Vercel ka Root Directory
  `vivek-portfolio/vivek-portfolio` hai, aur `backend/` uske bahar hai.
  Isliye live static site par iska koi asar nahi padta.
- Render ke liye repository root se Start Command `node backend/server.js`
  rakhein aur environment values set karein. Render me `HOST=0.0.0.0` hona
  zaroori hai; platform apna `PORT` deta hai.
- Frontend `supabase-config.js` me `apiBase` ko backend URL set karein.
  Vercel ke `vercel.json` rewrites `/blog`, `/blog/:slug` aur
  `/blog-sitemap.xml` backend ke SSR routes par bhejte hain.
- Do not deploy or run the production migration until the owner approves.
