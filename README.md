# Vivek Pawar — Digital Marketing & AI Portfolio

Personal portfolio website plus a Supabase-powered admin panel.

**Digital Marketer & AI Enthusiast · Kaithal, Haryana, India**

## 🔗 Live Links

| Page | URL |
|---|---|
| 🌐 Public Portfolio (root) | https://vivek-portfolio-kappa-ruby.vercel.app/ |
| 📄 Portfolio Alias | https://vivek-portfolio-kappa-ruby.vercel.app/portfolio.html |
| 🔐 Admin Panel | https://vivek-portfolio-kappa-ruby.vercel.app/admin.html |
| 🌐 GitHub Pages (public) | https://vivekpawar002006-svg.github.io/my-portfolio/ |
| 🔐 GitHub Pages (admin) | https://vivekpawar002006-svg.github.io/my-portfolio/admin.html |

## 🔐 Admin Panel

Open: **https://vivek-portfolio-kappa-ruby.vercel.app/admin.html**

- Login with Supabase Auth (email + password).
- Login is required on every visit; sessions are not persisted in the browser.
- The admin panel is `noindex,nofollow` and disallowed in `robots.txt`.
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
- Vercel + GitHub Pages

## 📁 Project Structure

```text
vivek-portfolio/vivek-portfolio/
├── index.html          # Public portfolio at root URL
├── portfolio.html      # Public portfolio alias
├── admin.html          # Admin panel at /admin.html
├── supabase-config.js  # Supabase URL + public anon key
├── supabase-setup.sql  # One-time Supabase setup SQL
├── images/             # Optimized portfolio images
├── sitemap.xml
└── robots.txt
```

## 🚀 Local Preview

```bash
cd vivek-portfolio/vivek-portfolio
python3 -m http.server 8000
```

Open `http://localhost:8000/` for the public site or `http://localhost:8000/admin.html` for the admin panel.

## 📦 Release

The latest release archive is available at:

`vivek-portfolio-admin-supabase.zip`
