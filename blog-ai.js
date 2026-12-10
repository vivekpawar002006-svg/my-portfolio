'use strict';

/**
 * AI Blog Agent (server-side only).
 *
 * Works with any OpenAI-compatible Chat Completions endpoint:
 *   OpenAI, OpenRouter, Groq, Together, Gemini's OpenAI-compatible endpoint.
 * The API key never reaches the browser.
 */

const B = require('./blog-common.js');
const { HttpError } = require('./blog-data.js');

const AI_RULES = [
  'You are the AI Blog Agent for Vivek Pawar, a Digital Marketer & AI Enthusiast from Kaithal, Haryana, India.',
  'You write blog drafts that the owner reviews. You NEVER publish or schedule anything.',
  '',
  'MANDATORY RULES:',
  '1. Never invent personal experiences. Use only the experience notes supplied by the owner, and use them in at least two places.',
  '2. Never invent statistics, studies, quotations, prices, dates, names or achievements. If a number is not in the notes, do not add it.',
  '3. Every number or factual claim that appears must also appear in the Facts to Check list.',
  '4. Use Indian units: metres, kg, rupees (₹).',
  '5. Write simple, useful, reader-friendly language. Short paragraphs (2–4 lines).',
  '6. No clickbait, no false promises, no “become a pro in 2 days”.',
  '7. Follow the exact character/word limits requested.',
  '8. Use the focus keyword naturally in the title, slug, first 2–3 lines, at least one H2 and exactly once in the meta description. Never stuff it.',
  '9. Do not mix unrelated topics.',
  '10. Never invent internal links. Use only published blog URLs supplied to you.',
  '11. Never talk to the writer inside the blog. Write for the reader.',
  '12. No H1 inside blog content; the title is the only H1. Use H2 then H3 only.',
  '13. Output must be valid JSON only, with no markdown fences and no extra commentary.'
].join('\n');

function providerUrl(config) {
  return String(config.aiBaseUrl || 'https://api.openai.com/v1').replace(/\/+$/, '') + '/chat/completions';
}

async function rawCall(config, body) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), Number(config.aiTimeoutMs || 90000));
  try {
    return await fetch(providerUrl(config), {
      method: 'POST',
      headers: {
        Authorization: 'Bearer ' + config.aiApiKey,
        'Content-Type': 'application/json',
        Accept: 'application/json'
      },
      body: JSON.stringify(body),
      signal: controller.signal
    });
  } finally {
    clearTimeout(timer);
  }
}

async function chat(config, messages, opts) {
  opts = opts || {};
  if (!config.aiApiKey) {
    throw new HttpError(503, 'ai_not_configured',
      'AI is not configured. Add AI_API_KEY (and optionally AI_BASE_URL / AI_MODEL) to the Vercel project environment, then redeploy.');
  }

  const body = {
    model: config.aiModel || 'gpt-4o-mini',
    messages,
    temperature: opts.temperature == null ? 0.55 : opts.temperature,
    max_tokens: opts.maxTokens || 4096
  };
  if (opts.json !== false) body.response_format = { type: 'json_object' };

  let res = null;
  let lastErr = null;
  for (let attempt = 0; attempt < 3; attempt++) {
    try {
      res = await rawCall(config, body);
    } catch (err) {
      lastErr = err;
      res = null;
      await new Promise((r) => setTimeout(r, 700 * (attempt + 1)));
      continue;
    }

    if (res.status === 400 && body.response_format) {
      delete body.response_format;
      continue;
    }

    if (res.status === 429 || res.status >= 500) {
      lastErr = new Error('AI provider HTTP ' + res.status);
      await new Promise((r) => setTimeout(r, 900 * (attempt + 1)));
      continue;
    }

    if (!res.ok) break;
    break;
  }

  if (!res) {
    throw new HttpError(502, 'ai_unreachable',
      'The AI provider did not respond. Check the Vercel function logs and AI_API_KEY.', lastErr ? String(lastErr.message) : null);
  }

  const text = await res.text();
  if (!res.ok) {
    let detail = text.slice(0, 500);
    try {
      const j = JSON.parse(text);
      detail = (j.error && (j.error.message || j.error)) || detail;
    } catch { /* keep raw */ }
    if (res.status === 401 || res.status === 403) {
      throw new HttpError(502, 'ai_auth', 'The AI provider rejected the API key. Check AI_API_KEY in the Vercel project environment.');
    }
    throw new HttpError(502, 'ai_error', 'AI provider error (' + res.status + '): ' + String(detail).slice(0, 300));
  }

  let data;
  try { data = JSON.parse(text); }
  catch { throw new HttpError(502, 'ai_bad_response', 'The AI provider returned an unreadable response.'); }

  const choice = data && data.choices && data.choices[0];
  let content = choice && choice.message ? choice.message.content : '';
  if (Array.isArray(content)) content = content.map((p) => (typeof p === 'string' ? p : p && p.text) || '').join('');
  if (!content) throw new HttpError(502, 'ai_empty', 'The AI provider returned an empty answer.');
  return String(content);
}

