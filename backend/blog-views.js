'use strict';

const B = require('../vivek-portfolio/vivek-portfolio/blog-common.js');

const esc = B.escapeHtml;
const FONT_URL = 'https://fonts.googleapis.com/css2?family=Poppins:wght@400;500;600;700;800&display=swap';
const DEFAULT_OG = '/images/vivek-pawar-digital-marketer-kaithal.jpg';
const PLACEHOLDER = 'data:image/svg+xml,' + encodeURIComponent(
  '<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="630" viewBox="0 0 1200 630">' +
  '<defs><linearGradient id="g" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#10286B"/><stop offset="1" stop-color="#2F5BD0"/></linearGradient></defs>' +
  '<rect width="1200" height="630" fill="url(#g)"/><circle cx="1040" cy="120" r="180" fill="#FFFFFF" opacity="0.08"/>' +
  '<circle cx="180" cy="560" r="220" fill="#FFFFFF" opacity="0.06"/>' +
  '<text x="80" y="320" font-family="Poppins,Arial,sans-serif" font-size="64" font-weight="700" fill="#FFFFFF">Vivek Pawar</text>' +
  '<text x="82" y="390" font-family="Poppins,Arial,sans-serif" font-size="30" fill="#C9D8FF">Digital Marketer &amp; AI Enthusiast</text></svg>'
);

