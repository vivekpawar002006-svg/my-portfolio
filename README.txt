Vivek Pawar - Portfolio Website + Admin Panel (Supabase)
========================================================

FILES
  index.html          root URL -> redirects straight to the admin panel
  admin.html          admin dashboard (login with Supabase Auth)
  portfolio.html      public portfolio (reads content from Supabase)
  supabase-config.js  ALREADY FILLED IN with this project's URL + anon key
  supabase-setup.sql  RUN THIS ONCE in Supabase SQL Editor (see below)
  README.txt          this file

LIVE URLS
  - Vercel admin (root):   https://vivek-portfolio-kappa-ruby.vercel.app/
  - Vercel portfolio:      https://vivek-portfolio-kappa-ruby.vercel.app/portfolio.html
  - GitHub Pages admin:    https://vivekpawar002006-svg.github.io/my-portfolio/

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
    realtime publication so portfolio.html updates live.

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
  - The root URL (index.html) sends you straight to admin.html. From the
    admin header use "View live site / Open site" to see portfolio.html.
  - Settings: change Supabase password, JSON backup/restore, reset.

SEO (public page: portfolio.html)
  - SEO title, 154-character description, canonical URL, Open Graph, Twitter
    Card and Person JSON-LD (Vivek Pawar) are in portfolio.html.
  - sitemap.xml and robots.txt live at the site root. Admin, root redirect
    and config/SQL files are disallowed from indexing.
  - Photos are WebP with srcset/sizes, lazy loading and explicit width/height;
    og-image.jpg is used for social sharing.
  - Admin and the root redirect are noindex.

TESTING CHECKLIST (after running SQL)
  [ ] Open admin.html -> sign in with email+password above -> dashboard loads.
  [ ] Edit hero name -> wait 1s -> reload admin -> change persists.
  [ ] Add/remove a skill -> index.html updates without refresh.
  [ ] Upload a photo -> URL appears, image loads on live site.
  [ ] Settings -> change password works.

SECURITY
  The anon/publishable key is safe in the browser. Access control is done by
  the RLS policies in supabase-setup.sql. NEVER put a service_role key here.
