import { Router } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';
import mongoose from 'mongoose';
import multer from 'multer';
import { bookingLimiter, importLimiter, uploadLimiter } from '../middleware/rateLimits.js';
import { stripTags } from '../middleware/security.js';
import { checkCsv, checkPdf } from '../services/fileCheck.js';
import { env } from '../config/env.js';
import { Appointment, APPOINTMENT_STATUSES, TIME_SLOTS } from '../models/Appointment.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { getBookingForm } from '../models/FormConfig.js';
import { notify } from '../models/Notification.js';
import { alertAdmins, sendConfirmation } from '../services/whatsapp.js';
import { syncMeeting } from '../services/meetings.js';

const router = Router();


// Plain text from a form: HTML tags and control characters removed, trimmed, length-limited.
const str = (v, max = 200) => (v !== null && typeof v === 'object' ? '' : stripTags(v)).trim().slice(0, max);

const EMAIL_RX = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const ACTIVE = ['Pending', 'Confirmed'];
// How many active bookings one date + time slot can hold (1 = one patient per slot).
const SLOT_CAPACITY = Math.max(1, Number(process.env.SLOT_CAPACITY) || 1);
const niceDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });

/** Matches the same number however it was typed (+91, spaces, dashes). */
function phoneRx(phone) {
  const d = String(phone || '').replace(/\D/g, '').slice(-10);
  return d.length >= 7 ? new RegExp(`${d.split('').join('\\D*')}$`) : null;
}

async function assertSlotFree(date, time, excludeId) {
  const n = await Appointment.countDocuments({ date, time, status: { $in: ACTIVE }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) });
  if (n >= SLOT_CAPACITY) throw new HttpError(409, `${time} on ${niceDate(date)} is already booked. Please choose another time.`);
}

async function assertPatientFree(phone, date, excludeId, publicForm = false) {
  const rx = phoneRx(phone);
  if (!rx) return;
  const other = await Appointment.findOne({ phone: rx, date, status: { $in: ACTIVE }, ...(excludeId ? { _id: { $ne: excludeId } } : {}) }).lean();
  if (other) {
    throw new HttpError(409, publicForm
      ? `You already have an appointment on ${niceDate(date)} at ${other.time}. Please call or WhatsApp the clinic to change it.`
      : `This patient already has an appointment on ${niceDate(date)} at ${other.time}.`);
  }
}

/**
 * Validates booking details against the editable booking form.
 * strict (the public website): hidden fields are ignored and the form's "required" ticks apply.
 * Staff screens are not strict: only name, phone, date and time are needed there.
 */
