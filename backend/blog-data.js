'use strict';

const dns = require('node:dns').promises;
const net = require('node:net');
const https = require('node:https');

/**
 * Supabase REST access for the blog.
 *
 * Public reads use the anon key + RLS. Admin reads/writes forward the signed-in
 * user's Supabase access token, so the owner-only RLS policies remain the real
 * guard. No service-role key is used anywhere.
 */

const BLOG_TABLE = 'blog_posts';
const REQUEST_TIMEOUT = 12000;

class HttpError extends Error {
  constructor(status, code, message, details) {
    super(message || code);
    this.status = status || 500;
    this.code = code || 'error';
    this.details = details || null;
  }
}

function baseUrl(config) {
  return String(config.url || '').replace(/\/+$/, '');
}

function authHeaders(config, token, extra) {
  const headers = {
    apikey: config.anonKey,
    Authorization: 'Bearer ' + (token || config.anonKey),
    Accept: 'application/json'
  };
  return Object.assign(headers, extra || {});
}

async function rest(config, path, opts) {
  opts = opts || {};
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeout || REQUEST_TIMEOUT);
  const headers = authHeaders(config, opts.token, opts.headers);
  if (opts.body !== undefined) headers['Content-Type'] = 'application/json';
  if (opts.prefer) headers.Prefer = opts.prefer;

  let res;
  try {
    res = await fetch(baseUrl(config) + '/rest/v1/' + path, {
      method: opts.method || 'GET',
      headers,
      body: opts.body === undefined ? undefined : JSON.stringify(opts.body),
      signal: controller.signal
    });
  } catch (err) {
    clearTimeout(timer);
    if (err && err.name === 'AbortError') {
      throw new HttpError(504, 'supabase_timeout', 'Database request timed out.');
    }
    throw new HttpError(502, 'supabase_unreachable', 'Database connection failed.');
  }
  clearTimeout(timer);

  const text = await res.text();
  let data = null;
  if (text) {
    try { data = JSON.parse(text); } catch { data = text; }
  }

  if (!res.ok) {
    const msg = data && data.message ? data.message : (typeof data === 'string' ? data : 'Database error');
    const code = String((data && data.code) || '');
    if (res.status === 404 || code === '42P01') {
      throw new HttpError(503, 'blog_table_missing', 'blog_posts table is not set up yet. Run the blog SQL migration in Supabase.');
    }
    if (code === '23505') {
      if (/meta_description/i.test(msg)) {
        throw new HttpError(409, 'duplicate_description', 'This meta description is already used by another blog.');
      }
      throw new HttpError(409, 'duplicate', /keyword/i.test(msg) ? 'This focus keyword is already used.' : 'This slug is already used.');
    }
    if (code === '22023') {
      const friendly = msg.replace(/^[a-z_]+:\s*/i, '');
      throw new HttpError(422, 'publish_blocked', friendly);
    }
    if (/permission denied|row-level security/i.test(msg)) {
      throw new HttpError(403, 'not_allowed', 'You are not allowed to change this blog.');
    }
    throw new HttpError(res.status === 401 ? 401 : 502, 'supabase_error', msg);
  }

  return data;
}

function cleanPostRow(row) {
  if (!row) return null;
  const out = Object.assign({}, row);
  out.experience_notes = Array.isArray(out.experience_notes) ? out.experience_notes : [];
  out.title_options = Array.isArray(out.title_options) ? out.title_options : [];
  out.tags = Array.isArray(out.tags) ? out.tags : [];
  out.outline = Array.isArray(out.outline) ? out.outline : [];
  out.faqs = Array.isArray(out.faqs) ? out.faqs : [];
  out.internal_links = Array.isArray(out.internal_links) ? out.internal_links : [];
  out.facts = Array.isArray(out.facts) ? out.facts : [];
  out.readthrough_checked = !!out.readthrough_checked;
  out.image_rights_checked = !!out.image_rights_checked;
  return out;
}

async function verifyAdmin(config, req) {
  const adminEmail = String(config.adminEmail || '').trim().toLowerCase();
  if (!adminEmail) {
    throw new HttpError(503, 'admin_not_configured', 'Admin email is not configured on the backend.');
  }

  const header = String(req.headers.authorization || '');
  const token = header.replace(/^Bearer\s+/i, '').trim();
  if (!token) throw new HttpError(401, 'auth_required', 'Sign in to the admin panel first.');

  const cacheKey = token;
  const hit = authCache.get(cacheKey);
  if (hit && hit.expires > Date.now()) return hit.user;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), 10000);
  let res;
  try {
    res = await fetch(baseUrl(config) + '/auth/v1/user', {
      headers: {
        apikey: config.anonKey,
        Authorization: 'Bearer ' + token,
        Accept: 'application/json'
      },
      signal: controller.signal
    });
  } catch {
    clearTimeout(timer);
    throw new HttpError(502, 'auth_unreachable', 'Could not verify your login. Try again.');
  }
  clearTimeout(timer);

  if (!res.ok) throw new HttpError(401, 'auth_invalid', 'Your session has expired. Please sign in again.');
  const user = await res.json();
  const email = String(user && user.email || '').toLowerCase();
  if (!email) throw new HttpError(401, 'auth_invalid', 'Your session is not valid.');
  if (email !== adminEmail) {
    throw new HttpError(403, 'not_owner', 'Only the owner account can use this panel.');
  }

  authCache.set(cacheKey, { user, expires: Date.now() + 60000 });
  if (authCache.size > 40) {
    const now = Date.now();
    for (const [k, v] of authCache) if (v.expires < now) authCache.delete(k);
  }
  return user;
}

