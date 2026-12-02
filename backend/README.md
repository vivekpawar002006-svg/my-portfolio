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

## Security (important)

- **Sirf public anon key** use hoti hai — wahi jo pehle se browser me jaati hai.
- **`service_role` key kabhi nahi.** Wo commit karne par poora database kisi ke
  haath me chala jayega.
- Server **read-only** hai. Koi edit/save endpoint nahi hai, isliye server se
  data corrupt ya delete nahi ho sakta.
- `.env*`, `*.sql` aur `*.sh` files kabhi serve nahi hoti (`404`).
- Path traversal (`../`) block hai.
- Default bind `127.0.0.1` — sirf aapka computer. `HOST=0.0.0.0` sirf tab
  dena jab aapko network par share karna ho (admin panel bhi khul jayega).

## Env vars (optional)

```bash
SUPABASE_URL=https://xxxx.supabase.co \
SUPABASE_ANON_KEY=eyJ... \
ADMIN_EMAIL=vivekpawar002006@gmail.com \
PORT=8090 HOST=127.0.0.1 \
node backend/server.js
```

Agar env vars nahi diye to server khud
`vivek-portfolio/vivek-portfolio/supabase-config.js` se config padh leta hai.

## Deploy notes

- Vercel par ye file **deploy nahi hoti** — Vercel ka Root Directory
  `vivek-portfolio/vivek-portfolio` hai, aur `backend/` uske bahar hai.
  Isliye live static site par iska koi asar nahi padta.
- Kisi VPS par host karna ho to `HOST=0.0.0.0 PORT=80` de kar chalaiye aur
  aage nginx/reverse-proxy laga dijiye.