function pickBooking(body, form, { strict = false } = {}) {
  const b = body || {};
  const fields = Object.fromEntries(form.fields.map((f) => [f.key, f]));
  const on = (k) => !strict || fields[k]?.enabled !== false;
  const label = (k) => fields[k]?.label || k;
  const val = (k, max) => (on(k) ? str(b[k], max) : '');
  const need = (k, v) => { if (strict && fields[k]?.enabled !== false && fields[k]?.required && !v) throw new HttpError(400, `Please fill in "${label(k)}".`); };

  const data = {
    name: str(b.name, 120),
    phone: str(b.phone, 30),
    email: val('email', 200).toLowerCase(),
    gender: val('gender', 80),
    consultationType: on('consultationType') && b.consultationType === 'Online' ? 'Online' : 'At the clinic',
    service: val('service', 120) || 'General consultation',
    date: str(b.date, 10),
    time: str(b.time, 10),
    reason: val('reason', 2000)
  };
  if (!data.name) throw new HttpError(400, 'Please enter the patient name.');
  if (!/^[+\d][\d\s-]{6,}$/.test(data.phone)) throw new HttpError(400, 'Please enter a valid WhatsApp number.');
  if (data.email && !EMAIL_RX.test(data.email)) throw new HttpError(400, 'Please enter a valid email.');
  need('email', data.email);
  const ageRaw = val('age', 5);
  if (ageRaw) {
    const n = Number(ageRaw);
    if (!Number.isInteger(n) || n < 0 || n > 120) throw new HttpError(400, 'Please enter a valid age (0–120).');
    data.age = n;
  } else data.age = undefined;
  need('age', ageRaw);
  const genders = fields.gender?.options || [];
  if (strict && data.gender && genders.length && !genders.includes(data.gender)) throw new HttpError(400, `Please choose a ${label('gender').toLowerCase()} from the list.`);
  need('gender', data.gender);
  need('service', str(b.service));
  need('reason', data.reason);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(data.date)) throw new HttpError(400, 'Please choose a date.');
  if (!TIME_SLOTS.includes(data.time)) throw new HttpError(400, 'Please choose a time.');

  // Answers to custom questions.
  if (b.extra !== undefined || strict) {
    const given = b.extra && typeof b.extra === 'object' ? b.extra : {};
    data.extra = [];
    for (const f of form.fields.filter((x) => !x.builtIn && (!strict || x.enabled))) {
      let v = given[f.key];
      v = f.type === 'checkbox' ? (v === true || /^(true|yes|on|1)$/i.test(String(v ?? '')) ? 'Yes' : '') : str(v, 1000);
      if (v && f.type === 'number' && !Number.isFinite(Number(v))) throw new HttpError(400, `"${f.label}" must be a number.`);
      if (v && f.type === 'email' && !EMAIL_RX.test(v)) throw new HttpError(400, `"${f.label}" must be a valid email.`);
      if (v && strict && ['select', 'radio'].includes(f.type) && !f.options.includes(v)) throw new HttpError(400, `Please choose an option for "${f.label}".`);
      if (strict && f.required && !v) throw new HttpError(400, `Please fill in "${f.label}".`);
      if (v) data.extra.push({ key: f.key, label: f.label, value: v });
    }
  }
  return data;
}

/** Public: booking form on the website. */
router.post('/', bookingLimiter, asyncHandler(async (req, res) => {
  if (!req.body?.consent) throw new HttpError(400, 'Please agree to be contacted about this appointment.');
  if (req.body?.website) return res.status(201).json({ ok: true }); // honeypot field filled by bots
  const data = pickBooking(req.body, await getBookingForm(), { strict: true });
  const today = new Date().toISOString().slice(0, 10);
  if (data.date < today) throw new HttpError(400, 'Please choose a date from today onwards.');
  await assertPatientFree(data.phone, data.date, null, true);
  await assertSlotFree(data.date, data.time);
  const appt = await Appointment.create({ ...data, source: 'website', status: 'Pending' });
  alertAdmins(appt);
  await notify({ type: 'booking', appointment: appt._id, actor: 'Website',
    title: `New appointment request from ${data.name}`,
    body: `${niceDate(data.date)} at ${data.time} · ${data.service} · ${data.consultationType}` });
  res.status(201).json({ ok: true, id: appt._id });
}));

/** Public: which times on a date are already taken (no patient details). */
router.get('/slots', asyncHandler(async (req, res) => {
  const date = str(req.query.date, 10);
  if (!/^\d{4}-\d{2}-\d{2}$/.test(date)) throw new HttpError(400, 'Please choose a date.');
  const match = { date, status: { $in: ACTIVE } };
  if (mongoose.isValidObjectId(req.query.exclude)) match._id = { $ne: new mongoose.Types.ObjectId(String(req.query.exclude)) };
  const counts = await Appointment.aggregate([{ $match: match }, { $group: { _id: '$time', n: { $sum: 1 } } }]);
  res.json({ date, booked: counts.filter((c) => c.n >= SLOT_CAPACITY).map((c) => c._id), times: TIME_SLOTS });
}));

// ---- Staff only below
router.use(requireAuth, requirePermission('appointments'));

const ISO = /^\d{4}-\d{2}-\d{2}$/;
// "Today" as the staff member's browser sees it (the server may run in another time zone).
const todayOf = (req) => (ISO.test(String(req.query.today || '')) ? String(req.query.today) : new Date().toISOString().slice(0, 10));
const slotIndex = (t) => TIME_SLOTS.indexOf(t);
const byDateTime = (a, b) => a.date.localeCompare(b.date) || slotIndex(a.time) - slotIndex(b.time);

