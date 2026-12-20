/**
 * First-run setup for an empty database (e.g. a new MongoDB Atlas database on Vercel):
 * creates the admin from ADMIN_EMAIL / ADMIN_PASSWORD and the starter blog categories.
 * Does nothing once any account exists.
 */
import { User } from './models/User.js';
import { Category } from './models/Category.js';

const CATEGORIES = [
  ['Flower Medicine', 'flower-medicine', 'Articles on Bach flower remedies and emotional wellbeing.'],
  ['Homeopathy', 'homeopathy', 'What to expect from homeopathic care.'],
  ['Physiotherapy', 'physiotherapy', 'Exercises and advice for pain and movement.'],
  ['Acupuncture', 'acupuncture', 'Acupuncture, acupressure and seed therapy.'],
  ['Lifestyle', 'lifestyle', 'Sleep, food and everyday habits.']
];

export async function ensureAdmin() {
  if (await User.exists({})) return;
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 10) {
    console.warn('[setup] No accounts yet. Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) to create the admin.');
    return;
  }
  const admin = new User({ name: process.env.ADMIN_NAME || 'Admin', email, role: 'admin' });
  await admin.setPassword(password);
  try {
    await admin.save();
    console.log(`[setup] created admin ${email}`);
  } catch (e) {
    if (e.code !== 11000) throw e; // another server copy created it at the same moment
  }
  if (!(await Category.exists({}))) {
    for (const [i, [name, slug, description]] of CATEGORIES.entries()) {
      await Category.updateOne({ slug }, { $setOnInsert: { name, slug, description, order: i } }, { upsert: true });
    }
    console.log('[setup] blog categories ready');
  }
}