function parseJson(text) {
  let s = String(text || '').trim();
  s = s.replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/i, '').trim();
  const start = s.indexOf('{');
  const end = s.lastIndexOf('}');
  if (start === -1 || end === -1 || end <= start) {
    throw new HttpError(502, 'ai_bad_json', 'AI did not return valid JSON. Try Regenerate again.');
  }
  try {
    return JSON.parse(s.slice(start, end + 1));
  } catch {
    throw new HttpError(502, 'ai_bad_json', 'AI returned malformed JSON. Try Regenerate again.');
  }
}

function text(v, max) {
  return String(v == null ? '' : v).replace(/\s+/g, ' ').trim().slice(0, max || 500);
}

function arr(v) { return Array.isArray(v) ? v : []; }

function cleanTitles(v, keyword) {
  const seen = {};
  return arr(v).map((t) => text(t, 120)).filter((t) => {
    if (!t || t.length < B.LIMITS.title[0] || t.length > B.LIMITS.title[1] || !B.keywordIn(t, keyword)) return false;
    const k = t.toLowerCase();
    if (seen[k]) return false;
    seen[k] = 1;
    return true;
  }).slice(0, 3);
}

function cleanTags(v) {
  const out = [];
  arr(v).forEach((t) => {
    const s = text(t, 40).toLowerCase().replace(/^#/, '').replace(/\s+/g, ' ');
    if (s && out.indexOf(s) === -1) out.push(s);
  });
  return out.slice(0, 6);
}

function cleanFaqs(v) {
  return arr(v).map((f) => ({
    question: text(f && f.question, 220),
    answer: text(f && f.answer, 900)
  })).filter((f) => f.question && f.answer).slice(0, 5);
}

function cleanLinks(v, published) {
  const allowed = {};
  arr(published).forEach((p) => {
    const slug = B.slugify(p && p.slug);
    if (slug) allowed[slug] = text(p && p.title, 160);
  });
  const out = [];
  arr(v).forEach((l) => {
    let slug = B.slugify(l && (l.slug || l.url || ''));
    if (slug.indexOf('blog-') === 0) slug = slug.slice(5);
    if (!allowed[slug]) return;
    if (out.some((x) => x.slug === slug)) return;
    out.push({ title: allowed[slug], slug });
  });
  return out.slice(0, 3);
}

function cleanOutline(v) {
  return arr(v).map((row) => ({
    h2: text(row && row.h2, 160),
    h3: arr(row && row.h3).map((s) => text(s, 160)).filter(Boolean).slice(0, 6)
  })).filter((row) => row.h2).slice(0, B.LIMITS.h2[1]);
}

function validateOutline(outline, keyword) {
  if (outline.length < B.LIMITS.h2[0] || outline.length > B.LIMITS.h2[1]) {
    throw new HttpError(422, 'outline_incomplete', 'The approved outline must contain 5–8 H2 headings.');
  }
  const keywordHeadings = outline.filter((row) => B.keywordIn(row.h2, keyword)).length;
  if (keywordHeadings < 1) {
    throw new HttpError(422, 'outline_keyword', 'Include the focus keyword in at least one H2 heading.');
  }
}

function outlineMatchesHtml(html, outline) {
  const headings = [...String(html).matchAll(/<h2\b[^>]*>([\s\S]*?)<\/h2>/gi)]
    .map((match) => B.stripHtml(match[1]).replace(/\s+/g, ' ').trim().toLowerCase());
  return headings.length === outline.length && headings.every((heading, index) =>
    heading === String(outline[index].h2 || '').replace(/\s+/g, ' ').trim().toLowerCase()
  );
}

function cleanFacts(v, html) {
  const out = [];
  const seen = {};
  function add(t) {
    const s = text(t, 280);
    if (s.length < 4) return;
    const k = s.toLowerCase();
    if (seen[k]) return;
    seen[k] = 1;
    out.push({ text: s, checked: false });
  }
  arr(v).forEach((f) => add(typeof f === 'string' ? f : f && (f.text || f.fact)));
  B.extractFacts(html || '').forEach((f) => add(f.text));
  return out.slice(0, 40);
}

function validateSeoFields(fields, focusKeyword, publishedCount, existingDescriptions) {
  const expectedLinks = Math.min(2, publishedCount);
  const maxLinks = Math.min(3, publishedCount);
  const descriptions = arr(existingDescriptions).map((value) => text(value, 400).toLowerCase());
  const valid = fields.meta_title.length > 0 &&
    fields.meta_title.length <= B.LIMITS.metaTitle &&
    B.keywordNearStart(fields.meta_title, focusKeyword) &&
    B.metaTitleHasAuthor(fields.meta_title) &&
    fields.meta_description.length >= B.LIMITS.metaDescription[0] &&
    fields.meta_description.length <= B.LIMITS.metaDescription[1] &&
    B.keywordCount(fields.meta_description, focusKeyword) === 1 &&
    !descriptions.includes(fields.meta_description.toLowerCase()) &&
    fields.excerpt.length > 0 &&
    fields.excerpt.length <= B.LIMITS.excerpt &&
    fields.tags.length >= B.LIMITS.tags[0] &&
    fields.tags.length <= B.LIMITS.tags[1] &&
    B.validTags(fields.tags) &&
    B.countWords(fields.image_alt) >= B.LIMITS.altWords[0] &&
    B.countWords(fields.image_alt) <= B.LIMITS.altWords[1] &&
    B.validFaqs(fields.faqs) &&
    fields.internal_links.length >= expectedLinks &&
    fields.internal_links.length <= maxLinks;
  if (!valid) {
    throw new HttpError(502, 'ai_invalid_seo', 'AI returned SEO fields outside the required limits. Regenerate the SEO fields and review them.');
  }
}

function baseContext(input) {
  const rawNotes = arr(input.experience_notes).map((n) => text(n, 400)).filter(Boolean);
  return {
    focus_keyword: text(input.focus_keyword, 120),
    experience_notes: rawNotes.slice(0, 5),
    experience_note_count: rawNotes.length,
    target_reader: text(input.target_reader, 300),
    language: B.LANGUAGES.indexOf(input.language) !== -1 ? input.language : 'English',
    category: B.CATEGORIES.indexOf(input.category) !== -1 ? input.category : B.CATEGORIES[0],
    title: text(input.title, 160)
  };
}

function validateBrief(ctx) {
  const keywordWords = B.countWords(ctx.focus_keyword);
  if (keywordWords < B.LIMITS.keywordWords[0] || keywordWords > B.LIMITS.keywordWords[1]) {
    throw new HttpError(422, 'keyword_required', 'Focus keyword must be 2–5 words.');
  }
  if (ctx.experience_note_count < B.LIMITS.experienceNotes[0] || ctx.experience_note_count > B.LIMITS.experienceNotes[1]) {
    throw new HttpError(422, 'notes_required', 'Add 3–5 experience notes before generating content.');
  }
  if (!ctx.target_reader) throw new HttpError(422, 'reader_required', 'Add a target reader before generating content.');
}

function audienceLine(ctx) {
  return 'Language: ' + ctx.language + '. Target reader: ' + (ctx.target_reader || 'a beginner reader') + '. Category: ' + ctx.category + '.';
}

async function titles(config, input) {
  const ctx = baseContext(input);
  validateBrief(ctx);
  const data = parseJson(await chat(config, [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'TASK: Generate exactly 3 honest blog title options and one slug.',
        'Focus keyword: ' + ctx.focus_keyword,
        'Experience notes: ' + JSON.stringify(ctx.experience_notes),
        audienceLine(ctx),
        '',
        'Title rules: 40–65 characters, must include the focus keyword, clear and honest, no clickbait.',
        'Slug rules: 3–6 words, lowercase a–z/0–9/hyphens only, include the focus keyword, remove small words.',
        'Return JSON: {"titles":["...","...","..."],"slug":"..."}'
      ].join('\n')
    }
  ], { maxTokens: 900 }));

  const out = { titles: cleanTitles(data.titles, ctx.focus_keyword), slug: B.slugify(data.slug || data.titles && data.titles[0] || ctx.focus_keyword) };
  if (out.titles.length !== 3) throw new HttpError(502, 'ai_bad_titles', 'AI did not return 3 valid 40–65 character titles containing the focus keyword. Try again.');
  if (B.slugWords(out.slug).length < B.LIMITS.slugWords[0] || B.slugWords(out.slug).length > B.LIMITS.slugWords[1] || !B.keywordInSlug(out.slug, ctx.focus_keyword)) {
    throw new HttpError(502, 'ai_bad_slug', 'AI did not return a valid 3–6 word slug containing the focus keyword. Try again.');
  }
  return out;
}

