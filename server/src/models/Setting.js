import mongoose from 'mongoose';

/** One document holds all site-wide SEO settings. */
const settingSchema = new mongoose.Schema(
  {
    key: { type: String, default: 'site', unique: true },
    domain: { type: String, default: 'woodsclinic.online', trim: true, maxlength: 200 },
    autoSitemap: { type: Boolean, default: true },
    pingGoogle: { type: Boolean, default: true },
    allowBots: { type: Boolean, default: true },
    robotsTxt: { type: String, default: '', maxlength: 10000 },
    extNofollow: { type: Boolean, default: true },
    extNewTab: { type: Boolean, default: true },
    categoryIndex: { type: Boolean, default: true },
    headCode: { type: String, default: '', maxlength: 20000 },
    bodyCode: { type: String, default: '', maxlength: 20000 },
    footCode: { type: String, default: '', maxlength: 20000 },
    // Blog page hero banner (empty = the built-in clinic photo)
    blogHeroImage: { type: String, default: '', maxlength: 500 },
    blogHeroAlt: { type: String, default: '', maxlength: 200 },
    // Clinic's Google Meet room, added as the backup link to every new video consultation
    meetBackup: { type: String, default: '', trim: true, maxlength: 300 }
  },
  { timestamps: true }
);

export const Setting = mongoose.model('Setting', settingSchema);

export function defaultRobots(s) {
  const base = `https://${(s.domain || 'woodsclinic.online').replace(/^https?:\/\//, '').replace(/\/+$/, '')}`;
  if (!s.allowBots) return 'User-agent: *\nDisallow: /';
  return `User-agent: *\nAllow: /\nDisallow: /admin\nDisallow: /staff\nDisallow: /meet\nDisallow: /api/\n\nSitemap: ${base}/sitemap.xml`;
}

let cache = null;

export async function getSettings() {
  if (cache) return cache;
  let s = await Setting.findOne({ key: 'site' }).lean();
  if (!s) {
    const doc = await Setting.create({ key: 'site' });
    doc.robotsTxt = defaultRobots(doc);
    await doc.save();
    s = doc.toObject();
  }
  cache = s;
  return s;
}

export function clearSettingsCache() {
  cache = null;
}