function listFilter({ status, q, from, to, followUp, id }) {
  const filter = {};
  if (mongoose.isValidObjectId(id)) return { _id: new mongoose.Types.ObjectId(String(id)) }; // one appointment (from a notification)
  if (status && APPOINTMENT_STATUSES.includes(status)) filter.status = status;
  const f = ISO.test(String(from || '')) ? String(from) : '';
  const t = ISO.test(String(to || '')) ? String(to) : '';
  if (f || t) filter.date = { ...(f ? { $gte: f } : {}), ...(t ? { $lte: t } : {}) };
  if (followUp === '1') filter.followUpOf = { $exists: true, $ne: null };
  if (q) {
    const rx = new RegExp(String(q).replace(/[.*+?^${}()|[\]\\]/g, '\\$&'), 'i');
    filter.$or = [{ name: rx }, { phone: rx }, { email: rx }, { service: rx }];
  }
  return filter;
}

/** Everything matching the current filter (no 500 cap), for CSV export. */
router.get('/export', asyncHandler(async (req, res) => {
  const items = await Appointment.find(listFilter(req.query)).sort({ date: -1, createdAt: -1 }).limit(20000).populate('handledBy', 'name').lean();
  res.json({ items: items.map((a) => ({ ...a, id: a._id, handledBy: a.handledBy?.name || null })) });
}));

// Spreadsheet apps often rewrite dates and times; accept the common shapes.
const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec'];
const ymd = (y, mo, d) => {
  const year = String(y).length === 2 ? `20${y}` : String(y);
  const out = `${year}-${String(mo).padStart(2, '0')}-${String(d).padStart(2, '0')}`;
  const t = new Date(`${out}T00:00:00Z`);
  // Reject impossible dates such as 2027-21-12 or 31 Feb.
  return !Number.isNaN(t.getTime()) && t.toISOString().slice(0, 10) === out ? out : '';
};
function normDate(v) {
  const s = str(v, 30).replace(/\s+\d{1,2}:\d{2}(:\d{2})?(\s*[ap]m)?$/i, ''); // drop a time Excel may add
  let m = s.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})$/);
  if (m) return ymd(m[1], m[2], m[3]) || s;
  m = s.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{2}|\d{4})$/); // day first, as in India
  if (m) return ymd(m[3], m[2], m[1]) || (Number(m[2]) > 12 ? ymd(m[3], m[1], m[2]) : null) || s; // 1/25/2027 can only be month first
  m = s.match(/^(\d{1,2})[-\s/.]+([a-z]{3,9})[-\s/.,]+(\d{2}|\d{4})$/i); // 03-May-2027, 3 May 2027
  if (m && MONTHS.includes(m[2].slice(0, 3).toLowerCase())) return ymd(m[3], MONTHS.indexOf(m[2].slice(0, 3).toLowerCase()) + 1, m[1]) || s;
  m = s.match(/^([a-z]{3,9})[-\s/.]+(\d{1,2}),?[-\s/.]+(\d{4})$/i); // May 3, 2027
  if (m && MONTHS.includes(m[1].slice(0, 3).toLowerCase())) return ymd(m[3], MONTHS.indexOf(m[1].slice(0, 3).toLowerCase()) + 1, m[2]) || s;
  if (/^\d{5}$/.test(s)) { // Excel date serial number, e.g. 46510
    const d = new Date(Date.UTC(1899, 11, 30) + Number(s) * 864e5);
    return d.toISOString().slice(0, 10);
  }
  return s;
}
function normTime(v) {
  const m = str(v, 20).toLowerCase().match(/^(\d{1,2})(?:[:.](\d{2}))?(?::\d{2})?\s*(am|pm|a\.m\.?|p\.m\.?)?$/);
  if (!m || (m[2] && m[2] !== '00')) return str(v, 20);
  let h = Number(m[1]);
  let ap = m[3] ? (m[3].startsWith('a') ? 'AM' : 'PM') : null;
  if (!ap) { ap = h >= 12 ? 'PM' : 'AM'; if (h > 12) h -= 12; if (h === 0) h = 12; }
  return `${h} ${ap}`;
}
const FIELDS = ['name', 'phone', 'email', 'age', 'gender', 'consultationType', 'service', 'date', 'time', 'reason'];

