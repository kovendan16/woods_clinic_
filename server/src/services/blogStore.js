/**
 * Blog posts are stored as Markdown files in a folder (not in MongoDB):
 *   content/blog/<slug>.md
 * Each file has YAML front matter for the title, category, SEO fields, etc.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import { env } from '../config/env.js';
import { isSlug, slugify } from '../utils/slugify.js';
import { HttpError } from '../middleware/errors.js';

const DIR = env.blogDir;
const FIELDS = ['title', 'slug', 'category', 'author', 'status', 'excerpt', 'cover', 'coverAlt', 'seoTitle', 'seoDesc', 'keyword', 'canonical', 'index', 'follow', 'sitemap', 'toc', 'faq', 'publishedAt', 'updatedAt', 'createdAt'];

/** FAQ entries: [{ q, a }] with empty rows dropped. */
export function cleanFaq(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => ({ q: String(x?.q ?? '').trim().slice(0, 300), a: String(x?.a ?? '').trim().slice(0, 3000) }))
    .filter((x) => x.q && x.a)
    .slice(0, 40);
}

let cache = null; // array of posts (with content)

async function ensureDir() {
  await fs.mkdir(DIR, { recursive: true });
}

function fileFor(slug) {
  if (!isSlug(slug)) throw new HttpError(400, 'The URL slug can only use lowercase letters, numbers and dashes.');
  const file = path.join(DIR, `${slug}.md`);
  // Defence in depth: never leave the blog folder
  if (path.dirname(file) !== path.resolve(DIR)) throw new HttpError(400, 'Invalid slug.');
  return file;
}

function normalise(data, content, slugFromFile) {
  return {
    title: String(data.title || '').trim(),
    slug: data.slug && isSlug(data.slug) ? data.slug : slugFromFile,
    category: data.category || '',
    author: data.author || 'Woods Clinic',
    status: data.status === 'Published' ? 'Published' : 'Draft',
    excerpt: data.excerpt || '',
    cover: data.cover || '',
    coverAlt: data.coverAlt || '',
    seoTitle: data.seoTitle || '',
    seoDesc: data.seoDesc || '',
    keyword: data.keyword || '',
    canonical: data.canonical || '',
    index: data.index !== false,
    follow: data.follow !== false,
    sitemap: data.sitemap !== false,
    toc: data.toc !== false, // table of contents on by default
    faq: cleanFaq(data.faq),
    publishedAt: data.publishedAt ? new Date(data.publishedAt).toISOString() : null,
    createdAt: data.createdAt ? new Date(data.createdAt).toISOString() : null,
    updatedAt: data.updatedAt ? new Date(data.updatedAt).toISOString() : null,
    content: content || ''
  };
}

async function loadAll() {
  if (cache) return cache;
  await ensureDir();
  const names = (await fs.readdir(DIR)).filter((n) => n.endsWith('.md'));
  const posts = [];
  for (const name of names) {
    const slug = name.slice(0, -3);
    if (!isSlug(slug)) continue;
    try {
      const raw = await fs.readFile(path.join(DIR, name), 'utf8');
      const { data, content } = matter(raw);
      posts.push(normalise(data, content.trim(), slug));
    } catch (e) {
      console.warn(`[blog] could not read ${name}: ${e.message}`);
    }
  }
  posts.sort((a, b) => new Date(b.publishedAt || b.updatedAt || 0) - new Date(a.publishedAt || a.updatedAt || 0));
  cache = posts;
  return cache;
}

export function invalidate() {
  cache = null;
}

export async function listPosts({ status, category, includeContent = false } = {}) {
  const all = await loadAll();
  return all
    .filter((p) => (!status || p.status === status) && (!category || p.category === category))
    .map((p) => (includeContent ? { ...p } : { ...p, content: undefined }));
}

export async function getPost(slug) {
  if (!isSlug(slug)) return null;
  const all = await loadAll();
  return all.find((p) => p.slug === slug) || null;
}

async function writeFileAtomic(file, text) {
  const tmp = `${file}.${process.pid}.${Date.now()}.tmp`;
  await fs.writeFile(tmp, text, 'utf8');
  await fs.rename(tmp, file);
}

/**
 * Creates or updates a post. `originalSlug` is the current slug when editing
 * (the file is renamed if the slug changes).
 */
export async function savePost(input, { originalSlug } = {}) {
  await ensureDir();
  const title = String(input.title || '').trim();
  if (!title) throw new HttpError(400, 'Please add a title.');
  const slug = slugify(input.slug) || slugify(title);
  if (!slug) throw new HttpError(400, 'Please add a URL slug.');

  const existing = originalSlug ? await getPost(originalSlug) : null;
  if (originalSlug && !existing) throw new HttpError(404, 'Post not found.');
  if (slug !== originalSlug && (await getPost(slug))) throw new HttpError(409, 'Another post already uses this URL slug.');

  const now = new Date().toISOString();
  const status = input.status === 'Published' ? 'Published' : 'Draft';
  const post = normalise(
    {
      ...existing,
      ...Object.fromEntries(FIELDS.filter((k) => k in input).map((k) => [k, input[k]])),
      title,
      slug,
      status,
      createdAt: existing?.createdAt || now,
      updatedAt: now,
      publishedAt: status === 'Published' ? (input.publishedAt || existing?.publishedAt || now) : (existing?.publishedAt || null)
    },
    String(input.content ?? existing?.content ?? ''),
    slug
  );

  const front = Object.fromEntries(FIELDS.map((k) => [k, post[k] ?? '']).filter(([, v]) => v !== null));
  const text = matter.stringify(`${post.content.trim()}\n`, front);
  await writeFileAtomic(fileFor(slug), text);
  if (originalSlug && originalSlug !== slug) {
    await fs.rm(fileFor(originalSlug), { force: true });
  }
  invalidate();
  return post;
}

export async function deletePost(slug) {
  const post = await getPost(slug);
  if (!post) throw new HttpError(404, 'Post not found.');
  await fs.rm(fileFor(slug), { force: true });
  invalidate();
  return post;
}

export async function countByCategory(name) {
  const all = await loadAll();
  return all.filter((p) => p.category === name).length;
}

export async function renameCategory(oldName, newName) {
  const all = await loadAll();
  for (const p of all.filter((x) => x.category === oldName)) {
    await savePost({ ...p, category: newName }, { originalSlug: p.slug });
  }
}
