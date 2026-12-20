import { Router } from 'express';
import { Appointment, TIME_SLOTS } from '../models/Appointment.js';
import { User } from '../models/User.js';
import { asyncHandler } from '../middleware/errors.js';
import { requireAuth } from '../middleware/auth.js';

const router = Router();
router.use(requireAuth);

/** Dashboard numbers; each block only for staff who may see it. */
router.get('/stats', asyncHandler(async (req, res) => {
  const out = {};
  const today = new Date().toISOString().slice(0, 10);
  if (req.user.can('appointments')) {
    // "Today" as the browser sees it; the server may be in another time zone.
    const today = /^\d{4}-\d{2}-\d{2}$/.test(String(req.query.today || '')) ? String(req.query.today) : new Date().toISOString().slice(0, 10);
    const plus = (n) => { const d = new Date(`${today}T00:00:00Z`); d.setUTCDate(d.getUTCDate() + n); return d.toISOString().slice(0, 10); };
    const active = { $in: ['Pending', 'Confirmed'] };
    const slot = (t) => TIME_SLOTS.indexOf(t);
    const byTime = (a, b) => a.date.localeCompare(b.date) || slot(a.time) - slot(b.time);
    const shape = (a) => ({ id: a._id, name: a.name, phone: a.phone, age: a.age, gender: a.gender, service: a.service, consultationType: a.consultationType, date: a.date, time: a.time, status: a.status, source: a.source, followUp: !!a.followUpOf, createdAt: a.createdAt });
    const [todayList, pending, upcoming, weekCount, requests, overdueFollowUps] = await Promise.all([
      Appointment.find({ date: today, status: { $ne: 'Cancelled' } }).lean(),
      Appointment.countDocuments({ status: 'Pending' }),
      Appointment.find({ date: { $gt: today }, status: active }).sort({ date: 1 }).limit(40).lean(),
      Appointment.countDocuments({ date: { $gt: today, $lte: plus(7) }, status: active }),
      Appointment.find({ status: 'Pending' }).sort({ createdAt: -1 }).limit(8).lean(),
      Appointment.countDocuments({ followUpOf: { $exists: true, $ne: null }, status: active, date: { $lt: today } })
    ]);
    out.appointments = {
      today: todayList.filter((a) => a.status !== 'Completed').length,
      todayList: todayList.sort(byTime).map(shape),
      pending,
      week: weekCount,
      overdueFollowUps,
      upcoming: upcoming.sort(byTime).slice(0, 8).map(shape),
      requests: requests.map(shape)
    };
  }
  if (req.user.can('staff')) {
    out.staff = { active: await User.countDocuments({ active: true }) };
  }
  res.json(out);
}));

export default router;
