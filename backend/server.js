#!/usr/bin/env node
/**
 * ============================================================================
 *  Vivek Pawar Portfolio — API server
 * ============================================================================
 *  Kya hai ye file?
 *    Ek chhota sa Node.js server jo portfolio ki files serve karta hai aur
 *    Supabase ka data /api par JSON me deta hai.
 *
 *  IMPORTANT (security):
 *    - Yahan koi secret key nahi hai. Sirf PUBLIC anon key use hoti hai
 *      (wo already browser me jaati hai, ismein koi risk nahi).
 *    - service_role key KABHI mat daalna. Blog writes bhi signed-in user ke
 *      Supabase token ke saath jaate hain, isliye RLS hi asli guard hai.
 *    - AI key sirf server env (AI_API_KEY) me rehti hai, browser me kabhi nahi.
 *    - Portfolio content endpoints read-only hain. Blog admin endpoints ke liye
 *      owner ka Supabase login zaroori hai.
 *
 *  Chalane ka tarika:
 *      node backend/server.js
 *      -> http://127.0.0.1:8090/
 *
 *  Zaroorat: Node.js 18 ya usse naya (built-in fetch ke liye).
 * ============================================================================
 */

'use strict';

const http = require('node:http');
const fs = require('node:fs');
const fsp = require('node:fs/promises');
const path = require('node:path');

// Blog modules are loaded defensively: a problem in blog code must never take
// down the existing portfolio API (/api/content). If they fail, blog routes
// answer 503 with a clear message.
let blogApi = null;
let blogData = null;
try {
  blogApi = require('./blog-api.js');
  blogData = require('./blog-data.js');
} catch (err) {
  console.error('✖ Blog modules load nahi hue: ' + ((err && err.message) || err));
  console.error('  Portfolio API phir bhi chalega. Blog routes 503 denge.');
}

// ---------------------------------------------------------------------------
// Paths / config
// ---------------------------------------------------------------------------
const HERE = __dirname;
const SITE_ROOT = path.resolve(HERE, '..', 'vivek-portfolio', 'vivek-portfolio');
const CONFIG_FILE = path.join(SITE_ROOT, 'supabase-config.js');

const PORT = Number(process.env.PORT || 8090);
const HOST = process.env.HOST || '127.0.0.1';

const TABLES = ['site_content', 'projects', 'skills', 'education', 'tools'];
const CACHE_MS = 15 * 1000;

let config = { url: '', anonKey: '', adminEmail: '' };
let cache = { at: 0, data: null };

function loadConfig() {
  const site = String(process.env.PUBLIC_SITE_URL || 'https://vivek-portfolio-umber.vercel.app').replace(/\/+$/, '');
  const ai = {
    aiApiKey: process.env.AI_API_KEY || '',
    aiBaseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
    aiModel: process.env.AI_MODEL || 'gpt-4o-mini',
    aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS || 90000),
    publicSiteUrl: site,
    blogScheduler: String(process.env.BLOG_SCHEDULER || 'on').toLowerCase() !== 'off',
    blogScheduleIntervalMs: Math.max(30000, Number(process.env.BLOG_SCHEDULE_INTERVAL_MS || 60000))
  };

  const src = fs.readFileSync(CONFIG_FILE, 'utf8');
  const pick = (re) => {
    const m = src.match(re);
    return m ? m[1] : '';
  };

  const url = process.env.SUPABASE_URL || pick(/url:\s*'([^']+)'/);
  const anonKey = process.env.SUPABASE_ANON_KEY || pick(/anonKey:\s*'([^']+)'/);
  const adminEmail = process.env.ADMIN_EMAIL || process.env.SUPABASE_ADMIN_EMAIL || pick(/adminEmail:\s*'([^']+)'/);

  if (!url || !anonKey) {
    throw new Error(
      'Supabase url/anonKey nahi mile. Ya env vars set karo:\n' +
        '  SUPABASE_URL=https://xxxx.supabase.co SUPABASE_ANON_KEY=... node backend/server.js\n' +
        'Ya check karo ki file maujood hai: ' + CONFIG_FILE
    );
  }

  return Object.assign(ai, { url: url.replace(/\/+$/, ''), anonKey, adminEmail });
}

// ---------------------------------------------------------------------------
// Supabase (REST, public anon key only)
// ---------------------------------------------------------------------------
async function fetchTable(table) {
  if (!TABLES.includes(table)) throw new Error('Unknown table: ' + table);

  const res = await fetch(config.url + '/rest/v1/' + table + '?select=*', {
    headers: {
      apikey: config.anonKey,
      Authorization: 'Bearer ' + config.anonKey,
      Accept: 'application/json'
    }
  });

  if (!res.ok) {
    const body = await res.text().catch(() => '');
    throw new Error(table + ' -> HTTP ' + res.status + ' ' + body.slice(0, 120));
  }

  return res.json();
}

