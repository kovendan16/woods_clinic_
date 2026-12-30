import { Router } from 'express';
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { Review, FeedbackLink } from '../models/Review.js';
import { Appointment } from '../models/Appointment.js';
import { notify } from '../models/Notification.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { stripTags } from '../middleware/security.js';
import { limiter } from '../middleware/rateLimits.js';
import { waNumber } from '../services/whatsapp.js';

const router = Router();

const LINK_DAYS = 30;
const sha = (v) => crypto.createHash('sha256').update(String(v)).digest('hex');
const txt = (v, n) => stripTags(typeof v === 'string' ? v : '').trim().slice(0, n);
const isId = (v) => mongoose.isValidObjectId(v) && /^[a-f0-9]{24}$/i.test(String(v));
const feedbackLimiter = limiter({ name: 'feedback', minutes: 60, limit: 10, message: 'Too many attempts. Please try again later.' });

const publicReview = (r) => ({ id: String(r._id), name: r.name, rating: r.rating, text: r.text, service: r.service || '', at: r.createdAt });

/** Approved reviews for the testimonials on the website (newest first). */
/** The website shows only the newest approved reviews. */
const PUBLIC_LIMIT = 5;

router.get('/', asyncHandler(async (req, res) => {
  const list = await Review.find({ status: 'approved', publish: true }).sort({ createdAt: -1 }).limit(PUBLIC_LIMIT).lean();
  res.set('Cache-Control', 'public, max-age=60');
  res.json({ items: list.map(publicReview) });
}));

async function findLink(token) {
  if (!/^[A-Za-z0-9_-]{20,60}$/.test(String(token || ''))) return null;
  const link = await FeedbackLink.findOne({ tokenHash: sha(token) });
  return link && link.expiresAt > new Date() ? link : null;
}

/** The feedback page asks whether its link still works, and for the name to fill in. */
router.get('/invite/:token', feedbackLimiter, asyncHandler(async (req, res) => {
  res.set('Cache-Control', 'no-store');
  const link = await findLink(req.params.token);
  if (!link) throw new HttpError(410, 'This feedback link has expired. Please ask the clinic for a new one.');
  if (link.usedAt) throw new HttpError(410, 'Thank you, your feedback for this link has already been sent.');
  res.json({ name: link.name || '', service: link.service || '' });
}));

/** The patient sends the feedback form. Each link works once. */
router.post('/invite/:token', feedbackLimiter, asyncHandler(async (req, res) => {
  const link = await findLink(req.params.token);
  if (!link) throw new HttpError(410, 'This feedback link has expired. Please ask the clinic for a new one.');
  const rating = Number(req.body?.rating);
  const name = txt(req.body?.name, 80);
  const text = txt(req.body?.text, 2000);
  const service = txt(req.body?.service, 120);
  if (!Number.isInteger(rating) || rating < 1 || rating > 5) throw new HttpError(400, 'Please choose a star rating.');
  if (name.length < 2) throw new HttpError(400, 'Please add your name.');
  if (text.length < 10) throw new HttpError(400, 'Please write a few words about your experience (at least 10 characters).');

  // Mark the link used first, so two quick sends cannot both get through.
  const claimed = await FeedbackLink.findOneAndUpdate({ _id: link._id, usedAt: null }, { usedAt: new Date() });
  if (!claimed) throw new HttpError(410, 'Thank you, your feedback for this link has already been sent.');

  const review = await Review.create({ name, rating, text, service: service || undefined, publish: req.body?.publish === true, appointment: link.appointment });
  await notify({
    type: 'feedback', perm: 'appointments', actor: name, link: '/admin/feedback',
    title: `New feedback from ${name}: ${'★'.repeat(rating)}${'☆'.repeat(5 - rating)}`,
    body: text.length > 140 ? `${text.slice(0, 140)}…` : text
  });
  res.status(201).json({ ok: true, id: String(review._id) });
}));

// ---- Staff: create links, read and approve feedback
const staff = [requireAuth, requirePermission('appointments')];

/** A new feedback link, optionally for an appointment (name, phone and treatment are taken from it). */
router.post('/links', ...staff, asyncHandler(async (req, res) => {
  let { name, phone, service } = { name: txt(req.body?.name, 80), phone: txt(req.body?.phone, 30), service: txt(req.body?.service, 120) };
  let appointment;
  if (req.body?.appointment) {
    if (!isId(req.body.appointment)) throw new HttpError(400, 'Unknown appointment.');
    const a = await Appointment.findById(req.body.appointment).select('name phone service').lean();
    if (!a) throw new HttpError(404, 'Appointment not found.');
    appointment = a._id;
    name = name || a.name;
    phone = phone || a.phone;
    service = service || a.service;
  }
  const token = crypto.randomBytes(18).toString('base64url');
  const expiresAt = new Date(Date.now() + LINK_DAYS * 24 * 60 * 60 * 1000);
  await FeedbackLink.create({ tokenHash: sha(token), name, phone, service, appointment, createdBy: req.user.name, expiresAt });
  const num = phone ? waNumber(phone) : '';
  res.status(201).json({ token, name, phone, service, expiresAt, whatsappNumber: /^\d{8,15}$/.test(num) ? num : '' });
}));

router.get('/admin', ...staff, asyncHandler(async (req, res) => {
  const status = ['pending', 'approved', 'hidden'].includes(req.query.status) ? req.query.status : 'pending';
  const [list, counts] = await Promise.all([
    Review.find({ status }).sort({ createdAt: -1 }).limit(200).lean(),
    Review.aggregate([{ $group: { _id: '$status', n: { $sum: 1 } } }])
  ]);
  res.json({
    items: list.map((r) => ({ ...publicReview(r), publish: r.publish, status: r.status, decidedBy: r.decidedBy || '', decidedAt: r.decidedAt, appointment: r.appointment ? String(r.appointment) : '' })),
    counts: Object.fromEntries(['pending', 'approved', 'hidden'].map((s) => [s, counts.find((c) => c._id === s)?.n || 0]))
  });
}));

/** Approve (show on the website) or hide a review. Staff may also tidy the shown name. */
router.patch('/admin/:id', ...staff, asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Review not found.');
  const r = await Review.findById(req.params.id);
  if (!r) throw new HttpError(404, 'Review not found.');
  const { status } = req.body || {};
  if (status !== undefined) {
    if (!['pending', 'approved', 'hidden'].includes(status)) throw new HttpError(400, 'Unknown status.');
    if (status === 'approved' && !r.publish) throw new HttpError(400, 'The patient did not agree to show this review on the website, so it can only be kept as private feedback.');
    r.status = status;
    r.decidedBy = req.user.name;
    r.decidedAt = new Date();
  }
  if (req.body?.name !== undefined) {
    const name = txt(req.body.name, 80);
    if (name.length < 2) throw new HttpError(400, 'The name needs at least 2 characters.');
    r.name = name;
  }
  await r.save();
  res.json({ ok: true });
}));

router.delete('/admin/:id', ...staff, asyncHandler(async (req, res) => {
  if (!isId(req.params.id)) throw new HttpError(404, 'Review not found.');
  await Review.deleteOne({ _id: req.params.id });
  res.json({ ok: true });
}));

export default router;