async function outline(config, input) {
  const ctx = baseContext(input);
  validateBrief(ctx);
  const data = parseJson(await chat(config, [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'TASK: Create the complete H2/H3 outline for this blog. Do not write the blog yet.',
        'Title: ' + (ctx.title || '(title not chosen yet)'),
        'Focus keyword: ' + ctx.focus_keyword,
        'Experience notes: ' + JSON.stringify(ctx.experience_notes),
        audienceLine(ctx),
        '',
        'Rules: exactly 5–8 H2 sections, H3 only where useful, logical order, include the focus keyword in at least one H2,',
        'no H1, no H4+, no invented facts. A conclusion must be the last H2.',
        'Return JSON: {"outline":[{"h2":"...","h3":["..."]}]}'
      ].join('\n')
    }
  ], { maxTokens: 1400 }));

  const out = { outline: cleanOutline(data.outline) };
  try {
    validateOutline(out.outline, ctx.focus_keyword);
  } catch (err) {
    throw new HttpError(502, 'ai_bad_outline', err.message + ' Try again.');
  }
  return out;
}

async function full(config, input) {
  const ctx = baseContext(input);
  validateBrief(ctx);
  const approved = cleanOutline(input.outline);
  if (!input.outline_approved) {
    throw new HttpError(422, 'outline_not_approved', 'Approve the outline before writing the full blog.');
  }
  validateOutline(approved, ctx.focus_keyword);
  const messages = [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'TASK: Write the full blog using the approved outline.',
        'Title: ' + (ctx.title || ctx.focus_keyword),
        'Focus keyword: ' + ctx.focus_keyword,
        'Experience notes (use them in at least two places, never invent more): ' + JSON.stringify(ctx.experience_notes),
        audienceLine(ctx),
        'Approved outline: ' + JSON.stringify(approved),
        'Keep the approved H2 titles exactly as written and in the same order. Include every approved H2.',
        '',
        'Rules:',
        '- 800–1500 words. Short intro of 2–3 lines containing the focus keyword. Short paragraphs.',
        '- End with a short conclusion. Match the language exactly (' + ctx.language + ').',
        '- HTML only using <h2>, <h3>, <p>, <ul>, <ol>, <li>, <strong>, <em>, <blockquote>. No H1, no H4+, no images, no links.',
        '- Include the focus keyword in one H2 and in the first 2–3 lines, without stuffing.',
        '- Every number/date/measurement must come from the notes. If there are none, do not invent any.',
        'Return JSON: {"html":"...","facts":["every number or factual claim"]}'
      ].join('\n')
    }
  ];

  let data = parseJson(await chat(config, messages, { maxTokens: 6500 }));
  let html = B.sanitizeHtml(data.html || data.content || '');
  let words = B.wordCount(html);
  let headingCount = B.headingCount(html);
  const invalidHeadings = () => headingCount.h1 > 0 || headingCount.h2 < B.LIMITS.h2[0] ||
    headingCount.h2 > B.LIMITS.h2[1] || headingCount.h4plus > 0 ||
    !B.headingSequenceOk(html) || !outlineMatchesHtml(html, approved);

  if (words < B.LIMITS.words[0] || words > B.LIMITS.words[1] || invalidHeadings()) {
    const issues = [];
    if (words < B.LIMITS.words[0] || words > B.LIMITS.words[1]) issues.push('The draft was ' + words + ' words.');
    if (invalidHeadings()) issues.push('The heading hierarchy did not meet the approved outline rules.');
    data = parseJson(await chat(config, messages.concat([
      { role: 'user', content: issues.join(' ') + ' Rewrite it with 800–1500 words and exactly 5–8 H2 sections, H3 only after an H2, no H1 or H4+. Follow the approved outline and all existing rules. Return the same JSON shape.' }
    ]), { maxTokens: 6500 }));
    html = B.sanitizeHtml(data.html || data.content || '');
    words = B.wordCount(html);
    headingCount = B.headingCount(html);
  }

  if (!html || words < B.LIMITS.words[0] || words > B.LIMITS.words[1]) {
    throw new HttpError(502, 'ai_word_count', 'AI could not produce a draft within 800–1500 words. Try Write Full Blog again.');
  }
  if (headingCount.h1 > 0 || headingCount.h2 < B.LIMITS.h2[0] || headingCount.h2 > B.LIMITS.h2[1] ||
      headingCount.h4plus > 0 || !B.headingSequenceOk(html) || !outlineMatchesHtml(html, approved)) {
    throw new HttpError(502, 'ai_heading_hierarchy', 'AI could not follow the approved H2/H3 outline. Try Write Full Blog again.');
  }

  return {
    html,
    words,
    facts: cleanFacts(data.facts, html),
    warnings: []
  };
}

