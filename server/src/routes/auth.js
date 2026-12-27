import { Router } from 'express';
import crypto from 'node:crypto';
import bcrypt from 'bcryptjs';
import { forgotLimiter, loginKeyLimiter, loginLimiter } from '../middleware/rateLimits.js';
import { User } from '../models/User.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { clearSession, issueSession, requireAuth } from '../middleware/auth.js';
import { sendMail } from '../utils/mailer.js';
import { LoginRequest } from '../models/LoginRequest.js';
import { PasswordReset } from '../models/PasswordReset.js';
import { notify } from '../models/Notification.js';
import { stripTags } from '../middleware/security.js';
import { env } from '../config/env.js';
import { issueChallenge, unseal } from '../services/sealed.js';

const router = Router();

/** Public key + one-time nonce for encrypting a password in the browser. */
router.get('/login-key', loginKeyLimiter, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  res.json(await issueChallenge());
}));

// Passwords arrive encrypted ({ sealed }); plain ones are refused in production.
router.use(unseal((b) => Boolean(b.password || b.currentPassword || b.newPassword)));


const clean = (v) => String(v || '').trim();

async function findWithPassword(email) {
  return User.findOne({ email: clean(email).toLowerCase() }).select('+passwordHash +failedLogins +lockedUntil');
}

// Brute force: after 5 wrong passwords in a row the account is locked for 15 minutes,
// whichever device or IP address the attempts come from (the IP limit alone would not stop that).
const MAX_FAILED = 5;
const LOCK_MINUTES = 15;
let dummyHash = null; // checked for unknown emails, so a wrong email takes as long as a wrong password

async function passwordOk(user, password) {
  const plain = String(password || '');
  if (!user) {
    dummyHash = dummyHash || bcrypt.hash(crypto.randomUUID(), 12);
    await bcrypt.compare(plain, await dummyHash);
    return false;
  }
  if (user.lockedUntil && user.lockedUntil > new Date()) {
    const mins = Math.ceil((user.lockedUntil - Date.now()) / 60000);
    throw new HttpError(429, `Too many wrong passwords. For safety this account is locked for ${mins} more minute${mins === 1 ? '' : 's'}. Please try again later.`);
  }
  if (await user.checkPassword(plain)) {
    user.failedLogins = 0;
    user.lockedUntil = undefined;
    return true;
  }
  user.failedLogins = (user.failedLogins || 0) + 1;
  if (user.failedLogins >= MAX_FAILED) {
    user.failedLogins = 0;
    user.lockedUntil = new Date(Date.now() + LOCK_MINUTES * 60 * 1000);
  }
  await user.save();
  return false;
}

/** Staff login: doctors, reception, editors. Admins use /admin/login. */
router.post('/login', loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await findWithPassword(email);
  const ok = await passwordOk(user, password);
  if (!ok || !user.active) return res.status(401).json({ error: 'Email or password is not correct.' });
  if (user.role === 'admin') return res.status(403).json({ error: 'Admins sign in on the admin login page.', adminLogin: true });
  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, user);
  res.json({ user: user.toPublic() });
}));

function ipOf(req) {
  const raw = String(req.ip || '').replace(/^::ffff:/, '').slice(0, 80);
  return raw === '::1' || raw === '127.0.0.1' ? `${raw} (this computer)` : raw || 'unknown';
}

/**
 * Staff "Forgot password?": a short message (name, how to reach them) goes to the admin dashboard
 * (bell, push and the Staff page), where the admin picks the account and sets a new password.
 * If the email typed on the sign-in form matches an account, the request is linked to it.
 * The answer is always the same, so the form cannot be used to find out who works at the clinic.
 */
/**
 * Finds the staff account a message is about: an email written in it, else the full name, else a first
 * name that only one person has. Returns null when unsure, so the admin picks the account.
 */