async function getContent(force) {
  const fresh = cache.data && Date.now() - cache.at < CACHE_MS;
  if (fresh && !force) return { ...cache.data, cached: true };

  const rows = await Promise.all(TABLES.map((t) => fetchTable(t)));
  const data = {};
  TABLES.forEach((t, i) => {
    data[t] = rows[i];
  });

  cache = { at: Date.now(), data };
  return { ...data, cached: false };
}

// ---------------------------------------------------------------------------
// Static files
// ---------------------------------------------------------------------------
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'text/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.txt': 'text/plain; charset=utf-8',
  '.xml': 'application/xml; charset=utf-8',
  '.svg': 'image/svg+xml',
  '.png': 'image/png',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.webp': 'image/webp',
  '.gif': 'image/gif',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2'
};

// Dotfiles, SQL dumps aur shell scripts kabhi serve nahi karte.
const BLOCKED = /(^|\/)\.|\.sql$|\.sh$/i;

function send(res, status, type, body, extraHeaders) {
  const headers = { 'Content-Type': type, 'X-Content-Type-Options': 'nosniff' };
  if (extraHeaders) Object.assign(headers, extraHeaders);
  res.writeHead(status, headers);
  res.end(body);
}

function sendJson(res, status, obj) {
  send(res, status, 'application/json; charset=utf-8', JSON.stringify(obj, null, 2), {
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*'
  });
}

async function serveStatic(res, urlPath) {
  let rel = urlPath;
  try {
    rel = decodeURIComponent(urlPath);
  } catch {
    return send(res, 400, 'text/plain; charset=utf-8', 'Bad request');
  }

  if (rel === '/' || rel === '') rel = '/index.html';
  if (BLOCKED.test(rel)) return send(res, 404, 'text/plain; charset=utf-8', 'Not found');

  const file = path.resolve(SITE_ROOT, '.' + rel);
  if (file !== SITE_ROOT && !file.startsWith(SITE_ROOT + path.sep)) {
    return send(res, 403, 'text/plain; charset=utf-8', 'Forbidden');
  }

  let stat;
  try {
    stat = await fsp.stat(file);
    if (stat.isDirectory()) {
      const index = path.join(file, 'index.html');
      stat = await fsp.stat(index);
      return streamFile(res, index, stat);
    }
  } catch {
    return send(res, 404, 'text/plain; charset=utf-8', 'Not found');
  }

  return streamFile(res, file, stat);
}

async function streamFile(res, file, stat) {
  const type = MIME[path.extname(file).toLowerCase()] || 'application/octet-stream';
  const headers = {
    'Content-Type': type,
    'Content-Length': stat.size,
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'no-cache'
  };

  res.writeHead(200, headers);
  const stream = fs.createReadStream(file);
  stream.on('error', () => res.destroy());
  stream.pipe(res);
}

// ---------------------------------------------------------------------------
// HTTP handler
// ---------------------------------------------------------------------------
function corsPreflight(res) {
  return send(res, 204, 'text/plain; charset=utf-8', '', {
    'Access-Control-Allow-Origin': '*',
    'Access-Control-Allow-Methods': 'GET, HEAD, POST, PUT, PATCH, DELETE, OPTIONS',
    'Access-Control-Allow-Headers': 'Accept, Authorization, Content-Type, Prefer, X-Client-Info',
    'Access-Control-Max-Age': '86400'
  });
}