async function seo(config, input) {
  const ctx = baseContext(input);
  validateBrief(ctx);
  const published = arr(input.published).map((p) => ({ title: text(p && p.title, 160), slug: B.slugify(p && p.slug), category: text(p && p.category, 60) }));
  const data = parseJson(await chat(config, [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'TASK: Fill the SEO fields for this finished blog.',
        'Title: ' + ctx.title,
        'Focus keyword: ' + ctx.focus_keyword,
        audienceLine(ctx),
        'Experience notes: ' + JSON.stringify(ctx.experience_notes),
        'Existing tags to reuse where relevant: ' + JSON.stringify(arr(input.existing_tags).map((tag) => text(tag, 40))),
        'Blog HTML: ' + String(input.content_html || '').slice(0, 16000),
        '',
        'Published blogs you may use for internal links (never invent others): ' + JSON.stringify(published),
        '',
        'Rules:',
        '- meta_title: max 60 characters, focus keyword near the start, format "Blog Title | Vivek Pawar" but shorten the title so the whole meta title stays <=60.',
        '- meta_description: 140–160 characters, focus keyword exactly once, say what the reader will get, unique.',
        '- excerpt: max 200 characters, 1–2 lines for the blog card.',
        '- tags: 3–6 lowercase tags, 1–3 words each, reuse existing tags above where relevant.',
        '- image_alt: 5–15 words describing a cover image for this topic. Do not stuff keywords.',
        '- faqs: 3–5 real questions with useful 10–100 word answers (about 2–4 lines) that match the blog.',
        '- internal_links: 2–3 items chosen ONLY from the published list above, best match first.',
        'Return JSON: {"meta_title":"","meta_description":"","excerpt":"","tags":[],"image_alt":"","faqs":[{"question":"","answer":""}],"internal_links":[{"slug":"","title":""}]}'
      ].join('\n')
    }
  ], { maxTokens: 2600 }));

  const result = {
    meta_title: text(data.meta_title, 120),
    meta_description: text(data.meta_description, 400),
    excerpt: text(data.excerpt, 400),
    tags: cleanTags(data.tags),
    image_alt: text(data.image_alt, 220),
    faqs: cleanFaqs(data.faqs),
    internal_links: cleanLinks(data.internal_links, published)
  };
  validateSeoFields(result, ctx.focus_keyword, published.length, input.existing_descriptions);
  return result;
}

