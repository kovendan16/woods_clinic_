/**
 * Site owner only: sets a new password for an admin account when no other admin can do it
 * (admin accounts cannot use "Forgot password?" on the website).
 *
 *   1. In server/.env set ADMIN_EMAIL (the admin's sign-in email) and ADMIN_PASSWORD (the new one, 10+ characters).
 *   2. Run: npm run reset-admin
 *   3. Remove ADMIN_PASSWORD from .env again afterwards.
 */
import mongoose from 'mongoose';
import { connectDB } from './config/db.js';
import { User } from './models/User.js';
import { PasswordReset } from './models/PasswordReset.js';

async function run() {
  await connectDB();
  const email = (process.env.ADMIN_EMAIL || '').toLowerCase().trim();
  const password = process.env.ADMIN_PASSWORD || '';
  if (!email || password.length < 10) throw new Error('Set ADMIN_EMAIL and ADMIN_PASSWORD (10+ characters) in server/.env first.');

  const admin = await User.findOne({ email, role: 'admin' });
  if (!admin) throw new Error(`No admin account with the email ${email}.`);
  await admin.setPassword(password);
  admin.failedLogins = 0; // also unlocks it after too many wrong passwords
  admin.lockedUntil = undefined;
  admin.active = true;
  await admin.save();
  await PasswordReset.updateMany({ user: admin._id, status: 'pending' }, { status: 'done', handledBy: 'reset-admin script', handledAt: new Date() });
  console.log(`[reset-admin] new password set for ${email}. Remove ADMIN_PASSWORD from server/.env now.`);
}

run()
  .catch((e) => { console.error('[reset-admin]', e.message); process.exitCode = 1; })
  .finally(() => mongoose.disconnect());
