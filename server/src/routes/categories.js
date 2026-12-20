import { Router } from 'express';
import { Category } from '../models/Category.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { slugify } from '../utils/slugify.js';
import * as store from '../services/blogStore.js';

const router = Router();

router.get('/', asyncHandler(async (req, res) => {
  const cats = await Category.find().sort({ order: 1, name: 1 }).lean();
  const posts = await store.listPosts({});
  res.json({
    items: cats.map((c) => ({
      id: c._id, name: c.name, slug: c.slug, description: c.description,
      count: posts.filter((p) => p.category === c.name).length,
      published: posts.filter((p) => p.category === c.name && p.status === 'Published').length
    }))
  });
}));

router.use(requireAuth, requirePermission('categories'));

router.post('/', asyncHandler(async (req, res) => {
  const name = String(req.body?.name || '').trim().slice(0, 80);
  if (!name) throw new HttpError(400, 'Please add a category name.');
  const slug = slugify(req.body?.slug) || slugify(name);
  const cat = await Category.create({ name, slug, description: String(req.body?.description || '').slice(0, 300) });
  res.status(201).json({ item: cat });
}));

router.put('/:id', asyncHandler(async (req, res) => {
  const cat = await Category.findById(req.params.id);
  if (!cat) throw new HttpError(404, 'Category not found.');
  const oldName = cat.name;
  if (req.body?.name !== undefined) cat.name = String(req.body.name).trim().slice(0, 80);
  if (req.body?.slug !== undefined) cat.slug = slugify(req.body.slug) || slugify(cat.name);
  if (req.body?.description !== undefined) cat.description = String(req.body.description).slice(0, 300);
  await cat.save();
  if (oldName !== cat.name) await store.renameCategory(oldName, cat.name);
  res.json({ item: cat });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const cat = await Category.findById(req.params.id);
  if (!cat) throw new HttpError(404, 'Category not found.');
  const n = await store.countByCategory(cat.name);
  if (n > 0) throw new HttpError(409, `This category still has ${n} post${n > 1 ? 's' : ''}. Move them to another category first.`);
  await cat.deleteOne();
  res.json({ ok: true });
}));

export default router;