async function userFromMessage(note) {
  const text = ` ${note.toLowerCase().replace(/[^a-z0-9@._+-]+/g, ' ')} `;
  const users = await User.find({ active: true }).select('name email').lean();
  const byEmail = users.find((u) => text.includes(` ${u.email} `));
  if (byEmail) return User.findById(byEmail._id);
  const words = (n) => n.toLowerCase().replace(/^(dr|mr|mrs|ms|miss)\.?\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
  const full = users.filter((u) => words(u.name).length > 2 && text.includes(` ${words(u.name)} `));
  if (full.length === 1) return User.findById(full[0]._id);
  const first = users.filter((u) => { const w = words(u.name).split(' ')[0]; return w.length > 2 && text.includes(` ${w} `); });
  return first.length === 1 ? User.findById(first[0]._id) : null;
}

router.post('/forgot-password', forgotLimiter, asyncHandler(async (req, res) => {
  const txt = (v, n) => stripTags(typeof v === 'string' ? v : '').trim().slice(0, n);
  const who = txt(req.body?.who, 200); // email or name, as the staff member typed it
  const note = txt(req.body?.note, 500);
  if (who.length < 2) throw new HttpError(400, 'Please enter your email or your name.');
  let user = null;
  let matchedBy;
  if (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(who)) {
    user = await User.findOne({ email: who.toLowerCase(), active: true });
    if (user) matchedBy = 'email';
  } else {
    const norm = (n) => n.toLowerCase().replace(/^(dr|mr|mrs|ms|miss)\.?\s+/, '').replace(/[^a-z0-9]+/g, ' ').trim();
    const same = (await User.find({ active: true }).select('name').lean()).filter((u) => norm(u.name) === norm(who));
    if (same.length === 1) { user = await User.findById(same[0]._id); matchedBy = 'name'; }
  }
  if (!user) { user = await userFromMessage(`${who} ${note}`); if (user) matchedBy = 'message'; }
  const device = deviceName(req.get('user-agent'));
  if (user) await PasswordReset.updateMany({ user: user._id, status: 'pending' }, { status: 'dismissed', handledBy: 'Replaced by a newer request', handledAt: new Date() });
  const r = await PasswordReset.create({ user: user?._id, matchedBy, who, note: note || undefined, ip: ipOf(req), device });
  await notify({
    type: 'password', perm: 'staff', actor: user?.name || who,
    link: user ? `/admin/staff?reset=${user._id}` : `/admin/staff?request=${r._id}`,
    title: user ? `${user.name} forgot their password` : `Forgot password request: ${who}`,
    body: note ? `"${note}"` : user ? `${user.email} asked for a new password` : 'No account matched what they typed. Pick the account on the Staff page.'
  });
  res.json({ ok: true });
}));

// ---- Admin sign-in: password, then approval by email (instead of a 6-digit code)
const APPROVE_MINUTES = 10;
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const sameHash = (a, b) => a.length === b.length && crypto.timingSafeEqual(Buffer.from(a), Buffer.from(b));
const maskEmail = (e) => e.replace(/^(.).*(@.*)$/, '$1•••$2');

/** "Chrome on Windows" from the browser's user agent. */
function deviceName(ua = '') {
  const browser = /Edg\//.test(ua) ? 'Edge' : /OPR\/|Opera/.test(ua) ? 'Opera' : /SamsungBrowser/.test(ua) ? 'Samsung Internet'
    : /Firefox\//.test(ua) ? 'Firefox' : /Chrome\//.test(ua) ? 'Chrome' : /Safari\//.test(ua) ? 'Safari' : 'A browser';
  const os = /iPhone|iPad/.test(ua) ? (/iPad/.test(ua) ? 'iPad' : 'iPhone') : /Android/.test(ua) ? 'Android' : /Windows/.test(ua) ? 'Windows'
    : /Mac OS X/.test(ua) ? 'Mac' : /Linux/.test(ua) ? 'Linux' : 'an unknown device';
  return `${browser} on ${os}`;
}

/**
 * Address used in the approval email. Never taken from the request's Host header (anyone can fake it
 * to send the admin a link to another site). If SITE_URL was left at localhost on Vercel, Vercel's own
 * production address is used.
 */
function siteForLinks() {
  if (env.isProd && /localhost|127\.0\.0\.1/.test(env.siteUrl) && process.env.VERCEL_PROJECT_PRODUCTION_URL) {
    return `https://${process.env.VERCEL_PROJECT_PRODUCTION_URL}`;
  }
  return env.siteUrl;
}

const esc = (v) => String(v).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
const fmtTime = (d) => d.toLocaleString('en-IN', { timeZone: 'Asia/Kolkata', dateStyle: 'medium', timeStyle: 'short' });

/** Step 1: check the password, then email the admin an approval link. The browser waits with its key. */
router.post('/admin/login', loginLimiter, asyncHandler(async (req, res) => {
  const { email, password } = req.body || {};
  const user = await findWithPassword(email);
  const ok = await passwordOk(user, password);
  if (!ok || !user.active || user.role !== 'admin') {
    if (ok && user.role !== 'admin') await user.save();
    return res.status(401).json({ error: 'Email or password is not correct.' });
  }
  await user.save(); // clears the wrong-password count

  // Only one waiting sign-in at a time: a new one cancels the old links.
  await LoginRequest.deleteMany({ user: user._id, status: 'pending' });
  const token = crypto.randomBytes(32).toString('base64url');
  const key = crypto.randomBytes(32).toString('base64url');
  const device = deviceName(req.get('user-agent'));
  const ip = ipOf(req);
  const reqDoc = await LoginRequest.create({
    user: user._id, tokenHash: sha(token), keyHash: sha(key), ip, device,
    expiresAt: new Date(Date.now() + APPROVE_MINUTES * 60 * 1000)
  });

  const link = `${siteForLinks()}/admin/approve?r=${reqDoc._id}&t=${token}`;
  const when = fmtTime(new Date());
  await sendMail({
    to: user.email,
    subject: `Approve admin sign-in from IP ${ip}`,
    text: `Someone just entered your admin password.\n\nIP ADDRESS: ${ip}\nWhen: ${when}\nDevice: ${device}\n\nWas this you? Open this link to approve or deny the sign-in (it expires in ${APPROVE_MINUTES} minutes):\n${link}\n\nIf this was not you, choose Deny and change your password straight away.`,
    html: `<div style="font-family:Arial,sans-serif;max-width:520px;margin:auto;color:#1F3A1F">
  <h2 style="margin:0 0 12px">Approve admin sign-in?</h2>
  <p>Someone just entered your Woods Clinic admin password.</p>
  <div style="margin:16px 0;padding:14px 18px;border-radius:14px;background:#EEF7E4;border:1px solid #C9E3B0">
    <div style="font-size:12px;letter-spacing:.08em;text-transform:uppercase;color:#4A6B4A">Signing in from IP address</div>
    <div style="font-size:24px;font-weight:bold;font-family:Consolas,monospace;color:#1F3A1F;margin-top:4px">${esc(ip)}</div>
    <div style="font-size:13px;color:#4A6B4A;margin-top:4px">The sign-in page shows the same IP address. Approve only if they match.</div>
  </div>
  <table style="border-collapse:collapse;margin:12px 0;font-size:14px">
    <tr><td style="padding:4px 16px 4px 0;color:#666">When</td><td><b>${esc(when)}</b></td></tr>
    <tr><td style="padding:4px 16px 4px 0;color:#666">Device</td><td><b>${esc(device)}</b></td></tr>
  </table>
  <p style="margin:20px 0">
    <a href="${esc(link)}&d=approve" style="background:#2E6B2E;color:#fff;padding:12px 22px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block;margin:0 8px 8px 0">Yes, it's me: Approve</a>
    <a href="${esc(link)}&d=deny" style="background:#fff;color:#B3261E;border:2px solid #B3261E;padding:10px 20px;border-radius:999px;text-decoration:none;font-weight:bold;display:inline-block">No, deny</a>
  </p>
  <p style="font-size:13px;color:#666">The link expires in ${APPROVE_MINUTES} minutes and works once. If this was not you, choose <b>Deny</b> and change your password straight away.</p>
</div>`
  });
  res.json({ pending: true, request: String(reqDoc._id), key, email: maskEmail(user.email), ip, device, expiresIn: APPROVE_MINUTES * 60 });
}));

async function findRequest(id) {
  if (!/^[a-f0-9]{24}$/i.test(String(id || ''))) return null;
  const r = await LoginRequest.findById(id);
  return r && r.expiresAt > new Date() ? r : null;
}

/** Step 2 (the browser that typed the password): asks every few seconds whether the email was approved. */
router.post('/admin/login/status', asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const { request, key } = req.body || {};
  const r = await findRequest(request);
  if (!r || !sameHash(r.keyHash, sha(key))) return res.status(410).json({ error: 'The sign-in request has expired. Please sign in again.', expired: true });
  if (r.status === 'denied') return res.status(403).json({ error: 'This sign-in was denied from the email. If that was not you, change your password.', denied: true });
  if (r.status === 'used') return res.status(410).json({ error: 'This sign-in was already used. Please sign in again.', expired: true });
  if (r.status !== 'approved') return res.json({ pending: true });

  const user = await User.findById(r.user);
  if (!user || !user.active || user.role !== 'admin') return res.status(403).json({ error: 'This account cannot sign in.' });
  r.status = 'used';
  await r.save();
  user.lastLoginAt = new Date();
  await user.save();
  issueSession(res, user);
  res.json({ user: user.toPublic() });
}));