function base(config) { return String(config.publicSiteUrl || '').replace(/\/+$/, ''); }
function blogHome(config) { return base(config) + '/blog'; }
function postUrl(config, slug) { return B.blogUrl(base(config), slug); }
function absolute(config, url) {
  const s = String(url || '').trim();
  if (!s) return '';
  if (/^https?:\/\//i.test(s)) return s;
  if (s.charAt(0) === '/') return base(config) + s;
  return s;
}
function attr(v) { return esc(v); }
function isoOrEmpty(v) { const d = B.isoDate(v); return d ? d : ''; }
function jsonScript(obj) {
  return '<script type="application/ld+json">' + JSON.stringify(obj).replace(/</g, '\\u003c') + '</script>';
}
function plain(v, max) {
  const s = B.stripHtml(v || '');
  if (!s) return '';
  if (s.length <= (max || 300)) return s;
  return s.slice(0, (max || 300) - 1).replace(/\s+\S*$/, '') + '…';
}

function coverBlock(config, post, className) {
  const src = String(post.cover_image_url || '').trim();
  const alt = String(post.cover_image_alt || post.title || 'Blog cover image').trim();
  if (!src) {
    return '<div class="cover ' + (className || '') + '"><div class="cover-ph" aria-hidden="true"><span>VP</span></div></div>';
  }
  return '<div class="cover ' + (className || '') + '">' +
    '<div class="cover-ph" aria-hidden="true"><span>VP</span></div>' +
    '<img src="' + attr(absolute(config, src)) + '" alt="' + attr(alt) + '" width="1200" height="630" loading="' + (className === 'hero-cover' ? 'eager' : 'lazy') + '" decoding="async" onerror="this.remove()">' +
    '</div>';
}

function pageShell(config, o) {
  const pageTitle = o.title || 'Blog';
  const description = o.description || 'Blog by Vivek Pawar — digital marketing, AI, web development and video editing.';
  const canonical = o.canonical || blogHome(config);
  const ogImage = o.ogImage || base(config) + DEFAULT_OG;
  const robots = o.robots || 'index,follow,max-image-preview:large';
  const lang = o.lang || 'en-IN';
  const json = Array.isArray(o.jsonLd) ? o.jsonLd : (o.jsonLd ? [o.jsonLd] : []);

  return '<!DOCTYPE html>\n' +
'<html lang="' + attr(lang) + '">\n' +
'<head>\n' +
'<meta charset="utf-8">\n' +
'<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover">\n' +
'<title>' + esc(pageTitle) + '</title>\n' +
'<meta name="description" content="' + attr(description) + '">\n' +
'<meta name="robots" content="' + attr(robots) + '">\n' +
'<meta name="author" content="Vivek Pawar">\n' +
'<link rel="canonical" href="' + attr(canonical) + '">\n' +
'<meta property="og:type" content="' + attr(o.ogType || 'website') + '">\n' +
'<meta property="og:site_name" content="Vivek Pawar Blog">\n' +
'<meta property="og:locale" content="' + (lang === 'hi-IN' ? 'hi_IN' : 'en_IN') + '">\n' +
'<meta property="og:title" content="' + attr(o.ogTitle || pageTitle) + '">\n' +
'<meta property="og:description" content="' + attr(description) + '">\n' +
'<meta property="og:url" content="' + attr(canonical) + '">\n' +
'<meta property="og:image" content="' + attr(ogImage) + '">\n' +
'<meta property="og:image:alt" content="' + attr(o.ogImageAlt || 'Vivek Pawar blog') + '">\n' +
'<meta name="twitter:card" content="summary_large_image">\n' +
'<meta name="twitter:title" content="' + attr(o.ogTitle || pageTitle) + '">\n' +
'<meta name="twitter:description" content="' + attr(description) + '">\n' +
'<meta name="twitter:image" content="' + attr(ogImage) + '">\n' +
'<link rel="preconnect" href="https://fonts.googleapis.com">\n' +
'<link rel="preconnect" href="https://fonts.gstatic.com" crossorigin>\n' +
'<link rel="stylesheet" href="' + attr(FONT_URL) + '">\n' +
'<style>' + CSS + '</style>\n' +
json.map(jsonScript).join('\n') + '\n' +
'</head>\n<body>\n' +
'<header class="site"><div class="wrap navbar">' +
'<a class="brand" href="/" aria-label="Vivek Pawar portfolio home"><span class="logo">VP</span><span class="brandtxt"><b>Vivek Pawar</b><small>Digital Marketer &amp; AI Enthusiast</small></span></a>' +
'<nav class="nav" aria-label="Main navigation"><a href="/">Portfolio</a><a href="/blog" class="on" aria-current="page">Blog</a></nav>' +
'</div></header>\n' +
'<main>' + o.body + '</main>\n' +
'<footer class="footer"><div class="wrap foot-inner"><div><b>Vivek Pawar</b><span>Kaithal, Haryana, India</span></div>' +
'<div class="foot-links"><a href="/">Portfolio</a><a href="/blog">Blog</a><a href="https://github.com/vivekpawar002006-svg" target="_blank" rel="noopener noreferrer">GitHub</a></div>' +
'<p class="copyright">© ' + new Date().getFullYear() + ' Vivek Pawar. All rights reserved.</p></div></footer>\n' +
'</body>\n</html>';
}

function csrfSafe(str) { return esc(str); }

function listingUrl(config, opts) {
  const parts = [];
  if (opts.q) parts.push('q=' + encodeURIComponent(opts.q));
  if (opts.category) parts.push('category=' + encodeURIComponent(opts.category));
  if (opts.tag) parts.push('tag=' + encodeURIComponent(opts.tag));
  if (opts.page && Number(opts.page) > 1) parts.push('page=' + Number(opts.page));
  return blogHome(config) + (parts.length ? '?' + parts.join('&') : '');
}

function card(config, post) {
  const url = postUrl(config, post.slug);
  const tags = Array.isArray(post.tags) ? post.tags.filter(Boolean).slice(0, 3) : [];
  const tagsHtml = tags.length ? '<div class="card-tags">' + tags.map((t) =>
    '<a class="tag" href="' + attr(listingUrl(config, { tag: String(t).toLowerCase() })) + '">#' + esc(t) + '</a>').join('') + '</div>' : '';
  return '<article class="card">' +
    '<a class="card-cover" href="' + attr(url) + '" tabindex="-1" aria-hidden="true">' + coverBlock(config, post, 'card-img') + '</a>' +
    '<div class="card-body"><span class="cat">' + esc(post.category || 'Blog') + '</span>' +
    '<h2><a href="' + attr(url) + '">' + esc(post.title) + '</a></h2>' +
    '<p>' + esc(post.excerpt || plain(post.content_html, 150)) + '</p>' + tagsHtml +
    '<div class="card-meta"><span>' + esc(B.formatDate(post.published_at)) + '</span><span>·</span><span>' + (post.reading_time || B.readingTime(post.content_html)) + ' min read</span></div>' +
    '</div></article>';
}

function renderListing(config, o) {
  const posts = Array.isArray(o.posts) ? o.posts : [];
  const filtered = !!o.q || !!o.tag || Number(o.page) > 1;
  const canonical = listingUrl(config, { category: o.category && !o.q && !o.tag ? o.category : '' });
  const desc = 'Read practical blogs by Vivek Pawar on digital marketing, AI, web development and video editing.';
  const title = o.q ? 'Search: ' + o.q + ' | Vivek Pawar Blog' : (o.category ? o.category + ' blogs | Vivek Pawar' : 'Blog | Vivek Pawar');

  let catLinks = '<a class="chip' + (!o.category ? ' active' : '') + '" href="' + attr(listingUrl(config, { q: o.q, tag: o.tag })) + '">All</a>';
  B.CATEGORIES.forEach((c) => {
    catLinks += '<a class="chip' + (o.category === c ? ' active' : '') + '" href="' + attr(listingUrl(config, { q: o.q, tag: o.tag, category: c })) + '">' + esc(c) + '</a>';
  });

  let cards = '';
  if (posts.length) cards = posts.map((p) => card(config, p)).join('');
  else {
    cards = '<div class="empty"><h2>No blogs found</h2><p>' +
      (o.q ? 'Nothing matched “' + esc(o.q) + '”. Try a different search.' : 'No published blogs here yet. New posts will appear soon.') +
      '</p><a class="btn" href="' + attr(blogHome(config)) + '">View all blogs</a></div>';
  }

  let pager = '';
  if (o.pages > 1) {
    const p = Number(o.page) || 1;
    pager += '<nav class="pager" aria-label="Blog pages">';
    if (p > 1) pager += '<a href="' + attr(listingUrl(config, { q: o.q, category: o.category, tag: o.tag, page: p - 1 })) + '">← Previous</a>';
    for (let i = 1; i <= o.pages; i++) {
      if (i === 1 || i === o.pages || Math.abs(i - p) <= 1) {
        pager += '<a class="' + (i === p ? 'on' : '') + '" href="' + attr(listingUrl(config, { q: o.q, category: o.category, tag: o.tag, page: i })) + '">' + i + '</a>';
      } else if (Math.abs(i - p) === 2) {
        pager += '<span>…</span>';
      }
    }
    if (p < o.pages) pager += '<a href="' + attr(listingUrl(config, { q: o.q, category: o.category, tag: o.tag, page: p + 1 })) + '">Next →</a>';
    pager += '</nav>';
  }

  const tagNote = o.tag ? '<div class="tagbar">Tag: <b>#' + esc(o.tag) + '</b> <a href="' + attr(listingUrl(config, { q: o.q, category: o.category })) + '">Clear</a></div>' : '';

  const body = '<section class="page-hero"><div class="wrap">' +
    '<span class="eyebrow">Vivek Pawar · Blog</span>' +
    '<h1>' + (o.q ? 'Search results' : (o.category ? esc(o.category) + ' blogs' : 'Notes, lessons and practical guides')) + '</h1>' +
    '<p class="lede">' + (o.q ? 'Results for “' + esc(o.q) + '”.' : 'Digital marketing, AI, websites and video — written from real, hands-on work.') + '</p>' +
    '<form class="search" method="get" action="/blog" role="search">' +
    '<label class="sr" for="q">Search blogs</label>' +
    '<input id="q" name="q" type="search" value="' + attr(o.q || '') + '" placeholder="Search blogs…" autocomplete="off">' +
    '<button type="submit" class="btn">Search</button>' +
    '</form></div></section>' +
    '<section class="wrap listing"><div class="filters">' + catLinks + '</div>' + tagNote +
    '<div class="card-grid">' + cards + '</div>' + pager +
    '<div class="listing-foot"><p>New here? Start with the <a href="/">portfolio</a> to see the work behind these notes.</p></div>' +
    '</section>';

  return pageShell(config, {
    title: title,
    description: desc,
    canonical: canonical,
    ogTitle: title,
    body: body,
    robots: o.noindex || filtered ? 'noindex,follow' : 'index,follow,max-image-preview:large',
    jsonLd: {
      '@context': 'https://schema.org',
      '@type': 'Blog',
      name: 'Vivek Pawar Blog',
      url: blogHome(config),
      description: desc,
      author: { '@type': 'Person', name: B.AUTHOR.name, url: base(config) + '/' },
      inLanguage: 'en-IN'
    }
  });
}

function renderPost(config, post, related) {
  const url = postUrl(config, post.slug);
  const title = post.meta_title || (post.title + ' | Vivek Pawar');
  const description = post.meta_description || post.excerpt || plain(post.content_html, 155);
  const cover = absolute(config, post.cover_image_url) || (base(config) + DEFAULT_OG);
  const alt = post.cover_image_alt || post.title;
  const html = B.sanitizeHtml(post.content_html || '');
  const faqs = Array.isArray(post.faqs) ? post.faqs.filter((f) => f && f.question && f.answer) : [];
  const links = Array.isArray(post.internal_links) ? post.internal_links : [];
  const published = isoOrEmpty(post.published_at);
  const modified = isoOrEmpty(post.updated_at);
  const lang = post.language === 'Hindi' ? 'hi-IN' : 'en-IN';
  const reading = post.reading_time || B.readingTime(html);

  const faqHtml = faqs.length ? '<section class="faq" aria-labelledby="faq-title"><h2 id="faq-title">Frequently asked questions</h2>' +
    faqs.map((f) => '<details><summary>' + esc(f.question) + '</summary><p>' + esc(f.answer) + '</p></details>').join('') + '</section>' : '';

  const internalHtml = links.length ? '<section class="readnext" aria-labelledby="readnext-title"><h2 id="readnext-title">Related reading</h2><ul>' +
    links.map((l) => {
      const lurl = l.url || (l.slug ? postUrl(config, l.slug) : '');
      if (!lurl) return '';
      return '<li><a href="' + attr(absolute(config, lurl)) + '">' + esc(l.title || l.slug) + '</a></li>';
    }).join('') + '</ul></section>' : '';

  const relatedHtml = Array.isArray(related) && related.length ? '<section class="related" aria-labelledby="related-title"><div class="wrap"><h2 id="related-title">More from the blog</h2><div class="card-grid three">' +
    related.map((p) => card(config, p)).join('') + '</div></div></section>' : '';

  const authorHtml = '<section class="author" aria-label="About the author"><img src="' + attr(base(config) + B.AUTHOR.image) + '" alt="Vivek Pawar, author" width="96" height="96" loading="lazy">' +
    '<div><h2>About the author</h2><p><b>' + esc(B.AUTHOR.name) + '</b> — ' + esc(B.AUTHOR.bio) + '</p>' +
    '<p class="author-links"><a href="/">Portfolio</a><a href="/blog">More blogs</a></p></div></section>';

  const body = '<div class="wrap article-wrap">' +
    '<nav class="crumbs" aria-label="Breadcrumb"><a href="/">Home</a><span>/</span><a href="/blog">Blog</a><span>/</span><span aria-current="page">' + esc(post.category || 'Post') + '</span></nav>' +
    '<article class="article">' +
    '<header class="article-head"><span class="cat">' + esc(post.category || 'Blog') + '</span>' +
    '<h1>' + esc(post.title) + '</h1>' +
    (post.excerpt ? '<p class="dek">' + esc(post.excerpt) + '</p>' : '') +
    '<div class="byline"><span class="avatar">VP</span><span><b>' + esc(post.author_name || B.AUTHOR.name) + '</b><small>Published ' + esc(B.formatDate(published)) + ' · ' + reading + ' min read' + (modified && modified.slice(0, 10) !== published.slice(0, 10) ? ' · Updated ' + esc(B.formatDate(modified)) : '') + '</small></span></div>' +
    '</header>' +
    '<figure class="hero-figure">' + coverBlock(config, post, 'hero-cover') + (post.cover_image_alt ? '<figcaption>' + esc(post.cover_image_alt) + '</figcaption>' : '') + '</figure>' +
    '<div class="prose">' + html + '</div>' +
    internalHtml + faqHtml + authorHtml +
    '</article></div>' +
    relatedHtml;

  const articleLd = {
    '@context': 'https://schema.org',
    '@type': 'BlogPosting',
    headline: post.title,
    description: description,
    image: [cover],
    datePublished: published || undefined,
    dateModified: modified || published || undefined,
    author: {
      '@type': 'Person',
      name: post.author_name || B.AUTHOR.name,
      url: base(config) + '/',
      image: base(config) + B.AUTHOR.image
    },
    publisher: { '@type': 'Person', name: B.AUTHOR.name, url: base(config) + '/' },
    mainEntityOfPage: { '@type': 'WebPage', '@id': url },
    articleSection: post.category || undefined,
    keywords: Array.isArray(post.tags) ? post.tags.join(', ') : undefined,
    inLanguage: lang,
    wordCount: B.wordCount(html),
    timeRequired: 'PT' + reading + 'M',
    isAccessibleForFree: true
  };

  const ld = [articleLd, {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      { '@type': 'ListItem', position: 1, name: 'Home', item: base(config) + '/' },
      { '@type': 'ListItem', position: 2, name: 'Blog', item: blogHome(config) },
      { '@type': 'ListItem', position: 3, name: post.title, item: url }
    ]
  }];

  if (faqs.length) {
    ld.push({
      '@context': 'https://schema.org',
      '@type': 'FAQPage',
      mainEntity: faqs.map((f) => ({
        '@type': 'Question',
        name: f.question,
        acceptedAnswer: { '@type': 'Answer', text: f.answer }
      }))
    });
  }

  return pageShell(config, {
    title: title,
    description: description,
    canonical: url,
    ogType: 'article',
    ogTitle: post.meta_title || post.title,
    ogImage: cover,
    ogImageAlt: alt,
    robots: post.noindex ? 'noindex,follow' : 'index,follow,max-image-preview:large',
    lang: lang,
    body: body,
    jsonLd: ld
  });
}

