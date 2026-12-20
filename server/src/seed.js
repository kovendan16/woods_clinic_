/**
 * Creates the first admin (from .env) and the starter blog categories.
 * Safe to run more than once.
 */
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { Category } from './models/Category.js';
import { getSettings } from './models/Setting.js';

const CATEGORIES = [
  ['Flower Medicine', 'flower-medicine', 'Articles on Bach flower remedies and emotional wellbeing.'],
  ['Homeopathy', 'homeopathy', 'What to expect from homeopathic care.'],
  ['Physiotherapy', 'physiotherapy', 'Exercises and advice for pain and movement.'],
  ['Acupuncture', 'acupuncture', 'Acupuncture, acupressure and seed therapy.'],
  ['Lifestyle', 'lifestyle', 'Sleep, food and everyday habits.']
];

async function run() {
  await connectDB();

  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 10) {
    throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) in server/.env first.');
  }
  let admin = await User.findOne({ email });
  if (admin) {
    console.log(`[seed] admin ${email} already exists`);
  } else {
    admin = new User({ name: process.env.ADMIN_NAME || 'Admin', email, role: 'admin' });
    await admin.setPassword(password);
    await admin.save();
    console.log(`[seed] created admin ${email}`);
  }

  for (const [i, [name, slug, description]] of CATEGORIES.entries()) {
    await Category.updateOne({ slug }, { $setOnInsert: { name, slug, description, order: i } }, { upsert: true });
  }
  console.log('[seed] categories ready');

  await getSettings();
  console.log('[seed] settings ready');
}

run()
  .catch((e) => {
    console.error('[seed] failed:', e.message);
    process.exitCode = 1;
  })
  .finally(() => mongoose.disconnect());
