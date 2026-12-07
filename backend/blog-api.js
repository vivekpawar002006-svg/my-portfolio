'use strict';

const B = require('../vivek-portfolio/vivek-portfolio/blog-common.js');
const data = require('./blog-data.js');
const ai = require('./blog-ai.js');
const views = require('./blog-views.js');

const { HttpError } = data;

const PAGE_SIZE = 9;

function json(res, status, obj, extra) {
  const body = JSON.stringify(obj);
  const headers = {
    'Content-Type': 'application/json; charset=utf-8',
    'Content-Length': Buffer.byteLength(body),
    'Cache-Control': 'no-store',
    'Access-Control-Allow-Origin': '*',
    'X-Content-Type-Options': 'nosniff'
  };
  if (extra) Object.assign(headers, extra);
  res.writeHead(status, headers);
  res.end(body);
}

function fail(res, err) {
  const status = err instanceof HttpError ? err.status : 500;
  const code = err instanceof HttpError ? err.code : 'server_error';
  const message = err instanceof HttpError ? err.message : 'Something went wrong.';
  if (!(err instanceof HttpError)) console.error('blog error:', err);
  json(res, status, { error: code, message, details: err && err.details || null });
}

function sendHtml(req, res, status, html, extra) {
  const headers = Object.assign({
    'Content-Type': 'text/html; charset=utf-8',
    'Content-Length': Buffer.byteLength(html),
    'Cache-Control': 'public, max-age=0, s-maxage=30, stale-while-revalidate=120',
    'X-Content-Type-Options': 'nosniff',
    'Referrer-Policy': 'strict-origin-when-cross-origin',
    'Content-Security-Policy': "default-src 'self'; img-src https: data:; style-src 'self' 'unsafe-inline' https://fonts.googleapis.com; font-src https://fonts.gstatic.com; script-src 'self' 'unsafe-inline'; connect-src 'self'; frame-ancestors 'none'; base-uri 'self'"
  }, extra || {});
  res.writeHead(status, headers);
  res.end(req.method === 'HEAD' ? '' : html);
}

function readJson(req, limit) {
  return new Promise((resolve, reject) => {
    let size = 0;
    const chunks = [];
    req.on('data', (chunk) => {
      size += chunk.length;
      if (size > (limit || 2 * 1024 * 1024)) {
        reject(new HttpError(413, 'too_large', 'Request body is too large.'));
        req.destroy();
        return;
      }
      chunks.push(chunk);
    });
    req.on('end', () => {
      if (!chunks.length) return resolve({});
      try {
        const obj = JSON.parse(Buffer.concat(chunks).toString('utf8'));
        if (!obj || typeof obj !== 'object' || Array.isArray(obj)) throw new Error('not object');
        resolve(obj);
      } catch {
        reject(new HttpError(400, 'bad_json', 'Request body must be a JSON object.'));
      }
    });
    req.on('error', () => reject(new HttpError(400, 'bad_request', 'Could not read request body.')));
  });
}

function canonical(config, slug) {
  return B.blogUrl(String(config.publicSiteUrl || '').replace(/\/+$/, ''), slug);
}

function withMeta(post, config, options) {
  const out = Object.assign({}, post);
  out.author_name = B.AUTHOR.name;
  out.canonical_url = canonical(config, out.slug);
  out.reading_time = B.readingTime(out.content_html);
  out.seo_score = B.computeSeo(out, options || {}).score;
  return out;
}

function safeSlug(value) {
  return B.slugify(value || '');
}

function draftSlug() {
  return 'draft-' + Date.now().toString(36) + '-' + Math.random().toString(36).slice(2, 6);
}

function otherPosts(all, id) {
  return (all || []).filter((p) => p && String(p.id) !== String(id));
}

async function duplicateContext(config, token, currentId) {
  const all = await data.adminPosts(config, token);
  const others = otherPosts(all, currentId);
  return {
    all,
    slugs: others.map((p) => p.slug).filter(Boolean),
    publishedSlugs: others.filter((p) => p.status === 'Published').map((p) => p.slug).filter(Boolean),
    keywords: others.map((p) => p.focus_keyword).filter(Boolean),
    descriptions: others.map((p) => p.meta_description).filter(Boolean)
  };
}

