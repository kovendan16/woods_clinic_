import mongoose from 'mongoose';
import { publish } from '../services/realtime.js';
import { pushNotification } from '../services/push.js';

/**
 * Something staff should know about (new booking, status change, file uploaded…).
 * Shown to everyone who has `perm`; read state is per person.
 */
const notificationSchema = new mongoose.Schema(
  {
    type: { type: String, enum: ['booking', 'status', 'reschedule', 'followup', 'file', 'import', 'staff-booking', 'meeting', 'password', 'feedback'], required: true },
    title: { type: String, required: true, maxlength: 200 },
    body: { type: String, maxlength: 500 },
    link: { type: String, maxlength: 300 },
    perm: { type: String, default: 'appointments' },
    appointment: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment' },
    actor: { type: String, maxlength: 120 }, // who did it ("Website" for public bookings)
    readBy: [{ type: mongoose.Schema.Types.ObjectId, ref: 'User' }],
    createdAt: { type: Date, default: Date.now, expires: 60 * 60 * 24 * 90 } // kept 90 days
  }
);
notificationSchema.index({ perm: 1, createdAt: -1 });

export const Notification = mongoose.model('Notification', notificationSchema);

/** Records a notification. Never throws: a failed notice must not break the action itself. */
export async function notify({ type, title, body, appointment, actor, actorId, perm = 'appointments', link }) {
  try {
    const q = appointment ? `?open=${appointment}` : '';
    const doc = await Notification.create({
      type, title: String(title).slice(0, 200), body: body ? String(body).slice(0, 500) : undefined, perm,
      appointment, actor, link: link || `/admin/appointments${q}`, readBy: actorId ? [actorId] : []
    });
    publish(doc, actorId); // open admin tabs: instantly, with sound
    // Phones/computers with the site closed. On Vercel the function may stop right after the reply,
    // so wait for the push to be sent there; elsewhere it runs in the background.
    const pushing = pushNotification(doc, actorId);
    if (process.env.VERCEL) await pushing;
  } catch (e) {
    console.error('[notify] failed:', e.message);
  }
}
