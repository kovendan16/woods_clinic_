import { Router } from 'express';
import * as store from '../services/blogStore.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { readingTime, renderArticle, renderMarkdown } from '../utils/markdown.js';
import { getSettings, Setting, clearSettingsCache } from '../models/Setting.js';
import { Category } from '../models/Category.js';

const router = Router();

const summary = (p) => ({
  slug: p.slug, title: p.title, category: p.category, author: p.author, excerpt: p.excerpt,
  cover: p.cover, coverAlt: p.coverAlt, publishedAt: p.publishedAt, readTime: p.readTime
});

// ---------------- Public
router.get('/', asyncHandler(async (req, res) => {
  const posts = await store.listPosts({ status: 'Published', includeContent: true });
  const category = req.query.category ? String(req.query.category) : '';
  let list = posts;
  if (category) {
    const cat = await Category.findOne({ slug: category }).lean();
    list = cat ? posts.filter((p) => p.category === cat.name) : [];
  }
  res.json({ items: list.map((p) => summary({ ...p, readTime: readingTime(p.content) })) });
}));

router.get('/by-slug/:slug', asyncHandler(async (req, res) => {
  const post = await store.getPost(req.params.slug);
  if (!post || post.status !== 'Published') throw new HttpError(404, 'Article not found.');
  const s = await getSettings();
  const { html, toc, embeds } = renderArticle(post.content, { domain: s.domain, extNofollow: s.extNofollow, extNewTab: s.extNewTab });
  const related = (await store.listPosts({ status: 'Published', includeContent: true }))
    .filter((p) => p.slug !== post.slug)
    .sort((a, b) => (b.category === post.category) - (a.category === post.category))
    .slice(0, 3)
    .map((p) => summary({ ...p, readTime: readingTime(p.content) }));
  const { content, ...meta } = post;
  // tocItems: the headings list, only when the post has "Table of contents" switched on.
  res.json({ post: { ...meta, html, tocItems: meta.toc ? toc : [], embeds, readTime: readingTime(content) }, related });
}));

router.get('/hero', asyncHandler(async (req, res) => {
  const s = await getSettings();
  res.json({ image: s.blogHeroImage || '', alt: s.blogHeroAlt || '' });
}));

// ---------------- Staff with blog permission
router.use(requireAuth, requirePermission('blog'));

router.put('/admin/hero', asyncHandler(async (req, res) => {
  const image = String(req.body?.image || '').trim();
  if (image && !/^https:\/\/[^\s"'<>]+$/.test(image)) throw new HttpError(400, 'The banner image must be an uploaded image (https link).');
  const alt = String(req.body?.alt || '').trim().slice(0, 200);
  await Setting.findOneAndUpdate({ key: 'site' }, { $set: { blogHeroImage: image.slice(0, 500), blogHeroAlt: alt } }, { upsert: true });
  clearSettingsCache();
  res.json({ image, alt });
}));

router.get('/admin/all', asyncHandler(async (req, res) => {
  const posts = await store.listPosts({ includeContent: false });
  res.json({ items: posts });
}));

router.get('/admin/:slug', asyncHandler(async (req, res) => {
  const post = await store.getPost(req.params.slug);
  if (!post) throw new HttpError(404, 'Post not found.');
  res.json({ post });
}));

function pickPost(b = {}) {
  const s = (v, max) => String(v ?? '').slice(0, max);
  return {
    title: s(b.title, 200).trim(),
    slug: s(b.slug, 90),
    category: s(b.category, 80),
    author: s(b.author, 120) || 'Woods Clinic',
    status: b.status === 'Published' ? 'Published' : 'Draft',
    excerpt: s(b.excerpt, 400),
    cover: /^https:\/\//.test(b.cover || '') ? s(b.cover, 500) : '',
    coverAlt: s(b.coverAlt, 200),
    seoTitle: s(b.seoTitle, 120),
    seoDesc: s(b.seoDesc, 300),
    keyword: s(b.keyword, 120),
    canonical: /^https?:\/\//.test(b.canonical || '') ? s(b.canonical, 500) : '',
    index: b.index !== false,
    follow: b.follow !== false,
    sitemap: b.sitemap !== false,
    toc: b.toc !== false,
    faq: store.cleanFaq(b.faq),
    publishedAt: b.publishedAt || undefined,
    content: s(b.content, 200000)
  };
}

router.post('/admin', asyncHandler(async (req, res) => {
  const post = await store.savePost(pickPost(req.body));
  res.status(201).json({ post });
}));

router.put('/admin/:slug', asyncHandler(async (req, res) => {
  const post = await store.savePost(pickPost(req.body), { originalSlug: req.params.slug });
  res.json({ post });
}));

/** Delete several posts at once. Body: { slugs: [...] } */
router.post('/admin/bulk-delete', asyncHandler(async (req, res) => {
  const slugs = [...new Set((Array.isArray(req.body?.slugs) ? req.body.slugs : []).map(String))].filter((x) => /^[a-z0-9-]{1,120}$/.test(x));
  if (!slugs.length) throw new HttpError(400, 'Select at least one post to delete.');
  let deleted = 0;
  for (const slug of slugs) {
    try { await store.deletePost(slug); deleted += 1; } catch { /* already gone */ }
  }
  res.json({ deleted });
}));

router.delete('/admin/:slug', asyncHandler(async (req, res) => {
  await store.deletePost(req.params.slug);
  res.json({ ok: true });
}));

/** Live preview for the editor. */
router.post('/admin/preview', asyncHandler(async (req, res) => {
  const s = await getSettings();
  res.json({ html: renderMarkdown(String(req.body?.content || ''), { domain: s.domain, extNofollow: s.extNofollow, extNewTab: s.extNewTab }) });
}));

export default router;