function rowFromNormalized(post, config) {
  return {
    focus_keyword: post.focus_keyword,
    experience_notes: post.experience_notes,
    target_reader: post.target_reader,
    language: post.language,
    title: post.title,
    title_options: post.title_options,
    slug: post.slug,
    meta_title: post.meta_title,
    meta_description: post.meta_description,
    excerpt: post.excerpt,
    category: post.category,
    tags: post.tags,
    cover_image_url: post.cover_image_url || null,
    cover_image_alt: post.cover_image_alt,
    content_html: post.content_html,
    outline: post.outline,
    outline_approved: post.outline_approved,
    faqs: post.faqs,
    internal_links: post.internal_links,
    facts: post.facts,
    facts_checked: post.facts_checked,
    noindex: post.noindex,
    readthrough_checked: post.readthrough_checked,
    image_rights_checked: post.image_rights_checked,
    author_name: B.AUTHOR.name,
    reading_time: post.reading_time,
    canonical_url: canonical(config, post.slug),
    seo_score: post.seo_score,
    workflow_stage: post.workflow_stage,
    source: post.source
  };
}

async function validateCoverImage(post) {
  if (post.cover_image_url) await data.validateImageUrl(post.cover_image_url);
}

function retainPublishedLinks(links, posts) {
  const published = new Map(
    (posts || []).filter((post) => post.status === 'Published' && post.slug)
      .map((post) => [post.slug, { title: post.title, slug: post.slug }])
  );
  const seen = new Set();
  return (links || []).reduce((out, link) => {
    const slug = B.slugify(link && link.slug);
    if (!published.has(slug) || seen.has(slug) || out.length >= B.LIMITS.internalLinks[1]) return out;
    seen.add(slug);
    out.push(published.get(slug));
    return out;
  }, []);
}

