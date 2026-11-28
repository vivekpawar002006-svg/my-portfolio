Vivek Pawar - Portfolio Website + Admin Panel (Supabase)
========================================================

FILES
  index.html          public portfolio at root URL / (reads content from Supabase)
  admin.html          admin dashboard at /admin.html (login with Supabase Auth)
  portfolio.html      public portfolio alias (canonical -> root URL)
  supabase-config.js  ALREADY FILLED IN with this project's URL + anon key
  supabase-setup.sql  RUN THIS ONCE in Supabase SQL Editor (see below)
  README.txt          this file

LIVE URLS
  - Vercel public (root):  https://vivek-portfolio-kappa-ruby.vercel.app/
  - Vercel portfolio alias:https://vivek-portfolio-kappa-ruby.vercel.app/portfolio.html
  - Vercel admin:          https://vivek-portfolio-kappa-ruby.vercel.app/admin.html
  - GitHub Pages public:   https://vivekpawar002006-svg.github.io/my-portfolio/
  - GitHub Pages admin:    https://vivekpawar002006-svg.github.io/my-portfolio/admin.html

SEO / INDEXING
  - Public pages (index.html and portfolio.html) are index,follow and canonical
    to https://vivek-portfolio-kappa-ruby.vercel.app/
  - admin.html is noindex,nofollow and disallowed in robots.txt.
  - sitemap.xml lists only the public portfolio root URL.

CURRENT STATUS
  - Project URL + anon key are already set in supabase-config.js.
  - Admin login email: vivekpawar002006@gmail.com (password apne paas rakhein;
    is file me na likhein — repo public ho to khatra ho sakta hai).
  - The project already has tables: site_content, projects, skills,
    education, tools. The admin uses these directly (no new table needed).

IMPORTANT - ONE STEP LEFT (do this before testing)
  1. Supabase Dashboard -> SQL Editor -> New query.
  2. Paste the ENTIRE supabase-setup.sql file and click Run.
  3. This fixes the 403 "permission denied" errors, creates the public
     "portfolio" Storage bucket (currently missing), and enables realtime.
  4. Safe to re-run any time.

  Without this SQL: login works, but SAVE / image upload / realtime will
  fail with 403 / "bucket not found".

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
  - portfolio.html loads the same tables and subscribes to realtime changes,
    so the portfolio updates without a refresh.
  - The root URL (index.html) is the public portfolio. The admin lives at
    /admin.html. From the admin header use "View live site / Open site".
  - Settings: change Supabase password, JSON backup/restore, reset.

TESTING CHECKLIST (after running SQL)
  [ ] Open admin.html -> sign in with email+password above -> dashboard loads.
  [ ] Edit hero name -> wait 1s -> reload admin -> change persists.
  [ ] Add/remove a skill -> index.html updates without refresh.
  [ ] Upload a photo -> URL appears, image loads on live site.
  [ ] Settings -> change password works.

SECURITY
  The anon/publishable key is safe in the browser. Access control is done by
  the RLS policies in supabase-setup.sql. NEVER put a service_role key here.