function renderNotFound(config) {
  const body = '<section class="wrap notfound"><span class="eyebrow">404</span><h1>Blog not found</h1>' +
    '<p>This post may have been removed, or the link is wrong.</p><a class="btn" href="/blog">Back to all blogs</a></section>';
  return pageShell(config, {
    title: 'Blog not found | Vivek Pawar',
    description: 'The blog post you are looking for is not available.',
    canonical: blogHome(config),
    robots: 'noindex,follow',
    body: body
  });
}

function renderSetup(config) {
  const body = '<section class="wrap notfound"><span class="eyebrow">Blog</span><h1>Blog is being set up</h1>' +
    '<p>The blog database is not ready yet. Please check back soon.</p><a class="btn" href="/">Go to portfolio</a></section>';
  return pageShell(config, {
    title: 'Blog | Vivek Pawar',
    description: 'Vivek Pawar blog.',
    canonical: blogHome(config),
    robots: 'noindex,follow',
    body: body
  });
}

function renderError(config, status) {
  const body = '<section class="wrap notfound"><span class="eyebrow">' + (status || 500) + '</span><h1>Something went wrong</h1>' +
    '<p>The blog could not load right now. Please try again in a moment.</p><a class="btn" href="/blog">Try again</a></section>';
  return pageShell(config, {
    title: 'Blog error | Vivek Pawar',
    description: 'Blog error.',
    canonical: blogHome(config),
    robots: 'noindex,nofollow',
    body: body
  });
}