async function handleAdmin(req, res, urlPath, query, config) {
  const user = await data.verifyAdmin(config, req);
  const token = String(req.headers.authorization || '').replace(/^Bearer\s+/i, '').trim();
  const method = req.method;

  if (urlPath === '/api/blog/ai/status' && method === 'GET') {
    return json(res, 200, Object.assign({ ok: true, admin: user.email }, ai.status(config)));
  }

  if (urlPath === '/api/blog/ai' && method === 'POST') {
    const body = await readJson(req);
    const action = String(body.action || '');
    const input = Object.assign({}, body.input && typeof body.input === 'object' ? body.input : {});
    if (action === 'seo' || (action === 'field' && input.field === 'internal_links')) {
      input.published = (await data.publicPosts(config, true)).map((post) => ({
        title: post.title,
        slug: post.slug,
        category: post.category
      }));
    }
    if (action === 'seo' || (action === 'field' && ['tags', 'meta_description'].includes(input.field))) {
      const currentId = action === 'field' && input.post ? input.post.id : input.id;
      const posts = await data.adminPosts(config, token);
      const otherPosts = posts.filter((post) => String(post.id) !== String(currentId));
      input.existing_tags = posts.flatMap((post) => Array.isArray(post.tags) ? post.tags : []);
      input.existing_descriptions = otherPosts.map((post) => post.meta_description).filter(Boolean);
    }
    const result = await ai.runAction(config, action, input);
    return json(res, 200, { ok: true, action, result });
  }

  if (urlPath === '/api/blog/admin/validate-image' && method === 'POST') {
    const body = await readJson(req);
    return json(res, 200, Object.assign({ ok: true }, await data.validateImageUrl(body.url)));
  }

  if (urlPath === '/api/blog/admin/internal-links' && method === 'GET') {
    const posts = await data.publicPosts(config, false);
    return json(res, 200, {
      ok: true,
      posts: posts.map((p) => ({ title: p.title, slug: p.slug, category: p.category, url: canonical(config, p.slug) }))
    });
  }

  if (urlPath === '/api/blog/admin/posts') {
    if (method === 'GET') {
      const posts = await data.adminPosts(config, token);
      return json(res, 200, { ok: true, posts });
    }
    if (method === 'POST') {
      const body = await readJson(req);
      const normalized = B.normalizePost(body);
      await validateCoverImage(normalized);
      const dup = await duplicateContext(config, token, null);
      normalized.internal_links = retainPublishedLinks(normalized.internal_links, dup.all);
      if (normalized.status === 'Published') normalized.status = 'Draft';
      if (!normalized.slug) normalized.slug = draftSlug();
      if (dup.slugs.map((s) => s.toLowerCase()).indexOf(normalized.slug.toLowerCase()) !== -1) {
        throw new HttpError(409, 'duplicate_slug', 'This slug is already used by another blog.');
      }
      if (normalized.focus_keyword && dup.keywords.some((k) => String(k).trim().toLowerCase() === normalized.focus_keyword.toLowerCase())) {
        throw new HttpError(409, 'duplicate_keyword', 'This focus keyword is already used by another blog.');
      }
      if (normalized.meta_description && dup.descriptions.some((description) => String(description).trim().toLowerCase() === normalized.meta_description.toLowerCase())) {
        throw new HttpError(409, 'duplicate_description', 'This meta description is already used by another blog.');
      }
      normalized.seo_score = B.computeSeo(normalized, dup).score;
      const row = rowFromNormalized(normalized, config);
      row.status = 'Draft';
      row.published_at = null;
      row.scheduled_for = null;
      const created = await data.createPost(config, token, row);
      return json(res, 201, { ok: true, post: created });
    }
    return json(res, 405, { error: 'method_not_allowed', message: 'Use GET or POST.' });
  }

  let m = urlPath.match(/^\/api\/blog\/admin\/posts\/([0-9a-fA-F-]{8,})\/(publish|schedule|unpublish)$/);
  if (m) {
    if (method !== 'POST') return json(res, 405, { error: 'method_not_allowed', message: 'Use POST.' });
    const id = m[1];
    const action = m[2];
    const existing = await data.adminPost(config, token, id);
    if (!existing) throw new HttpError(404, 'not_found', 'Blog not found.');

    if (action === 'unpublish') {
      const updated = await data.updatePost(config, token, id, {
        status: 'Draft',
        scheduled_for: null,
        updated_at: new Date().toISOString()
      });
      return json(res, 200, { ok: true, post: updated });
    }

    if (action === 'publish') {
      if (existing.status === 'Scheduled') {
        // explicit publish is allowed and clears the schedule
      }
      const dup = await duplicateContext(config, token, id);
      const issues = B.publishingIssues(Object.assign({}, existing, { status: 'Published' }), dup);
      if (issues.length) throw new HttpError(422, 'publish_blocked', issues[0], issues);
      await validateCoverImage(existing);
      const now = new Date().toISOString();
      const updated = await data.updatePost(config, token, id, {
        status: 'Published',
        scheduled_for: null,
        slug_locked: true,
        published_at: existing.published_at || now,
        canonical_url: canonical(config, existing.slug),
        reading_time: B.readingTime(existing.content_html),
        seo_score: B.computeSeo(existing, dup).score,
        updated_at: now
      });
      return json(res, 200, { ok: true, post: updated });
    }

    if (action === 'schedule') {
      if (existing.status === 'Published') {
        throw new HttpError(422, 'already_published', 'Unpublish the blog before scheduling it again.');
      }
      const body = await readJson(req);
      const when = new Date(String(body.scheduled_for || ''));
      if (isNaN(when.getTime())) throw new HttpError(422, 'bad_schedule', 'Choose a valid date and time.');
      if (when.getTime() < Date.now() + 30000) throw new HttpError(422, 'bad_schedule', 'Schedule time must be in the future.');
      const dup = await duplicateContext(config, token, id);
      const issues = B.publishingIssues(Object.assign({}, existing, { status: 'Scheduled', scheduled_for: when.toISOString() }), dup);
      if (issues.length) throw new HttpError(422, 'schedule_blocked', issues[0], issues);
      await validateCoverImage(existing);
      const updated = await data.updatePost(config, token, id, {
        status: 'Scheduled',
        scheduled_for: when.toISOString(),
        canonical_url: canonical(config, existing.slug),
        reading_time: B.readingTime(existing.content_html),
        seo_score: B.computeSeo(existing, dup).score,
        updated_at: new Date().toISOString()
      });
      return json(res, 200, { ok: true, post: updated });
    }
  }

  m = urlPath.match(/^\/api\/blog\/admin\/posts\/([0-9a-fA-F-]{8,})$/);
  if (m) {
    const id = m[1];
    const existing = await data.adminPost(config, token, id);
    if (!existing) throw new HttpError(404, 'not_found', 'Blog not found.');

    if (method === 'GET') return json(res, 200, { ok: true, post: existing });

    if (method === 'DELETE') {
      await data.deletePost(config, token, id);
      return json(res, 200, { ok: true, deleted: true });
    }

    if (method === 'PUT' || method === 'PATCH') {
      const body = await readJson(req);
      const aiGeneratedThisEdit = body.ai_generated_this_edit === true;
      const merged = Object.assign({}, existing, body);
      const normalized = B.normalizePost(merged);
      if ((existing.slug_locked || existing.status === 'Published') && normalized.slug !== existing.slug) {
        throw new HttpError(422, 'slug_locked', 'The slug cannot change after publication.');
      }
      if (!normalized.slug) normalized.slug = existing.slug || draftSlug();
      await validateCoverImage(normalized);

      const dup = await duplicateContext(config, token, id);
      normalized.internal_links = retainPublishedLinks(normalized.internal_links, dup.all);
      if (dup.slugs.map((s) => s.toLowerCase()).indexOf(normalized.slug.toLowerCase()) !== -1) {
        throw new HttpError(409, 'duplicate_slug', 'This slug is already used by another blog.');
      }
      const keywordClash = dup.keywords.some((k) => String(k).trim().toLowerCase() === String(normalized.focus_keyword || '').trim().toLowerCase());
      if (keywordClash && normalized.focus_keyword) {
        throw new HttpError(409, 'duplicate_keyword', 'This focus keyword is already used by another blog.');
      }
      if (normalized.meta_description && dup.descriptions.some((description) => String(description).trim().toLowerCase() === normalized.meta_description.toLowerCase())) {
        throw new HttpError(409, 'duplicate_description', 'This meta description is already used by another blog.');
      }

      Object.assign(normalized, withMeta(normalized, config, dup));
      const row = rowFromNormalized(normalized, config);
      row.status = aiGeneratedThisEdit ? 'Draft' : existing.status;
      row.published_at = existing.published_at;
      row.scheduled_for = aiGeneratedThisEdit ? null : existing.scheduled_for;
      row.updated_at = new Date().toISOString();
      const updated = await data.updatePost(config, token, id, row);
      return json(res, 200, { ok: true, post: updated });
    }

    return json(res, 405, { error: 'method_not_allowed', message: 'Use GET, PUT, PATCH or DELETE.' });
  }

  return json(res, 404, { error: 'not_found', message: 'Unknown blog API endpoint.' });
}