async function publicPosts(config, force) {
  const fresh = publicCache.posts && Date.now() - publicCache.at < 20000;
  if (fresh && !force) return publicCache.posts;

  const rows = await rest(
    config,
    BLOG_TABLE + '?select=*&status=eq.Published&order=published_at.desc.nullslast',
    { headers: { 'Cache-Control': 'no-cache' } }
  );
  const posts = Array.isArray(rows) ? rows.map(cleanPostRow) : [];
  publicCache = { at: Date.now(), posts };
  return posts;
}

async function publicPostBySlug(config, slug) {
  const rows = await rest(
    config,
    BLOG_TABLE + '?select=*&status=eq.Published&slug=eq.' + encodeURIComponent(slug) + '&limit=1'
  );
  return Array.isArray(rows) && rows[0] ? cleanPostRow(rows[0]) : null;
}

async function adminPosts(config, token) {
  const rows = await rest(config, BLOG_TABLE + '?select=*&order=updated_at.desc.nullslast', { token });
  return Array.isArray(rows) ? rows.map(cleanPostRow) : [];
}

async function adminPost(config, token, id) {
  const rows = await rest(config, BLOG_TABLE + '?select=*&id=eq.' + encodeURIComponent(id) + '&limit=1', { token });
  return Array.isArray(rows) && rows[0] ? cleanPostRow(rows[0]) : null;
}

async function createPost(config, token, row) {
  const rows = await rest(config, BLOG_TABLE, {
    method: 'POST',
    token,
    body: row,
    prefer: 'return=representation'
  });
  publicCache = { at: 0, posts: null };
  return Array.isArray(rows) ? cleanPostRow(rows[0]) : null;
}

async function updatePost(config, token, id, patch) {
  const rows = await rest(config, BLOG_TABLE + '?id=eq.' + encodeURIComponent(id), {
    method: 'PATCH',
    token,
    body: patch,
    prefer: 'return=representation'
  });
  publicCache = { at: 0, posts: null };
  return Array.isArray(rows) ? cleanPostRow(rows[0]) : null;
}

async function deletePost(config, token, id) {
  await rest(config, BLOG_TABLE + '?id=eq.' + encodeURIComponent(id), {
    method: 'DELETE',
    token,
    prefer: 'return=minimal'
  });
  publicCache = { at: 0, posts: null };
  return true;
}

async function publishDue(config) {
  const n = await rest(config, 'rpc/vp_publish_due_posts', {
    method: 'POST',
    body: {},
    timeout: 20000
  });
  publicCache = { at: 0, posts: null };
  return typeof n === 'number' ? n : Number(n || 0);
}

