Vivek Pawar - Portfolio Website + Admin Panel (Supabase)
========================================================

FILES
  index.html          public portfolio at root URL / (reads content from Supabase)
  admin.html          PRIVATE admin panel - NOT uploaded live, run locally only
  portfolio.html      public portfolio alias (canonical -> root URL)
  supabase-config.js  ALREADY FILLED IN with this project's URL + anon key
  supabase-setup.sql  base DB/storage/realtime setup
  supabase-lock-admin.sql  RUN ONCE to allow writes only for your account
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

  - Sirf yahi email login kar sakta hai; dusra email panel khol hi nahi payega.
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
  - admin.html is noindex,nofollow; it is not deployed at all.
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
  5. Then paste the ENTIRE supabase-lock-admin.sql file and Run it.
     This is the file that makes the panel owner-only:
       - public can READ the site data
       - only vivekpawar002006@gmail.com can WRITE data or upload photos
       - new sign-ups are blocked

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
  - Public site: GET https://my-portfolio-twgp.onrender.com/api/content (Render)
    Backend down ho to seedha Supabase se padsa jata hai.
  - portfolio.html loads the same tables and subscribes to realtime changes,
    so the portfolio updates without a refresh.
  - The root URL (index.html) is the public portfolio. The admin panel is
    private and runs from this folder on localhost only (see PRIVATE ADMIN
    PANEL above). Nothing about the admin is uploaded publicly.
  - Settings: change Supabase password, JSON backup/restore, reset.

TESTING CHECKLIST (after running SQL)
  [ ] ./start-admin.sh -> http://127.0.0.1:8080/admin.html opens.
  [ ] Sign in with email+password above -> dashboard loads.
  [ ] Sign in with any other email -> rejected, no dashboard.
  [ ] Edit hero name -> wait 1s -> reload admin -> change persists.
  [ ] Add/remove a skill -> public site updates without refresh.
  [ ] Upload a photo -> URL appears, image loads on live site.
  [ ] Settings -> change password works.

SECURITY
  The anon/publishable key is safe in the browser. Access control is done by
  the RLS policies: supabase-setup.sql opens the base schema, and
  supabase-lock-admin.sql narrows every write to the owner account only.
  NEVER put a service_role key here. Admin panel ko publicly host na karein.