/**
 * Bulk import from a CSV the browser parsed into rows.
 * A row with the id of an existing appointment updates it; any other row is a new booking.
 * New rows identical to an existing booking (name, phone, date, time) are skipped.
 */
router.post('/import', importLimiter, asyncHandler(async (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
  if (!rows || rows.length === 0) throw new HttpError(400, 'The file has no rows to import.');
  if (rows.length > 2000) throw new HttpError(400, 'Import at most 2000 rows at a time.');
  let created = 0;
  let updated = 0;
  let duplicates = 0;
  const errors = [];
  const form = await getBookingForm();

  for (const [i, raw] of rows.entries()) {
    const line = Number(raw?.line) || i + 2;
    try {
      if (!raw || typeof raw !== 'object' || Array.isArray(raw)) throw new HttpError(400, 'This row could not be read.');
      if (Object.values(raw).some((v) => v !== null && typeof v === 'object')) throw new HttpError(400, 'This row has a value that is not plain text.');
      const row = { ...raw };
      if (/^\d(\.\d+)?e\+\d+$/i.test(String(row.phone || '').trim())) {
        throw new HttpError(400, `Excel changed the phone number to "${row.phone}" and lost digits. In Excel, format the phone column as Text (or type it as +91 98765 43210), then save again.`);
      }
      if (row.date !== undefined) {
        const d = normDate(row.date);
        if (row.date !== '' && !/^\d{4}-\d{2}-\d{2}$/.test(d)) throw new HttpError(400, `Could not read the date "${row.date}". Use YYYY-MM-DD or DD-MM-YYYY.`);
        row.date = d;
      }
      if (row.time !== undefined) {
        row.time = normTime(row.time);
        if (row.time && !TIME_SLOTS.includes(row.time)) throw new HttpError(400, `"${row.time}" is not a clinic time slot. Use one of: ${TIME_SLOTS.join(', ')}.`);
      }
      if (row.age !== undefined && row.age !== '') { const a = String(row.age).match(/^\s*(\d{1,3})(\.0+)?\b/); if (a) row.age = a[1]; } // "30 years", "30.0"
      if (row.consultationType !== undefined) row.consultationType = /online/i.test(row.consultationType) ? 'Online' : 'At the clinic';
      let status;
      if (row.status) {
        status = APPOINTMENT_STATUSES.find((s) => s.toLowerCase() === String(row.status).trim().toLowerCase());
        if (!status) throw new HttpError(400, `Unknown status "${row.status}".`);
      }

      const id = str(row.id, 40);
      const existing = /^[a-f0-9]{24}$/i.test(id) ? await Appointment.findById(id) : null;
      if (id && !existing) throw new HttpError(400, `No appointment with id ${id}. Clear the id to add it as new.`);

      if (existing) {
        const merged = Object.fromEntries(FIELDS.map((k) => [k, row[k] !== undefined && row[k] !== '' ? row[k] : existing[k]]));
        const { extra, ...data } = pickBooking(merged, form); // eslint-disable-line no-unused-vars
        Object.assign(existing, data);
        if (status) existing.status = status;
        if (row.notes !== undefined) existing.notes = str(row.notes, 2000);
        if (existing.isModified()) {
          existing.handledBy = req.user._id;
          await existing.save();
          updated += 1;
        }
      } else {
        const data = pickBooking(row, form);
        const dup = await Appointment.exists({ name: data.name, phone: data.phone, date: data.date, time: data.time });
        if (dup) { duplicates += 1; continue; }
        await Appointment.create({ ...data, status: status || 'Confirmed', source: 'staff', handledBy: req.user._id, notes: str(row.notes, 2000) });
        created += 1;
      }
    } catch (e) {
      errors.push({ line, error: e.message });
    }
  }
  if (created || updated) {
    await notify({ type: 'import', actor: req.user.name, actorId: req.user._id, link: '/admin/appointments',
      title: `${req.user.name} imported appointments from CSV`, body: `${created} added, ${updated} updated${errors.length ? `, ${errors.length} skipped` : ''}` });
  }
  res.json({ created, updated, duplicates, errors });
}));

