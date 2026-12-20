/**
 * Blog posts, stored in MongoDB (the `posts` collection) so the site can run on hosts
 * without a permanent disk, such as Vercel.
 *
 * Posts that were written as Markdown files (content/blog/<slug>.md, YAML front matter)
 * are imported automatically the first time, when the collection is still empty.
 * The article body is still Markdown.
 */
import fs from 'node:fs/promises';
import path from 'node:path';
import matter from 'gray-matter';
import mongoose from 'mongoose';
import { env } from '../config/env.js';
import { isSlug, slugify } from '../utils/slugify.js';
import { HttpError } from '../middleware/errors.js';

const FIELDS = ['title', 'slug', 'category', 'author', 'status', 'excerpt', 'cover', 'coverAlt', 'seoTitle', 'seoDesc', 'keyword', 'canonical', 'index', 'follow', 'sitemap', 'toc', 'faq', 'publishedAt', 'updatedAt', 'createdAt'];

const postSchema = new mongoose.Schema(
  {
    slug: { type: String, required: true, unique: true, maxlength: 120 },
    title: { type: String, required: true, maxlength: 200 },
    category: { type: String, default: '', index: true },
    author: String,
    status: { type: String, enum: ['Published', 'Draft'], default: 'Draft', index: true },
    excerpt: String,
    cover: String,
    coverAlt: String,
    seoTitle: String,
    seoDesc: String,
    keyword: String,
    canonical: String,
    index: { type: Boolean, default: true },
    follow: { type: Boolean, default: true },
    sitemap: { type: Boolean, default: true },
    toc: { type: Boolean, default: true },
    faq: [{ _id: false, q: String, a: String }],
    content: { type: String, default: '' },
    publishedAt: Date,
    createdAt: Date,
    updatedAt: Date
  },
  { versionKey: false }
);
export const Post = mongoose.models.Post || mongoose.model('Post', postSchema);

/** FAQ entries: [{ q, a }] with empty rows dropped. */
export function cleanFaq(list) {
  return (Array.isArray(list) ? list : [])
    .map((x) => ({ q: String(x?.q ?? '').trim().slice(0, 300), a: String(x?.a ?? '').trim().slice(0, 3000) }))
    .filter((x) => x.q && x.a)
    .slice(0, 40);
}

const iso = (d) => (d ? new Date(d).toISOString() : null);

function normalise(data, content, slugFallback) {
  return {
    title: String(data.title || '').trim(),
    slug: data.slug && isSlug(data.slug) ? data.slug : slugFallback,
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
    publishedAt: iso(data.publishedAt),
    createdAt: iso(data.createdAt),
    updatedAt: iso(data.updatedAt),
    content: content || ''
  };
}
const fromDoc = (d) => normalise(d, d.content, d.slug);

// ---- One-time import of Markdown files (read only; works on Vercel too)
let imported = null;
function ensureImported() {
  if (!imported) imported = importMarkdownFiles().catch((e) => { imported = null; throw e; });
  return imported;
}
async function importMarkdownFiles() {
  if (await Post.estimatedDocumentCount()) return;
  let names = [];
  try { names = (await fs.readdir(env.blogDir)).filter((n) => n.endsWith('.md')); } catch { return; }
  for (const name of names) {
    const slug = name.slice(0, -3);
    if (!isSlug(slug)) continue;
    try {
      const { data, content } = matter(await fs.readFile(path.join(env.blogDir, name), 'utf8'));
      const p = normalise(data, content.trim(), slug);
      await Post.updateOne({ slug: p.slug }, { $setOnInsert: p }, { upsert: true });
      console.log(`[blog] imported ${name}`);
    } catch (e) {
      console.warn(`[blog] could not import ${name}: ${e.message}`);
    }
  }
}

export function invalidate() { /* kept for compatibility: posts are read fresh from the database */ }

export async function listPosts({ status, category, includeContent = false } = {}) {
  await ensureImported();
  const filter = {};
  if (status) filter.status = status;
  if (category) filter.category = category;
  const docs = await Post.find(filter, includeContent ? undefined : { content: 0 }).lean();
  return docs
    .map((d) => ({ ...fromDoc(d), ...(includeContent ? {} : { content: undefined }) }))
    .sort((a, b) => new Date(b.publishedAt || b.updatedAt || 0) - new Date(a.publishedAt || a.updatedAt || 0));
}

export async function getPost(slug) {
  if (!isSlug(slug)) return null;
  await ensureImported();
  const d = await Post.findOne({ slug }).lean();
  return d ? fromDoc(d) : null;
}

/**
 * Creates or updates a post. `originalSlug` is the current slug when editing
 * (the post moves to the new address if the slug changes).
 */
export async function savePost(input, { originalSlug } = {}) {
  await ensureImported();
  const title = String(input.title || '').trim();
  if (!title) throw new HttpError(400, 'Please add a title.');
  const slug = slugify(input.slug) || slugify(title);
  if (!slug || !isSlug(slug)) throw new HttpError(400, 'Please add a URL slug (lowercase letters, numbers and dashes).');

  const existing = originalSlug ? await getPost(originalSlug) : null;
  if (originalSlug && !existing) throw new HttpError(404, 'Post not found.');
  if (slug !== originalSlug && (await Post.exists({ slug }))) throw new HttpError(409, 'Another post already uses this URL slug.');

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
    String(input.content ?? existing?.content ?? '').trim(),
    slug
  );

  if (originalSlug && originalSlug !== slug) {
    await Post.deleteOne({ slug: originalSlug });
    await Post.create(post);
  } else {
    await Post.replaceOne({ slug }, post, { upsert: true });
  }
  return post;
}

export async function deletePost(slug) {
  const post = await getPost(slug);
  if (!post) throw new HttpError(404, 'Post not found.');
  await Post.deleteOne({ slug });
  return post;
}

export async function countByCategory(name) {
  await ensureImported();
  return Post.countDocuments({ category: name });
}

export async function renameCategory(oldName, newName) {
  await ensureImported();
  await Post.updateMany({ category: oldName }, { $set: { category: newName, updatedAt: new Date() } });
}
