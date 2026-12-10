Vivek Pawar - Portfolio Website + Admin Panel (Supabase)
========================================================

FILES
  index.html          public portfolio at root URL / (reads content from Supabase)
  admin.html          Admin interface; served by GitHub Pages, owner auth required
  portfolio.html      public portfolio alias (canonical -> root URL)
  blog-common.js      shared blog rules: limits, slug, sanitizer, SEO score, facts
  supabase-config.js  ALREADY FILLED IN with this project's URL + anon key
  supabase-setup.sql  base DB/storage/realtime setup
  supabase-lock-admin.sql  RUN ONCE to allow writes only for your account
  supabase-blog-migration.sql  RUN ONCE for the blog (table, RLS, storage, cron)
  start-admin.sh      private localhost server for the admin panel
  README.txt          this file

PUBLIC SITE (Vercel)
  - Public portfolio:  https://vivek-portfolio-umber.vercel.app/
  - Portfolio alias:   https://vivek-portfolio-umber.vercel.app/portfolio.html
  - Admin panel:       https://vivekpawar002006-svg.github.io/my-portfolio/admin.html
  - Vercel hosts the public portfolio; GitHub Pages hosts the admin panel.

ADMIN PANEL (online, owner only)
  Open: https://vivekpawar002006-svg.github.io/my-portfolio/admin.html
  Login: vivekpawar002006@gmail.com + apna Supabase password.

  - The HTML page itself is publicly reachable; only the configured owner email
    can unlock the panel or access admin APIs/write data.
  - Sirf yahi email data likh sakta hai (Supabase RLS lock:
    supabase-lock-admin.sql + supabase-remove-old-policies.sql).
  - Naye sign-ups blocked hain, isliye koi naya account nahi bana sakta.
  - Page noindex,nofollow hai aur robots.txt me disallowed hai.

  LOCAL OPTION (agar internet na ho)
  1. ./start-admin.sh   (Windows: python -m http.server 8080 --bind 127.0.0.1)
  2. Browser: http://127.0.0.1:8080/admin.html
  Ya zip extract karke admin.html par double-click karein.

SEO / INDEXING
  - Public pages (index.html and portfolio.html) are index,follow and canonical
    to https://vivek-portfolio-umber.vercel.app/
  - /blog and /blog/<slug> are server-rendered with their own canonical, OG,
    Twitter and JSON-LD (BlogPosting, BreadcrumbList, FAQPage) tags.
  - /blog-sitemap.xml lists every published, indexable post; robots.txt points
    to both sitemap.xml and blog-sitemap.xml.
  - admin.html is noindex,nofollow and excluded from Vercel; GitHub Pages serves
    the login page, but the HTML file itself is not a secret.
  - sitemap.xml lists the public portfolio root URL and the blog home.

CURRENT STATUS
  - Project URL + anon key are already set in supabase-config.js.
  - Admin login email: vivekpawar002006@gmail.com (password apne paas rakhein;
    is file me na likhein — repo public ho to khatra ho sakta hai).
  - The project already has tables: site_content, projects, skills,
    education, tools. The admin uses these directly (no new table needed).

EXISTING SUPABASE SETUP
  The base schema and owner lock are already configured for the existing
  portfolio project. Do not rerun or overwrite supabase-setup.sql or
  supabase-lock-admin.sql for the Blog Agent.

WHAT THE SQL DOES
  - GRANTs SELECT to everyone; INSERT/UPDATE/DELETE to logged-in admins.
  - Enables RLS with policies: public read, admin-only write.
  - Adds missing columns (image_url, logo_url, sort_order) if needed.
  - Creates public Storage bucket "portfolio" with admin-only write.
  - Adds site_content / projects / skills / education / tools to the
    realtime publication so index.html updates live.

HOW IT WORKS AFTER SETUP
  - admin.html: login via Supabase Auth, edits auto-save (~0.5s) into the
    existing tables. Dashboard shows "Saved to Supabase".
  - Har baar panel kholne / reload karne par email + password maanga jata
    hai. Session browser me save nahi hoti (persistSession:false), aur purani
    saved sessions boot par clear ho jati hain. Isliye koi doosra user
    aapke browser par bhi bina password dashboard nahi khol sakta.
  - Uploaded photos go to Storage bucket "portfolio"; only public URLs are
    stored in the database (DB stays small).
  - Public site: GET https://vivek-portfolio-umber.vercel.app/api/content (Vercel)
    Backend down ho to seedha Supabase se padsa jata hai.
  - portfolio.html loads the same tables and subscribes to realtime changes,
    so the portfolio updates without a refresh.
  - The root URL (index.html) is the public portfolio. The admin login page is
    served on GitHub Pages and can also be run locally; only authenticated owner
    requests can access protected data and write operations.
  - Settings: change Supabase password, JSON backup/restore, reset.

