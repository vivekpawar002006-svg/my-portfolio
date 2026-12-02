# Vivek Pawar — Digital Marketing & AI Portfolio

Personal portfolio website plus a Supabase-powered admin panel.

**Digital Marketer & AI Enthusiast · Kaithal, Haryana, India**

## 🔗 Live Links

**Portfolio:** https://vivek-portfolio-umber.vercel.app/

**Admin panel:** https://vivekpawar002006-svg.github.io/my-portfolio/admin.html

> Portfolio alias: https://vivek-portfolio-umber.vercel.app/portfolio.html

## 🔐 Admin Panel (owner only)

Open: **https://vivekpawar002006-svg.github.io/my-portfolio/admin.html**

Log in with the owner email `vivekpawar002006@gmail.com` and the Supabase
password. No localhost needed.

- Only the owner email can log in — the panel refuses any other email.
- Only the owner email can write data; everyone else is blocked by Supabase
  Row Level Security (`supabase-lock-admin.sql`).
- New sign-ups are blocked, so nobody can create an account.
- The page is `noindex,nofollow` and disallowed in `robots.txt`.
- Login is required on every visit; sessions are not persisted.
- Credentials are never stored in this repository.

### Optional: run it locally

```bash
cd vivek-portfolio/vivek-portfolio
./start-admin.sh
```

Then open **http://127.0.0.1:8080/admin.html**. Or extract
`vivek-portfolio-admin-supabase.zip` and double-click `admin.html`.


## ✨ Features

- Public portfolio with hero, about, skills, projects, education, services and contact sections.
- Admin dashboard for editing all content, autosave and image upload.
- Supabase Database + Storage + Realtime updates.
- Fully responsive design with animations.
- On-page SEO: unique titles, meta descriptions, canonical URLs, Open Graph, Twitter Cards, JSON-LD, image ALT text and semantic headings.

## 🛠 Tech Stack

- HTML, CSS, JavaScript
- Supabase (Auth, Postgres, Storage, Realtime)
- Render (read-only JSON API: `https://my-portfolio-twgp.onrender.com`)
- Vercel (public site) + GitHub Pages (admin panel)

## 📁 Project Structure

```text
vivek-portfolio/vivek-portfolio/
├── index.html          # Public portfolio at root URL
├── portfolio.html      # Public portfolio alias
├── admin.html          # PRIVATE admin panel (local only, never deployed)
├── supabase-config.js  # Supabase URL + public anon key
├── supabase-setup.sql  # Base Supabase setup SQL
├── supabase-lock-admin.sql  # Owner-only writes + blocks new sign-ups
├── start-admin.sh      # Localhost server for the admin panel
├── images/             # Optimized portfolio images
├── sitemap.xml
└── robots.txt
```

## 🚀 Local Preview (admin is private)

```bash
cd vivek-portfolio/vivek-portfolio
./start-admin.sh
```

Open `http://127.0.0.1:8080/admin.html` for the private admin panel, or
`http://127.0.0.1:8080/` for the public site. The server binds only to
`127.0.0.1`, so nobody else on the network can open it.

Or simply extract `vivek-portfolio-admin-supabase.zip` and double-click
`admin.html` — it works without a terminal too.

## 🖥️ Optional API server

`backend/server.js` is a small **zero-dependency** Node.js server that serves the
site and exposes the Supabase data as JSON:

```bash
node backend/server.js          # http://127.0.0.1:8090/
```

| Endpoint | Returns |
|---|---|
| `GET /api/health` | Server status |
| `GET /api/content` | All five tables as one JSON object |
| `GET /api/content/<table>` | A single table |

It is **read-only** and uses only the public anon key — no `service_role` key,
no secrets. The live site does not need it (Supabase + Vercel/GitHub Pages do
the work); it is there for local or VPS use. See `backend/README.md`.

## 📦 Release

The latest release archive is available at:

`vivek-portfolio-admin-supabase.zip`
