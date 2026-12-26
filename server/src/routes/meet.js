import { Router } from 'express';
import crypto from 'node:crypto';
import jwt from 'jsonwebtoken';
import rateLimit from 'express-rate-limit';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission, COOKIE_NAME } from '../middleware/auth.js';
import { env } from '../config/env.js';
import { User } from '../models/User.js';
import { Appointment } from '../models/Appointment.js';
import { Meeting, MeetPeer, MeetSignal } from '../models/Meeting.js';
import { notify } from '../models/Notification.js';
import { Setting, clearSettingsCache } from '../models/Setting.js';
import { createInstant, defaultBackup, iceServers, isUrl, meetingLinks, roomUrl, syncMeeting } from '../services/meetings.js';

/**
 * Video consultations: our own WebRTC calls.
 * Browsers talk to each other directly; this API only passes the handshake messages between
 * them (polling works on Vercel, where long-lived connections are not available).
 */
const router = Router();
const MAX_PEOPLE = 4;
const LIVE_MS = 15000; // a person counts as "in the room" if they polled in the last 15 s
const ROOM_RX = /^[\w-]{10,40}$/;

const joinLimiter = rateLimit({ windowMs: 15 * 60 * 1000, limit: 60, standardHeaders: true, legacyHeaders: false,
  message: { error: 'Too many attempts. Please wait a few minutes and try again.' } });

/** Staff member signed in on this browser? (Optional: patients have no account.) */
async function staffFrom(req) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return null;
    const u = await User.findById(jwt.verify(token, env.jwtSecret).sub);
    return u && u.active && u.can('appointments') ? u : null;
  } catch { return null; }
}

async function loadRoom(room) {
  if (!ROOM_RX.test(room || '')) throw new HttpError(404, 'This meeting link is not valid.');
  const m = await Meeting.findOne({ room }).lean();
  if (!m) throw new HttpError(404, 'This meeting link is not valid or has been replaced.');
  const appt = m.appointment ? await Appointment.findById(m.appointment).select('status date time service consultationType meeting name').lean() : null;
  return { m, appt };
}

function roomState({ m, appt }, now = new Date()) {
  if (appt && appt.status === 'Cancelled') return 'cancelled';
  if (appt && appt.status === 'Completed') return 'completed';
  if (appt && appt.meeting?.room !== m.room) return 'replaced';
  if (now < m.opensAt) return 'early';
  if (now > m.closesAt) return 'ended';
  return 'open';
}

const KNOCK_MS = 120000; // an early patient's request to join stays visible for 2 minutes
const liveKnock = (m) => (m.knock?.at && Date.now() - new Date(m.knock.at).getTime() < KNOCK_MS ? { name: m.knock.name } : null);
const titleOf = (r) => { if (r.m.kind === 'instant') return r.m.title; const s = r.appt?.service || 'Video'; return /consultation$/i.test(s) ? s : `${s} consultation`; };

const livePeers = (room) => MeetPeer.find({ room, seen: { $gt: new Date(Date.now() - LIVE_MS) } }).select('peer name role -_id').lean();

/** Public details for the join screen (no patient details are shown). */
router.get('/:room', asyncHandler(async (req, res) => {
  const r = await loadRoom(req.params.room);
  const staff = await staffFrom(req);
  res.json({
    title: titleOf(r),
    kind: r.m.kind,
    startsAt: r.m.startsAt, opensAt: r.m.opensAt, closesAt: r.m.closesAt,
    state: roomState(r),
    altLink: r.m.altLink || '',
    staff: staff ? { name: staff.name } : null,
    patientName: staff && r.appt ? r.appt.name : undefined,
    people: (await livePeers(r.m.room)).length,
    knock: staff ? liveKnock(r.m) : undefined
  });
}));

/** Enter the room: returns your peer id, who is already there and the ICE servers. */
router.post('/:room/join', joinLimiter, asyncHandler(async (req, res) => {
  const r = await loadRoom(req.params.room);
  const staff = await staffFrom(req);
  const state = roomState(r);
  if (!staff && state !== 'open') {
    const msg = { early: 'This consultation has not opened yet.', ended: 'This consultation has ended.', completed: 'This consultation has been completed.', cancelled: 'This appointment was cancelled.', replaced: 'This link has been replaced. Please use the latest link from the clinic.' }[state];
    throw new HttpError(403, msg || 'This meeting is not open.');
  }
  const peers = await livePeers(r.m.room);
  if (peers.length >= MAX_PEOPLE) throw new HttpError(409, 'This meeting is full.');
  const peer = crypto.randomBytes(9).toString('base64url');
  const name = String(req.body?.name || (staff ? staff.name : 'Guest')).trim().slice(0, 60) || 'Guest';
  const role = staff ? 'host' : 'guest';
  await MeetPeer.create({ room: r.m.room, peer, name, role });
  // Let the clinic know when a patient arrives (at most once every 10 minutes per meeting).
  if (role === 'guest' && (!r.m.guestJoinedAt || Date.now() - new Date(r.m.guestJoinedAt).getTime() > 600000)) {
    await Meeting.updateOne({ room: r.m.room }, { guestJoinedAt: new Date() });
    await notify({
      type: 'meeting', appointment: r.appt?._id, actor: 'Website',
      title: `${r.appt ? r.appt.name : name} joined the video consultation`,
      body: 'Open the meeting to start the call.', link: `/meet/${r.m.room}`
    });
  }
  res.json({ peer, role, name, peers, iceServers: iceServers() });
}));