async function facts(config, input) {
  const data = parseJson(await chat(config, [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'TASK: Build the Facts to Check list for this blog.',
        'Experience notes: ' + JSON.stringify(arr(input.experience_notes).map((n) => text(n, 400))),
        'Blog HTML: ' + String(input.content_html || '').slice(0, 16000),
        '',
        'List every number, date, measurement, price, name and factual claim that appears in the blog.',
        'Do not add facts that are not in the blog. Each item must be one short sentence or phrase.',
        'Return JSON: {"facts":["...","..."]}'
      ].join('\n')
    }
  ], { maxTokens: 1800 }));
  return { facts: cleanFacts(data.facts, input.content_html) };
}

async function field(config, input) {
  const name = String(input.field || '');
  const post = input.post || {};
  const ctx = Object.assign(baseContext(post), { title: text(post.title, 160) });
  const published = arr(input.published).map((p) => ({ title: text(p && p.title, 160), slug: B.slugify(p && p.slug), category: text(p && p.category, 60) }));

  if (name === 'outline') return outline(config, post);
  if (name === 'content' || name === 'html') return full(config, post);
  if (name === 'facts') return facts(config, post);
  if (name === 'title' || name === 'slug') {
    const t = await titles(config, post);
    return name === 'title' ? { title: t.titles[0] || '', titles: t.titles } : { slug: t.slug };
  }

  const map = {
    meta_title: 'meta title (max 60 characters, keyword near start, format Blog Title | Vivek Pawar)',
    meta_description: 'meta description (140–160 characters, keyword once, unique)',
    excerpt: 'excerpt (max 200 characters)',
    image_alt: 'image alt text (5–15 words describing the cover image, no keyword stuffing)'
  };

  if (name === 'tags') {
    const data = parseJson(await chat(config, [
      { role: 'system', content: AI_RULES },
      { role: 'user', content: ['Regenerate tags for this blog.', 'Title: ' + ctx.title, 'Focus keyword: ' + ctx.focus_keyword, audienceLine(ctx), 'Blog: ' + B.stripHtml(post.content_html).slice(0, 6000), 'Return JSON: {"tags":[]}'].join('\n') }
    ], { maxTokens: 500 }));
    const result = { tags: cleanTags(data.tags) };
    if (result.tags.length < B.LIMITS.tags[0] || !B.validTags(result.tags)) {
      throw new HttpError(502, 'ai_invalid_tags', 'AI returned invalid tags. Use 3–6 lowercase tags of 1–3 words each.');
    }
    return result;
  }

  if (name === 'faqs') {
    const data = parseJson(await chat(config, [
      { role: 'system', content: AI_RULES },
      { role: 'user', content: ['Regenerate 3–5 FAQs for this blog. Answers must match the blog.', 'Title: ' + ctx.title, 'Blog: ' + B.stripHtml(post.content_html).slice(0, 10000), 'Return JSON: {"faqs":[{"question":"","answer":""}]}'].join('\n') }
    ], { maxTokens: 1500 }));
    const result = { faqs: cleanFaqs(data.faqs) };
    if (!B.validFaqs(result.faqs)) {
      throw new HttpError(502, 'ai_invalid_faqs', 'AI returned FAQs outside the required count or answer length. Regenerate the FAQs.');
    }
    return result;
  }

  if (name === 'internal_links') {
    const data = parseJson(await chat(config, [
      { role: 'system', content: AI_RULES },
      { role: 'user', content: ['Suggest 2–3 internal links ONLY from this published list.', JSON.stringify(published), 'Current blog: ' + ctx.title, 'Return JSON: {"internal_links":[{"slug":"","title":""}]}'].join('\n') }
    ], { maxTokens: 600 }));
    const result = { internal_links: cleanLinks(data.internal_links, published) };
    if (result.internal_links.length < Math.min(2, published.length)) {
      throw new HttpError(502, 'ai_invalid_links', 'AI did not return enough links from the published blogs. Regenerate the suggestions.');
    }
    return result;
  }

  if (!map[name]) throw new HttpError(422, 'bad_field', 'Unknown field to regenerate.');

  const data = parseJson(await chat(config, [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'Regenerate the ' + map[name] + ' for this blog.',
        'Title: ' + ctx.title,
        'Focus keyword: ' + ctx.focus_keyword,
        audienceLine(ctx),
        'Blog: ' + B.stripHtml(post.content_html).slice(0, 9000),
        'Return JSON with the single key "' + name + '".'
      ].join('\n')
    }
  ], { maxTokens: 700 }));

  const value = text(data[name], name === 'meta_description' ? 400 : 300);
  if (!value) throw new HttpError(502, 'ai_empty_field', 'AI returned an empty value. Try again.');
  if (name === 'meta_title' && (value.length > B.LIMITS.metaTitle || !B.keywordNearStart(value, ctx.focus_keyword) || !B.metaTitleHasAuthor(value))) {
    throw new HttpError(502, 'ai_invalid_meta_title', 'Generated meta title must be at most 60 characters, start with the focus keyword, and end with the author name.');
  }
  if (name === 'meta_description' &&
      (value.length < B.LIMITS.metaDescription[0] || value.length > B.LIMITS.metaDescription[1] ||
       B.keywordCount(value, ctx.focus_keyword) !== 1 ||
       arr(input.existing_descriptions).some((description) => text(description, 400).toLowerCase() === value.toLowerCase()))) {
    throw new HttpError(502, 'ai_invalid_meta_description', 'Generated meta description must be 140–160 characters and contain the focus keyword exactly once.');
  }
  if (name === 'excerpt' && value.length > B.LIMITS.excerpt) {
    throw new HttpError(502, 'ai_invalid_excerpt', 'Generated excerpt must be 200 characters or less.');
  }
  if (name === 'image_alt' && (B.countWords(value) < B.LIMITS.altWords[0] || B.countWords(value) > B.LIMITS.altWords[1])) {
    throw new HttpError(502, 'ai_invalid_alt', 'Generated image alt text must be 5–15 words.');
  }
  return { [name]: value };
}

