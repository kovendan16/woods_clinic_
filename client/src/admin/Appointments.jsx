import { Fragment, useCallback, useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { api, formatDate } from '../api.js';
import { useAuth } from './auth.jsx';
import { Status, useToast } from './ui.jsx';
import { afterWhatsapp } from './whatsapp.js';
import { PageHead } from './AdminLayout.jsx';
import { SERVICES, TIME_SLOTS } from '../data/site.js';
import { checkTableFile, downloadCSV, parseCSV } from './csv.js';
import AppointmentDetails from './AppointmentDetails.jsx';
import { InstantMeeting, TypeBadge, fmtDateTime } from './MeetingTools.jsx';
import { useNotify } from './notify.jsx';
import TimeSelect from '../components/TimeSelect.jsx';
import { addDays, ageGender, genderOptions, serviceOptions, todayISO, useBookingForm, weekOf } from '../components/booking.js';

const FILTERS = ['All', 'Pending', 'Confirmed', 'Completed', 'Cancelled'];
const RANGES = [['all', 'All dates'], ['yesterday', 'Yesterday'], ['today', 'Today'], ['tomorrow', 'Tomorrow'], ['week', 'This week'], ['custom', 'Custom']];
function rangeDates(range, custom) {
  const t = todayISO();
  if (range === 'today') return { from: t, to: t };
  if (range === 'yesterday') { const d = addDays(t, -1); return { from: d, to: d }; }
  if (range === 'tomorrow') { const d = addDays(t, 1); return { from: d, to: d }; }
  if (range === 'week') return weekOf(t);
  if (range === 'custom') return { from: custom.from, to: custom.to };
  return { from: '', to: '' };
}
const BLANK = { name: '', phone: '+91 ', email: '', age: '', gender: '', service: 'General consultation', date: '', time: '10 AM', consultationType: 'At the clinic', reason: '', notes: '' };

// ---- CSV: [column heading, field]. Read-only columns are exported but ignored on import.
const CSV_COLS = [
  ['id', 'id'], ['name', 'name'], ['phone', 'phone'], ['email', 'email'], ['age', 'age'], ['gender', 'gender'],
  ['consultation_type', 'consultationType'], ['service', 'service'], ['date', 'date'], ['time', 'time'],
  ['status', 'status'], ['reason', 'reason'], ['notes', 'notes'], ['source', null], ['handled_by', null], ['created_at', null]
];
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const HEADER_MAP = {
  ...Object.fromEntries(CSV_COLS.filter(([, f]) => f).map(([h, f]) => [norm(h), f])),
  patient: 'name', patientname: 'name', whatsapp: 'phone', whatsappnumber: 'phone', mobile: 'phone', phonenumber: 'phone',
  sex: 'gender', type: 'consultationType', appointmentdate: 'date', appointmenttime: 'time'
};

/** Excel cell → text the server understands (dates as YYYY-MM-DD, times as "10 AM"). */
function excelCell(v) {
  if (v === null || v === undefined) return '';
  if (v instanceof Date) {
    if (v.getUTCFullYear() < 1901) { // a time-only cell
      const h = v.getUTCHours();
      return `${h % 12 || 12}${v.getUTCMinutes() ? `:${String(v.getUTCMinutes()).padStart(2, '0')}` : ''} ${h < 12 ? 'AM' : 'PM'}`;
    }
    return v.toISOString().slice(0, 10);
  }
  if (typeof v === 'number' && v > 0 && v < 1) { // time stored as a fraction of a day
    const h = Math.round(v * 24);
    return `${h % 12 || 12} ${h < 12 ? 'AM' : 'PM'}`;
  }
  return String(v);
}

/** Reads a .csv or Excel .xlsx file into rows of text cells. */
async function tableFromFile(file) {
  if (/\.xlsx$/i.test(file.name)) {
    const { readSheet } = await import('read-excel-file/browser');
    const data = await readSheet(file);
    return data.map((r) => r.map(excelCell)).filter((r) => r.some((v) => String(v).trim() !== ''));
  }
  return parseCSV(await file.text());
}

function rowsFromTable(table) {
  if (table.length < 2) throw new Error('The file needs a header row and at least one appointment row.');
  const cols = table[0].map((h) => HEADER_MAP[norm(h)] || null);
  const missing = ['name', 'phone', 'date', 'time'].filter((c) => !cols.includes(c));
  if (missing.length && !cols.includes('id')) throw new Error(`The file needs these columns: ${missing.join(', ')}.`);
  const rows = table.slice(1).map((cells, i) => {
    const row = { line: i + 2 };
    cols.forEach((c, j) => { if (c) row[c] = String(cells[j] ?? '').trim().replace(/^'(?=[=+\-@])/, ''); });
    return row;
  });
  const real = rows.filter((r) => !isSampleRow(r));
  if (real.length) return real;
  // Only the template's sample rows: offer to import them as test appointments.
  if (!rows.length || !window.confirm('This file still has only the sample rows from the template (Example Patient, Example Online Patient).\n\nTo import your own appointments, type your patients over these rows (name, phone, date, time), save and import again.\n\nPress OK to import the sample rows as test appointments anyway, or Cancel to stop.')) return [];
  return rows;
}

// The template's sample rows. A row is skipped only while its name AND phone are still the sample ones,
// so a sample row the user has filled in with a real patient is imported.
const SAMPLE_PHONES = ['9876543210', '9123456789'];
const isSampleRow = (r) => /^example\b/i.test(r.name || '') && SAMPLE_PHONES.includes(String(r.phone || '').replace(/\D/g, '').slice(-10));

const TEMPLATE_COLS = ['name', 'phone', 'email', 'age', 'gender', 'consultation_type', 'service', 'date', 'time', 'status', 'reason', 'notes'];
function downloadTemplate() {
  const soon = (days) => new Date(Date.now() + days * 864e5).toISOString().slice(0, 10);
  downloadCSV('woods-clinic-appointments-template.csv', [
    TEMPLATE_COLS,
    ['Example Patient (sample rows: replace with your patients)', '+91 98765 43210', 'patient@example.com', '36', 'Female', 'At the clinic', SERVICES[0]?.short || 'General consultation', soon(1), TIME_SLOTS[1], 'Confirmed', 'Stress and poor sleep', 'First visit'],
    ['Example Online Patient', '+91 91234 56789', '', '52', 'Male', 'Online', 'General consultation', soon(2), TIME_SLOTS[5], 'Pending', '', '']
  ]);
}

export default function Appointments() {
  const { user } = useAuth();
  const toast = useToast();
  const [filter, setFilter] = useState('All');
  const [q, setQ] = useState('');
  const [data, setData] = useState({ items: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [showForm, setShowForm] = useState(false);
  const [f, setF] = useState(BLANK);
  const { form: bookingForm } = useBookingForm();
  const [range, setRange] = useState('all');
  const [custom, setCustom] = useState({ from: '', to: '' });
  const [followOnly, setFollowOnly] = useState(false);
  // ?open=<id> (from a notification): show just that appointment with its details open.
  const [search, setSearch] = useSearchParams();
  const onlyId = search.get('open') || '';
  const showAll = () => { search.delete('open'); setSearch(search, { replace: true }); setOpenId(null); };
  const [busy, setBusy] = useState('');
  const [openId, setOpenId] = useState(null);
  const [report, setReport] = useState(null);
  const fileRef = useRef(null);

  const dates = rangeDates(range, custom);
  const params = useCallback(() => {
    const p = new URLSearchParams();
    if (filter !== 'All') p.set('status', filter);
    if (q.trim()) p.set('q', q.trim());
    if (dates.from) p.set('from', dates.from);
    if (dates.to) p.set('to', dates.to);
    if (followOnly) p.set('followUp', '1');
    if (onlyId) p.set('id', onlyId);
    return p;
  }, [filter, q, dates.from, dates.to, followOnly, onlyId]);
  useEffect(() => { if (onlyId) setOpenId(onlyId); }, [onlyId]);
  // Seeing this page counts as seeing the new requests: clear the sidebar number and reload the list.
  const { summary, refresh } = useNotify();
  useEffect(() => {
    if (!summary.newBookings) return;
    api('/notifications/read-all', { method: 'POST', body: { type: 'booking' } }).then(refresh).catch(() => {});
    load();
  }, [summary.newBookings]); // eslint-disable-line react-hooks/exhaustive-deps

  async function exportCSV() {
    setBusy('export');
    try {
      const { items } = await api(`/appointments/export?${params()}`);
      if (!items.length) { toast('No appointments to export'); return; }
      const rows = items.map((a) => CSV_COLS.map(([h, fld]) => {
        if (h === 'source') return a.source;
        if (h === 'handled_by') return a.handledBy || '';
        if (h === 'created_at') return a.createdAt ? new Date(a.createdAt).toISOString().replace('T', ' ').slice(0, 16) : '';
        return a[fld] ?? '';
      }));
      const tag = [filter !== 'All' && filter.toLowerCase(), range !== 'all' && (range === 'custom' ? `${dates.from || 'start'}-to-${dates.to || 'end'}` : range), followOnly && 'follow-ups', q.trim() && 'search'].filter(Boolean).join('-');
      downloadCSV(`woods-clinic-appointments${tag ? `-${tag}` : ''}-${new Date().toISOString().slice(0, 10)}.csv`, [CSV_COLS.map(([h]) => h), ...rows]);
      toast(`Exported ${rows.length} appointment${rows.length === 1 ? '' : 's'}`);
    } catch (e) {
      toast(e.message);
    } finally {
      setBusy('');
    }
  }

  async function importCSV(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (/\.(xls|xlsm|ods|numbers)$/i.test(file.name)) {
      toast('This file type cannot be read. In Excel choose File → Save As → "Excel Workbook (.xlsx)" or "CSV UTF-8", then import that file.');
      return;
    }
    const bad = await checkTableFile(file);
    if (bad) { toast(bad); return; }
    try {
      const rows = rowsFromTable(await tableFromFile(file));
      if (!rows.length) return;
      if (!window.confirm(`Import ${rows.length} row${rows.length === 1 ? '' : 's'} from ${file.name}?\nRows with an id update that appointment; rows without one are added as new.`)) return;
      setBusy('import');
      const d = await api('/appointments/import', { method: 'POST', body: { rows } });
      setReport({ ...d, file: file.name });
      toast(d.created || d.updated
        ? `Imported: ${d.created} added, ${d.updated} updated${d.errors.length ? `, ${d.errors.length} rows need fixing (see list)` : ''}`
        : d.errors.length ? `Nothing imported: ${d.errors.length} row${d.errors.length === 1 ? '' : 's'} need fixing. See the list above the table.` : 'Nothing new to import: those appointments are already there.');
      load();
    } catch (err) {
      toast(err.message);
    } finally {
      setBusy('');
    }
  }

  const load = useCallback(async () => {
    setLoading(true);
    try {
      setData(await api(`/appointments?${params()}`));
    } catch (e) {
      toast(e.message);
    } finally {
      setLoading(false);
    }
  }, [params, toast]);

  useEffect(() => { const t = setTimeout(load, 250); return () => clearTimeout(t); }, [load]);

  async function setStatus(a, status) {
    try {
      const r = await api(`/appointments/${a.id}`, { method: 'PATCH', body: { status } });
      toast(`Appointment ${status.toLowerCase()}`);
      afterWhatsapp(r, toast);
      load();
    } catch (e) { toast(e.message); }
  }

  // ---- Bulk selection (admin only)
  const isAdmin = user.role === 'admin';
  const [selected, setSelected] = useState(() => new Set());
  const visibleIds = data.items.map((a) => a.id);
  const selCount = visibleIds.filter((id) => selected.has(id)).length;
  const allSelected = visibleIds.length > 0 && selCount === visibleIds.length;
  useEffect(() => { // keep only rows still on screen after filtering or reloading
    setSelected((s) => { const keep = new Set(data.items.filter((a) => s.has(a.id)).map((a) => a.id)); return keep.size === s.size ? s : keep; });
  }, [data.items]);
  const toggleOne = (id) => setSelected((s) => { const n = new Set(s); if (n.has(id)) n.delete(id); else n.add(id); return n; });
  const toggleAll = () => setSelected(allSelected ? new Set() : new Set(visibleIds));
  const selectAllRef = useCallback((el) => { if (el) el.indeterminate = selCount > 0 && !allSelected; }, [selCount, allSelected]);

  async function removeSelected() {
    const ids = visibleIds.filter((id) => selected.has(id));
    if (!ids.length) return;
    if (!window.confirm(`Delete ${ids.length} appointment${ids.length === 1 ? '' : 's'}? Their uploaded files are deleted too. This cannot be undone.`)) return;
    setBusy('bulk');
    try {
      const r = await api('/appointments/bulk-delete', { method: 'POST', body: { ids } });
      toast(`Deleted ${r.deleted} appointment${r.deleted === 1 ? '' : 's'}`);
      setSelected(new Set());
      if (ids.includes(openId)) setOpenId(null);
      load();
    } catch (e) { toast(e.message); } finally { setBusy(''); }
  }

  async function remove(a) {
    if (!window.confirm(`Delete the appointment for ${a.name}? This cannot be undone.`)) return;
    try {
      await api(`/appointments/${a.id}`, { method: 'DELETE' });
      toast('Appointment deleted');
      load();
    } catch (e) { toast(e.message); }
  }

  async function save(e) {
    e.preventDefault();
    try {
      const r = await api('/appointments/staff', { method: 'POST', body: f });
      toast('Appointment added');
      afterWhatsapp(r, toast);
      setF(BLANK);
      setShowForm(false);
      load();
    } catch (err) { toast(err.message); }
  }

  const total = Object.values(data.counts).reduce((a, b) => a + b, 0);
  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHead title="Appointments" text="Requests from the website booking form and bookings added by staff.">
        <button className="abtn secondary" onClick={exportCSV} disabled={!!busy} title="Exports the appointments matching the current filter and search"><Icon name="download" size={16} />{busy === 'export' ? 'Exporting…' : 'Export CSV'}</button>
        <button className="abtn secondary" onClick={() => fileRef.current?.click()} disabled={!!busy}><Icon name="upload" size={16} />{busy === 'import' ? 'Importing…' : 'Import CSV / Excel'}</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv,.xlsx,application/vnd.openxmlformats-officedocument.spreadsheetml.sheet" hidden onChange={importCSV} />
        <button className="abtn secondary" onClick={downloadTemplate} title="Blank CSV with the right columns and example rows"><Icon name="download" size={16} />Template</button>
        <InstantMeeting />
        <button className="abtn primary" onClick={() => setShowForm(!showForm)}><Icon name="plus" size={16} />New appointment</button>
      </PageHead>

      {report && (
        <div className="panel pad stack" style={{ gap: 8 }} role="status">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Import from {report.file}: {report.created} added, {report.updated} updated{report.duplicates ? `, ${report.duplicates} already there` : ''}{report.errors.length ? `, ${report.errors.length} skipped` : ''}</strong>
            <button className="mini text" onClick={() => setReport(null)}>Close</button>
          </div>
          {report.errors.length > 0 && (
            <ul className="small" style={{ margin: 0, paddingLeft: 18, color: 'var(--danger)', maxHeight: 220, overflow: 'auto' }}>
              {report.errors.map((er) => <li key={er.line}>Row {er.line}: {er.error}</li>)}
            </ul>
          )}
          <p className="small muted">Needed for new rows: name, phone, date (YYYY-MM-DD or DD/MM/YYYY) and time ({TIME_SLOTS.join(', ')}). Status is Pending, Confirmed, Completed or Cancelled. Use the Template button for a ready-made file, or export and edit that file.</p>
        </div>
      )}

      {showForm && (
        <form onSubmit={save} className="panel pad form-grid" style={{ alignItems: 'end' }}>
          <div className="field"><label htmlFor="n-name">Patient name *</label><input id="n-name" className="input" value={f.name} onChange={set('name')} required /></div>
          <div className="field"><label htmlFor="n-phone">WhatsApp number *</label><input id="n-phone" className="input" type="tel" value={f.phone} onChange={set('phone')} required /></div>
          <div className="field"><label htmlFor="n-email">Email</label><input id="n-email" className="input" type="email" value={f.email} onChange={set('email')} /></div>
          <div className="field"><label htmlFor="n-age">Age</label><input id="n-age" className="input" type="number" min={0} max={120} value={f.age} onChange={set('age')} /></div>
          <div className="field"><label htmlFor="n-gender">Gender</label><select id="n-gender" className="input" value={f.gender} onChange={set('gender')}><option value="">Select</option>{genderOptions(bookingForm).map((o) => <option key={o}>{o}</option>)}</select></div>
          <div className="field"><label htmlFor="n-svc">Service</label><select id="n-svc" className="input" value={f.service} onChange={set('service')}>{serviceOptions(bookingForm).map((s) => <option key={s}>{s}</option>)}</select></div>
          <div className="field"><label htmlFor="n-date">Date *</label><input id="n-date" className="input" type="date" min={todayISO()} value={f.date} onChange={set('date')} required /></div>
          <div className="field"><label htmlFor="n-time">Time *</label><TimeSelect id="n-time" className="input" date={f.date} value={f.time} onChange={(t) => setF((x) => ({ ...x, time: t }))} /></div>
          <div className="field"><label htmlFor="n-type">Type</label><select id="n-type" className="input" value={f.consultationType} onChange={set('consultationType')}><option>At the clinic</option><option>Online</option></select></div>
          <div className="field" style={{ gridColumn: '1 / -1' }}><label htmlFor="n-reason">Reason for visit</label><input id="n-reason" className="input" value={f.reason} onChange={set('reason')} /></div>
          <div className="row" style={{ gap: 8 }}><button className="abtn primary">Save</button><button type="button" className="abtn secondary" onClick={() => setShowForm(false)}>Cancel</button></div>
        </form>
      )}

      {onlyId && (
        <div className="panel row" style={{ padding: '10px 14px', justifyContent: 'space-between', gap: 8, background: '#F7FBEF' }}>
          <span className="small">Showing the appointment from a notification.</span>
          <button className="mini" onClick={showAll}>Show all appointments</button>
        </div>
      )}

      <div className="panel" style={{ padding: '10px 12px', display: onlyId ? 'none' : 'flex', flexWrap: 'wrap', alignItems: 'center', gap: 8 }}>
        <span className="small muted" style={{ fontWeight: 600, marginRight: 4 }}>Date</span>
        <div className="row fu-tabs" role="group" aria-label="Filter by date" style={{ gap: 6 }}>
          {RANGES.map(([k, l]) => (
            <button key={k} className="mini" aria-pressed={range === k} onClick={() => setRange(k)}
              style={range === k ? { background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)' } : undefined}>{l}</button>
          ))}
        </div>
        {range === 'custom' && (
          <div className="row" style={{ gap: 6 }}>
            <input className="input" type="date" aria-label="From date" style={{ minHeight: 36, width: 160, fontSize: 13 }} value={custom.from} max={custom.to || undefined} onChange={(e) => setCustom({ ...custom, from: e.target.value })} />
            <span className="small muted">to</span>
            <input className="input" type="date" aria-label="To date" style={{ minHeight: 36, width: 160, fontSize: 13 }} value={custom.to} min={custom.from || undefined} onChange={(e) => setCustom({ ...custom, to: e.target.value })} />
            {(custom.from || custom.to) && <button className="mini text" onClick={() => setCustom({ from: '', to: '' })}>Clear</button>}
          </div>
        )}
        {range !== 'all' && range !== 'custom' && <span className="small muted">{dates.from === dates.to ? formatDate(dates.from) : `${formatDate(dates.from)} – ${formatDate(dates.to)}`}</span>}
        <label className="row small" style={{ gap: 6, marginLeft: 'auto' }}>
          <input type="checkbox" style={{ width: 18, height: 18, accentColor: 'var(--forest)' }} checked={followOnly} onChange={(e) => setFollowOnly(e.target.checked)} />Follow-ups only
        </label>
      </div>

      <div className="row appt-bar" style={{ justifyContent: 'space-between', gap: 12 }}>
        <div className="row fu-tabs" role="tablist" aria-label="Filter appointments" style={{ gap: 8 }}>
          {FILTERS.map((x) => (
            <button key={x} role="tab" aria-selected={filter === x} className="mini" onClick={() => setFilter(x)}
              style={filter === x ? { background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)', minHeight: 40 } : { minHeight: 40 }}>
              {x} <span style={{ opacity: 0.75 }}>({x === 'All' ? total : data.counts[x] || 0})</span>
            </button>
          ))}
        </div>
        <input type="search" aria-label="Search appointments" placeholder="Search name, phone, service" value={q} onChange={(e) => setQ(e.target.value)} className="input appt-search" style={{ maxWidth: 280, minHeight: 42 }} />
      </div>

      {isAdmin && selCount > 0 && (
        <div className="panel row" style={{ padding: '10px 16px', gap: 12, justifyContent: 'space-between', background: '#FFF4F2', borderColor: '#F3C9C2' }}>
          <span><strong>{selCount}</strong> selected{allSelected ? ' (all shown)' : ''}</span>
          <span className="row" style={{ gap: 8 }}>
            {!allSelected && <button className="mini" onClick={toggleAll}>Select all {visibleIds.length}</button>}
            <button className="mini" onClick={() => setSelected(new Set())}>Clear</button>
            <button className="mini danger" disabled={busy === 'bulk'} onClick={removeSelected}>{busy === 'bulk' ? 'Deleting…' : `Delete selected (${selCount})`}</button>
          </span>
        </div>
      )}

      <div className="panel table-wrap">
        <table className="t t-cards" style={{ '--tmin': '1000px' }}>
          <thead><tr>{isAdmin && <th scope="col" style={{ width: 40 }}><input type="checkbox" ref={selectAllRef} aria-label="Select all appointments" title="Select all" checked={allSelected} disabled={!visibleIds.length} onChange={toggleAll} style={{ width: 18, height: 18, accentColor: 'var(--forest)', cursor: 'pointer' }} /></th>}<th scope="col" style={{ width: '20%' }}>Patient</th><th scope="col" style={{ width: '9%' }}>Age / Gender</th><th scope="col" style={{ width: '14%' }}>Service</th><th scope="col" style={{ width: '12%' }}>Date &amp; time</th><th scope="col" style={{ width: '9%' }}>Type</th><th scope="col" style={{ width: '11%' }}>Handled by</th><th scope="col" style={{ width: '9%' }}>Status</th><th scope="col" style={{ width: '16%', textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {loading && data.items.length === 0 && <tr><td colSpan={isAdmin ? 9 : 8} className="muted t-empty">Loading…</td></tr>}
            {!loading && data.items.length === 0 && <tr><td colSpan={isAdmin ? 9 : 8} className="muted t-empty">No appointments found.</td></tr>}
            {data.items.map((a) => (
              <Fragment key={a.id}>
              <tr style={selected.has(a.id) ? { background: '#FFF8F6' } : openId === a.id ? { background: 'var(--ivory)' } : undefined}>
                {isAdmin && <td className="t-check"><input type="checkbox" aria-label={`Select appointment for ${a.name}`} checked={selected.has(a.id)} onChange={() => toggleOne(a.id)} style={{ width: 18, height: 18, accentColor: 'var(--forest)', cursor: 'pointer' }} /></td>}
                <td className="t-title"><div style={{ fontWeight: 500 }}>{a.name}</div><div className="small muted"><a href={`https://wa.me/${a.phone.replace(/\D/g, '')}`} target="_blank" rel="noreferrer">{a.phone}</a>{a.email ? ` · ${a.email}` : ''}</div>{a.reason && <div className="small muted" title={a.reason} style={{ maxWidth: 260, overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{a.reason}</div>}</td>
                <td data-label="Age / Gender">{ageGender(a) || <span className="muted">—</span>}</td>
                <td data-label="Service">{a.service}</td>
                <td data-label="Date & time"><div>{formatDate(a.date)} <span className="small muted">· {a.time}</span></div></td>
                <td data-label="Type"><TypeBadge a={a} /></td>
                <td data-label="Handled by">{a.handledBy || '—'}</td>
                <td data-label="Status"><Status value={a.status} />{a.status === 'Completed' && a.completedAt && <div className="small muted" style={{ marginTop: 4 }} title="Marked completed">✓ {fmtDateTime(a.completedAt)}</div>}{a.followUpOf && <div className="small" style={{ marginTop: 4, color: 'var(--forest)', fontWeight: 600 }}>↻ Follow-up</div>}</td>
                <td className="t-actions" style={{ textAlign: 'right' }}>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <button className="mini" aria-expanded={openId === a.id} onClick={() => setOpenId(openId === a.id ? null : a.id)}>
                      {openId === a.id ? 'Hide' : 'Details'}{a.files?.length ? ` · ${a.files.length} file${a.files.length === 1 ? '' : 's'}` : ''}
                    </button>
                    {a.status === 'Pending' && <button className="mini primary" onClick={() => setStatus(a, 'Confirmed')}>Confirm</button>}
                    {a.status === 'Confirmed' && <button className="mini" style={{ color: 'var(--forest)', borderColor: 'var(--forest)' }} onClick={() => setStatus(a, 'Completed')}>Complete</button>}
                    {['Pending', 'Confirmed'].includes(a.status) && <button className="mini danger" onClick={() => setStatus(a, 'Cancelled')}>Cancel</button>}
                    {user.role === 'admin' && <button className="mini danger" aria-label={`Delete appointment for ${a.name}`} onClick={() => remove(a)}>Delete</button>}
                  </div>
                </td>
              </tr>
              {openId === a.id && (
                <tr className="t-detail"><td colSpan={isAdmin ? 9 : 8} style={{ background: 'var(--ivory)', whiteSpace: 'normal' }}><AppointmentDetails a={a} user={user} form={bookingForm} onChanged={load} /></td></tr>
              )}
              </Fragment>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}
