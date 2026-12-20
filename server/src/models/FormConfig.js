import mongoose from 'mongoose';

/**
 * The website booking form, editable from the admin panel.
 * Built-in fields map to Appointment columns; custom fields (key "c_…") are saved in appointment.extra.
 * Locked fields (name, phone, date, time) are always shown and required: a booking needs them.
 */
export const BUILTIN = {
  name: { type: 'text', label: 'Full name', placeholder: "Patient's full name", width: 'half', locked: true },
  phone: { type: 'tel', label: 'WhatsApp number', placeholder: '+91 ', width: 'half', locked: true },
  email: { type: 'email', label: 'Email', placeholder: 'you@example.com', width: 'half' },
  age: { type: 'number', label: 'Age', placeholder: 'Years', width: 'half' },
  gender: { type: 'select', label: 'Gender', width: 'half', options: ['Female', 'Male', 'Other', 'Prefer not to say'] },
  consultationType: { type: 'choice', label: 'Consultation type', width: 'full' },
  service: { type: 'select', label: 'Service', width: 'half' },
  date: { type: 'date', label: 'Preferred date', width: 'half', locked: true },
  time: { type: 'slots', label: 'Preferred time', width: 'full', locked: true },
  reason: { type: 'textarea', label: 'Reason for visit', placeholder: "Briefly describe your symptoms or what you'd like help with", width: 'full' }
};
export const CUSTOM_TYPES = ['text', 'textarea', 'number', 'email', 'tel', 'date', 'select', 'radio', 'checkbox'];
const WITH_OPTIONS = ['select', 'radio'];
const MAX_CUSTOM = 30;

export const DEFAULT_FORM = {
  title: 'Request an Appointment',
  intro: 'Share a few details and Woods Clinic will contact you on WhatsApp to confirm your consultation, online or at the clinic.',
  submitLabel: 'Request Appointment',
  successText: 'Woods Clinic will message you on WhatsApp to confirm your appointment.',
  fields: Object.entries(BUILTIN).map(([key, d]) => ({
    key, type: d.type, label: d.label, placeholder: d.placeholder || '', help: '', options: d.options || [],
    width: d.width, required: !!d.locked, enabled: true, builtIn: true, locked: !!d.locked
  }))
};

const s = (v, max) => String(v ?? '').trim().slice(0, max);

/** Cleans a form sent by the admin page; anything unknown is dropped. */
export function sanitizeForm(input = {}) {
  const out = {
    title: s(input.title, 120) || DEFAULT_FORM.title,
    intro: s(input.intro, 600),
    submitLabel: s(input.submitLabel, 40) || DEFAULT_FORM.submitLabel,
    successText: s(input.successText, 400) || DEFAULT_FORM.successText,
    fields: []
  };
  const seen = new Set();
  let custom = 0;
  for (const f of Array.isArray(input.fields) ? input.fields : []) {
    const key = s(f?.key, 20);
    if (seen.has(key)) continue;
    const base = BUILTIN[key];
    const isCustom = /^c_[a-z0-9]{4,12}$/.test(key);
    if (!base && !isCustom) continue;
    if (isCustom && (custom += 1) > MAX_CUSTOM) continue;
    const type = base ? base.type : CUSTOM_TYPES.includes(f.type) ? f.type : 'text';
    const options = (Array.isArray(f.options) ? f.options : String(f.options || '').split('\n'))
      .map((o) => s(o, 80)).filter(Boolean).filter((o, i, a) => a.indexOf(o) === i).slice(0, 40);
    const field = {
      key, type,
      label: s(f.label, 80) || base?.label || 'Untitled question',
      placeholder: s(f.placeholder, 120),
      help: s(f.help, 200),
      options: base ? (key === 'gender' || key === 'service' ? options : []) : WITH_OPTIONS.includes(type) ? options : [],
      width: f.width === 'full' || type === 'textarea' || type === 'slots' || type === 'choice' ? 'full' : 'half',
      required: base?.locked ? true : Boolean(f.required),
      enabled: base?.locked ? true : f.enabled !== false,
      builtIn: !!base,
      locked: !!base?.locked
    };
    if (WITH_OPTIONS.includes(type) && !base && field.options.length === 0) field.options = ['Option 1'];
    seen.add(key);
    out.fields.push(field);
  }
  // A built-in field can be hidden but never lost.
  for (const d of DEFAULT_FORM.fields) if (!seen.has(d.key)) out.fields.push({ ...d });
  return out;
}

const formConfigSchema = new mongoose.Schema(
  { key: { type: String, unique: true, default: 'booking' }, form: { type: mongoose.Schema.Types.Mixed } },
  { timestamps: true, minimize: false }
);
export const FormConfig = mongoose.model('FormConfig', formConfigSchema);

let cache = null;
export async function getBookingForm() {
  if (cache) return cache;
  const doc = await FormConfig.findOne({ key: 'booking' }).lean();
  cache = sanitizeForm(doc?.form || DEFAULT_FORM);
  return cache;
}
export async function saveBookingForm(input) {
  const form = sanitizeForm(input);
  await FormConfig.updateOne({ key: 'booking' }, { $set: { form } }, { upsert: true });
  cache = form;
  return form;
}
export function resetBookingFormCache() { cache = null; }
