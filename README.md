# Vivek Pawar — Digital Marketing & AI Portfolio

Personal portfolio website plus a Supabase-powered admin panel.

**Digital Marketer & AI Enthusiast · Kaithal, Haryana, India**

## 🔗 Live Link

**Portfolio:** https://vivekpawar002006-svg.github.io/my-portfolio/

> Portfolio alias: https://vivekpawar002006-svg.github.io/my-portfolio/portfolio.html

## 🔐 Admin Panel (private, owner only)

The admin panel is **not hosted publicly**. It runs from this folder on
`127.0.0.1` only:

```bash
cd vivek-portfolio/vivek-portfolio
./start-admin.sh
```

Then open **http://127.0.0.1:8080/admin.html** and log in with the owner
Supabase account.

- Only the owner email can write data. Everyone else is blocked by Supabase
  Row Level Security (`supabase-lock-admin.sql`).
- New sign-ups are blocked, so nobody can create an account.
- Login is required on every visit; sessions are not persisted.
- Credentials are never stored in this repository.

## ✨ Features

- Public portfolio with hero, about, skills, projects, education, services and contact sections.
- Admin dashboard for editing all content, autosave and image upload.
- Supabase Database + Storage + Realtime updates.
- Fully responsive design with animations.
- On-page SEO: unique titles, meta descriptions, canonical URLs, Open Graph, Twitter Cards, JSON-LD, image ALT text and semantic headings.

## 🛠 Tech Stack

- HTML, CSS, JavaScript
- Supabase (Auth, Postgres, Storage, Realtime)
- GitHub Pages (public hosting)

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

## 📦 Release

The latest release archive is available at:

`vivek-portfolio-admin-supabase.zip`
