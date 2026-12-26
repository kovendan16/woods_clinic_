import crypto from 'node:crypto';
import { env } from '../config/env.js';
import { Meeting } from '../models/Meeting.js';

// Appointment times are clinic local time (India by default).
const TZ = process.env.CLINIC_TZ_OFFSET || '+05:30';
const OPEN_BEFORE_MIN = 30; // patients can join this long before the start
const OPEN_AFTER_MIN = 180; // ...and until this long after it
const INSTANT_HOURS = 12;

export const newRoom = () => crypto.randomBytes(12).toString('base64url'); // 16 characters
export const roomUrl = (room) => `${env.siteUrl}/meet/${room}`;
export const isUrl = (s) => /^https:\/\/[^\s]+$/i.test(String(s || '').trim());

/** "2026-12-31" + "10 AM" -> Date in clinic time */
export function startsAtFor(date, time) {
  const m = String(time).match(/^(\d{1,2})\s*(AM|PM)$/i);
  let h = m ? Number(m[1]) % 12 : 9;
  if (m && m[2].toUpperCase() === 'PM') h += 12;
  return new Date(`${date}T${String(h).padStart(2, '0')}:00:00${TZ}`);
}

const windowFor = (startsAt) => ({
  opensAt: new Date(startsAt.getTime() - OPEN_BEFORE_MIN * 60000),
  closesAt: new Date(startsAt.getTime() + OPEN_AFTER_MIN * 60000)
});

/** The links a patient should get for an appointment: main video link and optional backup. */
export function meetingLinks(appt) {
  const m = appt.meeting || {};
  if (appt.consultationType !== 'Online' || (!m.room && !m.link)) return null;
  return { main: m.link || roomUrl(m.room), alt: m.altLink || '', room: m.room || '' };
}

/**
 * Keeps an appointment's video room in step with the appointment:
 * creates it when an online appointment is confirmed (or when `force` is set),
 * and moves its time window when the appointment is rescheduled.
 * Call before saving or right after; it saves the appointment when it changes it.
 */
export async function syncMeeting(appt, { force = false, userId } = {}) {
  const online = appt.consultationType === 'Online';
  const room = appt.meeting?.room;
  if (!online && !force) return null;
  if (!room && !(force || appt.status === 'Confirmed')) return null;
  const startsAt = startsAtFor(appt.date, appt.time);
  if (!room) {
    const code = newRoom();
    await Meeting.create({ room: code, kind: 'appointment', appointment: appt._id, startsAt, ...windowFor(startsAt), altLink: appt.meeting?.altLink || '', createdBy: userId });
    appt.meeting = { ...(appt.meeting?.toObject?.() || appt.meeting || {}), room: code };
    await appt.save();
  } else {
    await Meeting.updateOne({ room }, { startsAt, ...windowFor(startsAt), altLink: appt.meeting?.altLink || '' });
  }
  return meetingLinks(appt);
}

/** A meeting that is not tied to an appointment, open right away for a few hours. */
export async function createInstant({ title, altLink, userId }) {
  const room = newRoom();
  const now = new Date();
  const m = await Meeting.create({
    room, kind: 'instant', title: title || 'Video consultation', startsAt: now, opensAt: now,
    closesAt: new Date(now.getTime() + INSTANT_HOURS * 3600000), altLink: isUrl(altLink) ? altLink.trim() : '', createdBy: userId
  });
  return { room, url: roomUrl(room), altLink: m.altLink, closesAt: m.closesAt };
}

/** STUN (and optional TURN) servers for the browsers. TURN helps on strict office/mobile networks. */
export function iceServers() {
  const list = [{ urls: ['stun:stun.l.google.com:19302', 'stun:stun1.l.google.com:19302'] }];
  if (process.env.TURN_URL) {
    list.push({ urls: process.env.TURN_URL.split(',').map((s) => s.trim()), username: process.env.TURN_USERNAME || '', credential: process.env.TURN_CREDENTIAL || '' });
  }
  return list;
}
