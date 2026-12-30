import { useCallback, useEffect, useState } from 'react';
import Icon from '../components/Icons.jsx';
import { api, formatDate } from '../api.js';
import { useToast } from './ui.jsx';
import { PageHead } from './AdminLayout.jsx';
import { SERVICES } from '../data/site.js';

const VIEWS = [
  ['pending', 'Waiting for review', 'New feedback from patients. Approve it to show it in the testimonials on the website, or hide it.'],
  ['approved', 'On the website', 'Shown in the testimonials section on the home page. Only the 5 newest appear on the website; older ones stay here.'],
  ['hidden', 'Hidden', 'Kept for the clinic only; not shown on the website.']
];

const stars = (n) => `${'★'.repeat(n)}${'☆'.repeat(5 - n)}`;
export const feedbackUrl = (token) => `${window.location.origin}/feedback/${token}`;

/** WhatsApp message with the feedback link, to the patient's number when it is known. */
export function feedbackWhatsapp(link, name, number) {
  const msg = `Hello${name ? ` ${name}` : ''}, thank you for visiting Woods Clinic. We would love to hear how your treatment went. `
    + `It takes about a minute: ${link}`;
  return `https://wa.me/${number || ''}?text=${encodeURIComponent(msg)}`;
}

/** Make a one-time feedback link and offer it to copy or send on WhatsApp. */
function NewLink({ onClose }) {
  const toast = useToast();
  const [f, setF] = useState({ name: '', phone: '', service: '' });
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);

  async function create(e) {
    e.preventDefault();
    setBusy(true);
    try {
      const d = await api('/reviews/links', { method: 'POST', body: f });
      setMade({ ...d, url: feedbackUrl(d.token) });
    } catch (err) { toast(err.message); } finally { setBusy(false); }
  }
  const copy = () => navigator.clipboard?.writeText(made.url).then(() => toast('Link copied'), () => toast('Could not copy'));

  return (
    <div className="panel pad stack" style={{ gap: 14 }}>
      <div className="row" style={{ justifyContent: 'space-between' }}><h2 style={{ fontSize: 18 }}>Feedback link for a patient</h2><button className="mini text" onClick={onClose}>Close</button></div>
      {!made ? (
        <form className="stack" style={{ gap: 14 }} onSubmit={create}>
          <div className="form-grid">
            <div className="field"><label htmlFor="fl-name">Patient name (optional)</label><input id="fl-name" className="input" maxLength={80} value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="fl-phone">WhatsApp number (optional)</label><input id="fl-phone" className="input" type="tel" maxLength={30} placeholder="+91" value={f.phone} onChange={(e) => setF({ ...f, phone: e.target.value })} /></div>
            <div className="field"><label htmlFor="fl-service">Treatment (optional)</label>
              <select id="fl-service" className="input" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>
                <option value="">Any</option>
                {SERVICES.map((s) => <option key={s.slug} value={s.title}>{s.title}</option>)}
              </select>
            </div>
          </div>
          <p className="small muted" style={{ margin: 0 }}>The name is filled in on the form for the patient. Each link works once and expires after 30 days.</p>
          <button className="abtn primary" style={{ alignSelf: 'flex-start' }} disabled={busy}>{busy ? 'Creating…' : 'Create link'}</button>
        </form>
      ) : (
        <div className="stack" style={{ gap: 12 }}>
          <code className="pass-show" style={{ fontSize: 14, overflowWrap: 'anywhere' }}>{made.url}</code>
          <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
            <a className="abtn primary" href={feedbackWhatsapp(made.url, made.name, made.whatsappNumber)} target="_blank" rel="noreferrer"><Icon name="chat" size={16} />{made.whatsappNumber ? `Send on WhatsApp to ${made.phone}` : 'Share on WhatsApp'}</a>
            <button className="abtn secondary" onClick={copy}><Icon name="link" size={16} />Copy link</button>
            <button className="abtn secondary" onClick={() => { setMade(null); setF({ name: '', phone: '', service: '' }); }}>Another link</button>
          </div>
          <p className="small muted" style={{ margin: 0 }}>Works once, until {formatDate(made.expiresAt.slice(0, 10))}.</p>
        </div>
      )}
    </div>
  );
}

/** Feedback cards per page in the admin list. */
const PER_PAGE = 5;

