import { Router } from 'express';
import { getSettings, defaultRobots } from '../models/Setting.js';
import { Category } from '../models/Category.js';
import * as store from '../services/blogStore.js';
import { asyncHandler } from '../middleware/errors.js';

const router = Router();

/** Public pages of the website (React routes). */
export const STATIC_PAGES = [
  ['/', '1.0'], ['/about', '0.8'], ['/clinic', '0.7'], ['/insights', '0.6'],
  ['/services/flower-medicine', '0.8'], ['/services/homeopathy', '0.8'], ['/services/physiotherapy', '0.7'],
  ['/services/acupuncture', '0.7'], ['/services/seed-therapy', '0.7'], ['/services/yoga-therapy', '0.7'],
  ['/contact', '0.7'], ['/blog', '0.8'], ['/privacy-policy', '0.3'], ['/terms-and-conditions', '0.3']
];

export function siteBase(s) {
  return `https://${String(s.domain || 'woodsclinic.online').replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
}

const xmlEscape = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** Built fresh from the blog folder each time, so it is always up to date. */
export async function buildSitemapEntries(s) {
  const base = siteBase(s);
  const posts = (await store.listPosts({ status: 'Published' })).filter((p) => p.index && p.sitemap);
  const entries = STATIC_PAGES.map(([path, priority]) => ({ loc: base + (path === '/' ? '' : path), priority }));
  if (s.categoryIndex) {
    const cats = await Category.find().lean();
    for (const c of cats) {
      const latest = posts.filter((p) => p.category === c.name)[0];
      if (latest) entries.push({ loc: `${base}/blog/category/${c.slug}`, lastmod: latest.updatedAt, priority: '0.5' });
    }
  }
  for (const p of posts) entries.push({ loc: `${base}/blog/${p.slug}`, lastmod: p.updatedAt || p.publishedAt, priority: '0.6' });
  return entries;
}

router.get('/sitemap.xml', asyncHandler(async (req, res) => {
  const s = await getSettings();
  if (!s.autoSitemap) return res.status(404).type('text/plain').send('Sitemap is switched off.');
  const entries = await buildSitemapEntries(s);
  const body = entries.map((e) => [
    '  <url>',
    `    <loc>${xmlEscape(e.loc)}</loc>`,
    e.lastmod ? `    <lastmod>${new Date(e.lastmod).toISOString().slice(0, 10)}</lastmod>` : null,
    `    <priority>${e.priority}</priority>`,
    '  </url>'
  ].filter(Boolean).join('\n')).join('\n');
  res.set('Cache-Control', 'public, max-age=600');
  res.type('application/xml').send(`<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${body}\n</urlset>\n`);
}));

router.get('/robots.txt', asyncHandler(async (req, res) => {
  const s = await getSettings();
  const text = s.allowBots ? (s.robotsTxt?.trim() || defaultRobots(s)) : defaultRobots(s);
  res.set('Cache-Control', 'public, max-age=600');
  res.type('text/plain').send(`${text}\n`);
}));

export default router;
