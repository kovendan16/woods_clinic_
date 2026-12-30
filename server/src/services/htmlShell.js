/**
 * Serves the built React app's index.html with:
 *  - the admin's custom header / body / footer code
 *  - per-page SEO tags (title, description, canonical, robots, Open Graph)
 * so search engines see the right tags without running JavaScript.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import { env } from '../config/env.js';
import { getSettings } from '../models/Setting.js';
import * as store from './blogStore.js';
import { Category } from '../models/Category.js';
import { siteBase } from '../routes/seo.js';

const esc = (v) => String(v ?? '').replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

const DEFAULT_TITLE = 'Woods Clinic | Flower Medicine & Homeopathy in Chennai';
const DEFAULT_DESC = 'Woods Clinic in Mandavelipakkam, Chennai: Bach flower medicine and homeopathy, with physiotherapy, acupuncture, seed therapy and yoga therapy. Book online or at the clinic.';

const PAGE_META = {
  '/insights': ['Insights: Health Videos', 'Short videos from Dr Mercy Thomas on common health problems and how holistic care can help.'],
  '/clinic': ['Our Clinic', 'Visit Woods Clinic in Mandavelipakkam, Chennai: opening hours, what to expect at your visit and the care available under one roof.'],
  '/about': ['About Woods Clinic', 'Meet Dr Mercy Thomas and learn about our holistic approach to care in Chennai.'],
  '/services': ['Our Services', 'Flower medicine, homeopathy, physiotherapy, acupuncture, seed therapy and yoga therapy at Woods Clinic.'],
  '/services/flower-medicine': ['Flower Medicine (Bach Remedy)', 'Gentle Bach flower remedies for emotional wellbeing, chosen by a certified practitioner at Woods Clinic, Chennai.'],
  '/services/homeopathy': ['Homeopathy', 'A whole-person homeopathic consultation at Woods Clinic, Chennai. Online or at the clinic.'],
  '/services/physiotherapy': ['Physiotherapy', 'Hands-on treatment and exercise for pain and movement at Woods Clinic, Chennai.'],
  '/services/acupuncture': ['Acupuncture & Acupressure', 'Acupuncture and acupressure at Woods Clinic, Chennai, as part of a holistic approach.'],
  '/services/seed-therapy': ['Seed Therapy', 'Needle-free seed therapy on points of the hands and feet at Woods Clinic, Chennai.'],
  '/services/yoga-therapy': ['Yoga Therapy', 'Guided yoga and breathing, adapted to your needs, at Woods Clinic, Chennai.'],
  '/contact': ['Contact & Book an Appointment', 'Call, WhatsApp or visit Woods Clinic in Mandavelipakkam, Chennai, or request an appointment online.'],
  '/privacy-policy': ['Privacy Policy', 'How Woods Clinic collects, uses and protects your personal and health information.'],
  '/terms-and-conditions': ['Terms and Conditions', 'The terms for using the Woods Clinic website, booking appointments and online consultations.'],
  '/blog': ['Health & Wellness Blog', 'Articles on flower medicine, homeopathy, physiotherapy and everyday wellbeing from Woods Clinic.']
};

let template = null;
async function loadTemplate() {
  if (template && env.isProd) return template;
  template = await fs.readFile(env.shellFile, 'utf8');
  return template;
}

async function metaFor(urlPath, s) {
  const base = siteBase(s);
  const clean = urlPath.replace(/\/+$/, '') || '/';
  let title = DEFAULT_TITLE;
  let desc = DEFAULT_DESC;
  let canonical = base + (clean === '/' ? '' : clean);
  let robots = 'index, follow';
  let image = '';
  let type = 'website';
  let status = 200;
  let schema = null; // structured data for Google (FAQ)

  if (/^\/(admin|staff)(\/|$)/.test(clean)) {
    robots = 'noindex, nofollow';
    title = 'Woods Clinic staff area';
  } else if (/^\/feedback(\/|$)/.test(clean)) {
    robots = 'noindex, nofollow';
    title = 'Share your feedback | Woods Clinic';
    desc = 'Tell Woods Clinic about your experience.';
  } else if (/^\/meet(\/|$)/.test(clean)) {
    robots = 'noindex, nofollow';
    title = 'Video consultation | Woods Clinic';
    desc = 'Join your online consultation with Woods Clinic.';
  } else if (PAGE_META[clean]) {
    title = `${PAGE_META[clean][0]} | Woods Clinic`;
    desc = PAGE_META[clean][1];
  } else if (clean.startsWith('/blog/category/')) {
    const cat = await Category.findOne({ slug: clean.split('/')[3] }).lean();
    if (cat) {
      title = `${cat.name} articles | Woods Clinic`;
      desc = cat.description || desc;
      if (!s.categoryIndex) robots = 'noindex, follow';
    } else status = 404;
  } else if (clean.startsWith('/blog/')) {
    const post = await store.getPost(clean.split('/')[2]);
    if (post && post.status === 'Published') {
      title = `${post.seoTitle || post.title} | Woods Clinic`;
      desc = post.seoDesc || post.excerpt || desc;
      canonical = post.canonical || canonical;
      robots = `${post.index ? 'index' : 'noindex'}, ${post.follow ? 'follow' : 'nofollow'}`;
      image = post.cover;
      type = 'article';
      if (post.faq?.length) {
        schema = {
          '@context': 'https://schema.org',
          '@type': 'FAQPage',
          mainEntity: post.faq.map((x) => ({ '@type': 'Question', name: x.q, acceptedAnswer: { '@type': 'Answer', text: x.a } }))
        };
      }
    } else status = 404;
  } else if (clean !== '/') {
    status = 404;
  }
  if (!s.allowBots) robots = 'noindex, nofollow';
  if (status === 404) robots = 'noindex, follow';
  return { title, desc, canonical, robots, image, type, status, schema };
}

export async function renderShell(req, res) {
  const [html, s] = await Promise.all([loadTemplate(), getSettings()]);
  const m = await metaFor(req.path, s);
  const tags = [
    `<title>${esc(m.title)}</title>`,
    `<meta name="description" content="${esc(m.desc)}">`,
    `<meta name="robots" content="${esc(m.robots)}">`,
    m.status === 200 ? `<link rel="canonical" href="${esc(m.canonical)}">` : '',
    `<meta property="og:type" content="${m.type}">`,
    `<meta property="og:title" content="${esc(m.title)}">`,
    `<meta property="og:description" content="${esc(m.desc)}">`,
    `<meta property="og:url" content="${esc(m.canonical)}">`,
    m.image ? `<meta property="og:image" content="${esc(m.image)}">` : '',
    `<meta name="twitter:card" content="${m.image ? 'summary_large_image' : 'summary'}">`,
    m.schema ? `<script type="application/ld+json">${JSON.stringify(m.schema).replace(/</g, '\\u003c')}</script>` : ''
  ].filter(Boolean).join('\n    ');

  // Custom code is added only on public pages, never in the staff area.
  const isStaffArea = /^\/(admin|staff|meet)(\/|$)/.test(req.path);
  const out = html
    .replace(/<title>[\s\S]*?<\/title>/, '')
    .replace('<!--SEO_TAGS-->', tags)
    .replace('<!--HEAD_CODE-->', isStaffArea ? '' : s.headCode || '')
    .replace('<!--BODY_CODE-->', isStaffArea ? '' : s.bodyCode || '')
    .replace('<!--FOOT_CODE-->', isStaffArea ? '' : s.footCode || '');

  res.status(m.status).set('Cache-Control', 'no-cache').type('html').send(out);
}