function sitemap(config, posts) {
  const urls = [{ loc: blogHome(config), lastmod: new Date().toISOString() }];
  (posts || []).forEach((p) => {
    if (p.noindex) return;
    urls.push({ loc: postUrl(config, p.slug), lastmod: B.isoDate(p.updated_at || p.published_at) || new Date().toISOString() });
  });
  return '<?xml version="1.0" encoding="UTF-8"?>\n' +
    '<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n' +
    urls.map((u) => '  <url><loc>' + esc(u.loc) + '</loc><lastmod>' + esc(u.lastmod) + '</lastmod></url>').join('\n') +
    '\n</urlset>\n';
}

const CSS = `
*{box-sizing:border-box}
html{scroll-behavior:smooth}
body{margin:0;background:#F1F5FF;color:#10286B;font-family:'Poppins',system-ui,-apple-system,Segoe UI,sans-serif;font-size:16px;line-height:1.65;-webkit-font-smoothing:antialiased}
a{color:#2F5BD0;text-decoration:none}
a:hover{text-decoration:underline}
img{max-width:100%}
.wrap{width:100%;max-width:1120px;margin:0 auto;padding:0 22px}
.sr{position:absolute;width:1px;height:1px;overflow:hidden;clip:rect(0 0 0 0);white-space:nowrap}
.site{background:rgba(255,255,255,.9);backdrop-filter:blur(14px);border-bottom:1px solid #E3EAFC;position:sticky;top:0;z-index:20}
.navbar{display:flex;align-items:center;justify-content:space-between;gap:18px;min-height:76px}
.brand{display:flex;align-items:center;gap:12px;color:#10286B}
.brand:hover{text-decoration:none}
.logo{width:44px;height:44px;border-radius:14px;background:linear-gradient(135deg,#2F5BD0,#7FA2FF);color:#fff;display:grid;place-items:center;font-weight:800;font-size:15px;letter-spacing:.5px;box-shadow:0 8px 20px rgba(47,91,208,.28)}
.brandtxt{display:flex;flex-direction:column;line-height:1.2}
.brandtxt b{font-size:16px;font-weight:700}
.brandtxt small{font-size:11.5px;color:#5A6B99;font-weight:500}
.nav{display:flex;gap:6px;align-items:center}
.nav a{padding:9px 15px;border-radius:12px;color:#10286B;font-size:14.5px;font-weight:600}
.nav a:hover{background:#EDF2FF;text-decoration:none}
.nav a.on{background:#2F5BD0;color:#fff}
.page-hero{padding:58px 0 26px}
.eyebrow{display:inline-block;font-size:12px;font-weight:700;letter-spacing:1.5px;text-transform:uppercase;color:#2F5BD0;background:#E7EEFF;padding:6px 12px;border-radius:30px;margin-bottom:16px}
.page-hero h1{font-size:clamp(30px,5vw,48px);line-height:1.14;letter-spacing:-1px;margin:0 0 12px;max-width:820px}
.lede{color:#5A6B99;font-size:17px;max-width:680px;margin:0 0 24px}
.search{display:flex;gap:10px;max-width:560px}
.search input{flex:1;border:1px solid #D7E2FB;background:#fff;border-radius:14px;padding:13px 16px;font:inherit;color:#10286B;outline:none;box-shadow:0 6px 18px rgba(16,40,107,.05)}
.search input:focus{border-color:#2F5BD0;box-shadow:0 0 0 4px rgba(47,91,208,.12)}
.btn{display:inline-flex;align-items:center;justify-content:center;gap:8px;background:#2F5BD0;color:#fff;border:0;border-radius:14px;padding:12px 20px;font:inherit;font-weight:600;cursor:pointer;box-shadow:0 10px 24px rgba(47,91,208,.22)}
.btn:hover{background:#2449AD;text-decoration:none}
.listing{padding-bottom:70px}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin:6px 0 22px}
.chip{display:inline-block;background:#fff;border:1px solid #DDE7FC;color:#33508F;border-radius:30px;padding:8px 15px;font-size:13.5px;font-weight:600}
.chip:hover{border-color:#2F5BD0;color:#2F5BD0;text-decoration:none}
.chip.active{background:#10286B;border-color:#10286B;color:#fff}
.tagbar{background:#fff;border:1px solid #E3EAFC;border-radius:14px;padding:11px 15px;margin-bottom:20px;font-size:14px;color:#5A6B99}
.tagbar b{color:#10286B}
.tagbar a{margin-left:10px}
.card-grid{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:22px}
.card-grid.three{grid-template-columns:repeat(3,minmax(0,1fr))}
.card{background:#fff;border:1px solid #E3EAFC;border-radius:22px;overflow:hidden;box-shadow:0 12px 30px rgba(16,40,107,.07);display:flex;flex-direction:column;transition:transform .18s ease,box-shadow .18s ease}
.card:hover{transform:translateY(-4px);box-shadow:0 20px 40px rgba(16,40,107,.13)}
.card-cover{display:block}
.cover{position:relative;width:100%;aspect-ratio:1200/630;background:linear-gradient(135deg,#10286B,#2F5BD0);overflow:hidden}
.cover-ph{position:absolute;inset:0;display:grid;place-items:center;background:linear-gradient(135deg,#10286B,#2F5BD0)}
.cover-ph span{font-size:34px;font-weight:800;color:rgba(255,255,255,.28);letter-spacing:3px}
.cover img{position:relative;z-index:1;width:100%;height:100%;object-fit:cover;display:block}
.card-body{padding:20px 20px 22px;display:flex;flex-direction:column;flex:1}
.cat{display:inline-block;align-self:flex-start;background:#E7EEFF;color:#2F5BD0;border-radius:30px;padding:5px 12px;font-size:11.5px;font-weight:700;letter-spacing:.7px;text-transform:uppercase;margin-bottom:12px}
.card h2{font-size:19px;line-height:1.35;margin:0 0 9px;letter-spacing:-.2px}
.card h2 a{color:#10286B}
.card h2 a:hover{color:#2F5BD0;text-decoration:none}
.card p{color:#5A6B99;font-size:14px;margin:0 0 16px;flex:1}
.card-tags{display:flex;flex-wrap:wrap;gap:6px;margin:0 0 14px}
.tag{display:inline-block;background:#F1F5FF;border:1px solid #E3EAFC;color:#4A5C88;border-radius:30px;padding:4px 10px;font-size:11.5px;font-weight:600}
.tag:hover{border-color:#2F5BD0;color:#2F5BD0;text-decoration:none}
.card-meta{display:flex;gap:7px;align-items:center;font-size:12.5px;color:#7B89AD;font-weight:500}
.empty{grid-column:1/-1;background:#fff;border:1px dashed #C9D8FB;border-radius:22px;padding:48px 24px;text-align:center}
.empty h2{margin:0 0 8px;font-size:24px}
.empty p{color:#5A6B99;margin:0 0 20px}
.pager{display:flex;gap:7px;justify-content:center;align-items:center;margin:36px 0 8px;flex-wrap:wrap}
.pager a,.pager span{min-width:40px;text-align:center;padding:9px 12px;border-radius:11px;background:#fff;border:1px solid #E3EAFC;color:#33508F;font-weight:600;font-size:14px}
.pager a:hover{border-color:#2F5BD0;text-decoration:none}
.pager a.on{background:#2F5BD0;border-color:#2F5BD0;color:#fff}
.listing-foot{text-align:center;color:#5A6B99;font-size:14px;margin-top:34px}
.article-wrap{padding:34px 22px 10px}
.crumbs{display:flex;gap:8px;flex-wrap:wrap;font-size:12.5px;color:#7B89AD;margin-bottom:24px}
.crumbs a{color:#5A6B99}
.article{max-width:790px;margin:0 auto;background:#fff;border:1px solid #E3EAFC;border-radius:26px;padding:38px 40px 34px;box-shadow:0 16px 44px rgba(16,40,107,.08)}
.article-head h1{font-size:clamp(28px,4.4vw,44px);line-height:1.16;letter-spacing:-1px;margin:0 0 14px}
.dek{color:#5A6B99;font-size:17.5px;margin:0 0 20px}
.byline{display:flex;align-items:center;gap:12px;padding:14px 0 22px;border-bottom:1px solid #EDF1FC;margin-bottom:26px}
.avatar{width:44px;height:44px;border-radius:50%;background:#10286B;color:#fff;display:grid;place-items:center;font-weight:700;font-size:14px;flex:none}
.byline b{display:block;font-size:14px}
.byline small{display:block;color:#7B89AD;font-size:12.5px}
.hero-figure{margin:0 0 28px}
.hero-figure .cover{border-radius:18px}
.hero-figure figcaption{font-size:12px;color:#7B89AD;margin-top:8px;text-align:center}
.prose{font-size:17px;color:#26365F}
.prose h2{font-size:26px;line-height:1.3;letter-spacing:-.4px;margin:34px 0 12px;color:#10286B}
.prose h3{font-size:20px;margin:26px 0 9px;color:#10286B}
.prose p{margin:0 0 16px}
.prose ul,.prose ol{margin:0 0 18px;padding-left:24px}
.prose li{margin-bottom:8px}
.prose blockquote{margin:22px 0;padding:14px 20px;border-left:4px solid #2F5BD0;background:#F5F8FF;border-radius:0 12px 12px 0;color:#33508F}
.prose a{font-weight:600}
.prose img{border-radius:14px;margin:10px 0 6px}
.prose figcaption{font-size:12.5px;color:#7B89AD;text-align:center}
.prose code{background:#EEF3FF;border-radius:6px;padding:1px 6px;font-size:.9em}
.prose pre{background:#0E1F52;color:#D9E4FF;padding:16px;border-radius:12px;overflow:auto}
.readnext,.faq{margin-top:34px;padding-top:26px;border-top:1px solid #EDF1FC}
.readnext h2,.faq h2{font-size:22px;margin:0 0 14px}
.readnext ul{margin:0;padding-left:20px}
.readnext li{margin-bottom:8px}
.faq details{background:#F7F9FF;border:1px solid #E3EAFC;border-radius:14px;padding:0 16px;margin-bottom:10px}
.faq summary{cursor:pointer;font-weight:600;padding:14px 0;color:#10286B}
.faq details p{margin:0 0 14px;color:#4A5C88;font-size:15px}
.author{display:flex;gap:18px;align-items:flex-start;margin-top:36px;background:#F7F9FF;border:1px solid #E3EAFC;border-radius:18px;padding:20px}
.author img{width:72px;height:72px;border-radius:50%;object-fit:cover;border:3px solid #fff;box-shadow:0 6px 18px rgba(16,40,107,.15);flex:none}
.author h2{font-size:17px;margin:0 0 6px}
.author p{margin:0 0 8px;font-size:14px;color:#4A5C88}
.author-links{display:flex;gap:16px;font-size:13.5px}
.related{padding:52px 0 64px;margin-top:44px;background:#EAF0FF;border-top:1px solid #DCE6FB}
.related h2{font-size:26px;margin:0 0 22px;letter-spacing:-.4px}
.footer{background:#0E1F52;color:#D9E4FF;padding:34px 0 26px;margin-top:0}
.foot-inner{display:grid;grid-template-columns:1fr auto;gap:12px 24px;align-items:center}
.footer b{display:block;font-size:16px}
.footer span{font-size:13px;color:#9FB4E8}
.foot-links{display:flex;gap:18px;font-size:13.5px}
.footer a{color:#D9E4FF}
.footer a:hover{color:#fff}
.copyright{grid-column:1/-1;margin:6px 0 0;font-size:12px;color:#8EA5DD;border-top:1px solid rgba(255,255,255,.1);padding-top:14px}
.notfound{padding:90px 22px;text-align:center;max-width:640px}
.notfound h1{font-size:clamp(30px,5vw,44px);margin:0 0 12px}
.notfound p{color:#5A6B99;margin:0 0 24px}
@media(max-width:900px){.card-grid,.card-grid.three{grid-template-columns:1fr 1fr}.article{padding:28px 24px}}
@media(max-width:640px){
  .navbar{min-height:68px}.brandtxt small{display:none}.nav a{padding:8px 11px;font-size:13.5px}
  .page-hero{padding:38px 0 20px}.search{flex-direction:column}
  .card-grid,.card-grid.three{grid-template-columns:1fr}.article-wrap{padding:22px 14px 0}
  .article{padding:24px 18px;border-radius:20px}.prose{font-size:16px}.prose h2{font-size:23px}
  .author{flex-direction:column}.foot-inner{grid-template-columns:1fr}
}
`;

module.exports = {
  renderListing,
  renderPost,
  renderNotFound,
  renderSetup,
  renderError,
  sitemap,
  postUrl,
  blogHome,
  listingUrl,
  absolute,
  DEFAULT_OG
};
