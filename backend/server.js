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
 *    - service_role key KABHI mat daalna. Writes Supabase RLS se protected
 *      hain aur admin panel apne login ke saath hi likhta hai.
 *    - Ye server read-only hai. Isme edit/save endpoint jaan-boojh kar nahi
 *      hai, kyunki writing ka kaam Supabase Auth + RLS karta hai.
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
  // Env vars jeet-te hain (hosting ke liye), warna supabase-config.js padho.
  if (process.env.SUPABASE_URL && process.env.SUPABASE_ANON_KEY) {
    return {
      url: process.env.SUPABASE_URL.replace(/\/+$/, ''),
      anonKey: process.env.SUPABASE_ANON_KEY,
      adminEmail: process.env.ADMIN_EMAIL || ''
    };
  }

  const src = fs.readFileSync(CONFIG_FILE, 'utf8');
  const pick = (re) => {
    const m = src.match(re);
    return m ? m[1] : '';
  };

  const url = pick(/url:\s*'([^']+)'/);
  const anonKey = pick(/anonKey:\s*'([^']+)'/);
  const adminEmail = pick(/adminEmail:\s*'([^']+)'/);

  if (!url || !anonKey) {
    throw new Error(
      'Supabase url/anonKey nahi mile. Ya env vars set karo:\n' +
        '  SUPABASE_URL=https://xxxx.supabase.co SUPABASE_ANON_KEY=... node backend/server.js\n' +
        'Ya check karo ki file maujood hai: ' + CONFIG_FILE
    );
  }

  return { url: url.replace(/\/+$/, ''), anonKey, adminEmail };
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
async function handle(req, res) {
  const urlPath = new URL(req.url, 'http://' + (req.headers.host || 'localhost')).pathname;

  // --- API ---------------------------------------------------------------
  if (urlPath.startsWith('/api/')) {
    // CORS preflight (browser normally needs it only for non-simple requests,
    // but returning it keeps the API usable from any origin/framework).
    if (req.method === 'OPTIONS') {
      return send(res, 204, 'text/plain; charset=utf-8', '', {
        'Access-Control-Allow-Origin': '*',
        'Access-Control-Allow-Methods': 'GET, HEAD, OPTIONS',
        'Access-Control-Allow-Headers': 'Accept, Content-Type',
        'Access-Control-Max-Age': '86400'
      });
    }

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
    console.log('  Supabase  : ' + config.url);
    console.log('  Read-only : haan (writes Supabase RLS se hote hain)');
    console.log('');

    if (HOST === '0.0.0.0') {
      console.warn('  ⚠  HOST=0.0.0.0 — network ke dusre devices bhi kholl sakte hain.');
      console.warn('     Sirf tab use karo jab aapko isi ka intent ho.');
    }
  });

  const stop = (sig) => {
    console.log('\n' + sig + ' mila — server band ho raha hai...');
    server.close(() => process.exit(0));
  };
  process.on('SIGINT', () => stop('SIGINT'));
  process.on('SIGTERM', () => stop('SIGTERM'));
}

if (require.main === module) main();

module.exports = { main, TABLES };