router.get('/', asyncHandler(async (req, res) => {
  const filter = listFilter(req.query);
  let items = await Appointment.find(filter).sort({ date: -1, createdAt: -1 }).limit(500).populate('handledBy', 'name').lean();
  // A date-range view (today, this week…) reads best in time order.
  if (filter.date) items = items.sort(byDateTime);
  // Status counts follow the same dates, search and follow-up filter.
  const { status, ...rest } = filter; // eslint-disable-line no-unused-vars
  const counts = await Appointment.aggregate([{ $match: rest }, { $group: { _id: '$status', n: { $sum: 1 } } }]);
  res.json({
    items: items.map((a) => ({ ...a, id: a._id, handledBy: a.handledBy?.name || null })),
    counts: Object.fromEntries(counts.map((c) => [c._id, c.n]))
  });
}));

/**
 * Follow-up module.
 * upcoming / overdue / done: visits booked with "Next appointment".
 * needs: completed visits in the last 90 days with nothing booked after them for that patient.
 */
router.get('/followups', asyncHandler(async (req, res) => {
  const today = todayOf(req);
  const view = ['upcoming', 'overdue', 'needs', 'done'].includes(req.query.view) ? req.query.view : 'upcoming';
  const isFollowUp = { followUpOf: { $exists: true, $ne: null } };
  const since = new Date(`${today}T00:00:00Z`);
  since.setUTCDate(since.getUTCDate() - 90);
  const sinceISO = since.toISOString().slice(0, 10);

  const queries = {
    upcoming: { ...isFollowUp, status: { $in: ACTIVE }, date: { $gte: today } },
    overdue: { ...isFollowUp, status: { $in: ACTIVE }, date: { $lt: today } },
    done: { ...isFollowUp, status: 'Completed' }
  };

  // Completed recent visits, newest per patient, with no later booking (any status but Cancelled).
  async function needsList(limit) {
    const recent = await Appointment.find({ status: 'Completed', date: { $gte: sinceISO, $lte: today } }).sort({ date: -1 }).limit(400).lean();
    const seen = new Set();
    const out = [];
    for (const a of recent) {
      const key = a.phone.replace(/\D/g, '').slice(-10);
      if (seen.has(key)) continue;
      seen.add(key);
      const rx = phoneRx(a.phone);
      const later = rx && await Appointment.exists({ phone: rx, _id: { $ne: a._id }, status: { $ne: 'Cancelled' }, date: { $gt: a.date } });
      if (!later) out.push(a);
      if (out.length >= limit) break;
    }
    return out;
  }

  const [upcomingN, overdueN, doneN, needs] = await Promise.all([
    Appointment.countDocuments(queries.upcoming),
    Appointment.countDocuments(queries.overdue),
    Appointment.countDocuments(queries.done),
    needsList(200)
  ]);

  let items;
  if (view === 'needs') items = needs;
  else {
    const sort = view === 'upcoming' ? { date: 1 } : { date: -1 };
    items = await Appointment.find(queries[view]).sort(sort).limit(300).populate('followUpOf', 'date time service status').populate('handledBy', 'name').lean();
    items.sort(view === 'upcoming' ? byDateTime : (a, b) => -byDateTime(a, b));
  }
  res.json({
    view,
    today,
    counts: { upcoming: upcomingN, overdue: overdueN, needs: needs.length, done: doneN },
    items: items.map((a) => ({ ...a, id: a._id, handledBy: a.handledBy?.name || null, previous: a.followUpOf && typeof a.followUpOf === 'object' ? a.followUpOf : null }))
  });
}));

