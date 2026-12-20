import { useEffect, useState } from 'react';
import { api } from '../api.js';
import { CONDITIONS, SERVICES, TIME_SLOTS } from '../data/site.js';

export const todayISO = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

/** "5 PM" -> 17 */
const slotHour = (t) => {
  const m = String(t).match(/^(\d{1,2})\s*(AM|PM)$/i);
  if (!m) return 0;
  const h = Number(m[1]) % 12;
  return m[2].toUpperCase() === 'PM' ? h + 12 : h;
};

/**
 * Times that cannot be chosen for a date: already booked, or already past today.
 * excludeId leaves out the appointment being edited, so its own slot stays free.
 */
export function useSlotAvailability(date, excludeId) {
  const [booked, setBooked] = useState([]);
  const [loading, setLoading] = useState(false);
  useEffect(() => {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date || '')) { setBooked([]); return undefined; }
    let live = true;
    setLoading(true);
    api(`/appointments/slots?date=${date}${excludeId ? `&exclude=${excludeId}` : ''}`)
      .then((d) => { if (live) setBooked(d.booked); })
      .catch(() => { if (live) setBooked([]); })
      .finally(() => { if (live) setLoading(false); });
    return () => { live = false; };
  }, [date, excludeId]);
  const nowHour = new Date().getHours();
  const past = date === todayISO() ? TIME_SLOTS.filter((t) => slotHour(t) <= nowHour) : [];
  const reason = (t) => (booked.includes(t) ? 'Booked' : past.includes(t) ? 'Passed' : '');
  const free = TIME_SLOTS.filter((t) => !reason(t));
  return { booked, past, reason, free, loading, full: !!date && !loading && free.length === 0 };
}

export const DEFAULT_SERVICES = ['General consultation', ...SERVICES.map((s) => s.short), ...CONDITIONS.filter((c) => c.name !== 'Others').map((c) => c.name)];
export const serviceOptions = (form) => {
  const f = form?.fields?.find((x) => x.key === 'service');
  return f?.options?.length ? f.options : DEFAULT_SERVICES;
};
export const genderOptions = (form) => form?.fields?.find((x) => x.key === 'gender')?.options || ['Female', 'Male', 'Other', 'Prefer not to say'];

/** The editable booking form (served by /api/booking-form). */
export function useBookingForm() {
  const [form, setForm] = useState(null);
  const [error, setError] = useState('');
  useEffect(() => {
    api('/booking-form').then((d) => setForm(d.form)).catch((e) => setError(e.message));
  }, []);
  return { form, setForm, error };
}

/** "36 y · Female" for tables. */
export const ageGender = (a) => [a.age !== undefined && a.age !== null && a.age !== '' ? `${a.age} y` : '', a.gender || ''].filter(Boolean).join(' · ');

/** "2026-12-20" + n days, in local time. */
export function addDays(iso, n) {
  const [y, m, d] = iso.split('-').map(Number);
  const dt = new Date(y, m - 1, d + n);
  return `${dt.getFullYear()}-${String(dt.getMonth() + 1).padStart(2, '0')}-${String(dt.getDate()).padStart(2, '0')}`;
}

/** Monday–Sunday of the week containing iso. */
export function weekOf(iso) {
  const [y, m, d] = iso.split('-').map(Number);
  const day = new Date(y, m - 1, d).getDay(); // 0 = Sunday
  const from = addDays(iso, -((day + 6) % 7));
  return { from, to: addDays(from, 6) };
}