export default function Feedback() {
  const toast = useToast();
  const [view, setView] = useState('pending');
  const [data, setData] = useState({ items: [], counts: {} });
  const [loading, setLoading] = useState(true);
  const [making, setMaking] = useState(false);
  const [page, setPage] = useState(1);
  const pages = Math.max(1, Math.ceil(data.items.length / PER_PAGE));
  const shown = data.items.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  useEffect(() => { setPage(1); }, [view]);
  // After an approve or delete empties the last page, step back to one that has items.
  useEffect(() => { if (page > pages) setPage(pages); }, [page, pages]);

  const load = useCallback(() => {
    setLoading(true);
    return api(`/reviews/admin?status=${view}`).then(setData).catch((e) => toast(e.message)).finally(() => setLoading(false));
  }, [view]); // eslint-disable-line react-hooks/exhaustive-deps
  useEffect(() => { load(); }, [load]);

  async function setStatus(r, status) {
    try {
      await api(`/reviews/admin/${r.id}`, { method: 'PATCH', body: { status } });
      toast(status === 'approved' ? `${r.name}'s review is now on the website` : status === 'hidden' ? 'Review hidden' : 'Moved back to waiting');
      load();
    } catch (e) { toast(e.message); }
  }
  async function rename(r) {
    const name = window.prompt('Name shown on the website (e.g. first name and initial):', r.name);
    if (name === null || name.trim() === r.name) return;
    try { await api(`/reviews/admin/${r.id}`, { method: 'PATCH', body: { name } }); toast('Name updated'); load(); } catch (e) { toast(e.message); }
  }
  async function remove(r) {
    if (!window.confirm(`Delete ${r.name}'s feedback for good?`)) return;
    try { await api(`/reviews/admin/${r.id}`, { method: 'DELETE' }); toast('Feedback deleted'); load(); } catch (e) { toast(e.message); }
  }

  const info = VIEWS.find(([k]) => k === view);
  return (
    <>
      <PageHead title="Patient feedback" text="Send patients a feedback link. Approved reviews appear in the testimonials on the website.">
        <button className="abtn primary" onClick={() => setMaking((m) => !m)}><Icon name="plus" size={16} />New feedback link</button>
      </PageHead>
      {making && <NewLink onClose={() => setMaking(false)} />}

      <div className="row fu-tabs" role="tablist" aria-label="Feedback views" style={{ gap: 8 }}>
        {VIEWS.map(([k, l]) => (
          <button key={k} role="tab" aria-selected={view === k} className="mini" onClick={() => setView(k)}
            style={view === k ? { background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)', minHeight: 40 } : { minHeight: 40 }}>
            {l} <span style={{ opacity: 0.75 }}>({data.counts[k] ?? 0})</span>
          </button>
        ))}
      </div>
      <p className="small muted" style={{ margin: 0 }}>{info[2]}</p>

      {loading && !data.items.length ? <div className="panel pad muted">Loading…</div> : data.items.length === 0 ? (
        <div className="panel pad muted">{view === 'pending' ? 'No new feedback. Create a link and send it to a patient after their visit.' : 'Nothing here yet.'}</div>
      ) : (
        <div className="fb-list">
          {shown.map((r) => (
            <article key={r.id} className="panel pad stack fb-item" style={{ gap: 10 }}>
              <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
                <span style={{ color: '#F5B301', fontSize: 20, letterSpacing: 2 }} aria-label={`${r.rating} out of 5 stars`}>{stars(r.rating)}</span>
                <span className="small muted">{formatDate(String(r.at).slice(0, 10))}</span>
              </div>
              <p style={{ margin: 0, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>{r.text}</p>
              <div className="small"><strong>{r.name}</strong>{r.service && <span className="muted"> · {r.service}</span>}</div>
              <div className="small" style={{ color: r.publish ? 'var(--forest)' : '#7A5200' }}>
                {r.publish ? '✓ Patient agreed it may be shown on the website' : 'Private: the patient did not agree to show it on the website'}
              </div>
              {r.decidedBy && view !== 'pending' && <div className="small muted">{view === 'approved' ? 'Approved' : 'Hidden'} by {r.decidedBy}</div>}
              <div className="row" style={{ gap: 6, flexWrap: 'wrap', marginTop: 4 }}>
                {view !== 'approved' && r.publish && <button className="mini primary" onClick={() => setStatus(r, 'approved')}>Approve, show on website</button>}
                {view === 'approved' && <button className="mini" onClick={() => setStatus(r, 'hidden')}>Remove from website</button>}
                {view === 'pending' && <button className="mini" onClick={() => setStatus(r, 'hidden')}>Hide</button>}
                {view === 'hidden' && <button className="mini" onClick={() => setStatus(r, 'pending')}>Move back</button>}
                <button className="mini text" onClick={() => rename(r)}>Edit name</button>
                <button className="mini text" style={{ color: 'var(--danger)' }} onClick={() => remove(r)}>Delete</button>
              </div>
            </article>
          ))}
        </div>
      )}
      {pages > 1 && (
        <nav className="row fb-pager" aria-label="Feedback pages">
          <button className="mini" disabled={page === 1} onClick={() => setPage(page - 1)}>‹ Previous</button>
          {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
            <button key={n} className={`mini${n === page ? ' primary' : ''}`} aria-current={n === page ? 'page' : undefined} onClick={() => setPage(n)}>{n}</button>
          ))}
          <button className="mini" disabled={page === pages} onClick={() => setPage(page + 1)}>Next ›</button>
          <span className="small muted">{(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, data.items.length)} of {data.items.length}</span>
        </nav>
      )}
    </>
  );
}
