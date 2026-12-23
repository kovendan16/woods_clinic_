import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { api, formatDate } from '../api.js';
import { Status, useToast } from './ui.jsx';
import { afterWhatsapp } from './whatsapp.js';
import { PageHead } from './AdminLayout.jsx';
import TimeSelect from '../components/TimeSelect.jsx';
import { addDays, ageGender, todayISO } from '../components/booking.js';
import { CLINIC } from '../data/site.js';

const VIEWS = [
  ['upcoming', 'Upcoming', 'Follow-up visits booked for today or later.'],
  ['overdue', 'Overdue', 'Follow-up date has passed but the visit is still pending or confirmed: mark it done, or reschedule.'],
  ['needs', 'Needs follow-up', 'Patients seen in the last 90 days who have nothing booked since. Book their next visit or send a reminder.'],
  ['done', 'Completed', 'Follow-up visits that took place.']
];
const QUICK = [['1 week', 7], ['2 weeks', 14], ['1 month', 30]];
const dayDiff = (iso, today) => Math.round((new Date(`${iso}T00:00:00`) - new Date(`${today}T00:00:00`)) / 864e5);
const when = (iso, today) => {
  const d = dayDiff(iso, today);
  if (d === 0) return 'Today';
  if (d === 1) return 'Tomorrow';
  if (d === -1) return 'Yesterday';
  return d > 0 ? `In ${d} days` : `${-d} days ago`;
};

function waReminder(a, view) {
  const msg = view === 'needs'
    ? `Hello ${a.name}, this is Woods Clinic. It has been a while since your visit on ${formatDate(a.date)}. Would you like to book a follow-up? Reply here or call ${CLINIC.phone}.`
    : `Hello ${a.name}, this is a reminder of your follow-up at Woods Clinic on ${formatDate(a.date)} at ${a.time}${a.consultationType === 'Online' ? ' (online)' : ''}. Reply here if you need to change it.`;
  return `https://wa.me/${a.phone.replace(/\D/g, '')}?text=${encodeURIComponent(msg)}`;
}

/** Inline form to book (or reschedule into) a follow-up visit. */
function BookFollowUp({ a, onDone, onCancel, reschedule = false }) {
  const toast = useToast();
  const [next, setNext] = useState({ date: addDays(todayISO(), 7), time: a.time, notes: '' });
  async function submit(e) {
    e.preventDefault();
    try {
      const r = reschedule
        ? await api(`/appointments/${a.id}`, { method: 'PATCH', body: { date: next.date, time: next.time, status: 'Confirmed' } })
        : await api(`/appointments/${a.id}/next`, { method: 'POST', body: { ...next, service: a.service, consultationType: a.consultationType } });
      toast(`Follow-up ${reschedule ? 'moved to' : 'booked for'} ${formatDate(next.date)} at ${next.time}`);
      afterWhatsapp(r, toast);
      onDone();
    } catch (err) { toast(err.message); }
  }
  return (
    <form onSubmit={submit} className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
      {QUICK.map(([l, n]) => <button type="button" key={l} className="mini" style={{ minHeight: 32 }} onClick={() => setNext({ ...next, date: addDays(todayISO(), n) })}>{l}</button>)}
      <input className="input" type="date" aria-label="Follow-up date" min={todayISO()} required style={{ minHeight: 34, width: 150, fontSize: 13 }} value={next.date} onChange={(e) => setNext({ ...next, date: e.target.value })} />
      <TimeSelect className="input" aria-label="Follow-up time" style={{ minHeight: 34, width: 120, fontSize: 13 }} date={next.date} excludeId={reschedule ? a.id : undefined} value={next.time} onChange={(t) => setNext((x) => ({ ...x, time: t }))} />
      <button className="mini primary">{reschedule ? 'Reschedule' : 'Book follow-up'}</button>
      <button type="button" className="mini" onClick={onCancel}>Cancel</button>
    </form>
  );
}

