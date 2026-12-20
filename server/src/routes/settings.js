import { Router } from 'express';
import { Setting, getSettings, clearSettingsCache, defaultRobots } from '../models/Setting.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { buildSitemapEntries } from './seo.js';

const router = Router();
router.use(requireAuth, requirePermission('settings'));

const BOOL = ['autoSitemap', 'pingGoogle', 'allowBots', 'extNofollow', 'extNewTab', 'categoryIndex'];
const TEXT = { domain: 200, robotsTxt: 10000, headCode: 20000, bodyCode: 20000, footCode: 20000 };

router.get('/', asyncHandler(async (req, res) => {
  const s = await getSettings();
  res.json({ settings: s, defaultRobots: defaultRobots(s) });
}));

router.put('/', asyncHandler(async (req, res) => {
  const b = req.body || {};
  const update = {};
  for (const k of BOOL) if (k in b) update[k] = Boolean(b[k]);
  for (const [k, max] of Object.entries(TEXT)) if (k in b) update[k] = String(b[k] ?? '').slice(0, max);
  if (update.domain) update.domain = update.domain.replace(/^https?:\/\//, '').replace(/\/+$/, '').trim();
  const s = await Setting.findOneAndUpdate({ key: 'site' }, { $set: update }, { new: true, upsert: true }).lean();
  clearSettingsCache();
  res.json({ settings: s, defaultRobots: defaultRobots(s) });
}));

router.get('/sitemap-preview', asyncHandler(async (req, res) => {
  const s = await getSettings();
  res.json({ entries: await buildSitemapEntries(s) });
}));

export default router;
