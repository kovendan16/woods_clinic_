import { Fragment, useEffect, useRef, useState } from 'react';
import Icon from '../components/Icons.jsx';
import { api, formatDate } from '../api.js';
import { Status, useToast } from './ui.jsx';
import { afterWhatsapp } from './whatsapp.js';
import { feedbackUrl, feedbackWhatsapp } from './Feedback.jsx';
import TimeSelect from '../components/TimeSelect.jsx';
import { VideoCard, fmtDateTime } from './MeetingTools.jsx';
import { ageGender, genderOptions, serviceOptions, todayISO as today } from '../components/booking.js';

const MAX_MB = __FILE_MAX_MB__; // 4 MB on Vercel (its upload limit), 12 MB elsewhere
const grid2 = { display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(min(150px, 100%), 1fr))', gap: 8 };
const inp = { minHeight: 40 };
const size = (b) => (b >= 1024 * 1024 ? `${(b / 1024 / 1024).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);

function Section({ title, children, right }) {
  return (
    <section className="stack" style={{ gap: 10, padding: 16, border: '1px solid var(--line)', borderRadius: 14, background: '#fff', alignContent: 'start' }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><h3 style={{ fontSize: 15, margin: 0 }}>{title}</h3>{right}</div>
      {children}
    </section>
  );
}

/** Expanded panel under an appointment row: contact, notes, next visit, files. */
export default function AppointmentDetails({ a, user, form, onChanged }) {
  const toast = useToast();
  const [edit, setEdit] = useState(null);
  const [saving, setSaving] = useState(false);
  // Custom questions from the booking form, plus any answered ones since removed from it.
  const customFields = [
    ...(form?.fields || []).filter((x) => !x.builtIn),
    ...(a.extra || []).filter((x) => !(form?.fields || []).some((f) => f.key === x.key)).map((x) => ({ key: x.key, label: x.label, type: 'text', options: [] }))
  ];
  const ed = (k) => (e) => setEdit({ ...edit, [k]: e.target.value });
  const startEdit = () => setEdit({
    name: a.name, phone: a.phone, email: a.email || '', age: a.age ?? '', gender: a.gender || '', service: a.service,
    consultationType: a.consultationType, date: a.date, time: a.time, status: a.status, reason: a.reason || '',
    extra: Object.fromEntries((a.extra || []).map((x) => [x.key, x.value]))
  });
  const [sendingWa, setSendingWa] = useState(false);
  async function sendWhatsapp() {
    setSendingWa(true);
    try {
      const r = await api(`/appointments/${a.id}/whatsapp`, { method: 'POST' });
      afterWhatsapp(r, toast);
      onChanged();
    } catch (err) { toast(err.message); } finally { setSendingWa(false); }
  }
  // A one-time feedback link for this patient, opened in WhatsApp with the message written.
  async function askFeedback() {
    const win = window.open('', '_blank'); // opened now, so the pop-up blocker allows it
    try {
      const d = await api('/reviews/links', { method: 'POST', body: { appointment: a.id } });
      const url = feedbackWhatsapp(feedbackUrl(d.token), d.name, d.whatsappNumber);
      if (win) win.location.href = url; else window.location.href = url;
      toast('Feedback link ready: press Send in WhatsApp');
    } catch (err) { win?.close(); toast(err.message); }
  }
  async function saveEdit(e) {
    e.preventDefault();
    setSaving(true);
    if (await patch(edit, 'Appointment updated')) setEdit(null);
    setSaving(false);
  }
  const [notes, setNotes] = useState(a.notes || '');
  const [related, setRelated] = useState(null);
  const [next, setNext] = useState({ date: '', time: a.time, service: a.service, consultationType: a.consultationType, notes: '' });
  const [files, setFiles] = useState(a.files || []);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef(null);

  const loadRelated = () => api(`/appointments/${a.id}/related`).then((d) => setRelated(d.items)).catch(() => setRelated([]));
  useEffect(() => { loadRelated(); }, [a.id]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { setFiles(a.files || []); setNotes(a.notes || ''); }, [a]);

  async function patch(body, msg) {
    try {
      const r = await api(`/appointments/${a.id}`, { method: 'PATCH', body });
      toast(msg);
      afterWhatsapp(r, toast);
      onChanged();
      return true;
    } catch (e) { toast(e.message); return false; }
  }

  async function bookNext(e) {
    e.preventDefault();
    try {
      const r = await api(`/appointments/${a.id}/next`, { method: 'POST', body: next });
      toast(`Next appointment booked for ${formatDate(next.date)} at ${next.time}`);
      afterWhatsapp(r, toast);
      setNext({ ...next, date: '', notes: '' });
      loadRelated();
      onChanged();
    } catch (err) { toast(err.message); }
  }

  async function upload(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (!/\.(pdf|csv)$/i.test(file.name)) { toast('Please choose a PDF or CSV file.'); return; }
    if (file.size > MAX_MB * 1024 * 1024) { toast(`${file.name} is ${size(file.size)}. The limit is ${MAX_MB} MB.`); return; }
    // Quick look inside the file (the server checks it fully): a renamed file is refused at once.
    const head = new Uint8Array(await file.slice(0, 8).arrayBuffer());
    const pdf = String.fromCharCode(...head.subarray(0, 5)) === '%PDF-';
    if (/\.pdf$/i.test(file.name) && !pdf) { toast('That file is not a real PDF. Please upload the original PDF report.'); return; }
    if (/\.csv$/i.test(file.name) && (pdf || (head[0] === 0x50 && head[1] === 0x4b) || head.includes(0))) { toast('That file is not a plain-text CSV. In Excel choose File → Save As → "CSV UTF-8".'); return; }
    const form = new FormData();
    form.append('file', file);
    setUploading(true);
    try {
      const d = await api(`/appointments/${a.id}/files`, { method: 'POST', form });
      setFiles(d.files);
      toast('File uploaded');
      onChanged();
    } catch (err) { toast(err.message); } finally { setUploading(false); }
  }

  async function removeFile(f) {
    if (!window.confirm(`Delete ${f.name}? This cannot be undone.`)) return;
    try {
      const d = await api(`/appointments/${a.id}/files/${f._id}`, { method: 'DELETE' });
      setFiles(d.files);
      toast('File deleted');
      onChanged();
    } catch (err) { toast(err.message); }
  }

  const upcoming = (related || []).filter((r) => r.date >= today() && ['Pending', 'Confirmed'].includes(r.status)).sort((x, y) => x.date.localeCompare(y.date));
  const past = (related || []).filter((r) => !upcoming.includes(r));
  const linkStyle = { minHeight: 32, display: 'inline-flex', alignItems: 'center', textDecoration: 'none' };

  return (
    <div style={{ display: 'grid', gap: 14, gridTemplateColumns: 'repeat(auto-fit, minmax(min(300px, 100%), 1fr))', padding: '4px 0 8px' }}>
      <Section title={edit ? 'Edit appointment' : 'Patient & appointment'} right={!edit && <button className="mini" onClick={startEdit}>Edit</button>}>
        {edit ? (
          <form className="stack" style={{ gap: 8 }} onSubmit={saveEdit}>
            <div style={grid2}>
              <label className="small" style={{ gridColumn: '1 / -1' }}>Patient name *<input className="input" style={inp} value={edit.name} onChange={ed('name')} required /></label>
              <label className="small">Contact number (WhatsApp) *<input className="input" style={inp} type="tel" value={edit.phone} onChange={ed('phone')} required /></label>
              <label className="small">Email<input className="input" style={inp} type="email" value={edit.email} onChange={ed('email')} /></label>
              <label className="small">Age<input className="input" style={inp} type="number" min={0} max={120} value={edit.age} onChange={ed('age')} /></label>
              <label className="small">Gender
                <select className="input" style={inp} value={edit.gender} onChange={ed('gender')}>
                  <option value="">Not given</option>
                  {[...new Set([edit.gender, ...genderOptions(form)])].filter(Boolean).map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
              <label className="small">Service
                <select className="input" style={inp} value={edit.service} onChange={ed('service')}>
                  {[...new Set([edit.service, ...serviceOptions(form)])].filter(Boolean).map((o) => <option key={o}>{o}</option>)}
                </select>
              </label>
              <label className="small">Type
                <select className="input" style={inp} value={edit.consultationType} onChange={ed('consultationType')}><option>At the clinic</option><option>Online</option></select>
              </label>
              <label className="small">Date *<input className="input" style={inp} type="date" value={edit.date} onChange={ed('date')} required /></label>
              <label className="small">Time *<TimeSelect className="input" style={inp} date={edit.date} excludeId={a.id} value={edit.time} onChange={(t) => setEdit((x) => ({ ...x, time: t }))} /></label>
              <label className="small">Status
                <select className="input" style={inp} value={edit.status} onChange={ed('status')}>{['Pending', 'Confirmed', 'Completed', 'Cancelled'].map((s) => <option key={s}>{s}</option>)}</select>
              </label>
              <label className="small" style={{ gridColumn: '1 / -1' }}>Reason for visit<textarea className="input" rows={2} style={{ padding: 10, minHeight: 60 }} maxLength={2000} value={edit.reason} onChange={ed('reason')} /></label>
              {customFields.map((cf) => (
                cf.type === 'checkbox' ? (
                  <label key={cf.key} className="row small" style={{ gap: 8, gridColumn: '1 / -1' }}>
                    <input type="checkbox" style={{ width: 18, height: 18, accentColor: 'var(--forest)' }} checked={!!edit.extra[cf.key]} onChange={(e) => setEdit({ ...edit, extra: { ...edit.extra, [cf.key]: e.target.checked ? 'Yes' : '' } })} />{cf.label}
                  </label>
                ) : (
                  <label key={cf.key} className="small" style={cf.type === 'textarea' ? { gridColumn: '1 / -1' } : undefined}>{cf.label}
                    {['select', 'radio'].includes(cf.type) ? (
                      <select className="input" style={inp} value={edit.extra[cf.key] || ''} onChange={(e) => setEdit({ ...edit, extra: { ...edit.extra, [cf.key]: e.target.value } })}>
                        <option value="">Not given</option>
                        {[...new Set([edit.extra[cf.key], ...cf.options])].filter(Boolean).map((o) => <option key={o}>{o}</option>)}
                      </select>
                    ) : (
                      <input className="input" style={inp} type={['number', 'email', 'tel', 'date'].includes(cf.type) ? cf.type : 'text'} value={edit.extra[cf.key] || ''} onChange={(e) => setEdit({ ...edit, extra: { ...edit.extra, [cf.key]: e.target.value } })} />
                    )}
                  </label>
                )
              ))}
            </div>
            <div className="row" style={{ gap: 6 }}><button className="mini primary" disabled={saving}>{saving ? 'Saving…' : 'Save changes'}</button><button type="button" className="mini" onClick={() => setEdit(null)}>Cancel</button></div>
          </form>
        ) : (
          <>
            <div style={{ display: 'grid', gridTemplateColumns: 'auto 1fr', gap: '4px 12px' }} className="small">
              <span className="muted">Name</span><strong>{a.name}</strong>
              <span className="muted">Age / Gender</span><span>{ageGender(a) || '—'}</span>
              {a.dateOfBirth && <><span className="muted">Date of birth</span><span>{formatDate(a.dateOfBirth)}</span></>}
              <span className="muted">Service</span><span>{a.service}</span>
              <span className="muted">When</span><span>{formatDate(a.date)} · {a.time} · {a.consultationType}</span>
              {a.status === 'Completed' && a.completedAt && <><span className="muted">Completed</span><span style={{ color: 'var(--forest)', fontWeight: 600 }}>✓ {fmtDateTime(a.completedAt)}</span></>}
              {(a.extra || []).map((x) => <Fragment key={x.key}><span className="muted">{x.label}</span><span style={{ whiteSpace: 'pre-wrap' }}>{x.value}</span></Fragment>)}
              <span className="muted">Booked via</span><span>{a.source === 'website' ? 'Website form' : 'Staff'}{a.createdAt ? ` · ${formatDate(a.createdAt)}` : ''}</span>
            </div>
            <div>
              <div className="small muted">Contact number</div>
              <div style={{ fontWeight: 500 }}>{a.phone}</div>
              <div className="row" style={{ gap: 6, marginTop: 6 }}>
                <a className="mini" style={linkStyle} href={`tel:${a.phone.replace(/[^\d+]/g, '')}`}>Call</a>
              </div>
            </div>
            <div>
              <div className="small muted">WhatsApp confirmation</div>
              <div className="small" style={{ marginTop: 2 }}>
                {a.whatsapp?.confirmSentAt
                  ? <span style={{ color: 'var(--forest)', fontWeight: 600 }}>✓ Sent {new Date(a.whatsapp.confirmSentAt).toLocaleString('en-GB', { day: '2-digit', month: 'short', hour: 'numeric', minute: '2-digit' })}</span>
                  : a.whatsapp?.confirmError
                    ? <span style={{ color: 'var(--danger)' }} title={a.whatsapp.confirmError}>Automatic send failed</span>
                    : <span className="muted">{a.status === 'Confirmed' ? 'Not sent automatically' : 'Sent when the appointment is confirmed'}</span>}
              </div>
              {a.status === 'Completed' && (
                <button className="mini" style={{ marginTop: 6, marginRight: 6 }} onClick={askFeedback} title="Send the patient a link to rate their visit">★ Ask for feedback</button>
              )}
              {a.status === 'Confirmed' && (
                <button className="mini" style={{ marginTop: 6 }} disabled={sendingWa} onClick={sendWhatsapp}>
                  {sendingWa ? 'Sending…' : a.whatsapp?.confirmSentAt ? 'Resend on WhatsApp' : 'Send on WhatsApp'}
                </button>
              )}
            </div>
            <div>
              <div className="small muted">Email</div>
              {a.email ? (
                <>
                  <div style={{ fontWeight: 500, wordBreak: 'break-all' }}>{a.email}</div>
                  <a className="mini" style={{ ...linkStyle, marginTop: 6 }} href={`mailto:${a.email}?subject=${encodeURIComponent(`Your Woods Clinic appointment on ${formatDate(a.date)}`)}`}>Send email</a>
                </>
              ) : <div className="small muted">No email given</div>}
            </div>
          </>
        )}
        {a.reason && <div><div className="small muted">Reason for visit</div><div className="small" style={{ whiteSpace: 'pre-wrap' }}>{a.reason}</div></div>}
        <form className="stack" style={{ gap: 6 }} onSubmit={(e) => { e.preventDefault(); patch({ notes }, 'Notes saved'); }}>
          <label className="small muted" htmlFor={`notes-${a.id}`}>Staff notes</label>
          <textarea id={`notes-${a.id}`} className="input" rows={3} maxLength={2000} style={{ padding: 10, minHeight: 72 }} value={notes} onChange={(e) => setNotes(e.target.value)} />
          <div><button className="mini" disabled={notes === (a.notes || '')}>Save notes</button></div>
        </form>
      </Section>

      {(a.consultationType === 'Online' || a.meeting?.room || a.meeting?.link) && <VideoCard a={a} onChanged={onChanged} Section={Section} />}

      <Section title="Next appointment">
        {related === null ? <span className="small muted">Loading…</span> : (
          <>
            {upcoming.length > 0 ? (
              <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
                {upcoming.map((r) => (
                  <li key={r.id} className="row small" style={{ gap: 8, justifyContent: 'space-between', padding: '8px 10px', borderRadius: 10, background: 'var(--ivory)' }}>
                    <span><strong>{formatDate(r.date)}</strong> · {r.time} · {r.service}</span><Status value={r.status} />
                  </li>
                ))}
              </ul>
            ) : <p className="small muted" style={{ margin: 0 }}>No upcoming appointment booked for this patient.</p>}
            {past.length > 0 && (
              <details className="small">
                <summary style={{ cursor: 'pointer' }} className="muted">Other visits ({past.length})</summary>
                <ul style={{ margin: '6px 0 0', paddingLeft: 18 }}>{past.map((r) => <li key={r.id}>{formatDate(r.date)} · {r.time} · {r.service} · {r.status}</li>)}</ul>
              </details>
            )}
          </>
        )}
        <form onSubmit={bookNext} className="stack" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 10 }}>
          <div className="small" style={{ fontWeight: 600 }}>Book next visit</div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <input className="input" style={{ minHeight: 40, flex: '1 1 140px' }} type="date" aria-label="Next appointment date" min={today()} required value={next.date} onChange={(e) => setNext({ ...next, date: e.target.value })} />
            <TimeSelect className="input" style={{ minHeight: 40, flex: '0 1 130px' }} aria-label="Next appointment time" date={next.date} value={next.time} onChange={(t) => setNext((x) => ({ ...x, time: t }))} />
          </div>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <select className="input" style={{ minHeight: 40, flex: '1 1 160px' }} aria-label="Service" value={next.service} onChange={(e) => setNext({ ...next, service: e.target.value })}>
              {[...new Set([a.service, ...serviceOptions(form)])].map((s) => <option key={s}>{s}</option>)}
            </select>
            <select className="input" style={{ minHeight: 40, flex: '0 1 140px' }} aria-label="Consultation type" value={next.consultationType} onChange={(e) => setNext({ ...next, consultationType: e.target.value })}><option>At the clinic</option><option>Online</option></select>
          </div>
          <input className="input" style={{ minHeight: 40 }} placeholder="Note (optional)" maxLength={2000} value={next.notes} onChange={(e) => setNext({ ...next, notes: e.target.value })} />
          <div><button className="mini primary">Book next appointment</button></div>
        </form>
      </Section>

      <Section title={`Files (${files.length})`} right={
        <>
          <button className="mini" onClick={() => fileRef.current?.click()} disabled={uploading}><Icon name="upload" size={14} /> {uploading ? 'Uploading…' : 'Upload'}</button>
          <input ref={fileRef} type="file" accept=".pdf,.csv,application/pdf,text/csv" hidden onChange={upload} />
        </>
      }>
        <p className="small muted" style={{ margin: 0 }}>PDF or CSV, up to {MAX_MB} MB each. Only staff with appointment access can open these.</p>
        {files.length === 0 ? <p className="small muted" style={{ margin: 0 }}>No files yet.</p> : (
          <ul style={{ listStyle: 'none', margin: 0, padding: 0, display: 'grid', gap: 6 }}>
            {files.map((f) => (
              <li key={f._id} className="row small" style={{ gap: 8, justifyContent: 'space-between', flexWrap: 'nowrap', padding: '8px 10px', borderRadius: 10, background: 'var(--ivory)' }}>
                <span style={{ minWidth: 0 }}>
                  <span style={{ display: 'inline-block', fontSize: 11, fontWeight: 700, padding: '1px 6px', borderRadius: 6, marginRight: 6, background: f.kind === 'pdf' ? '#F6DCD7' : '#DDF0DA' }}>{(f.kind || '').toUpperCase()}</span>
                  <span style={{ fontWeight: 500, wordBreak: 'break-all' }}>{f.name}</span>
                  <div className="muted">{size(f.size)} · {f.uploadedBy || 'Staff'} · {formatDate(f.uploadedAt)}</div>
                </span>
                <span className="row" style={{ gap: 4, flexWrap: 'nowrap' }}>
                  <a className="mini" style={linkStyle} href={`/api/appointments/${a.id}/files/${f._id}`} download={f.name} aria-label={`Download ${f.name}`} title="Download"><Icon name="download" size={14} /></a>
                  {(user.role === 'admin' || f.uploadedById === user.id) && <button className="mini danger" aria-label={`Delete ${f.name}`} onClick={() => removeFile(f)}>Delete</button>}
                </span>
              </li>
            ))}
          </ul>
        )}
      </Section>
    </div>
  );
}
