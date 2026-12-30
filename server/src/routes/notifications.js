import { Router } from 'express';
import mongoose from 'mongoose';
import { Notification } from '../models/Notification.js';
import { Appointment } from '../models/Appointment.js';
import { Review } from '../models/Review.js';
import { PERMISSIONS } from '../models/User.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';
import { HttpError } from '../middleware/errors.js';
import { addClient, publishToUser } from '../services/realtime.js';
import { pushKeys, pushToUser } from '../services/push.js';
import { PushSubscription } from '../models/PushSubscription.js';

const router = Router();
router.use(requireAuth);

const visible = (user) => ({ perm: { $in: PERMISSIONS.filter((p) => user.can(p)) } });

/** Small payload polled by the sidebar: unread count + live work counts. */
router.get('/summary', asyncHandler(async (req, res) => {
  const today = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.today || '')) ? String(req.query.today) : new Date().toISOString().slice(0, 10);
  const base = visible(req.user);
  const unseen = { ...base, readBy: { $ne: req.user._id } };
  const [unread, latest, newBookings] = await Promise.all([
    Notification.countDocuments(unseen),
    Notification.findOne(unseen).sort({ createdAt: -1 }).select('_id type title body createdAt').lean(),
    Notification.countDocuments({ ...unseen, type: 'booking' })
  ]);
  const out = { unread, latest, newBookings };
  if (req.user.can('appointments')) {
    const [pending, overdueFollowUps, pendingReviews] = await Promise.all([
      Appointment.countDocuments({ status: 'Pending' }),
      Appointment.countDocuments({ followUpOf: { $exists: true, $ne: null }, status: { $in: ['Pending', 'Confirmed'] }, date: { $lt: today } }),
      Review.countDocuments({ status: 'pending' })
    ]);
    Object.assign(out, { pending, overdueFollowUps, pendingReviews });
  }
  res.json(out);
}));

/** Live stream (Server-Sent Events): a "notification" event the moment something happens. */
router.get('/stream', (req, res) => {
  // Vercel functions cannot keep a connection open; 204 tells the browser not to retry (it checks every 15 s instead).
  if (process.env.VERCEL) return res.status(204).end();
  res.set({ 'Content-Type': 'text/event-stream', 'Cache-Control': 'no-cache, no-transform', Connection: 'keep-alive', 'X-Accel-Buffering': 'no' });
  res.flushHeaders();
  res.write('retry: 5000\n\n');
  const remove = addClient(req.user, res);
  const ping = setInterval(() => { try { res.write(': ping\n\n'); } catch { /* closed */ } }, 25000);
  req.on('close', () => { clearInterval(ping); remove(); });
});

// ---- Web Push (notifications outside the browser)
router.get('/push/key', asyncHandler(async (req, res) => {
  const { publicKey } = await pushKeys();
  res.json({ publicKey, devices: await PushSubscription.countDocuments({ user: req.user._id }) });
}));

router.post('/push/subscribe', asyncHandler(async (req, res) => {
  const sub = req.body?.subscription || {};
  const endpoint = String(sub.endpoint || '');
  if (!/^https:\/\/[^\s]{10,990}$/.test(endpoint) || !sub.keys?.p256dh || !sub.keys?.auth) throw new HttpError(400, 'This browser sent an invalid push subscription.');
  await PushSubscription.findOneAndUpdate(
    { endpoint },
    { user: req.user._id, endpoint, keys: { p256dh: String(sub.keys.p256dh).slice(0, 200), auth: String(sub.keys.auth).slice(0, 100) }, device: String(req.headers['user-agent'] || '').slice(0, 200) },
    { upsert: true, setDefaultsOnInsert: true }
  );
  res.json({ ok: true });
}));

router.post('/push/unsubscribe', asyncHandler(async (req, res) => {
  const endpoint = String(req.body?.endpoint || '');
  if (endpoint) await PushSubscription.deleteOne({ endpoint, user: req.user._id });
  res.json({ ok: true });
}));

/** Sends a test notification to this person's own devices and open tabs. */
router.post('/test', asyncHandler(async (req, res) => {
  const doc = { _id: new mongoose.Types.ObjectId(), type: 'test', perm: 'appointments', title: 'Test notification', body: 'Notifications are working on this device.', link: '/admin', createdAt: new Date() };
  publishToUser(req.user._id, doc);
  const devices = await pushToUser(req.user._id, doc);
  res.json({ ok: true, devices });
}));

router.get('/', asyncHandler(async (req, res) => {
  const filter = visible(req.user);
  if (req.query.unread === '1') filter.readBy = { $ne: req.user._id };
  if (req.query.type) filter.type = String(req.query.type);
  const limit = Math.min(200, Math.max(1, Number(req.query.limit) || 50));
  const items = await Notification.find(filter).sort({ createdAt: -1 }).limit(limit).lean();
  res.json({
    items: items.map(({ readBy, ...n }) => ({ ...n, id: n._id, read: readBy.some((id) => id.equals(req.user._id)) }))
  });
}));

router.post('/read-all', asyncHandler(async (req, res) => {
  const filter = { ...visible(req.user), readBy: { $ne: req.user._id } };
  if (req.body?.type) filter.type = String(req.body.type); // e.g. "booking" when the Appointments page is opened
  const r = await Notification.updateMany(filter, { $addToSet: { readBy: req.user._id } });
  res.json({ ok: true, updated: r.modifiedCount });
}));

router.post('/:id/read', asyncHandler(async (req, res) => {
  if (mongoose.isValidObjectId(req.params.id)) {
    const op = req.body?.unread ? { $pull: { readBy: req.user._id } } : { $addToSet: { readBy: req.user._id } };
    await Notification.updateOne({ _id: req.params.id, ...visible(req.user) }, op);
  }
  res.json({ ok: true });
}));

export default router;
