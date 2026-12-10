'use strict';

const path = require('node:path');
const fs = require('node:fs');

const BASE = __dirname;

// Load blog modules (relative to this file in Vercel root)
let blogApi = null, blogData = null;
try {
  blogApi = require(path.join(BASE, '..', 'blog-api.js'));
  blogData = require(path.join(BASE, '..', 'blog-data.js'));
} catch (err) {
  console.error('Blog modules load nahi hue:', err && err.message);
}

const SITE_ROOT = path.resolve(BASE, '..');
const TABLES = ['site_content', 'projects', 'skills', 'education', 'tools'];
const CACHE_MS = 15 * 1000;
let cache = { at: 0, data: null };

function loadConfig() {
  return {
    url: process.env.SUPABASE_URL || '',
    anonKey: process.env.SUPABASE_ANON_KEY || '',
    adminEmail: process.env.ADMIN_EMAIL || process.env.SUPABASE_ADMIN_EMAIL || '',
    aiApiKey: process.env.AI_API_KEY || '',
    aiBaseUrl: process.env.AI_BASE_URL || 'https://api.openai.com/v1',
    aiModel: process.env.AI_MODEL || 'gpt-4o-mini',
    aiTimeoutMs: Number(process.env.AI_TIMEOUT_MS || 90000),
    publicSiteUrl: String(process.env.PUBLIC_SITE_URL || 'https://vivek-portfolio-umber.vercel.app').replace(/\/+$/, ''),
    blogScheduler: false,
    blogScheduleIntervalMs: 60000,
    tables: { content: 'site_content', projects: 'projects', skills: 'skills', education: 'education', tools: 'tools' },
    useExistingSchema: true,
    rowId: 'main',
    bucket: 'portfolio'
  };
}

async function sbFetch(config, table, query) {
  const url = `${config.url}/rest/v1/${table}?${query}`;
  const res = await fetch(url, {
    headers: { apikey: config.anonKey, Authorization: `Bearer ${config.anonKey}` }
  });
  if (!res.ok) throw new Error(`Supabase ${table}: ${res.status}`);
  return res.json();
}

async function handleHealth(req, res, config) {
  res.status(200).json({ ok: true, service: 'vivek-portfolio-api', time: new Date().toISOString(), supabase: config.url, readOnly: true });
}

async function handleContent(req, res, config) {
  const now = Date.now();
  if (cache.data && now - cache.at < CACHE_MS) {
    res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=15');
    return res.status(200).json(cache.data);
  }
  const result = {};
  const tables = config.tables;
  const contentRow = await sbFetch(config, tables.content, 'select=*');
  result.site_content = Array.isArray(contentRow) ? contentRow[0] : contentRow;
  for (const t of ['projects', 'skills', 'education', 'tools']) {
    result[t] = await sbFetch(config, tables[t], 'select=*&order=sort_order.asc');
  }
  cache = { at: now, data: result };
  res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=15');
  res.status(200).json(result);
}

async function handleContentTable(req, res, config, table) {
  const name = table.replace(/[^a-z_]/g, '');
  if (!TABLES.includes(name)) return res.status(404).json({ error: 'not_found' });
  const data = await sbFetch(config, config.tables[name] || name, 'select=*');
  res.setHeader('Cache-Control', 'public, max-age=15, s-maxage=15');
  res.status(200).json(data);
}

module.exports = async (req, res) => {
  const config = loadConfig();
  const url = new URL(req.url, `https://${req.headers.host || 'localhost'}`);
  const urlPath = url.pathname;
  const query = Object.fromEntries(url.searchParams);

  if (req.method === 'OPTIONS') {
    res.setHeader('Access-Control-Allow-Origin', '*');
    res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
    res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');
    return res.status(204).end();
  }

  // CORS headers for all cross-origin responses (frontend on GitHub Pages)
  res.setHeader('Access-Control-Allow-Origin', '*');
  res.setHeader('Access-Control-Allow-Methods', 'GET,POST,PUT,DELETE,OPTIONS');
  res.setHeader('Access-Control-Allow-Headers', 'Content-Type,Authorization');

  try {
    if (urlPath === '/api/health') return await handleHealth(req, res, config);
    if (urlPath === '/api/content') return await handleContent(req, res, config);
    const tableMatch = urlPath.match(/^\/api\/content\/([a-z_]+)$/);
    if (tableMatch) return await handleContentTable(req, res, config, tableMatch[1]);

    if (blogApi && (urlPath === '/blog' || urlPath.startsWith('/blog/') || urlPath === '/blog-sitemap.xml' || urlPath === '/api/blog' || urlPath.startsWith('/api/blog/') || urlPath === '/api/blog-sitemap.xml')) {
      let normalizedPath = urlPath;
      // SSR pages: strip /api/blog prefix, keep admin and AI routes intact
      if (urlPath === '/api/blog') normalizedPath = '/blog';
      else if (urlPath === '/api/blog-sitemap.xml') normalizedPath = '/blog-sitemap.xml';
      else if (urlPath.startsWith('/api/blog/') && !urlPath.startsWith('/api/blog/admin/') && !urlPath.startsWith('/api/blog/ai')) {
        normalizedPath = '/blog' + urlPath.slice('/api/blog'.length);
      }
      // /api/blog/admin/* and /api/blog/ai/* pass as-is to blogApi.route()
      return await blogApi.route(req, res, normalizedPath, query, config);
    }

    if ((urlPath.startsWith('/api/blog/') || urlPath === '/api/blog' || urlPath === '/api/blog-sitemap.xml') && !blogApi) {
      return res.status(503).json({ error: 'blog_unavailable', message: 'Blog modules not loaded.' });
    }

    if (req.method === 'GET' || req.method === 'HEAD') {
      let rel = urlPath === '/' ? '/index.html' : urlPath;
      rel = decodeURIComponent(rel);
      const filePath = path.resolve(SITE_ROOT, '.' + rel);
      if (fs.existsSync(filePath) && fs.statSync(filePath).isFile()) {
        const ext = path.extname(filePath).toLowerCase();
        const types = { '.html': 'text/html', '.js': 'application/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.xml': 'application/xml', '.txt': 'text/plain' };
        res.setHeader('Content-Type', types[ext] || 'application/octet-stream');
        return res.status(200).send(fs.readFileSync(filePath));
      }
    }

    return res.status(404).json({ error: 'not_found', message: 'Not found.' });
  } catch (err) {
    console.error('Vercel function error:', err);
    return res.status(500).json({ error: 'server_error', message: (err && err.message) || 'Something went wrong.' });
  }
};