async function check(config, input) {
  const data = parseJson(await chat(config, [
    { role: 'system', content: AI_RULES },
    {
      role: 'user',
      content: [
        'TASK: Review this blog draft like an editor. Do not rewrite it.',
        'Language: ' + text(input.language, 30),
        'Blog HTML: ' + String(input.content_html || '').slice(0, 16000),
        '',
        'Check for: strange machine-like lines, mixed language, clickbait, invented facts, unrelated topics, keyword stuffing,',
        'missing experience notes, heading problems. Return at most 8 short, actionable issues and a 1-line summary.',
        'Return JSON: {"summary":"","issues":["..."]}'
      ].join('\n')
    }
  ], { maxTokens: 1200 }));
  return {
    summary: text(data.summary, 400),
    issues: arr(data.issues).map((s) => text(s, 400)).filter(Boolean).slice(0, 8)
  };
}

async function runAction(config, action, input) {
  const a = String(action || '');
  if (a === 'titles') return titles(config, input);
  if (a === 'outline') return outline(config, input);
  if (a === 'full') return full(config, input);
  if (a === 'seo') return seo(config, input);
  if (a === 'facts') return facts(config, input);
  if (a === 'field') return field(config, input);
  if (a === 'check') return check(config, input);
  throw new HttpError(422, 'bad_action', 'Unknown AI action.');
}

function status(config) {
  return {
    configured: !!config.aiApiKey,
    model: config.aiApiKey ? (config.aiModel || 'gpt-4o-mini') : null,
    provider: config.aiApiKey ? (config.aiBaseUrl || 'https://api.openai.com/v1') : null,
    actions: ['titles', 'outline', 'full', 'seo', 'facts', 'field', 'check']
  };
}

module.exports = { runAction, status, parseJson, AI_RULES };