BLOG (AI Blog Agent)
  Public blog:  https://vivek-portfolio-umber.vercel.app/blog
  Blog sitemap: https://vivek-portfolio-umber.vercel.app/blog-sitemap.xml
  Manager:      admin.html -> sidebar -> Blog Manager (owner login required)

  Vercel serverless functions read Supabase and render the public blog on the
  server, so the full blog text is in the HTML source (no client-only rendering).
  Vercel rewrites /blog, /blog/<slug> and /blog-sitemap.xml to those functions.
  Drafts and scheduled posts are never public: RLS only exposes Published.

  ONE-TIME SETUP (Supabase Dashboard -> SQL Editor)
    - Do not run any migration without the owner's explicit approval.
    - Before approved execution, back up the project and review the complete
      supabase-blog-migration.sql file in SQL Editor. It requires the existing
      public.vp_is_admin() helper; do not modify or rerun the original lock SQL.
    - The Blog migration is additive. It does not replace portfolio tables or
      delete rows. It stops for an unrecognized blog_posts table, duplicate
      keywords/descriptions, or a private existing blog-images bucket. Resolve
      such conditions manually; never drop existing data to bypass a check.
    - After approved execution, verify blog_posts RLS, Storage policies and
      bucket visibility, Realtime membership and the pg_cron job. Scheduled
      publishing requires the Supabase pg_cron job; Vercel functions do not run
      a persistent interval scheduler.

  VERCEL ENVIRONMENT (Project Settings -> Environment Variables)
      SUPABASE_URL=https://kkcqhgllyhlnjcmidvpr.supabase.co
      SUPABASE_ANON_KEY=<existing Supabase anon/publishable key>
      ADMIN_EMAIL=<existing owner email>
      AI_API_KEY=<provider key>     (never put this in the repo or browser)
    Optional:
      AI_BASE_URL=https://api.openai.com/v1
      AI_MODEL=gpt-4o-mini
      AI_TIMEOUT_MS=90000
      PUBLIC_SITE_URL=https://vivek-portfolio-umber.vercel.app
    Set SUPABASE_URL to the full HTTPS project URL shown above. Never set a
    service_role key. The frontend apiBase must point to the Vercel origin.

  WORKFLOW (AI never publishes on its own)
    1. You type the focus keyword, 3-5 real experience notes, target reader
       and language.
    2. AI gives 3 titles + slug. You pick/edit.
    3. AI gives an H2/H3 outline. YOU approve it (button).
    4. AI writes 800-1500 words using only your notes and published blogs.
    5. AI fills meta title, meta description, excerpt, tags, FAQs, image alt.
    6. AI lists every fact/number/claim. You tick each fact and "Facts Checked".
    7. YOU press Publish now or Schedule. AI has no publish button.

  GATES
    - Publish/schedule is blocked until Facts Checked is on and every fact
      is ticked (enforced in the admin, the API and a DB trigger).
    - The slug is permanent after the first publish (API + DB trigger).
    - updated_at changes automatically on every edit, so "Updated" dates work.
    - noindex is off by default; if you turn it on the post leaves the
      blog sitemap and gets a noindex meta tag.

  COVER IMAGES
    - JPG / PNG / WEBP, cropped to 1200x630 in the browser, aimed under 300 KB.
    - Uploaded to the blog-images Storage bucket; only the public URL is saved.
    - Every image (cover and in-content) must have alt text.
    - You can also paste an HTTPS image URL; "Check URL" verifies it is a real
      image (and warns if it is over 300 KB).

  IF AI SAYS "not configured"
    AI_API_KEY is missing from the Vercel project environment. Add it there
    and redeploy.
    Manual writing, editing and publishing still work without AI.

  IF BLOG PAGE SHOWS "Blog is being set up"
    supabase-blog-migration.sql has not been run in Supabase yet.

TESTING CHECKLIST (after running SQL)
  [ ] ./start-admin.sh -> http://127.0.0.1:8080/admin.html opens.
  [ ] Sign in with email+password above -> dashboard loads.
  [ ] Sign in with any other email -> rejected, no dashboard.
  [ ] Edit hero name -> wait 1s -> reload admin -> change persists.
  [ ] Add/remove a skill -> public site updates without refresh.
  [ ] Upload a photo -> URL appears, image loads on live site.
  [ ] Settings -> change password works.
  [ ] Blog Manager -> dashboard shows Total/Published/Draft/Scheduled counts.
  [ ] Blog Manager -> New blog -> fill keyword + 3 notes + reader.
  [ ] Generate 3 titles -> pick one -> Generate outline -> Approve outline.
  [ ] Write full blog -> 800-1500 words, counters and SEO score update.
  [ ] Publish is blocked until every fact is ticked + Facts Checked.
  [ ] Publish -> post opens at /blog/<slug> with text in page source.
  [ ] Schedule a post 2 minutes ahead -> it publishes without a refresh.
  [ ] Slug field is disabled after publishing.
  [ ] /blog shows the post; /blog-sitemap.xml includes it.

SECURITY
  The anon/publishable key is safe in the browser. Access control is done by
  the RLS policies: supabase-setup.sql opens the base schema, and
  supabase-lock-admin.sql narrows every write to the owner account only.
  The admin HTML is publicly retrievable from GitHub Pages, so it must contain
  no secrets. Auth, backend owner checks and RLS protect admin data/actions.
  NEVER put a service_role key or AI API key in frontend files.