async function handle(req, res) {
  const parsed = new URL(req.url, 'http://' + (req.headers.host || 'localhost'));
  const urlPath = parsed.pathname;
  const query = parsed.searchParams;

  // --- Blog pages + blog API (SSR, admin writes, AI) ---------------------
  if (urlPath === '/blog' || urlPath.startsWith('/blog/') || urlPath === '/blog-sitemap.xml' || urlPath.startsWith('/api/blog/')) {
    if (req.method === 'OPTIONS') return corsPreflight(res);
    if (!blogApi) {
      return sendJson(res, 503, {
        error: 'blog_unavailable',
        message: 'Blog module is not available on this server. Check the server logs.'
      });
    }
    const handled = await blogApi.route(req, res, urlPath, query, config);
    if (handled !== false) return;
  }

  // --- API ---------------------------------------------------------------
  if (urlPath.startsWith('/api/')) {
    // CORS preflight (browser normally needs it only for non-simple requests,
    // but returning it keeps the API usable from any origin/framework).
    if (req.method === 'OPTIONS') return corsPreflight(res);

    if (req.method !== 'GET' && req.method !== 'HEAD') {
      return sendJson(res, 405, { error: 'method_not_allowed', message: 'Sirf GET allowed hai' });
    }

    if (urlPath === '/api/health') {
      return sendJson(res, 200, {
        ok: true,
        service: 'vivek-portfolio-api',
        time: new Date().toISOString(),
        node: process.version,
        supabase: config.url,
        readOnly: true
      });
    }

    if (urlPath === '/api/content') {
      try {
        const data = await getContent(false);
        return sendJson(res, 200, data);
      } catch (err) {
        return sendJson(res, 502, { error: 'supabase_error', message: String(err.message || err) });
      }
    }

    const m = urlPath.match(/^\/api\/content\/([a-z_]+)$/);
    if (m) {
      const table = m[1];
      if (!TABLES.includes(table)) {
        return sendJson(res, 404, { error: 'unknown_table', tables: TABLES });
      }
      try {
        return sendJson(res, 200, await fetchTable(table));
      } catch (err) {
        return sendJson(res, 502, { error: 'supabase_error', message: String(err.message || err) });
      }
    }

    return sendJson(res, 404, {
      error: 'not_found',
      endpoints: ['/api/health', '/api/content', '/api/content/<table>']
    });
  }

  // --- Static site -------------------------------------------------------
  if (req.method !== 'GET' && req.method !== 'HEAD') {
    return send(res, 405, 'text/plain; charset=utf-8', 'Method not allowed');
  }

  return serveStatic(res, urlPath);
}

// ---------------------------------------------------------------------------
// Boot
// ---------------------------------------------------------------------------
function main() {
  try {
    config = loadConfig();
  } catch (err) {
    console.error('✖ ' + err.message);
    process.exit(1);
  }

  if (!fs.existsSync(path.join(SITE_ROOT, 'index.html'))) {
    console.error('✖ Site folder nahi mila: ' + SITE_ROOT);
    process.exit(1);
  }

  const server = http.createServer((req, res) => {
    const started = Date.now();
    handle(req, res)
      .catch((err) => {
        console.error('handler error:', err);
        if (!res.headersSent) send(res, 500, 'text/plain; charset=utf-8', 'Internal server error');
      })
      .finally(() => {
        console.log(req.method + ' ' + req.url + ' -> ' + res.statusCode + ' (' + (Date.now() - started) + 'ms)');
      });
  });

  server.listen(PORT, HOST, () => {
    console.log('');
    console.log('  Vivek Pawar Portfolio — API server');
    console.log('  ----------------------------------');
    console.log('  Site      : http://' + HOST + ':' + PORT + '/');
    console.log('  Admin     : http://' + HOST + ':' + PORT + '/admin.html');
    console.log('  Health    : http://' + HOST + ':' + PORT + '/api/health');
    console.log('  Content   : http://' + HOST + ':' + PORT + '/api/content');
    console.log('  Blog      : http://' + HOST + ':' + PORT + '/blog');
    console.log('  Sitemap   : http://' + HOST + ':' + PORT + '/blog-sitemap.xml');
    console.log('  Supabase  : ' + config.url);
    console.log('  AI        : ' + (config.aiApiKey ? 'configured (' + config.aiModel + ')' : 'not configured (set AI_API_KEY)'));
    console.log('  Scheduler : ' + (config.blogScheduler && blogData ? 'on' : 'off') + ' (pg_cron is the primary scheduler)');
    console.log('  Security  : RLS + owner-only writes; no service_role key');
    console.log('');

    if (HOST === '0.0.0.0') {
      console.warn('  ⚠  HOST=0.0.0.0 — network ke dusre devices bhi kholl sakte hain.');
      console.warn('     Sirf tab use karo jab aapko isi ka intent ho.');
    }
  });

  // Scheduled publishing fallback. Supabase pg_cron is the primary scheduler;
  // this keeps working even if pg_cron is unavailable, and both are idempotent.
  if (config.blogScheduler && blogData) {
    let missingTableWarned = false;
    const tick = () => {
      blogData.publishDue(config).then((n) => {
        if (n > 0) console.log('  Blog scheduler published ' + n + ' post(s).');
      }).catch((err) => {
        const code = err && err.code;
        if (code === 'blog_table_missing') {
          if (!missingTableWarned) {
            missingTableWarned = true;
            console.warn('  Blog scheduler waiting for blog_posts table (run the blog SQL migration).');
          }
          return;
        }
        console.warn('  Blog scheduler: ' + ((err && err.message) || err));
      });
    };
    setTimeout(tick, 12000).unref();
    setInterval(tick, config.blogScheduleIntervalMs).unref();
  }

  const stop = (sig) => {
    console.log('\n' + sig + ' mila — server band ho raha hai...');
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
}

if (require.main === module) main();

module.exports = { main, TABLES };
