/* ============================================================================
   BLOG COMMON — shared by the public site, the admin panel and the Render API
   ----------------------------------------------------------------------------
   Is file mein blog ke limits, slug/HTML helpers, fact extraction, SEO score
   aur validation hain. Browser mein window.VPBlog banta hai; Node mein
   require('blog-common.js') se wahi functions milte hain.
   ========================================================================== */
(function (root, factory) {
  var api = factory();
  if (typeof module === 'object' && module.exports) module.exports = api;
  if (root) root.VPBlog = api;
})(typeof window !== 'undefined' ? window : null, function () {
  'use strict';

  var AMP = String.fromCharCode(38);
  var QUOT = String.fromCharCode(34);
  var APOS = String.fromCharCode(39);
  var LT = String.fromCharCode(60);
  var GT = String.fromCharCode(62);

  var LIMITS = {
    keywordWords: [2, 5],
    experienceNotes: [3, 5],
    title: [40, 65],
    slugWords: [3, 6],
    metaTitle: 60,
    metaDescription: [140, 160],
    excerpt: 200,
    tags: [3, 6],
    altWords: [5, 15],
    words: [800, 1500],
    h2: [5, 8],
    faqs: [3, 5],
    internalLinks: [2, 3]
  };

  var CATEGORIES = ['Web Development', 'AI', 'Video Editing', 'Digital Marketing'];
  var LANGUAGES = ['English', 'Hindi', 'Hinglish'];
  var STATUSES = ['Draft', 'Scheduled', 'Published'];

  var AUTHOR = {
    name: 'Vivek Pawar',
    role: 'Digital Marketer & AI Enthusiast',
    location: 'Kaithal, Haryana, India',
    bio: 'Vivek Pawar is a B.A. first-year student and a Digital Marketing with AI learner at Zedking Institute, Kaithal. He builds websites and games, and creates videos and reels.',
    image: '/images/vivek-pawar-digital-marketer-kaithal.jpg',
    url: 'https://vivek-portfolio-umber.vercel.app/'
  };

  function str(v) { return v == null ? '' : String(v); }

  function escapeHtml(v) {
    return str(v).split(AMP).join(AMP + 'amp;')
      .split(LT).join(AMP + 'lt;')
      .split(GT).join(AMP + 'gt;')
      .split(QUOT).join(AMP + 'quot;')
      .split(APOS).join(AMP + '#39;');
  }

  function validTags(tags) {
    return Array.isArray(tags) && tags.every(function (tag) {
      var value = str(tag).trim();
      var words = countWords(value);
      return value === value.toLowerCase() && words >= 1 && words <= 3 && !/^#/.test(value);
    });
  }

  function validFaqs(faqs) {
    return Array.isArray(faqs) && faqs.length >= LIMITS.faqs[0] && faqs.length <= LIMITS.faqs[1] &&
      faqs.every(function (faq) {
        var words = countWords(faq && faq.answer);
        return faq && str(faq.question).trim() && words >= 10 && words <= 100;
      });
  }

  function decodeEntities(v) {
    var s = str(v);
    s = s.split(AMP + 'amp;').join(AMP);
    s = s.split(AMP + 'quot;').join(QUOT);
    s = s.split(AMP + '#39;').join(APOS);
    s = s.split(AMP + '#x27;').join(APOS);
    s = s.split(AMP + 'apos;').join(APOS);
    s = s.split(AMP + 'lt;').join(LT);
    s = s.split(AMP + 'gt;').join(GT);
    s = s.split(AMP + '#160;').join(' ');
    s = s.split(AMP + 'nbsp;').join(' ');
    return s;
  }

  function stripHtml(html) {
    var s = str(html);
    s = s.replace(/<!--[\s\S]*?-->/g, ' ');
    s = s.replace(/<(script|style|iframe|noscript|svg|math|template)\b[\s\S]*?<\/\1\s*>/gi, ' ');
    s = s.replace(/<br\s*\/?>/gi, ' ');
    s = s.replace(/<\/(p|div|li|h[1-6]|blockquote|figure|figcaption|tr|td|th|section|article)>/gi, ' ');
    s = s.replace(/<[^>]*>/g, ' ');
    s = decodeEntities(s);
    s = s.replace(/[\u200B-\u200D\uFEFF]/g, '');
    return s.replace(/\s+/g, ' ').trim();
  }

  function wordCount(html) {
    var t = stripHtml(html);
    if (!t) return 0;
    return t.split(/\s+/).filter(function (w) { return /[\w\u0900-\u097F]/.test(w); }).length;
  }

  function readingTime(html) {
    return Math.max(1, Math.ceil(wordCount(html) / 200));
  }

  function slugify(v) {
    var s = str(v).normalize ? str(v).normalize('NFKD').replace(/[\u0300-\u036f]/g, '') : str(v);
    return s.toLowerCase()
      .replace(/[^a-z0-9]+/g, '-')
      .replace(/^-+|-+$/g, '')
      .replace(/-{2,}/g, '-')
      .slice(0, 90)
      .replace(/-+$/g, '');
  }

  function slugWords(slug) {
    return str(slug).split('-').filter(Boolean);
  }

  var STOP = { a: 1, an: 1, the: 1, of: 1, to: 1, in: 1, on: 1, for: 1, and: 1, or: 1, with: 1, is: 1, are: 1, my: 1, your: 1, how: 1 };

  function significantWords(v) {
    return str(v).toLowerCase().split(/[^a-z0-9\u0900-\u097F]+/).filter(function (w) {
      return w && !STOP[w] && (w.length > 2 || /[\u0900-\u097F]/.test(w));
    });
  }

  function keywordIn(haystack, keyword) {
    var h = str(haystack).toLowerCase().replace(/\s+/g, ' ');
    var k = str(keyword).toLowerCase().replace(/\s+/g, ' ').trim();
    return !!k && h.indexOf(k) !== -1;
  }

  function keywordCount(haystack, keyword) {
    var h = str(haystack).toLowerCase().replace(/\s+/g, ' ');
    var k = str(keyword).toLowerCase().replace(/\s+/g, ' ').trim();
    if (!k) return 0;
    var count = 0;
    var at = 0;
    while ((at = h.indexOf(k, at)) !== -1) {
      count++;
      at += k.length;
    }
    return count;
  }

  function keywordNearStart(haystack, keyword) {
    var needle = str(keyword).toLowerCase().replace(/\s+/g, ' ').trim();
    var h = str(haystack).toLowerCase().replace(/\s+/g, ' ').trim();
    var at = needle ? h.indexOf(needle) : -1;
    return at >= 0 && at <= 20;
  }

  function metaTitleHasAuthor(value) {
    return str(value).trim().endsWith(' | ' + AUTHOR.name);
  }

  function keywordInSlug(slug, keyword) {
    var have = slugWords(slug);
    var want = significantWords(keyword).filter(function (word) { return /^[a-z0-9]+$/.test(word); });
    if (!str(keyword).trim()) return false;
    if (!want.length) return isValidSlug(slug) && have.length >= LIMITS.slugWords[0] && have.length <= LIMITS.slugWords[1];
    for (var i = 0; i < want.length; i++) if (have.indexOf(want[i]) === -1) return false;
    return true;
  }

  function countWords(v) {
    var t = str(v).trim();
    return t ? t.split(/\s+/).length : 0;
  }

  /* --------------------------- HTML sanitizer ----------------------------- */
  var ALLOWED = { h2: 1, h3: 1, p: 1, ul: 1, ol: 1, li: 1, strong: 1, em: 1, b: 1, i: 1, a: 1, blockquote: 1, figure: 1, figcaption: 1, img: 1, br: 1, code: 1, pre: 1, hr: 1 };
  var VOID = { img: 1, br: 1, hr: 1 };

  function attrEscape(v) {
    return str(v).split(AMP).join(AMP + 'amp;').split(QUOT).join(AMP + 'quot;').split(LT).join(AMP + 'lt;').split(GT).join(AMP + 'gt;');
  }

  function safeUrl(v, isSrc) {
    var u = decodeEntities(v).trim();
    if (!u) return false;
    if (/^(javascript|vbscript|file|data|blob):/i.test(u)) return false;
    if (isSrc) return /^https?:\/\//i.test(u) || /^\/(?!\/)/.test(u);
    if (/^https?:\/\//i.test(u) || /^mailto:[^\s]+$/i.test(u) || /^tel:[^\s]+$/i.test(u)) return true;
    return /^(\/(?!\/)|#|\.{1,2}\/)/.test(u);
  }

  function allowedAttr(tag, name) {
    if (tag === 'a') return name === 'href' || name === 'title' || name === 'target';
    if (tag === 'img') return name === 'src' || name === 'alt' || name === 'width' || name === 'height';
    return false;
  }

  function sanitizeHtml(html) {
    var src = str(html);
    src = src.replace(/<!--[\s\S]*?-->/g, '');
    src = src.replace(/<(script|style|iframe|object|embed|svg|math|template|noscript|form|input|button|select|textarea)\b[\s\S]*?<\/\1\s*>/gi, '');
    src = src.replace(/<(script|style|iframe|object|embed|svg|math|template|noscript|form|input|button|select|textarea)\b[^>]*\/?>/gi, '');
    src = src.replace(/\son[a-z]+\s*=\s*(?:"[^"]*"|'[^']*'|[^\s>]+)/gi, '');

    return src.replace(/<\s*\/?\s*([a-zA-Z0-9]+)((?:\s+[^<>]*?)?)\s*\/?>/g, function (m, rawTag, attrs) {
      var tag = rawTag.toLowerCase();
      if (tag === 'h1') tag = 'h2';
      else if (tag === 'h4' || tag === 'h5' || tag === 'h6') tag = 'h3';
      if (!ALLOWED[tag]) return '';
      var closing = /^<\s*\//.test(m);
      if (closing) return VOID[tag] ? '' : '</' + tag + '>';
      var out = '<' + tag;
      var hasSrc = false;
      var hasAlt = false;
      var targetBlank = false;
      if (attrs) {
        var re = /([a-zA-Z_:][-a-zA-Z0-9_:.]*)\s*=\s*("([^"]*)"|'([^']*)'|([^\s"'>]+))/g;
        var am;
        while ((am = re.exec(attrs))) {
          var name = am[1].toLowerCase();
          var val = am[3] !== undefined ? am[3] : (am[4] !== undefined ? am[4] : am[5]);
          if (!allowedAttr(tag, name)) continue;
          if (name === 'href' || name === 'src') {
            if (!safeUrl(val, name === 'src')) continue;
          }
          if (name === 'target' && str(val) !== '_blank') continue;
          if (name === 'width' || name === 'height') {
            if (!/^\d{1,4}$/.test(str(val))) continue;
          }
          val = decodeEntities(val);
          if (name === 'href') val = val.trim();
          if (name === 'src') { val = val.trim(); hasSrc = true; }
          if (name === 'alt') hasAlt = true;
          if (name === 'target') targetBlank = true;
          out += ' ' + name + '=' + QUOT + attrEscape(val) + QUOT;
        }
      }
      if (tag === 'img') {
        if (!hasSrc) return '';
        if (!hasAlt) out += ' alt=""';
        out += ' loading="lazy" decoding="async"';
        return out + ' />';
      }
      if (tag === 'a') {
        if (targetBlank) out += ' rel="noopener noreferrer"';
      }
      return out + '>';
    }).replace(/(<p>\s*<\/p>|<li>\s*<\/li>)/gi, '');
  }

  function imagesMissingAlt(html) {
    var imgs = str(html).match(/<img\b[^>]*>/gi) || [];
    var missing = [];
    imgs.forEach(function (tag) {
      var m = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      var alt = m ? (m[1] !== undefined ? m[1] : m[2]) : '';
      if (!alt.trim()) missing.push(tag);
    });
    return missing;
  }

  function imagesAltIssues(html) {
    var imgs = str(html).match(/<img\b[^>]*>/gi) || [];
    return imgs.filter(function (tag) {
      var m = tag.match(/\balt\s*=\s*(?:"([^"]*)"|'([^']*)')/i);
      var alt = m ? (m[1] !== undefined ? m[1] : m[2]) : '';
      var words = countWords(alt);
      return words < LIMITS.altWords[0] || words > LIMITS.altWords[1];
    });
  }

  function imageCount(html) { return (str(html).match(/<img\b/gi) || []).length; }
  function headingCount(html) {
    var s = str(html);
    return {
      h1: (s.match(/<h1\b/gi) || []).length,
      h2: (s.match(/<h2\b/gi) || []).length,
      h3: (s.match(/<h3\b/gi) || []).length,
      h4plus: (s.match(/<h[4-6]\b/gi) || []).length
    };
  }

  function headingSequenceOk(html) {
    var seq = str(html).match(/<h([1-6])\b/gi) || [];
    var seenH2 = false;
    for (var i = 0; i < seq.length; i++) {
      var n = Number(seq[i].replace(/[^0-9]/g, ''));
      if (n === 1 || n >= 4) return false;
      if (n === 2) seenH2 = true;
      if (n === 3 && !seenH2) return false;
    }
    return true;
  }

  function h2Text(html) {
    var out = [];
    var re = /<h2\b[^>]*>([\s\S]*?)<\/h2>/gi;
    var m;
    while ((m = re.exec(str(html)))) out.push(stripHtml(m[1]));
    return out.join(' | ');
  }

  function outlineToText(outline) {
    if (!Array.isArray(outline)) return '';
    var lines = [];
    outline.forEach(function (row) {
      if (!row) return;
      var h2 = str(row.h2).trim();
      if (h2) lines.push('## ' + h2);
      (Array.isArray(row.h3) ? row.h3 : []).forEach(function (sub) {
        if (str(sub).trim()) lines.push('### ' + str(sub).trim());
      });
    });
    return lines.join('\n');
  }

  function parseOutline(text) {
    var out = [];
    str(text).split(/\r?\n/).forEach(function (line) {
      var s = line.trim();
      if (!s || s.charAt(0) !== '#') return;
      var m = s.match(/^(#{2,3})\s+(.+)$/);
      if (!m) return;
      if (m[1] === '##') out.push({ h2: m[2].trim(), h3: [] });
      else if (out.length) out[out.length - 1].h3.push(m[2].trim());
    });
    return out;
  }

  function extractFacts(html) {
    var text = stripHtml(html);
    if (!text) return [];
    var parts = text.match(/[^.!?\n]+[.!?]?/g) || [];
    var out = [];
    var seen = {};
    parts.forEach(function (p) {
      var s = p.trim().replace(/\s+/g, ' ');
      if (s.length < 8 || s.length > 280) return;
      if (!/[0-9]|[\u20B9]|%|\b(kg|kgs|km|kms|metres?|meters?|cm|mm|hours?|days?|weeks?|months?|years?|lakh|crore)\b/i.test(s)) return;
      var key = s.toLowerCase();
      if (seen[key]) return;
      seen[key] = 1;
      out.push({ text: s, checked: false });
    });
    return out.slice(0, 30);
  }

  function noteIncluded(note, text) {
    var toks = str(note).toLowerCase().match(/[a-z0-9\u0900-\u097F]{3,}/g) || [];
    if (!toks.length) return false;
    var hit = 0;
    var body = str(text).toLowerCase();
    toks.forEach(function (t) { if (body.indexOf(t) !== -1) hit++; });
    return hit / toks.length >= 0.5;
  }

  function isValidSlug(slug) {
    return /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(str(slug)) && str(slug).length <= 90;
  }

  function isHttpUrl(url) {
    try { var u = new URL(str(url)); return u.protocol === 'http:' || u.protocol === 'https:'; }
    catch (e) { return false; }
  }

  function allFactsChecked(facts) {
    if (!Array.isArray(facts)) return false;
    for (var i = 0; i < facts.length; i++) if (!facts[i] || !facts[i].checked) return false;
    return true;
  }

  function uncoveredFacts(html, facts) {
    var claims = extractFacts(html);
    var available = (Array.isArray(facts) ? facts : []).map(function (fact) {
      return str(fact && (fact.text || fact.fact)).toLowerCase().replace(/\s+/g, ' ').trim();
    }).filter(Boolean);
    return claims.filter(function (claim) {
      var text = claim.text.toLowerCase().replace(/\s+/g, ' ').trim();
      return !available.some(function (fact) { return fact.indexOf(text) !== -1 || text.indexOf(fact) !== -1; });
    });
  }

  function seoChecks(post, opts) {
    opts = opts || {};
    var p = post || {};
    var html = str(p.content_html);
    var text = stripHtml(html);
    var intro = text.slice(0, 320);
    var kw = str(p.focus_keyword).trim();
    var title = str(p.title).trim();
    var slug = str(p.slug).trim();
    var metaTitle = str(p.meta_title).trim();
    var metaDesc = str(p.meta_description).trim();
    var tags = Array.isArray(p.tags) ? p.tags : [];
    var faqs = Array.isArray(p.faqs) ? p.faqs : [];
    var links = Array.isArray(p.internal_links) ? p.internal_links : [];
    var notes = Array.isArray(p.experience_notes) ? p.experience_notes : [];
    var facts = Array.isArray(p.facts) ? p.facts : [];
    var hc = headingCount(html);
    var words = wordCount(html);
    var images = imageCount(html);
    var badAlt = imagesAltIssues(html).length;
    var altWords = countWords(p.cover_image_alt);
    var slugs = (opts.slugs || []).map(function (s) { return str(s).toLowerCase(); });
    var uniqueSlug = !!slug && slugs.indexOf(slug.toLowerCase()) === -1;
    var keywords = (opts.keywords || []).map(function (s) { return str(s).trim().toLowerCase(); });
    var uniqueKeyword = !!kw && keywords.indexOf(kw.toLowerCase()) === -1;
    var descriptions = (opts.descriptions || []).map(function (s) { return str(s).trim().toLowerCase(); });
    var uniqueDescription = !!metaDesc && descriptions.indexOf(metaDesc.toLowerCase()) === -1;
    var noteHits = 0;
    notes.forEach(function (n) { if (noteIncluded(n, text)) noteHits++; });
    var hasClaims = /[0-9\u20B9]|%/.test(text);
    var factsOk = !!p.facts_checked && facts.length > 0 && allFactsChecked(facts) &&
      (!hasClaims || facts.length > 0) && uncoveredFacts(html, facts).length === 0;
    var publishedSlugs = Array.isArray(opts.publishedSlugs) ? opts.publishedSlugs : null;
    var requiredLinks = publishedSlugs ? Math.min(LIMITS.internalLinks[0], publishedSlugs.length) : LIMITS.internalLinks[0];
    var maxLinks = publishedSlugs ? Math.min(LIMITS.internalLinks[1], publishedSlugs.length) : LIMITS.internalLinks[1];
    var linksValid = links.length >= requiredLinks && links.length <= maxLinks &&
      (!publishedSlugs || links.every(function (link) { return link && publishedSlugs.indexOf(str(link.slug)) !== -1; }));

    var checks = [];
    function add(id, label, ok, points, detail) {
      checks.push({ id: id, label: label, ok: !!ok, points: points, detail: detail || '' });
    }

    add('kw_title', 'Focus keyword in title', keywordIn(title, kw), 5);
    add('title_length', 'Title is 40–65 characters', title.length >= LIMITS.title[0] && title.length <= LIMITS.title[1], 3, title.length + '/65');
    add('kw_slug', 'Focus keyword in slug', keywordInSlug(slug, kw), 8);
    add('kw_intro', 'Focus keyword in first 2–3 lines', keywordIn(intro, kw), 7);
    add('kw_h2', 'Focus keyword in one H2', keywordIn(h2Text(html), kw), 7);
    add('kw_meta', 'Focus keyword appears once in meta description', keywordCount(metaDesc, kw) === 1, 7);
    add('keyword_unique', 'Focus keyword is unique across all blogs', uniqueKeyword, 4);
    add('meta_title', 'Meta title is max 60 characters with keyword near start and author name', !!metaTitle && metaTitle.length <= LIMITS.metaTitle && keywordNearStart(metaTitle, kw) && metaTitleHasAuthor(metaTitle), 6, metaTitle.length + '/60');
    add('meta_desc', 'Meta description is 140–160 characters', metaDesc.length >= LIMITS.metaDescription[0] && metaDesc.length <= LIMITS.metaDescription[1], 6, metaDesc.length + '/160');
    add('description_unique', 'Meta description is unique', uniqueDescription, 3);
    add('slug_unique', 'Slug is short, lowercase, hyphens only and unique', isValidSlug(slug) && slugWords(slug).length >= LIMITS.slugWords[0] && slugWords(slug).length <= LIMITS.slugWords[1] && uniqueSlug, 6);
    add('words', 'Blog is 800–1500 words', words >= LIMITS.words[0] && words <= LIMITS.words[1], 8, words + ' words');
    add('headings', 'Only one H1 and headings go H2 → H3', hc.h1 === 0 && hc.h2 >= LIMITS.h2[0] && hc.h2 <= LIMITS.h2[1] && hc.h4plus === 0 && headingSequenceOk(html), 6, hc.h2 + ' H2');
    add('image', 'Cover image added and every image has 5–15 words of alt text', !!str(p.cover_image_url).trim() && altWords >= LIMITS.altWords[0] && altWords <= LIMITS.altWords[1] && badAlt === 0, 6);
    add('image_rights', 'Image is yours or from a free-use source', !!p.image_rights_checked, 3);
    add('links', '2–3 internal links to published blogs', linksValid && links.every(function (l) { return l && (l.slug || isHttpUrl(l.url)); }), 5);
    add('faqs', '3–5 FAQs with useful 2–4-line answers', validFaqs(faqs), 5);
    add('experience', 'My experience notes are in the blog (2+ places)', notes.length >= LIMITS.experienceNotes[0] && noteHits >= 2, 6, noteHits + ' notes matched');
    add('facts', 'Every fact is checked and the facts box is ticked', factsOk, 6);
    add('readthrough', 'I read the full blog and checked for strange lines', !!p.readthrough_checked, 3);
    add('complete', 'Title, excerpt, category and valid 3–6 tags are complete', !!title && !!str(p.excerpt).trim() && str(p.excerpt).length <= LIMITS.excerpt && CATEGORIES.indexOf(str(p.category)) !== -1 && tags.length >= LIMITS.tags[0] && tags.length <= LIMITS.tags[1] && validTags(tags), 3);

    var total = checks.reduce(function (n, c) { return n + c.points; }, 0);
    var score = checks.reduce(function (n, c) { return n + (c.ok ? c.points : 0); }, 0);
    return { score: total ? Math.round(score / total * 100) : 0, points: score, total: total, checks: checks, words: words };
  }

  function computeSeo(post, opts) { return seoChecks(post, opts); }

  function publishingIssues(post, opts) {
    opts = opts || {};
    var p = post || {};
    var issues = [];
    if (!str(p.title).trim()) issues.push('Title is required.');
    if (str(p.title).trim().length < LIMITS.title[0] || str(p.title).trim().length > LIMITS.title[1]) issues.push('Title must be 40–65 characters.');
    if (!keywordIn(p.title, p.focus_keyword)) issues.push('Include the focus keyword in the title.');
    if (!isValidSlug(p.slug)) issues.push('Slug must be lowercase letters, numbers and hyphens.');
    if (slugWords(p.slug).length < LIMITS.slugWords[0] || slugWords(p.slug).length > LIMITS.slugWords[1]) issues.push('Slug must be 3–6 words.');
    if (!keywordInSlug(p.slug, p.focus_keyword)) issues.push('Include the focus keyword in the slug.');
    var words = wordCount(p.content_html);
    var bodyText = stripHtml(p.content_html);
    if (words < LIMITS.words[0] || words > LIMITS.words[1]) issues.push('Blog content must be 800–1500 words.');
    var headings = headingCount(p.content_html);
    if (headings.h1 || headings.h2 < LIMITS.h2[0] || headings.h2 > LIMITS.h2[1] || headings.h4plus || !headingSequenceOk(p.content_html)) {
      issues.push('Use 5–8 H2 headings with H3 headings in order, and no H1 or H4+ headings inside the content.');
    }
    var keywordWords = countWords(p.focus_keyword);
    if (keywordWords < LIMITS.keywordWords[0] || keywordWords > LIMITS.keywordWords[1]) issues.push('Focus keyword must be 2–5 words.');
    if (keywordCount(bodyText.slice(0, 320), p.focus_keyword) < 1) issues.push('Use the focus keyword in the opening 2–3 lines.');
    if (!keywordIn(h2Text(p.content_html), p.focus_keyword)) issues.push('Use the focus keyword in at least one H2 heading.');
    if (CATEGORIES.indexOf(str(p.category)) === -1) issues.push('Choose one valid category.');
    if (!str(p.target_reader).trim()) issues.push('Target reader is required.');
    if ((p.experience_notes || []).filter(function (n) { return str(n).trim(); }).length < LIMITS.experienceNotes[0] ||
        (p.experience_notes || []).filter(function (n) { return str(n).trim(); }).length > LIMITS.experienceNotes[1]) {
      issues.push('Add 3–5 experience notes.');
    }
    var matchedNotes = (p.experience_notes || []).filter(function (n) { return noteIncluded(n, bodyText); }).length;
    if (matchedNotes < 2) issues.push('Use at least two of your experience notes in the blog.');
    if (!str(p.meta_title).trim() || str(p.meta_title).trim().length > LIMITS.metaTitle || !keywordNearStart(p.meta_title, p.focus_keyword) || !metaTitleHasAuthor(p.meta_title)) issues.push('Meta title must be at most 60 characters, start with the focus keyword, and end with the author name.');
    if (str(p.meta_description).trim().length < LIMITS.metaDescription[0] || str(p.meta_description).trim().length > LIMITS.metaDescription[1] || keywordCount(p.meta_description, p.focus_keyword) !== 1) {
      issues.push('Meta description must be 140–160 characters.');
    }
    if (Array.isArray(opts.descriptions) && opts.descriptions.map(function (s) { return str(s).trim().toLowerCase(); }).indexOf(str(p.meta_description).trim().toLowerCase()) !== -1) issues.push('Use a unique meta description for each blog.');
    if (!str(p.excerpt).trim() || str(p.excerpt).trim().length > LIMITS.excerpt) issues.push('Excerpt must be 1–200 characters.');
    if ((p.tags || []).length < LIMITS.tags[0] || (p.tags || []).length > LIMITS.tags[1] || !validTags(p.tags)) issues.push('Use 3–6 lowercase tags with 1–3 words each.');
    if (!validFaqs(p.faqs)) issues.push('Add 3–5 FAQs with useful 2–4-line answers.');
    if (!str(p.cover_image_url).trim()) issues.push('Add a cover image before publishing.');
    if (str(p.cover_image_url).trim()) {
      var altWords = countWords(p.cover_image_alt);
      if (!isHttpUrl(p.cover_image_url) || !/^https:\/\//i.test(str(p.cover_image_url).trim())) issues.push('Cover image must use a valid HTTPS URL.');
      if (altWords < LIMITS.altWords[0] || altWords > LIMITS.altWords[1]) issues.push('Cover image alt text must be 5–15 words.');
      if (!p.image_rights_checked) issues.push('Confirm the image is yours or from a free-use source.');
    }
    if (!p.readthrough_checked) issues.push('Read the full blog once and check for strange lines before publishing.');
    if (imagesAltIssues(p.content_html).length) issues.push('Give every in-blog image descriptive 5–15-word alt text.');
    if (!p.facts_checked) issues.push('Tick “Facts Checked” before publishing.');
    if (!(p.facts || []).length) issues.push('Add at least one fact to the Facts to Check list.');
    if (!allFactsChecked(p.facts)) issues.push('Review and tick every item in the Facts to Check list.');
    if (uncoveredFacts(p.content_html, p.facts).length) issues.push('Add every number, price, date and measurement from the blog to Facts to Check.');
    if (Array.isArray(opts.slugs) && opts.slugs.map(function (s) { return str(s).toLowerCase(); }).indexOf(str(p.slug).toLowerCase()) !== -1) issues.push('This slug is already used by another blog.');
    if (Array.isArray(opts.keywords) && opts.keywords.map(function (s) { return str(s).toLowerCase(); }).indexOf(str(p.focus_keyword).toLowerCase()) !== -1) issues.push('This focus keyword is already used by another blog.');
    var links = Array.isArray(p.internal_links) ? p.internal_links : [];
    var publishedSlugs = Array.isArray(opts.publishedSlugs) ? opts.publishedSlugs : null;
    var expectedLinks = publishedSlugs ? Math.min(LIMITS.internalLinks[0], publishedSlugs.length) : LIMITS.internalLinks[0];
    var maxLinks = publishedSlugs ? Math.min(LIMITS.internalLinks[1], publishedSlugs.length) : LIMITS.internalLinks[1];
    if (links.length < expectedLinks || links.length > maxLinks ||
        (publishedSlugs && links.some(function (link) { return !link || publishedSlugs.indexOf(str(link.slug)) === -1; }))) {
      issues.push(publishedSlugs && !publishedSlugs.length
        ? 'No published blogs are available for internal links yet; this is allowed for the first post.'
        : 'Choose 2–3 internal links that point to published blogs.');
    }
    if (p.status === 'Scheduled' && !p.scheduled_for) issues.push('Choose a schedule date and time.');
    return issues;
  }

  function validateWarnings(post) {
    var p = post || {};
    var warnings = [];
    var kwWords = countWords(p.focus_keyword);
    if (kwWords < LIMITS.keywordWords[0] || kwWords > LIMITS.keywordWords[1]) warnings.push('Focus keyword should be 2–5 words.');
    var notes = Array.isArray(p.experience_notes) ? p.experience_notes : [];
    if (notes.length < LIMITS.experienceNotes[0] || notes.length > LIMITS.experienceNotes[1]) warnings.push('Add 3–5 experience notes.');
    var tl = str(p.title).length;
    if (tl < LIMITS.title[0] || tl > LIMITS.title[1]) warnings.push('Title should be 40–65 characters (now ' + tl + ').');
    var sw = slugWords(p.slug).length;
    if (sw < LIMITS.slugWords[0] || sw > LIMITS.slugWords[1]) warnings.push('Slug should be 3–6 words.');
    if (str(p.meta_title).length > LIMITS.metaTitle) warnings.push('Meta title is over 60 characters.');
    var md = str(p.meta_description).length;
    if (md && (md < LIMITS.metaDescription[0] || md > LIMITS.metaDescription[1])) warnings.push('Meta description should be 140–160 characters.');
    if (str(p.excerpt).length > LIMITS.excerpt) warnings.push('Excerpt is over 200 characters.');
    var tags = Array.isArray(p.tags) ? p.tags : [];
    if (tags.length < LIMITS.tags[0] || tags.length > LIMITS.tags[1]) warnings.push('Use 3–6 tags.');
    var alt = countWords(p.cover_image_alt);
    if (str(p.cover_image_url) && (alt < LIMITS.altWords[0] || alt > LIMITS.altWords[1])) warnings.push('Image alt text should be 5–15 words.');
    var words = wordCount(p.content_html);
    if (words && (words < LIMITS.words[0] || words > LIMITS.words[1])) warnings.push('Blog should be 800–1500 words (now ' + words + ').');
    if (imagesMissingAlt(p.content_html).length) warnings.push('Every image inside the blog needs alt text.');
    return warnings;
  }

  function normalizePost(input) {
    input = input && typeof input === 'object' ? input : {};
    function text(v) { return str(v).replace(/\u0000/g, '').trim(); }
    var notes = Array.isArray(input.experience_notes) ? input.experience_notes : str(input.experience_notes).split(/\r?\n/);
    notes = notes.map(text).filter(Boolean).slice(0, 12);
    var tags = Array.isArray(input.tags) ? input.tags : str(input.tags).split(',');
    tags = tags.map(function (t) { return text(t).toLowerCase().replace(/^#/, '').replace(/\s+/g, ' '); }).filter(Boolean);
    tags = tags.filter(function (t, i) { return tags.indexOf(t) === i; }).slice(0, 12);
    var faqs = Array.isArray(input.faqs) ? input.faqs : [];
    faqs = faqs.map(function (f) { return { question: text(f && f.question), answer: text(f && f.answer) }; }).filter(function (f) { return f.question || f.answer; }).slice(0, 8);
    var links = Array.isArray(input.internal_links) ? input.internal_links : [];
    links = links.map(function (l) {
      return { title: text(l && l.title), slug: slugify(l && (l.slug || '')), url: text(l && l.url) };
    }).filter(function (l) { return l.slug || l.url; }).slice(0, 6);
    var facts = Array.isArray(input.facts) ? input.facts : [];
    facts = facts.map(function (f) { return { text: text(f && f.text), checked: !!(f && f.checked) }; }).filter(function (f) { return f.text; }).slice(0, 50);
    var outline = Array.isArray(input.outline) ? input.outline : parseOutline(input.outline_text);
    outline = outline.map(function (row) {
      return { h2: text(row && row.h2), h3: (Array.isArray(row && row.h3) ? row.h3 : []).map(text).filter(Boolean).slice(0, 8) };
    }).filter(function (row) { return row.h2; }).slice(0, 12);
    var titleOptions = Array.isArray(input.title_options) ? input.title_options : [];
    titleOptions = titleOptions.map(text).filter(Boolean).slice(0, 6);
    var slug = slugify(input.slug || input.title || input.focus_keyword);
    var content = sanitizeHtml(input.content_html || input.content || '');
    var out = {
      focus_keyword: text(input.focus_keyword),
      experience_notes: notes,
      target_reader: text(input.target_reader),
      language: LANGUAGES.indexOf(text(input.language)) !== -1 ? text(input.language) : 'English',
      title: text(input.title),
      title_options: titleOptions,
      slug: slug,
      meta_title: text(input.meta_title).slice(0, 300),
      meta_description: text(input.meta_description).slice(0, 400),
      excerpt: text(input.excerpt).slice(0, 400),
      category: CATEGORIES.indexOf(text(input.category)) !== -1 ? text(input.category) : CATEGORIES[0],
      tags: tags,
      cover_image_url: text(input.cover_image_url),
      cover_image_alt: text(input.cover_image_alt),
      content_html: content,
      outline: outline,
      outline_approved: !!input.outline_approved,
      faqs: faqs,
      internal_links: links,
      facts: facts,
      facts_checked: !!input.facts_checked,
      noindex: !!input.noindex,
      readthrough_checked: !!input.readthrough_checked,
      image_rights_checked: !!input.image_rights_checked,
      workflow_stage: Math.max(1, Math.min(9, parseInt(input.workflow_stage, 10) || 1)),
      source: input.source === 'ai' ? 'ai' : 'manual'
    };
    out.reading_time = readingTime(content);
    out.seo_score = computeSeo(out).score;
    return out;
  }

  function formatDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'Asia/Kolkata' });
    } catch (e) {
      return d.toISOString().slice(0, 10);
    }
  }

  function formatDateTime(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    if (isNaN(d.getTime())) return '';
    try {
      return d.toLocaleString('en-IN', { day: 'numeric', month: 'short', year: 'numeric', hour: 'numeric', minute: '2-digit', timeZone: 'Asia/Kolkata' }) + ' IST';
    } catch (e) {
      return d.toISOString();
    }
  }

  function isoDate(iso) {
    if (!iso) return '';
    var d = new Date(iso);
    return isNaN(d.getTime()) ? '' : d.toISOString();
  }

  function blogUrl(base, slug) {
    return str(base).replace(/\/+$/, '') + '/blog/' + slugify(slug);
  }

  return {
    LIMITS: LIMITS,
    CATEGORIES: CATEGORIES,
    LANGUAGES: LANGUAGES,
    STATUSES: STATUSES,
    AUTHOR: AUTHOR,
    escapeHtml: escapeHtml,
    decodeEntities: decodeEntities,
    stripHtml: stripHtml,
    wordCount: wordCount,
    readingTime: readingTime,
    slugify: slugify,
    slugWords: slugWords,
    significantWords: significantWords,
    keywordIn: keywordIn,
    keywordCount: keywordCount,
    keywordNearStart: keywordNearStart,
    metaTitleHasAuthor: metaTitleHasAuthor,
    keywordInSlug: keywordInSlug,
    countWords: countWords,
    sanitizeHtml: sanitizeHtml,
    imagesMissingAlt: imagesMissingAlt,
    imagesAltIssues: imagesAltIssues,
    imageCount: imageCount,
    headingCount: headingCount,
    headingSequenceOk: headingSequenceOk,
    h2Text: h2Text,
    outlineToText: outlineToText,
    parseOutline: parseOutline,
    extractFacts: extractFacts,
    noteIncluded: noteIncluded,
    isValidSlug: isValidSlug,
    isHttpUrl: isHttpUrl,
    allFactsChecked: allFactsChecked,
    validTags: validTags,
    validFaqs: validFaqs,
    uncoveredFacts: uncoveredFacts,
    computeSeo: computeSeo,
    publishingIssues: publishingIssues,
    validateWarnings: validateWarnings,
    normalizePost: normalizePost,
    formatDate: formatDate,
    formatDateTime: formatDateTime,
    isoDate: isoDate,
    blogUrl: blogUrl
  };
});