export default function FollowUps() {
  const toast = useToast();
  const [view, setView] = useState('upcoming');
  const [data, setData] = useState({ items: [], counts: {}, today: todayISO() });
  const [loading, setLoading] = useState(true);
  const [booking, setBooking] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api(`/appointments/followups?view=${view}&today=${todayISO()}`));
    } catch (e) { toast(e.message); } finally { setLoading(false); }
  }, [view, toast]);
  useEffect(() => { load(); setBooking(null); }, [load]);

  async function setStatus(a, status) {
    try {
      const r = await api(`/appointments/${a.id}`, { method: 'PATCH', body: { status } });
      toast(`Follow-up marked ${status.toLowerCase()}`);
      afterWhatsapp(r, toast);
      load();
    } catch (e) { toast(e.message); }
  }

  const info = VIEWS.find(([k]) => k === view);
  return (
    <>
      <PageHead title="Follow-ups" text="Keep track of return visits: who is coming back, who is overdue, and who has not rebooked." />

      <div className="row fu-tabs" role="tablist" aria-label="Follow-up views" style={{ gap: 8 }}>
        {VIEWS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} className="mini" onClick={() => setView(k)}
            style={view === k ? { background: k === 'overdue' ? 'var(--danger)' : 'var(--forest)', color: '#fff', borderColor: k === 'overdue' ? 'var(--danger)' : 'var(--forest)', minHeight: 40 } : { minHeight: 40, ...(k === 'overdue' && data.counts.overdue ? { color: 'var(--danger)', borderColor: '#E3C5C0' } : {}) }}>
            {l} <span style={{ opacity: 0.75 }}>({data.counts[k] ?? 0})</span>
          </button>
        ))}
      </div>
      <p className="small muted" style={{ margin: 0 }}>{info[2]}</p>

      <div className="panel table-wrap">
        <table className="t t-cards" style={{ '--tmin': '960px' }}>
          <thead>
            <tr>
              <th scope="col" style={{ width: '24%' }}>Patient</th>
              <th scope="col" style={{ width: '20%' }}>{view === 'needs' ? 'Last visit' : 'Follow-up'}</th>
              <th scope="col" style={{ width: '20%' }}>{view === 'needs' ? 'Service' : 'Previous visit'}</th>
              <th scope="col" style={{ width: '10%' }}>Status</th>
              <th scope="col" style={{ width: '26%', textAlign: 'right' }}>Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading && data.items.length === 0 && <tr><td colSpan={5} className="muted t-empty">Loading…</td></tr>}
            {!loading && data.items.length === 0 && <tr><td colSpan={5} className="muted t-empty">Nothing here right now.</td></tr>}
            {data.items.map((a) => (
              <tr key={a.id}>
                <td className="t-title">
                  <div style={{ fontWeight: 500 }}>{a.name}</div>
                  <div className="small muted">{a.phone}{ageGender(a) ? ` · ${ageGender(a)}` : ''}</div>
                </td>
                <td data-label={view === 'needs' ? 'Last visit' : 'Follow-up'}>
                  <div>{formatDate(a.date)} · {a.time}</div>
                  <div className="small" style={{ color: view === 'overdue' ? 'var(--danger)' : 'var(--muted)', fontWeight: view === 'overdue' ? 600 : 400 }}>{when(a.date, data.today)}{view !== 'needs' ? ` · ${a.service}` : ''}</div>
                </td>
                <td className="small" data-label={view === 'needs' ? 'Service' : 'Previous visit'}>
                  {view === 'needs' ? a.service : a.previous ? <>{formatDate(a.previous.date)} · {a.previous.time}<div className="muted">{a.previous.service}</div></> : <span className="muted">—</span>}
                </td>
                <td data-label="Status"><Status value={a.status} /></td>
                <td className="t-actions" style={{ textAlign: 'right' }}>
                  {booking === a.id ? (
                    <BookFollowUp a={a} reschedule={view === 'overdue'} onCancel={() => setBooking(null)} onDone={() => { setBooking(null); load(); }} />
                  ) : (
                    <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      <a className="mini" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href={waReminder(a, view)} target="_blank" rel="noreferrer">WhatsApp reminder</a>
                      {view === 'upcoming' && a.status === 'Pending' && <button className="mini primary" onClick={() => setStatus(a, 'Confirmed')}>Confirm</button>}
                      {(view === 'upcoming' || view === 'overdue') && <button className="mini" style={{ color: 'var(--forest)', borderColor: 'var(--forest)' }} onClick={() => setStatus(a, 'Completed')}>Done</button>}
                      {view === 'overdue' && <button className="mini" onClick={() => setBooking(a.id)}>Reschedule</button>}
                      {view === 'overdue' && <button className="mini danger" onClick={() => setStatus(a, 'Cancelled')}>No-show</button>}
                      {(view === 'needs' || view === 'done') && <button className="mini primary" onClick={() => setBooking(a.id)}>Book follow-up</button>}
                    </div>
                  )}
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">Book a follow-up from any appointment with <strong>Details → Next appointment</strong> on the <Link to="/admin/appointments">Appointments</Link> page, or from the Needs follow-up tab here.</p>
    </>
  );
}