async function handlePublic(req, res, urlPath, query, config) {
  const method = req.method;

  if (urlPath === '/blog-sitemap.xml') {
    let posts;
    try {
      posts = await data.publicPosts(config, false);
    } catch (err) {
      console.error('blog sitemap:', err);
      res.writeHead(503, {
        'Content-Type': 'text/plain; charset=utf-8',
        'Cache-Control': 'no-store',
        'X-Content-Type-Options': 'nosniff'
      });
      return res.end(method === 'HEAD' ? '' : 'Blog sitemap temporarily unavailable.');
    }
    const xml = views.sitemap(config, posts);
    res.writeHead(200, {
      'Content-Type': 'application/xml; charset=utf-8',
      'Content-Length': Buffer.byteLength(xml),
      'Cache-Control': 'public, max-age=300, s-maxage=600, stale-while-revalidate=3600',
      'X-Content-Type-Options': 'nosniff'
    });
    return res.end(method === 'HEAD' ? '' : xml);
  }

  if (urlPath === '/blog/') {
    const qs = query.toString();
    res.writeHead(301, { Location: '/blog' + (qs ? '?' + qs : ''), 'Cache-Control': 'no-store' });
    return res.end();
  }

  if (urlPath === '/blog') {
    try {
      const all = await data.publicPosts(config, false);
      const q = String(query.get('q') || '').trim().slice(0, 120);
      const category = String(query.get('category') || '').trim();
      const tag = String(query.get('tag') || '').trim().toLowerCase();
      let posts = all.slice();
      if (category && B.CATEGORIES.indexOf(category) !== -1) posts = posts.filter((p) => p.category === category);
      if (tag) posts = posts.filter((p) => Array.isArray(p.tags) && p.tags.map((t) => String(t).toLowerCase()).indexOf(tag) !== -1);
      if (q) {
        const needle = q.toLowerCase();
        posts = posts.filter((p) => {
          const hay = [p.title, p.excerpt, p.focus_keyword, p.category, (p.tags || []).join(' '), B.stripHtml(p.content_html)].join(' ').toLowerCase();
          return hay.indexOf(needle) !== -1;
        });
      }
      const pages = Math.max(1, Math.ceil(posts.length / PAGE_SIZE));
      const page = Math.max(1, Math.min(pages, parseInt(query.get('page'), 10) || 1));
      const slice = posts.slice((page - 1) * PAGE_SIZE, page * PAGE_SIZE);
      const html = views.renderListing(config, {
        posts: slice, page, pages, q, category: category && B.CATEGORIES.indexOf(category) !== -1 ? category : '', tag
      });
      return sendHtml(req, res, 200, html);
    } catch (err) {
      if (err instanceof HttpError && err.code === 'blog_table_missing') {
        return sendHtml(req, res, 503, views.renderSetup(config), { 'Cache-Control': 'no-store' });
      }
      console.error('blog listing:', err);
      return sendHtml(req, res, 500, views.renderError(config, 500), { 'Cache-Control': 'no-store' });
    }
  }

  if (urlPath.indexOf('/blog/') === 0) {
    const slug = decodeURIComponent(urlPath.slice(6)).replace(/\/+$/, '');
    if (!/^[a-z0-9-]{1,90}$/.test(slug)) {
      return sendHtml(req, res, 404, views.renderNotFound(config), { 'Cache-Control': 'no-store' });
    }
    try {
      const post = await data.publicPostBySlug(config, slug);
      if (!post) return sendHtml(req, res, 404, views.renderNotFound(config), { 'Cache-Control': 'no-store' });
      const all = await data.publicPosts(config, false);
      const scored = all.filter((p) => String(p.id) !== String(post.id)).map((p) => {
        let score = 0;
        if (p.category === post.category) score += 3;
        const tags = Array.isArray(p.tags) ? p.tags.map((t) => String(t).toLowerCase()) : [];
        (post.tags || []).forEach((t) => { if (tags.indexOf(String(t).toLowerCase()) !== -1) score += 2; });
        if (p.focus_keyword && p.focus_keyword === post.focus_keyword) score -= 1;
        return { p, score };
      }).sort((a, b) => b.score - a.score).slice(0, 3).map((x) => x.p);
      return sendHtml(req, res, 200, views.renderPost(config, post, scored));
    } catch (err) {
      if (err instanceof HttpError && err.code === 'blog_table_missing') {
        return sendHtml(req, res, 503, views.renderSetup(config), { 'Cache-Control': 'no-store' });
      }
      console.error('blog post:', err);
      return sendHtml(req, res, 500, views.renderError(config, 500), { 'Cache-Control': 'no-store' });
    }
  }

  return false;
}

async function route(req, res, urlPath, query, config) {
  if (urlPath === '/api/blog/ai/status') {
    try {
      const user = await data.verifyAdmin(config, req);
      return json(res, 200, Object.assign({ ok: true, admin: user.email }, ai.status(config)));
    } catch (err) {
      return fail(res, err);
    }
  }

  if (urlPath.startsWith('/api/blog/admin/') || urlPath === '/api/blog/ai') {
    try {
      return await handleAdmin(req, res, urlPath, query, config);
    } catch (err) {
      return fail(res, err);
    }
  }

  if (req.method !== 'GET' && req.method !== 'HEAD') {
    if (urlPath === '/blog' || urlPath.startsWith('/blog/') || urlPath === '/blog-sitemap.xml') {
      return json(res, 405, { error: 'method_not_allowed', message: 'Use GET.' });
    }
    return false;
  }

  return handlePublic(req, res, urlPath, query, config);
}

module.exports = {
  route,
  canonical,
  PAGE_SIZE
};