router.post('/staff', asyncHandler(async (req, res) => {
  const data = pickBooking(req.body, await getBookingForm());
  await assertPatientFree(data.phone, data.date);
  await assertSlotFree(data.date, data.time);
  const appt = await Appointment.create({ ...data, source: 'staff', status: 'Confirmed', handledBy: req.user._id, notes: str(req.body?.notes, 2000) });
  await notify({ type: 'staff-booking', appointment: appt._id, actor: req.user.name, actorId: req.user._id,
    title: `${req.user.name} booked ${data.name}`, body: `${niceDate(data.date)} at ${data.time} · ${data.service}` });
  await syncMeeting(appt, { userId: req.user._id });
  const whatsapp = await sendConfirmation(appt);
  res.status(201).json({ item: appt, whatsapp });
}));

/** Edit any detail of an appointment. Only the fields sent are changed. */
router.patch('/:id', asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  const b = req.body || {};
  const touched = FIELDS.filter((k) => b[k] !== undefined);
  if (touched.length || b.extra !== undefined) {
    const form = await getBookingForm();
    const current = Object.fromEntries(FIELDS.map((k) => [k, appt[k] ?? '']));
    const data = pickBooking({ ...current, ...Object.fromEntries(touched.map((k) => [k, b[k]])), extra: b.extra }, form);
    for (const k of touched) appt[k] = data[k];
    if (data.extra) {
      // Keep answers to questions that have since been removed from the form.
      const live = new Set(form.fields.filter((f) => !f.builtIn).map((f) => f.key));
      appt.extra = [...(appt.extra || []).filter((x) => !live.has(x.key)), ...data.extra];
    }
  }
  if (b.status !== undefined) {
    if (!APPOINTMENT_STATUSES.includes(b.status)) throw new HttpError(400, 'Unknown status.');
    if (b.status === 'Completed' && appt.status !== 'Completed') appt.completedAt = new Date();
    if (b.status !== 'Completed') appt.completedAt = undefined;
    appt.status = b.status;
  }
  if (b.notes !== undefined) appt.notes = str(b.notes, 2000);
  if (ACTIVE.includes(appt.status) && (appt.isModified('date') || appt.isModified('time') || appt.isModified('status') || appt.isModified('phone'))) {
    await assertSlotFree(appt.date, appt.time, appt._id);
    if (appt.isModified('date') || appt.isModified('phone')) await assertPatientFree(appt.phone, appt.date, appt._id);
  }
  const statusChanged = appt.isModified('status');
  const moved = appt.isModified('date') || appt.isModified('time');
  appt.handledBy = req.user._id;
  await appt.save();
  const who = { appointment: appt._id, actor: req.user.name, actorId: req.user._id };
  if (statusChanged) {
    await notify({ ...who, type: 'status', title: `${appt.name}: ${appt.status.toLowerCase()} by ${req.user.name}`, body: `${niceDate(appt.date)} at ${appt.time} · ${appt.service}` });
  } else if (moved) {
    await notify({ ...who, type: 'reschedule', title: `${appt.name} moved to ${niceDate(appt.date)} at ${appt.time}`, body: `Rescheduled by ${req.user.name}` });
  }
  // Online consultations get their video room when confirmed; a reschedule moves its time window.
  await syncMeeting(appt, { userId: req.user._id });
  let whatsapp;
  if (appt.status === 'Confirmed' && (statusChanged || moved)) whatsapp = await sendConfirmation(appt);
  res.json({ item: appt, whatsapp });
}));

