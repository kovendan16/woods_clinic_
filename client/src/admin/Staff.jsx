import { useEffect, useRef, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { api } from '../api.js';
import { useAuth } from './auth.jsx';
import { Switch, useToast, useBulkSelect, SelectBox, BulkBar } from './ui.jsx';
import { PageHead } from './AdminLayout.jsx';
import { checkTableFile, downloadCSV, parseCSV } from './csv.js';

const ROLES = [['receptionist', 'Receptionist'], ['doctor', 'Doctor'], ['editor', 'Content editor'], ['admin', 'Admin']];
const PERMS = [['appointments', 'Appointments'], ['blog', 'Blog posts'], ['categories', 'Blog categories'], ['staff', 'Staff & users'], ['settings', 'SEO & settings']];
const NONE = Object.fromEntries(PERMS.map(([k]) => [k, false]));
const ALL = Object.fromEntries(PERMS.map(([k]) => [k, true]));
const DEFAULTS = { receptionist: { appointments: true }, doctor: { appointments: true }, editor: { blog: true, categories: true }, admin: ALL };
const BLANK = { name: '', email: '', password: '', role: 'receptionist', permissions: { ...NONE, appointments: true } };

/** Dropdown list of every section, with an "All" option at the top. */
function PermPicker({ value, onChange, label, small }) {
  const [open, setOpen] = useState(false);
  const box = useRef(null);
  const allRef = useRef(null);
  const picked = PERMS.filter(([k]) => value?.[k]);
  const all = picked.length === PERMS.length;
  const some = picked.length > 0 && !all;
  const summary = all ? 'All sections' : picked.length === 0 ? 'Nothing' : picked.map(([, l]) => l).join(', ');

  useEffect(() => { if (allRef.current) allRef.current.indeterminate = some; }, [some, open]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const tick = { width: small ? 16 : 20, height: small ? 16 : 20, accentColor: 'var(--forest)', flex: 'none' };
  return (
    <div ref={box} style={{ position: 'relative', maxWidth: 340 }}>
      <button type="button" className="input" aria-haspopup="true" aria-expanded={open} aria-label={`${label}: ${summary}`} onClick={() => setOpen(!open)}
        style={{ minHeight: small ? 36 : 48, fontSize: small ? 13 : 14, display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 8, cursor: 'pointer', textAlign: 'left' }}>
        <span style={{ overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{summary}</span>
        <span className="small muted" style={{ display: 'inline-flex', alignItems: 'center', gap: 4, flex: 'none' }}>{picked.length}/{PERMS.length}<Icon name="chevron" size={14} /></span>
      </button>
      {open && (
        <div role="group" aria-label={label} style={{ marginTop: 6, padding: 6, background: '#fff', border: '1px solid var(--line)', borderRadius: 12, boxShadow: '0 8px 24px rgba(0,0,0,.08)', display: 'grid', gap: 2 }}>
          <label className="row small" style={{ gap: 8, padding: '8px 10px', borderRadius: 8, fontWeight: 600, borderBottom: '1px solid var(--line)', cursor: 'pointer' }}>
            <input ref={allRef} type="checkbox" style={tick} checked={all} onChange={(e) => onChange(e.target.checked ? { ...ALL } : { ...NONE })} />All
          </label>
          {PERMS.map(([k, l]) => (
            <label key={k} className="row small" style={{ gap: 8, padding: '8px 10px', borderRadius: 8, cursor: 'pointer' }}>
              <input type="checkbox" style={tick} checked={!!value?.[k]} onChange={(e) => onChange({ ...NONE, ...value, [k]: e.target.checked })} />{l}
            </label>
          ))}
        </div>
      )}
    </div>
  );
}

/** A random 12-character password, easy to read out (no 0/O, 1/l/I). */
function makePassword() {
  const chars = 'ABCDEFGHJKMNPQRSTUVWXYZabcdefghjkmnpqrstuvwxyz23456789';
  const bytes = crypto.getRandomValues(new Uint8Array(12));
  return Array.from(bytes, (b) => chars[b % chars.length]).join('');
}

const ago = (d) => {
  const m = Math.round((Date.now() - new Date(d)) / 60000);
  if (m < 1) return 'just now';
  if (m < 60) return `${m} min ago`;
  if (m < 60 * 24) return `${Math.round(m / 60)} h ago`;
  return new Date(d).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
};

// ---- CSV import / export
const CSV_HEAD = ['name', 'email', 'role', 'active', 'password', ...PERMS.map(([k]) => k)];
const norm = (s) => String(s || '').toLowerCase().replace(/[^a-z0-9]/g, '');
const HEADER_MAP = {
  name: 'name', fullname: 'name', email: 'email', emailaddress: 'email', role: 'role',
  active: 'active', status: 'active', password: 'password', newpassword: 'password',
  ...Object.fromEntries(PERMS.flatMap(([k, l]) => [[norm(k), `p:${k}`], [norm(l), `p:${k}`]]))
};
const YES = ['yes', 'y', 'true', '1', 'x', 'on', 'active'];
const NO = ['no', 'n', 'false', '0', 'off', 'inactive', ''];
const toRole = (v) => {
  const s = norm(v);
  if (!s) return '';
  const hit = ROLES.find(([k, l]) => norm(k) === s || norm(l) === s);
  return hit ? hit[0] : String(v).trim();
};

function rowsFromCSV(text) {
  const table = parseCSV(text);
  if (table.length < 2) throw new Error('The file needs a header row and at least one staff row.');
  const cols = table[0].map((h) => HEADER_MAP[norm(h)] || null);
  if (!cols.includes('email')) throw new Error('The file needs an "email" column.');
  return table.slice(1).map((cells, i) => {
    const row = { line: i + 2 };
    cols.forEach((c, j) => {
      if (!c) return;
      const raw = String(cells[j] ?? '').trim();
      const v = raw.replace(/^'(?=[=+\-@])/, ''); // undo export's formula guard
      if (c.startsWith('p:')) {
        row.permissions = row.permissions || {};
        row.permissions[c.slice(2)] = YES.includes(v.toLowerCase());
      } else if (c === 'active') {
        const l = v.toLowerCase();
        if (YES.includes(l)) row.active = true;
        else if (l && NO.includes(l)) row.active = false;
      } else if (c === 'role') {
        row.role = toRole(v);
      } else if (c === 'name') {
        if (v) row.name = v;
      } else {
        row[c] = v;
      }
    });
    return row;
  });
}

export default function Staff() {
  const { user: me } = useAuth();
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [f, setF] = useState(null);
  const [resetFor, setResetFor] = useState(null);
  const [newPass, setNewPass] = useState('');
  const [requests, setRequests] = useState([]);
  const [pick, setPick] = useState({}); // request id -> account chosen by the admin
  const resetReq = useRef(null); // request being answered, closed once the password is set
  const [shared, setShared] = useState(null); // { name, email, password } just set, to pass on
  const [params, setParams] = useSearchParams();
  const [importing, setImporting] = useState(false);
  const [report, setReport] = useState(null);
  const fileRef = useRef(null);

  const load = () => {
    api('/users/reset-requests').then((d) => setRequests(d.items)).catch(() => {});
    return api('/users').then((d) => setItems(d.items)).catch((e) => toast(e.message));
  };
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  // Opened from a "forgot their password" notification: open the new-password form for that person.
  useEffect(() => {
    if (!params.get('request')) return;
    params.delete('request');
    setParams(params, { replace: true });
    setTimeout(() => document.querySelector('.reset-requests')?.scrollIntoView({ behavior: 'smooth', block: 'start' }), 300);
  }, [params]); // eslint-disable-line react-hooks/exhaustive-deps

  const resetParam = params.get('reset');
  useEffect(() => {
    if (!resetParam || !items.length) return;
    const u = items.find((x) => x.id === resetParam);
    if (u) openReset(u);
    params.delete('reset');
    setParams(params, { replace: true });
  }, [resetParam, items]); // eslint-disable-line react-hooks/exhaustive-deps

  function openReset(u, reqId = null) {
    resetReq.current = reqId;
    setResetFor(u);
    setNewPass(makePassword());
    setShared(null);
    setTimeout(() => document.getElementById('r-pass')?.scrollIntoView({ behavior: 'smooth', block: 'center' }), 50);
  }

  async function setPassword(e) {
    e.preventDefault();
    const u = resetFor;
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body: { password: newPass }, seal: ['password'] });
      if (resetReq.current) await api(`/users/reset-requests/${resetReq.current}/dismiss`, { method: 'POST', body: { done: true } }).catch(() => {});
      resetReq.current = null;
      toast(`New password set for ${u.name}`);
      setShared({ name: u.name, email: u.email, password: newPass });
      setResetFor(null);
      load();
    } catch (err) { toast(err.message); }
  }

  async function dismiss(r) {
    try {
      await api(`/users/reset-requests/${r.id}/dismiss`, { method: 'POST', body: {} });
      setRequests((list) => list.filter((x) => x.id !== r.id));
    } catch (err) { toast(err.message); }
  }

  const copy = (text) => navigator.clipboard?.writeText(text).then(() => toast('Copied'), () => toast('Could not copy'));

  function exportCSV() {
    const yn = (b) => (b ? 'yes' : 'no');
    const rows = items.map((u) => [u.name, u.email, u.role, yn(u.active), '', ...PERMS.map(([k]) => yn(u.permissions?.[k]))]);
    downloadCSV(`woods-clinic-staff-${new Date().toISOString().slice(0, 10)}.csv`, [CSV_HEAD, ...rows]);
    toast(`Exported ${rows.length} staff`);
  }

  async function importCSV(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    const bad = await checkTableFile(file);
    if (bad) { toast(bad); return; }
    try {
      const rows = rowsFromCSV(await file.text());
      if (!window.confirm(`Import ${rows.length} row${rows.length === 1 ? '' : 's'} from ${file.name}?\nStaff with a matching email are updated; new emails become new accounts.`)) return;
      setImporting(true);
      const d = await api('/users/import', { method: 'POST', body: { rows }, seal: ['rows'] });
      setReport({ ...d, file: file.name });
      toast(`Imported: ${d.created} created, ${d.updated} updated${d.errors.length ? `, ${d.errors.length} skipped` : ''}`);
      load();
    } catch (err) {
      toast(err.message);
    } finally {
      setImporting(false);
    }
  }

  async function create(e) {
    e.preventDefault();
    try {
      await api('/users', { method: 'POST', body: f, seal: ['password'] });
      toast('Staff account created');
      setF(null);
      load();
    } catch (err) { toast(err.message); }
  }

  async function patch(u, body, msg) {
    try {
      await api(`/users/${u.id}`, { method: 'PATCH', body, seal: ['password'] });
      if (msg) toast(msg);
      load();
    } catch (err) { toast(err.message); }
  }

  async function remove(u) {
    if (!window.confirm(`Remove ${u.name}'s account?`)) return;
    try {
      await api(`/users/${u.id}`, { method: 'DELETE' });
      toast('Staff member removed');
      load();
    } catch (err) { toast(err.message); }
  }

  const roles = me.role === 'admin' ? ROLES : ROLES.filter(([r]) => r !== 'admin');

  // Bulk selection: your own account and admins you cannot manage are not selectable.
  const canPick = (u) => u.id !== me.id && !(u.role === 'admin' && me.role !== 'admin');
  const bulk = useBulkSelect(items.filter(canPick).map((u) => u.id));
  const [bulkBusy, setBulkBusy] = useState('');

  async function bulkActive(active) {
    const picked = items.filter((u) => bulk.has(u.id) && u.active !== active);
    if (!picked.length) { toast(`All selected accounts are already ${active ? 'active' : 'inactive'}`); return; }
    setBulkBusy(active ? 'on' : 'off');
    let done = 0;
    for (const u of picked) {
      try { await api(`/users/${u.id}`, { method: 'PATCH', body: { active } }); done += 1; } catch (e) { toast(`${u.name}: ${e.message}`); }
    }
    toast(`${done} account${done === 1 ? '' : 's'} switched ${active ? 'on' : 'off'}`);
    setBulkBusy(''); bulk.clear(); load();
  }

  async function bulkRemove() {
    const ids = bulk.ids();
    if (!window.confirm(`Remove ${ids.length} account${ids.length === 1 ? '' : 's'}? They will no longer be able to sign in. This cannot be undone.`)) return;
    setBulkBusy('delete');
    try {
      const r = await api('/users/bulk-delete', { method: 'POST', body: { ids } });
      toast(`Removed ${r.deleted} account${r.deleted === 1 ? '' : 's'}${r.skipped?.length ? `. Skipped: ${r.skipped.join('; ')}` : ''}`);
      bulk.clear(); load();
    } catch (e) { toast(e.message); } finally { setBulkBusy(''); }
  }

  return (
    <>
      <PageHead title="Staff & users" text="Create staff accounts and choose what each person can manage.">
        <button className="abtn secondary" onClick={exportCSV} disabled={!items.length}><Icon name="download" size={16} />Export CSV</button>
        <button className="abtn secondary" onClick={() => fileRef.current?.click()} disabled={importing}><Icon name="upload" size={16} />{importing ? 'Importing…' : 'Import CSV'}</button>
        <input ref={fileRef} type="file" accept=".csv,text/csv" hidden onChange={importCSV} />
        <button className="abtn primary" onClick={() => setF(f ? null : BLANK)}><Icon name="plus" size={16} />Add staff member</button>
      </PageHead>

      {requests.length > 0 && (
        <div className="panel pad stack reset-requests" style={{ gap: 12 }} role="region" aria-label="Password reset requests">
          <div className="row" style={{ gap: 10 }}><Icon name="shield" size={18} /><strong>Forgot password requests ({requests.length})</strong></div>
          {requests.map((r) => {
            const chosen = pick[r.id] ?? r.userId;
            const u = items.find((x) => x.id === chosen);
            const locked = u?.role === 'admin' && me.role !== 'admin';
            return (
              <div key={r.id} className="reset-req">
                <div style={{ minWidth: 0 }}>
                  {u
                    ? <div style={{ fontWeight: 600 }}>{u.name} <span className="small muted" style={{ fontWeight: 400 }}>· {u.email}</span></div>
                    : <div style={{ fontWeight: 600 }}>{r.who ? `"${r.who}"` : 'Request from the staff login page'} <span className="small muted" style={{ fontWeight: 400 }}>· no account matched</span></div>}
                  {u && chosen === r.userId && r.matchedBy && <div className="small" style={{ color: r.matchedBy === 'message' ? '#7A5200' : 'var(--forest)' }}>{r.matchedBy === 'email' ? 'Matched by the email they entered' : r.matchedBy === 'name' ? `Matched by the name they entered (${r.who})` : 'Found from the name in the message: check it is the right person'}</div>}
                  {r.note && <div style={{ marginTop: 4, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>"{r.note}"</div>}
                  <div className="small muted" style={{ marginTop: 4 }}>Sent {ago(r.at)} from {r.device}{r.ip ? `, IP ${r.ip}` : ''}</div>
                </div>
                <div className="row" style={{ gap: 6, flexWrap: 'wrap', justifyContent: 'flex-end' }}>
                  {(
                    <select className="input" aria-label="Which staff account is this?" style={{ minHeight: 34, fontSize: 13, maxWidth: 240 }} value={chosen || ''} onChange={(e) => setPick({ ...pick, [r.id]: e.target.value })}>
                      <option value="">Which account is this?</option>
                      {items.filter((x) => !(x.role === 'admin' && me.role !== 'admin')).map((x) => <option key={x.id} value={x.id}>{x.name} ({x.email})</option>)}
                    </select>
                  )}
                  {u && !locked ? <button className="mini primary" onClick={() => openReset(u, r.id)}>Set new password</button>
                    : u ? <span className="small muted">Only the admin can reset this account</span> : null}
                  <button className="mini text" onClick={() => dismiss(r)} title="Remove this request without changing a password">Dismiss</button>
                </div>
              </div>
            );
          })}
          <p className="small muted" style={{ margin: 0 }}>Anyone can send a message from the login page, so check with the person (for example by phone) before you share a new password. Nothing changes until you set one.</p>
        </div>
      )}

      {shared && (
        <div className="panel pad stack" style={{ gap: 10, borderColor: 'var(--forest)' }} role="status">
          <strong>Share the new password with {shared.name} privately</strong>
          <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
            <code className="pass-show">{shared.password}</code>
            <button className="mini" onClick={() => copy(shared.password)}>Copy password</button>
            <button className="mini" onClick={() => copy(`Your Woods Clinic staff login\nEmail: ${shared.email}\nNew password: ${shared.password}\nSign in at ${window.location.origin}/staff/login`)}>Copy message</button>
            <button className="mini text" onClick={() => setShared(null)}>Done</button>
          </div>
          <p className="small muted" style={{ margin: 0 }}>It is shown only now. Tell them in person, by phone or WhatsApp; they can change it after signing in.</p>
        </div>
      )}

      {report && (
        <div className="panel pad stack" style={{ gap: 8 }} role="status">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <strong>Import from {report.file}: {report.created} created, {report.updated} updated{report.errors.length ? `, ${report.errors.length} skipped` : ''}</strong>
            <button className="mini text" onClick={() => setReport(null)}>Close</button>
          </div>
          {report.errors.length > 0 && (
            <ul className="small" style={{ margin: 0, paddingLeft: 18, color: 'var(--danger)' }}>
              {report.errors.map((er) => <li key={er.line}>Row {er.line}: {er.error}</li>)}
            </ul>
          )}
          <p className="small muted">Columns: {CSV_HEAD.join(', ')}. Use yes/no for active and each section. Leave password blank to keep it; new staff need one (10+ characters). Tip: export first and edit that file.</p>
        </div>
      )}

      {f && (
        <form onSubmit={create} className="panel pad stack" style={{ gap: 16 }}>
          <h2 style={{ fontSize: 18 }}>New staff member</h2>
          <div className="form-grid">
            <div className="field"><label htmlFor="u-name">Full name</label><input id="u-name" className="input" value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} required /></div>
            <div className="field"><label htmlFor="u-email">Email (used to sign in)</label><input id="u-email" className="input" type="email" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
            <div className="field"><label htmlFor="u-pass">First password (10+ characters)</label><input id="u-pass" className="input" type="text" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required minLength={10} /></div>
            <div className="field"><label htmlFor="u-role">Role</label>
              <select id="u-role" className="input" value={f.role} onChange={(e) => setF({ ...f, role: e.target.value, permissions: { ...NONE, ...DEFAULTS[e.target.value] } })}>
                {roles.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
              </select>
            </div>
          </div>
          {f.role !== 'admin' && (
            <div className="field">
              <span className="label">Can manage</span>
              <PermPicker label="Can manage" value={f.permissions} onChange={(p) => setF({ ...f, permissions: p })} />
            </div>
          )}
          <p className="small muted">Share the first password with the staff member privately. They can change it after signing in.</p>
          <div className="row" style={{ gap: 8 }}><button className="abtn primary">Create account</button><button type="button" className="abtn secondary" onClick={() => setF(null)}>Cancel</button></div>
        </form>
      )}

      <BulkBar bulk={bulk} noun="account">
        <button className="mini" disabled={!!bulkBusy} onClick={() => bulkActive(true)}>{bulkBusy === 'on' ? 'Switching on…' : 'Switch on'}</button>
        <button className="mini" disabled={!!bulkBusy} onClick={() => bulkActive(false)}>{bulkBusy === 'off' ? 'Switching off…' : 'Switch off'}</button>
        <button className="mini danger" disabled={!!bulkBusy} onClick={bulkRemove}>{bulkBusy === 'delete' ? 'Removing…' : `Remove selected (${bulk.count})`}</button>
      </BulkBar>
      <div className="panel table-wrap">
        <table className="t t-cards" style={{ '--tmin': '900px' }}>
          <thead><tr><th scope="col" style={{ width: 40 }}><SelectBox label="Select all staff accounts" title="Select all (your own account is not included)" ref={bulk.headerRef} checked={bulk.all} disabled={!bulk.total} onChange={bulk.toggleAll} /></th><th scope="col" style={{ width: '27%' }}>Name</th><th scope="col" style={{ width: '14%' }}>Role</th><th scope="col" style={{ width: '27%' }}>Can manage</th><th scope="col" style={{ width: '12%' }}>Status</th><th scope="col" style={{ width: '20%', textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {items.map((u) => {
              const self = u.id === me.id;
              const locked = u.role === 'admin' && me.role !== 'admin';
              return (
                <tr key={u.id} style={bulk.has(u.id) ? { background: '#FFF8F6' } : undefined}>
                  <td className="t-check">{canPick(u) && <SelectBox label={`Select ${u.name}`} checked={bulk.has(u.id)} onChange={() => bulk.toggle(u.id)} />}</td>
                  <td className="t-title"><div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}><span style={{ width: 38, height: 38, borderRadius: '50%', background: 'var(--forest)', color: '#fff', fontWeight: 700, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{u.name.charAt(0)}</span><div><div style={{ fontWeight: 500 }}>{u.name}{self ? ' (you)' : ''}</div><div className="small muted">{u.email}</div></div></div></td>
                  <td data-label="Role">
                    <select className="input" aria-label={`Role for ${u.name}`} style={{ minHeight: 36, fontSize: 13 }} value={u.role} disabled={self || locked}
                      onChange={(e) => patch(u, { role: e.target.value }, 'Role updated')}>
                      {(u.role === 'admin' ? ROLES : roles).map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                    </select>
                  </td>
                  <td data-label="Can manage">
                    {u.role === 'admin' ? <span className="small muted">Everything</span> : (
                      <PermPicker small label={`Can manage for ${u.name}`} value={u.permissions}
                        onChange={(p) => { setItems((list) => list.map((x) => (x.id === u.id ? { ...x, permissions: p } : x))); patch(u, { permissions: p }); }} />
                    )}
                  </td>
                  <td data-label="Status"><Switch checked={u.active} label={`Account active for ${u.name}`} on="Active" off="Inactive" onChange={(v) => (self || locked ? null : patch(u, { active: v }, v ? 'Account switched on' : 'Account switched off'))} /></td>
                  <td className="t-actions" style={{ textAlign: 'right' }}>
                    <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                      {!locked && <button className="mini" onClick={() => openReset(u)}>Reset password</button>}
                      {!self && !locked && <button className="mini danger" onClick={() => remove(u)}>Remove</button>}
                    </div>
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {resetFor && (
        <form className="panel pad row" style={{ gap: 12, alignItems: 'end' }} onSubmit={setPassword}>
          <div className="field" style={{ flex: '1 1 280px' }}><label htmlFor="r-pass">New password for {resetFor.name}</label><input id="r-pass" className="input" type="text" autoComplete="new-password" minLength={10} required value={newPass} onChange={(e) => setNewPass(e.target.value)} /></div>
          <button type="button" className="abtn secondary" onClick={() => setNewPass(makePassword())}>New random</button>
          <button className="abtn primary">Set password</button>
          <button type="button" className="abtn secondary" onClick={() => setResetFor(null)}>Cancel</button>
        </form>
      )}
    </>
  );
}
