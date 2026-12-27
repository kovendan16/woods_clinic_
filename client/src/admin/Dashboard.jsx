import { useCallback, useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { api, formatDate } from '../api.js';
import { can, useAuth } from './auth.jsx';
import { Status, useToast } from './ui.jsx';
import { afterWhatsapp } from './whatsapp.js';
import { PageHead } from './AdminLayout.jsx';
import { ageGender, todayISO } from '../components/booking.js';

const slotHour = (t) => {
  const m = String(t).match(/^(\d{1,2})\s*(AM|PM)$/i);
  if (!m) return -1;
  return (Number(m[1]) % 12) + (m[2].toUpperCase() === 'PM' ? 12 : 0);
};
const ago = (iso) => {
  const mins = Math.max(0, Math.round((Date.now() - new Date(iso).getTime()) / 60000));
  if (mins < 60) return `${mins || 1} min ago`;
  if (mins < 60 * 24) return `${Math.round(mins / 60)} h ago`;
  return `${Math.round(mins / 60 / 24)} d ago`;
};
const avatar = { width: 40, height: 40, borderRadius: '50%', background: 'var(--soft)', color: 'var(--forest)', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' };
const rowStyle = { gap: 14, padding: '12px 0', borderTop: '1px solid #ECEADF', flexWrap: 'nowrap' };

function Tag({ children, color = 'var(--forest)', bg = 'var(--soft)' }) {
  return <span style={{ fontSize: 11, fontWeight: 700, padding: '2px 8px', borderRadius: 999, color, background: bg, letterSpacing: '.03em' }}>{children}</span>;
}

export default function Dashboard() {
  const { user } = useAuth();
  const toast = useToast();
  const [d, setD] = useState(null);
  const [error, setError] = useState('');
  const [tab, setTab] = useState('today');
  const [hour, setHour] = useState(new Date().getHours());
  const [resets, setResets] = useState([]); // staff "forgot password" requests waiting for the admin
  const canStaff = can(user, 'staff');

  const load = useCallback(() => {
    if (canStaff) api('/users/reset-requests').then((r) => setResets(r.items)).catch(() => {});
    return api(`/admin/stats?today=${todayISO()}`).then(setD).catch((e) => setError(e.message));
  }, [canStaff]);
  useEffect(() => { load(); }, [load]);
  // Keep "Now / Next" and new requests fresh while the dashboard stays open.
  useEffect(() => {
    const t = setInterval(() => { setHour(new Date().getHours()); load(); }, 60000);
    return () => clearInterval(t);
  }, [load]);

  async function setStatus(a, status) {
    try {
      const r = await api(`/appointments/${a.id}`, { method: 'PATCH', body: { status } });
      toast(`${a.name}: ${status.toLowerCase()}`);
      afterWhatsapp(r, toast);
      load();
    } catch (e) { toast(e.message); }
  }

  const hello = hour < 12 ? 'Good morning' : hour < 17 ? 'Good afternoon' : 'Good evening';
  const ap = d?.appointments;
  const stats = d ? [
    ap && ['Today\u2019s appointments', ap.today, 'calendar', '#DDF5A5', '#276B27', '/admin/appointments'],
    ap && ['Requests waiting', ap.pending, 'clock', '#FFF4D6', '#7A5200', '/admin/appointments'],
    ap && ['Next 7 days', ap.week, 'dash', '#E3EEF8', '#2C5F8A', '/admin/appointments'],
    ap && ['Overdue follow-ups', ap.overdueFollowUps, 'check', ap.overdueFollowUps ? '#F6DCD7' : '#F0EFE8', ap.overdueFollowUps ? '#9A2A1C' : '#3E4B41', '/admin/follow-ups'],
    d.staff && ['Active staff', d.staff.active, 'staff', '#F0EFE8', '#3E4B41', '/admin/staff']
  ].filter(Boolean) : [];

  // Today: the slot running this hour is "Now"; the first open one after it is "Next".
  const todayList = ap?.todayList || [];
  const open = (a) => ['Pending', 'Confirmed'].includes(a.status);
  const nowId = todayList.find((a) => open(a) && slotHour(a.time) === hour)?.id;
  const nextId = todayList.find((a) => open(a) && slotHour(a.time) > hour)?.id;

  function quick(a) {
    return (
      <div className="row" style={{ gap: 6, flexWrap: 'nowrap' }}>
        {a.status === 'Pending' && <button className="mini primary" onClick={() => setStatus(a, 'Confirmed')}>Confirm</button>}
        {a.status === 'Confirmed' && a.date <= todayISO() && <button className="mini" style={{ color: 'var(--forest)', borderColor: 'var(--forest)' }} onClick={() => setStatus(a, 'Completed')}>Done</button>}
      </div>
    );
  }

  function apptRow(a, showDate) {
    const isNow = a.id === nowId;
    const isNext = a.id === nextId;
    const past = !showDate && open(a) && slotHour(a.time) < hour;
    return (
      <div key={a.id} className="row" style={{ ...rowStyle, ...(isNow ? { background: '#F4FBE6', margin: '0 -12px', padding: '12px', borderRadius: 12, borderTop: 'none' } : {}) }}>
        <div style={{ width: 64, flex: 'none' }}>
          <div style={{ fontWeight: 700 }}>{a.time}</div>
          {showDate ? <div className="small muted">{formatDate(a.date)}</div> : isNow ? <Tag>NOW</Tag> : isNext ? <Tag color="#2C5F8A" bg="#E3EEF8">NEXT</Tag> : past ? <span className="small" style={{ color: 'var(--danger)' }}>Missed?</span> : null}
        </div>
        <span style={avatar}>{a.name.charAt(0).toUpperCase()}</span>
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontWeight: 500 }}>{a.name}{a.followUp && <span className="small" style={{ color: 'var(--forest)', fontWeight: 600 }}> · ↻ Follow-up</span>}</div>
          <div className="small muted">{[ageGender(a), a.service, a.consultationType].filter(Boolean).join(' · ')}</div>
        </div>
        <Status value={a.status} />
        {quick(a)}
      </div>
    );
  }

  return (
    <>
      <PageHead title={`${hello}, ${user.name.split(' ').slice(0, 2).join(' ')}`} text={`${formatDate(todayISO())} · here is what is happening at the clinic.`} />
      {error && <div className="error-box">{error}</div>}
      {resets.length > 0 && (
        <div className="panel pad stack reset-requests" style={{ gap: 10 }} role="region" aria-label="Password reset requests">
          <div className="row" style={{ gap: 10, justifyContent: 'space-between' }}>
            <div className="row" style={{ gap: 10 }}><Icon name="shield" size={18} /><strong>Password reset requests ({resets.length})</strong></div>
            <Link to="/admin/staff" className="mini">Open Staff page</Link>
          </div>
          {resets.slice(0, 5).map((r) => (
            <div key={r.id} className="reset-req">
              <div style={{ minWidth: 0 }}>
                <div style={{ fontWeight: 600 }}>{r.name ? <>{r.name} <span className="small muted" style={{ fontWeight: 400 }}>· {r.email}</span></> : <>{r.who ? `"${r.who}"` : 'Request from the staff login page'} <span className="small muted" style={{ fontWeight: 400 }}>· no account matched</span></>}</div>
                {r.matchedBy === 'message' && <div className="small" style={{ color: '#7A5200' }}>Found from the name in the message: check it is the right person</div>}
                {r.note && <div style={{ marginTop: 4, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>"{r.note}"</div>}
                <div className="small muted" style={{ marginTop: 4 }}>{new Date(r.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' })} · {r.device}</div>
              </div>
              <Link className="mini primary" style={{ flex: 'none' }} to={r.userId ? `/admin/staff?reset=${r.userId}` : `/admin/staff?request=${r.id}`}>Set new password</Link>
            </div>
          ))}
          {resets.length > 5 && <p className="small muted" style={{ margin: 0 }}>And {resets.length - 5} more on the Staff page.</p>}
        </div>
      )}
      <div className="stat-grid">
        {stats.map(([label, v, ic, bg, fg, to]) => (
          <Link key={label} to={to} className="panel stat" style={{ textDecoration: 'none', color: 'inherit' }}>
            <span className="ic" style={{ background: bg, color: fg }}><Icon name={ic} size={20} /></span>
            <span className="v">{v}</span><span className="small muted">{label}</span>
          </Link>
        ))}
      </div>

      {ap ? (
        <div className="row" style={{ gap: 24, alignItems: 'flex-start' }}>
          <div className="panel pad" style={{ flex: '1.6 1 480px', minWidth: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
              <div className="row" role="tablist" aria-label="Appointments" style={{ gap: 6 }}>
                {[['today', `Today (${todayList.length})`], ['upcoming', 'Upcoming']].map(([k, l]) => (
                  <button key={k} role="tab" aria-selected={tab === k} className="mini" onClick={() => setTab(k)}
                    style={tab === k ? { background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)', fontSize: 14 } : { fontSize: 14 }}>{l}</button>
                ))}
              </div>
              <Link to="/admin/appointments" className="small">View all →</Link>
            </div>
            <div style={{ marginTop: 10 }}>
              {tab === 'today' && (todayList.length === 0
                ? <p className="muted small" style={{ marginTop: 12 }}>No appointments today.</p>
                : todayList.map((a) => apptRow(a, false)))}
              {tab === 'upcoming' && (ap.upcoming.length === 0
                ? <p className="muted small" style={{ marginTop: 12 }}>No upcoming appointments.</p>
                : ap.upcoming.map((a) => apptRow(a, true)))}
            </div>
          </div>

          <div className="panel pad" style={{ flex: '1 1 340px', minWidth: 0 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <h2 style={{ fontSize: 18 }}>Appointment requests {ap.pending > 0 && <span className="status s-Pending" style={{ marginLeft: 6, verticalAlign: 'middle' }}>{ap.pending}</span>}</h2>
              <Link to="/admin/appointments" className="small">All requests →</Link>
            </div>
            {ap.requests.length === 0 && <p className="muted small" style={{ marginTop: 12 }}>No requests waiting. New bookings from the website appear here.</p>}
            {ap.requests.map((a) => (
              <div key={a.id} style={{ padding: '12px 0', borderTop: '1px solid #ECEADF', marginTop: 8 }}>
                <div className="row" style={{ justifyContent: 'space-between', gap: 8, flexWrap: 'nowrap' }}>
                  <div style={{ minWidth: 0 }}>
                    <div style={{ fontWeight: 500 }}>{a.name}</div>
                    <div className="small muted">{[ageGender(a), a.service].filter(Boolean).join(' · ')}</div>
                  </div>
                  <span className="small muted" style={{ flex: 'none' }} title={new Date(a.createdAt).toLocaleString()}>{a.source === 'website' ? 'Website' : 'Staff'} · {ago(a.createdAt)}</span>
                </div>
                <div className="row" style={{ justifyContent: 'space-between', gap: 8, marginTop: 8 }}>
                  <span className="small"><strong>{formatDate(a.date)}</strong> · {a.time} · {a.consultationType}</span>
                  <div className="row" style={{ gap: 6 }}>
                    <a className="mini" style={{ display: 'inline-flex', alignItems: 'center', textDecoration: 'none' }} href={`https://wa.me/${a.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">WhatsApp</a>
                    <button className="mini primary" onClick={() => setStatus(a, 'Confirmed')}>Confirm</button>
                    <button className="mini danger" onClick={() => { if (window.confirm(`Cancel the request from ${a.name}?`)) setStatus(a, 'Cancelled'); }}>Cancel</button>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      ) : d && can(user, 'blog') ? (
        <div className="panel pad"><p className="muted" style={{ margin: 0 }}>Go to <Link to="/admin/posts">Blog posts</Link> to write or edit articles.</p></div>
      ) : null}
    </>
  );
}