/** Delete many appointments at once (admin only). Body: { ids: [...] } */
router.post('/bulk-delete', asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Only the admin can delete appointments.');
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String))].filter((id) => mongoose.isValidObjectId(id));
  if (!ids.length) throw new HttpError(400, 'Select at least one appointment to delete.');
  if (ids.length > 1000) throw new HttpError(400, 'Delete at most 1000 appointments at a time.');
  const found = await Appointment.find({ _id: { $in: ids } }, '_id').lean();
  const { deletedCount } = await Appointment.deleteMany({ _id: { $in: found.map((a) => a._id) } });
  await Promise.all(found.map((a) => removeApptFiles(a._id).catch(() => {})));
  res.json({ deleted: deletedCount });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  if (req.user.role !== 'admin') throw new HttpError(403, 'Only the admin can delete appointments.');
  const appt = await Appointment.findByIdAndDelete(req.params.id);
  if (appt) await removeApptFiles(appt._id);
  res.json({ ok: true });
}));

async function findAppt(id) {
  if (!mongoose.isValidObjectId(id)) throw new HttpError(404, 'Appointment not found.');
  const appt = await Appointment.findById(id);
  if (!appt) throw new HttpError(404, 'Appointment not found.');
  return appt;
}

/** The same patient's other visits (matched by phone digits or email), for the details panel. */
router.get('/:id/related', asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  const digits = appt.phone.replace(/\D/g, '').slice(-10);
  const or = [];
  if (digits.length >= 7) or.push({ phone: new RegExp(`${digits.split('').join('\\D*')}$`) });
  if (appt.email) or.push({ email: appt.email });
  const items = or.length
    ? await Appointment.find({ _id: { $ne: appt._id }, $or: or }).sort({ date: -1, time: 1 }).limit(50).select('date time service status consultationType followUpOf').lean()
    : [];
  res.json({ items: items.map((a) => ({ ...a, id: a._id })) });
}));

/** Send (or resend) the WhatsApp confirmation from the Details panel. */
router.post('/:id/whatsapp', asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  if (appt.status !== 'Confirmed') throw new HttpError(400, 'Confirm the appointment first.');
  res.json({ whatsapp: await sendConfirmation(appt), item: appt });
}));

/** Book the patient's next visit, copying their details from this one. */
router.post('/:id/next', asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  const b = req.body || {};
  const data = pickBooking({
    name: appt.name, phone: appt.phone, email: appt.email, age: appt.age ?? '', gender: appt.gender,
    service: b.service || appt.service, consultationType: b.consultationType || appt.consultationType,
    date: b.date, time: b.time
  }, await getBookingForm());
  const today = new Date().toISOString().slice(0, 10);
  if (data.date < today) throw new HttpError(400, 'Please choose a date from today onwards.');
  await assertPatientFree(data.phone, data.date);
  await assertSlotFree(data.date, data.time);
  const next = await Appointment.create({ ...data, status: 'Confirmed', source: 'staff', handledBy: req.user._id, followUpOf: appt._id, notes: str(b.notes, 2000) });
  await notify({ type: 'followup', appointment: next._id, actor: req.user.name, actorId: req.user._id,
    title: `Follow-up booked for ${data.name}`, body: `${niceDate(data.date)} at ${data.time} · by ${req.user.name}` });
  await syncMeeting(next, { userId: req.user._id });
  const whatsapp = await sendConfirmation(next);
  res.status(201).json({ item: { ...next.toObject(), id: next._id }, whatsapp });
}));

// ---- Attached files (PDF / CSV), kept privately in MongoDB (GridFS), never in a public folder.
// Vercel accepts uploads up to about 4.5 MB, so the limit is 4 MB there and 12 MB elsewhere.
export const MAX_FILE_MB = Number(process.env.FILE_MAX_MB) || (process.env.VERCEL ? 4 : 12);
const MAX_FILES = 20;
const bucket = () => new mongoose.mongo.GridFSBucket(mongoose.connection.db, { bucketName: 'apptfiles' });
const fileKey = (apptId, stored) => `${apptId}/${stored}`;
async function removeStoredFiles(filter) {
  const b = bucket();
  const found = await b.find(filter).toArray();
  await Promise.all(found.map((x) => b.delete(x._id).catch(() => {})));
}
const removeApptFiles = (apptId) => removeStoredFiles({ 'metadata.appointment': String(apptId) });
const fileUpload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: MAX_FILE_MB * 1024 * 1024, files: 1 },
  fileFilter: (req, file, cb) => (/^[^.]+(\.[^.]+)*\.(pdf|csv)$/i.test(file.originalname) && !/\.(exe|bat|cmd|com|scr|js|vbs|ps1|sh|php|html?|svg)\./i.test(file.originalname) ? cb(null, true) : cb(new HttpError(400, 'Please upload a PDF or CSV file.')))
});
const receiveFile = (req, res, next) => fileUpload.single('file')(req, res, (err) => {
  if (err?.code === 'LIMIT_FILE_SIZE') err.limitText = `The file is larger than ${MAX_FILE_MB} MB.`;
  next(err);
});

