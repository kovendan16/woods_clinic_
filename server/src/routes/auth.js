import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import rateLimit from 'express-rate-limit';
import { User } from '../models/User.js';
import { asyncHandler } from '../middleware/errors.js';
import { clearSession, issueSession, requireAuth } from '../middleware/auth.js';
import { sendMail } from '../utils/mailer.js';
import { issueChallenge, unseal } from '../services/sealed.js';

const router = Router();

const keyLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 120, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many requests. Please wait a few minutes.' } });

/** Public key + one-time nonce for encrypting a password in the browser. */
router.get('/login-key', keyLimiter, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await issueChallenge());
}));

// Passwords arrive encrypted ({ sealed }); plain ones are refused in production.
router.use(unseal((b) => Boolean(b.password || b.currentPassword || b.newPassword)));

const loginLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 20, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many sign-in attempts. Please wait 15 minutes and try again.' } });

const CODE_MINUTES = 10;
const MAX_CODE_ATTEMPTS = 5;

const clean = (v) => String(v || '').trim();

async function findWithPassword(email) {
  return User.findOne({ email: clean(email).toLowerCase() }).select('+passwordHash +loginCodeHash +loginCodeExpires +loginCodeAttempts');
}

/** Staff login: doctors, reception, editors. Admins use /admin/login. */
router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await findWithPassword(email);
  const ok = user && (await user.checkPassword(String(password || '')));
  if (!ok || !user.active) return res.status(401).json({ error: 'Email or password is not correct.' });
  if (user.role === 'admin') return res.status(403).json({ error: 'Admins sign in on the admin login page.', adminLogin: true });
  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, user);
  res.json({ user: user.toPublic() });
}));

/** Admin login, step 1: check password, then send a 6-digit code. */
router.post('/admin/login', loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await findWithPassword(email);
  const ok = user && (await user.checkPassword(String(password || '')));
  if (!ok || !user.active || user.role !== 'admin') {
    return res.status(401).json({ error: 'Email or password is not correct.' });
  }
  const code = String(crypto.randomInt(0, 1_000_000)).padStart(6, '0');
  user.loginCodeHash = await bcrypt.hash(code, 10);
  user.loginCodeExpires = new Date(Date.now() + CODE_MINUTES * 60 * 1000);
  user.loginCodeAttempts = 0;
  await user.save();
  await sendMail({
    to: user.email,
    subject: 'Your Woods Clinic admin sign-in code',
    text: `Your sign-in code is ${code}. It expires in ${CODE_MINUTES} minutes.\nIf you did not try to sign in, change your password.`
  });
  res.json({ codeSent: true, email: user.email.replace(/^(.).*(@.*)$/, '$1•••$2') });
}));

/** Admin login, step 2: check the code and start the session. */
router.post('/admin/verify', loginLimiter, asyncHandler(async (req, res) => {
  const { email, code } = req.body || {};
  const user = await findWithPassword(email);
  if (!user || user.role !== 'admin' || !user.active || !user.loginCodeHash || !user.loginCodeExpires) {
    return res.status(401).json({ error: 'Please sign in again.' });
  }
  if (user.loginCodeExpires < new Date() || user.loginCodeAttempts >= MAX_CODE_ATTEMPTS) {
    user.loginCodeHash = undefined;
    user.loginCodeExpires = undefined;
    await user.save();
    return res.status(401).json({ error: 'The code has expired. Please sign in again.' });
  }
  const match = await bcrypt.compare(clean(code), user.loginCodeHash);
  if (!match) {
    user.loginCodeAttempts += 1;
    await user.save();
    return res.status(401).json({ error: 'The code is not correct.' });
  }
  user.loginCodeHash = undefined;
  user.loginCodeExpires = undefined;
  user.loginCodeAttempts = 0;
  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, user);
  res.json({ user: user.toPublic() });
}));

router.post('/logout', (req, res) => {
  clearSession(res);
  res.json({ ok: true });
});

router.get('/me', requireAuth, (req, res) => res.json({ user: req.user.toPublic() }));

router.post('/change-password', requireAuth, asyncHandler(async (req, res) => {
  const { currentPassword, newPassword } = req.body || {};
  const user = await User.findById(req.user._id).select('+passwordHash');
  if (!(await user.checkPassword(String(currentPassword || '')))) {
    return res.status(400).json({ error: 'Your current password is not correct.' });
  }
  if (String(newPassword || '').length < 10) return res.status(400).json({ error: 'Use at least 10 characters for the new password.' });
  await user.setPassword(String(newPassword));
  await user.save();
  res.json({ ok: true });
}));

export default router;
