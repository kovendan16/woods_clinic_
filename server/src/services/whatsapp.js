import { meetingLinks } from './meetings.js';
/**
 * WhatsApp messages through the official WhatsApp Business Cloud API (Meta).
 *
 * Messages a business starts (confirmations, alerts) must use templates approved in
 * Meta Business Manager. Set these in server/.env:
 *   WHATSAPP_TOKEN               permanent access token
 *   WHATSAPP_PHONE_NUMBER_ID     the sending number's ID (not the phone number itself)
 *   WHATSAPP_CONFIRM_TEMPLATE    template for patients, default "appointment_confirmed"
 *                                body: Hello {{1}}, your appointment at Woods Clinic is confirmed for {{2}} at {{3}} ({{4}}).
 *   WHATSAPP_ADMIN_TEMPLATE      template for the clinic, default "new_appointment_alert"
 *                                body: New appointment request: {{1}} ({{2}}) for {{3}} at {{4}}, {{5}}.
 *   WHATSAPP_TEMPLATE_LANG       template language code, default "en"
 *   WHATSAPP_ADMIN_NUMBERS       who gets new-booking alerts, comma separated, e.g. 919876543210
 *   WHATSAPP_DEFAULT_COUNTRY     added to 10-digit numbers, default 91 (India)
 * Without a token nothing is sent; staff get a ready-written wa.me link instead.
 */

const cfg = () => ({
  token: process.env.WHATSAPP_TOKEN || '',
  phoneId: process.env.WHATSAPP_PHONE_NUMBER_ID || '',
  confirmTemplate: process.env.WHATSAPP_CONFIRM_TEMPLATE || 'appointment_confirmed',
  adminTemplate: process.env.WHATSAPP_ADMIN_TEMPLATE || 'new_appointment_alert',
  lang: process.env.WHATSAPP_TEMPLATE_LANG || 'en',
  admins: String(process.env.WHATSAPP_ADMIN_NUMBERS || '').split(',').map((s) => s.trim()).filter(Boolean),
  country: String(process.env.WHATSAPP_DEFAULT_COUNTRY || '91').replace(/\D/g, '')
});

export const whatsappReady = () => Boolean(cfg().token && cfg().phoneId);

/** "+91 98765 43210" / "098765 43210" / "9876543210" -> "919876543210" */
export function waNumber(phone) {
  let d = String(phone || '').replace(/\D/g, '').replace(/^0+/, '');
  if (d.length === 10) d = cfg().country + d;
  return d;
}

const niceDate = (d) => new Date(`${d}T00:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: '2-digit', month: 'short', year: 'numeric', timeZone: 'UTC' });
const where = (a) => (a.consultationType === 'Online' ? 'online consultation' : 'at the clinic');
const videoLine = (a) => {
  const l = meetingLinks(a);
  if (!l) return '';
  return ` Join your video consultation here: ${l.main}` + (l.alt ? ` (backup link: ${l.alt})` : '') + '. The link opens 30 minutes before your time.';
};

/** The confirmation text, used for the manual wa.me link. */
export function confirmText(a) {
  return `Hello ${a.name}, your appointment at Woods Clinic is confirmed for ${niceDate(a.date)} at ${a.time} (${a.service}, ${where(a)}).${videoLine(a)} `
    + 'Please reply to this message if you need to change it. Thank you!';
}
export const confirmLink = (a) => `https://wa.me/${waNumber(a.phone)}?text=${encodeURIComponent(confirmText(a))}`;

async function send(to, template, params) {
  const c = cfg();
  const ctrl = new AbortController();
  const timer = setTimeout(() => ctrl.abort(), 10000);
  try {
    const r = await fetch(`https://graph.facebook.com/v21.0/${c.phoneId}/messages`, {
      method: 'POST',
      signal: ctrl.signal,
      headers: { Authorization: `Bearer ${c.token}`, 'Content-Type': 'application/json' },
      body: JSON.stringify({
        messaging_product: 'whatsapp',
        to,
        type: 'template',
        template: { name: template, language: { code: c.lang }, components: [{ type: 'body', parameters: params.map((text) => ({ type: 'text', text: String(text).slice(0, 200) })) }] }
      })
    });
    const data = await r.json().catch(() => ({}));
    if (!r.ok) throw new Error(data?.error?.message || `WhatsApp API error ${r.status}`);
    return data?.messages?.[0]?.id || 'sent';
  } finally {
    clearTimeout(timer);
  }
}

/**
 * Sends the confirmation to the patient and records the result on the appointment.
 * Returns { sent, configured, error, link } for the staff screen. Never throws.
 */
export async function sendConfirmation(appt) {
  const link = confirmLink(appt);
  if (!whatsappReady()) return { sent: false, configured: false, link };
  try {
    await send(waNumber(appt.phone), cfg().confirmTemplate, [appt.name, niceDate(appt.date), appt.time, `${appt.service}, ${where(appt)}${meetingLinks(appt) ? `. Video link: ${meetingLinks(appt).main}` : ''}`]);
    appt.whatsapp = { confirmSentAt: new Date(), confirmError: '' };
    await appt.save();
    return { sent: true, configured: true, link };
  } catch (e) {
    console.error('[whatsapp] confirmation failed:', e.message);
    appt.whatsapp = { ...(appt.whatsapp?.toObject?.() || {}), confirmError: e.message.slice(0, 300) };
    await appt.save().catch(() => {});
    return { sent: false, configured: true, error: e.message, link };
  }
}

/** Alerts the clinic's WhatsApp number(s) about a new website booking. Never throws. */
export async function alertAdmins(appt) {
  const c = cfg();
  if (!whatsappReady() || c.admins.length === 0) return;
  await Promise.all(c.admins.map((n) => send(waNumber(n), c.adminTemplate, [appt.name, appt.phone, niceDate(appt.date), appt.time, appt.service])
    .catch((e) => console.error(`[whatsapp] admin alert to ${n} failed:`, e.message))));
}