async function validateImageUrl(url) {
  if (!/^https:\/\//i.test(String(url || '').trim())) {
    throw new HttpError(422, 'bad_image_url', 'Image URL must start with https://');
  }
  const target = String(url).trim();

  function isPublicAddress(address) {
    const version = net.isIP(address);
    if (version === 4) {
      const octets = address.split('.').map(Number);
      const a = octets[0];
      const b = octets[1];
      const c = octets[2];
      if (a === 0 || a === 10 || a === 127 || a >= 224) return false;
      if (a === 100 && b >= 64 && b <= 127) return false;
      if (a === 169 && b === 254) return false;
      if (a === 172 && b >= 16 && b <= 31) return false;
      if (a === 192 && (b === 168 || (b === 0 && (c === 0 || c === 2)) || (b === 88 && c === 99))) return false;
      if (a === 198 && (b === 18 || b === 19 || (b === 51 && c === 100))) return false;
      if (a === 203 && b === 0 && c === 113) return false;
      return true;
    }
    if (version !== 6 || address.includes('%')) return false;
    const normalized = address.toLowerCase();
    if (normalized.startsWith('::ffff:')) {
      const mapped = normalized.slice(7);
      if (net.isIP(mapped) === 4) return isPublicAddress(mapped);
      const parts = mapped.split(':');
      if (parts.length === 2) {
        const hi = parseInt(parts[0], 16);
        const lo = parseInt(parts[1], 16);
        if (Number.isFinite(hi) && Number.isFinite(lo)) {
          return isPublicAddress([
            hi >> 8, hi & 255, lo >> 8, lo & 255
          ].join('.'));
        }
      }
      return false;
    }
    return /^[23]/.test(normalized) && !normalized.startsWith('2001:db8:');
  }

  async function assertPublicHost(hostname) {
    const host = String(hostname || '').replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
    if (!host || host === 'localhost' || host.endsWith('.localhost') || host.endsWith('.local')) {
      throw new HttpError(422, 'bad_image_url', 'Use a publicly accessible HTTPS image URL.');
    }
    const version = net.isIP(host);
    let addresses;
    if (version) {
      addresses = [{ address: host, family: version }];
    } else {
      try {
        addresses = await dns.lookup(host, { all: true, verbatim: true });
      } catch {
        throw new HttpError(422, 'image_unreachable', 'That image URL did not resolve to a public host.');
      }
    }
    if (!addresses.length || addresses.some((entry) => !isPublicAddress(entry.address))) {
      throw new HttpError(422, 'bad_image_url', 'Image URL must resolve only to public IP addresses.');
    }
    return addresses;
  }

  async function probe(method, range) {
    let current = new URL(target);
    const redirectStatuses = new Set([301, 302, 303, 307, 308]);
    for (let redirects = 0; redirects <= 3; redirects++) {
      if (current.protocol !== 'https:' || current.username || current.password || (current.port && current.port !== '443')) {
        throw new HttpError(422, 'bad_image_url', 'Image URL must use HTTPS on the public web port.');
      }
      const addresses = await assertPublicHost(current.hostname);
      const requestHost = current.hostname.replace(/^\[|\]$/g, '').toLowerCase().replace(/\.$/, '');
      const headers = {
        Accept: 'image/jpeg,image/png,image/webp',
        'User-Agent': 'VivekPawarPortfolioBot/1.0 (+https://vivek-portfolio-umber.vercel.app/)'
      };
      if (range) headers.Range = 'bytes=0-4095';
      const result = await new Promise((resolve, reject) => {
        const request = https.request(current, {
          method,
          headers,
          servername: net.isIP(requestHost) ? undefined : requestHost,
          lookup(hostname, options, callback) {
            if (String(hostname).toLowerCase().replace(/\.$/, '') !== requestHost) {
              return callback(new Error('Unexpected image host lookup.'));
            }
            if (options && options.all) return callback(null, addresses);
            return callback(null, addresses[0].address, net.isIP(addresses[0].address));
          }
        }, (response) => {
          const status = Number(response.statusCode || 0);
          const location = response.headers.location;
          const type = String(response.headers['content-type'] || '').toLowerCase();
          const size = Number(response.headers['content-length'] || 0);
          response.resume();
          resolve({ status, location, type, size, ok: status >= 200 && status < 300 });
        });
        request.setTimeout(10000, () => request.destroy(new Error('Image request timed out.')));
        request.once('error', reject);
        request.end();
      });
      if (redirectStatuses.has(result.status)) {
        if (!result.location || redirects === 3) throw new HttpError(422, 'image_redirect', 'That image URL has too many redirects.');
        current = new URL(result.location, current);
        continue;
      }
      return result;
    }
    throw new HttpError(422, 'image_redirect', 'That image URL has too many redirects.');
  }

  let out;
  try { out = await probe('HEAD'); }
  catch (err) {
    if (err instanceof HttpError && (err.code === 'bad_image_url' || err.code === 'image_redirect')) throw err;
    out = null;
  }
  if (!out || !out.ok || !/^image\//.test(out.type)) {
    try { out = await probe('GET', true); }
    catch (err) {
      if (err instanceof HttpError && (err.code === 'bad_image_url' || err.code === 'image_redirect')) throw err;
      throw new HttpError(422, 'image_unreachable', 'That image URL did not open. Use a direct image link.');
    }
  }
  if (!out.ok || !/^image\//.test(out.type)) {
    throw new HttpError(422, 'not_an_image', 'That URL is not a direct image (JPG, PNG or WEBP).');
  }
  if (!/^image\/(jpeg|jpg|png|webp)(?:;|$)/.test(out.type)) {
    throw new HttpError(422, 'bad_image_type', 'Use a JPG, PNG or WEBP image.');
  }
  return {
    ok: true,
    content_type: out.type.split(';')[0],
    bytes: out.size || null,
    over_300kb: !!out.size && out.size > 300 * 1024,
    message: out.size && out.size > 300 * 1024
      ? 'Image is larger than 300 KB. It will still work, but a smaller image loads faster.'
      : 'Image URL looks good.'
  };
}

let publicCache = { at: 0, posts: null };
const authCache = new Map();

module.exports = {
  BLOG_TABLE,
  HttpError,
  rest,
  verifyAdmin,
  publicPosts,
  publicPostBySlug,
  adminPosts,
  adminPost,
  createPost,
  updatePost,
  deletePost,
  publishDue,
  validateImageUrl,
  cleanPostRow
};