/** Send a handshake message to another person in the room. */
router.post('/:room/signal', asyncHandler(async (req, res) => {
  const { peer, to, type, data } = req.body || {};
  const room = req.params.room;
  if (!ROOM_RX.test(room) || !peer || !to || !['offer', 'answer', 'ice', 'bye'].includes(type)) throw new HttpError(400, 'Bad signal.');
  const me = await MeetPeer.exists({ room, peer });
  if (!me) throw new HttpError(410, 'You have left this meeting.');
  if (JSON.stringify(data || null).length > 60000) throw new HttpError(413, 'Signal too large.');
  await MeetSignal.create({ room, to, from: peer, type, data });
  res.json({ ok: true });
}));

/** Collect messages for you and the current list of people. Called about once a second. */
router.get('/:room/poll', asyncHandler(async (req, res) => {
  const room = req.params.room; const peer = String(req.query.peer || '');
  if (!ROOM_RX.test(room) || !peer) throw new HttpError(400, 'Bad request.');
  const me = await MeetPeer.findOneAndUpdate({ room, peer }, { seen: new Date() });
  if (!me) throw new HttpError(410, 'You have left this meeting.');
  const knock = me.role === 'host' ? liveKnock((await Meeting.findOne({ room }).select('knock').lean()) || {}) : null;
  const signals = await MeetSignal.find({ room, to: peer }).sort({ _id: 1 }).limit(200).lean();
  if (signals.length) await MeetSignal.deleteMany({ _id: { $in: signals.map((s) => s._id) } });
  res.set('Cache-Control', 'no-store');
  res.json({ signals: signals.map((s) => ({ from: s.from, type: s.type, data: s.data })), peers: (await livePeers(room)).filter((p) => p.peer !== peer), knock });
}));

/** A patient who is early asks to be let in. The clinic gets a notification; staff press "Let in". */
router.post('/:room/knock', joinLimiter, asyncHandler(async (req, res) => {
  const r = await loadRoom(req.params.room);
  const state = roomState(r);
  if (state === 'open') return res.json({ state });
  if (state !== 'early') throw new HttpError(403, 'This meeting is not available.');
  const name = String(req.body?.name || '').trim().slice(0, 60) || (r.appt ? r.appt.name : 'Patient');
  const fresh = !liveKnock(r.m);
  await Meeting.updateOne({ room: r.m.room }, { knock: { name, at: new Date() } });
  if (fresh) {
    await notify({
      type: 'meeting', appointment: r.appt?._id, actor: 'Website',
      title: `${r.appt ? r.appt.name : name} is waiting to join early`,
      body: 'Open the meeting and press Let in.', link: `/meet/${r.m.room}`
    });
  }
  res.json({ state, waiting: true });
}));

/** Staff let the patient in now: the room opens straight away (and stays open at least 2 hours). */
router.post('/:room/admit', requireAuth, requirePermission('appointments'), asyncHandler(async (req, res) => {
  const r = await loadRoom(req.params.room);
  const now = new Date();
  const closesAt = new Date(Math.max(new Date(r.m.closesAt).getTime(), now.getTime() + 2 * 3600000));
  await Meeting.updateOne({ room: r.m.room }, { opensAt: now < r.m.opensAt ? now : r.m.opensAt, closesAt, $unset: { knock: 1 } });
  res.json({ ok: true });
}));

router.post('/:room/leave', asyncHandler(async (req, res) => {
  const peer = String(req.body?.peer || '');
  if (peer) await MeetPeer.deleteOne({ room: req.params.room, peer });
  res.json({ ok: true });
}));

// ---- Staff: instant meetings and appointment links ----
const staffOnly = [requireAuth, requirePermission('appointments')];

/** The clinic's default Google Meet backup link. */
router.get('/settings/backup', ...staffOnly, asyncHandler(async (req, res) => {
  res.json({ meetBackup: await defaultBackup() });
}));
router.put('/settings/backup', ...staffOnly, asyncHandler(async (req, res) => {
  const v = String(req.body?.meetBackup || '').trim();
  if (v && !isUrl(v)) throw new HttpError(400, 'The Google Meet link must start with https://');
  await Setting.findOneAndUpdate({ key: 'site' }, { $set: { meetBackup: v } }, { upsert: true });
  clearSettingsCache();
  res.json({ meetBackup: v });
}));

/** Start a meeting now (not tied to an appointment). */
router.post('/instant/new', ...staffOnly, asyncHandler(async (req, res) => {
  const given = req.body?.altLink;
  const altLink = given === undefined || given === null ? undefined : String(given).trim();
  if (altLink && !isUrl(altLink)) throw new HttpError(400, 'The backup link must start with https://');
  res.status(201).json(await createInstant({ title: String(req.body?.title || '').trim().slice(0, 120), altLink, userId: req.user._id }));
}));

/**
 * Create or change the video links of an appointment.
 * Body: { create?: true, regenerate?: true, link?: string ('' = use the clinic video room), altLink?: string }
 */
router.post('/appointment/:id', ...staffOnly, asyncHandler(async (req, res) => {
  const appt = await Appointment.findById(req.params.id);
  if (!appt) throw new HttpError(404, 'Appointment not found.');
  const b = req.body || {};
  for (const k of ['link', 'altLink']) {
    if (b[k] === undefined) continue;
    const v = String(b[k] || '').trim();
    if (v && !isUrl(v)) throw new HttpError(400, 'Links must start with https://');
    appt.meeting = { ...(appt.meeting?.toObject?.() || {}), [k]: v };
  }
  if (b.regenerate && appt.meeting?.room) {
    await Meeting.deleteOne({ room: appt.meeting.room });
    appt.meeting = { ...(appt.meeting?.toObject?.() || {}), room: '' };
  }
  await appt.save();
  const links = await syncMeeting(appt, { force: Boolean(b.create || b.regenerate), userId: req.user._id });
  res.json({ meeting: appt.meeting, links });
}));

export { roomUrl, meetingLinks };
export default router;