/** Approval page (opened from the email, usually on the phone): what is being approved. */
router.get('/admin/approve', loginLimiter, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const r = await findRequest(req.query.r);
  if (!r || !sameHash(r.tokenHash, sha(req.query.t))) return res.status(410).json({ error: 'This link has expired or was already used. Sign in again to get a new email.' });
  const user = await User.findById(r.user).select('name email');
  res.json({ status: r.status, device: r.device, ip: r.ip, at: r.createdAt, name: user?.name, email: user ? maskEmail(user.email) : '' });
}));

/** Approve or deny (a button press on the approval page, so email link scanners cannot approve by opening the link). */
router.post('/admin/approve', loginLimiter, asyncHandler(async (req, res) => {
  const { r: id, t, decision } = req.body || {};
  if (!['approve', 'deny'].includes(decision)) throw new HttpError(400, 'Choose approve or deny.');
  const r = await findRequest(id);
  if (!r || !sameHash(r.tokenHash, sha(t))) return res.status(410).json({ error: 'This link has expired or was already used. Sign in again to get a new email.' });
  if (r.status !== 'pending') return res.status(409).json({ error: r.status === 'denied' ? 'This sign-in was already denied.' : 'This sign-in was already approved.', status: r.status });
  r.status = decision === 'approve' ? 'approved' : 'denied';
  r.decidedAt = new Date();
  await r.save();
  res.json({ status: r.status });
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