router.post('/:id/files', uploadLimiter, receiveFile, asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  if (!req.file) throw new HttpError(400, 'Please choose a file.');
  if (appt.files.length >= MAX_FILES) throw new HttpError(400, `An appointment can hold at most ${MAX_FILES} files.`);
  const type = req.file.originalname.toLowerCase().endsWith('.pdf') ? 'pdf' : 'csv';
  // Check what is really inside, not just the name (renamed programs, PDFs with scripts, CSV formulas).
  if (type === 'pdf') checkPdf(req.file.buffer); else checkCsv(req.file.buffer);

  // Browsers send UTF-8 names that multer reads as latin1.
  const name = Buffer.from(req.file.originalname, 'latin1').toString('utf8').replace(/[\\/:*?"<>|\x00-\x1f]/g, '_').slice(-150);
  const stored = `${crypto.randomUUID()}.${type}`;
  await new Promise((resolve, reject) => {
    const up = bucket().openUploadStream(fileKey(appt._id, stored), { metadata: { appointment: String(appt._id), name, kind: type } });
    up.on('error', reject).on('finish', resolve);
    up.end(req.file.buffer);
  });
  appt.files.push({ name, stored, kind: type, size: req.file.size, uploadedBy: req.user.name, uploadedById: req.user._id });
  await appt.save();
  await notify({ type: 'file', appointment: appt._id, actor: req.user.name, actorId: req.user._id,
    title: `${req.user.name} uploaded a file for ${appt.name}`, body: name });
  res.status(201).json({ files: appt.files });
}));

router.get('/:id/files/:fileId', asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  const file = appt.files.id(req.params.fileId);
  if (!file) throw new HttpError(404, 'File not found.');
  const [stored] = await bucket().find({ filename: fileKey(appt._id, file.stored) }).limit(1).toArray();
  if (!stored) {
    // Files uploaded before the move to MongoDB are still on this computer's disk.
    const legacy = path.join(env.filesDir, String(appt._id), file.stored);
    try { await fs.access(legacy); } catch { throw new HttpError(404, 'The file is missing on the server.'); }
    res.set({ 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'private, no-store' });
    return res.download(legacy, file.name);
  }
  res.set({
    'X-Content-Type-Options': 'nosniff',
    'Cache-Control': 'private, no-store',
    'Content-Type': file.kind === 'pdf' ? 'application/pdf' : 'text/csv; charset=utf-8',
    'Content-Length': String(stored.length),
    'Content-Disposition': `attachment; filename="${file.name.replace(/[^\x20-\x7e]/g, '_').replace(/"/g, '')}"; filename*=UTF-8''${encodeURIComponent(file.name)}`
  });
  bucket().openDownloadStream(stored._id).on('error', () => res.destroy()).pipe(res);
}));

router.delete('/:id/files/:fileId', asyncHandler(async (req, res) => {
  const appt = await findAppt(req.params.id);
  const file = appt.files.id(req.params.fileId);
  if (!file) throw new HttpError(404, 'File not found.');
  if (req.user.role !== 'admin' && !req.user._id.equals(file.uploadedById)) throw new HttpError(403, 'Only the admin or the person who uploaded it can delete this file.');
  await removeStoredFiles({ filename: fileKey(appt._id, file.stored) });
  file.deleteOne();
  await appt.save();
  res.json({ files: appt.files });
}));

export default router;
