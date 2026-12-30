import { useEffect, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import { api } from '../api.js';
import { CLINIC, SERVICES } from '../data/site.js';

const LABELS = ['', 'Poor', 'Fair', 'Good', 'Very good', 'Excellent'];

/** Star picker: 1 to 5, works with mouse, touch and keyboard (it is a radio group). */
function Stars({ value, onChange }) {
  const [hover, setHover] = useState(0);
  const shown = hover || value;
  return (
    <div className="fb-stars" role="radiogroup" aria-label="Your rating" onMouseLeave={() => setHover(0)}>
      {[1, 2, 3, 4, 5].map((n) => (
        <label key={n} className={n <= shown ? 'on' : ''} onMouseEnter={() => setHover(n)} title={LABELS[n]}>
          <input type="radio" name="rating" value={n} checked={value === n} onChange={() => onChange(n)} required />
          <span aria-hidden="true">★</span>
          <span className="sr-only">{n} star{n === 1 ? '' : 's'}, {LABELS[n]}</span>
        </label>
      ))}
      <span className="fb-stars-label" aria-live="polite">{LABELS[shown] || 'Tap a star'}</span>
    </div>
  );
}

/** Public page opened from the link staff share: the patient rates the clinic and writes a review. */
export default function Feedback() {
  useTitle('Share your feedback');
  const { token } = useParams();
  const [state, setState] = useState('loading'); // loading | form | sent | closed
  const [closed, setClosed] = useState('');
  const [f, setF] = useState({ rating: 0, text: '', name: '', service: '', publish: true });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/reviews/invite/${encodeURIComponent(token)}`)
      .then((d) => { setF((x) => ({ ...x, name: d.name || '', service: d.service || '' })); setState('form'); })
      .catch((e) => { setClosed(e.message); setState('closed'); });
  }, [token]);

  async function submit(e) {
    e.preventDefault();
    setError('');
    if (!f.rating) { setError('Please choose a star rating.'); return; }
    setBusy(true);
    try {
      await api(`/reviews/invite/${encodeURIComponent(token)}`, { method: 'POST', body: f });
      setState('sent');
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) { setError(err.message); } finally { setBusy(false); }
  }

  const services = [...new Set([f.service, ...SERVICES.map((s) => s.title)].filter(Boolean))];
  return (
    <section className="wrap fade fb-wrap" style={{ paddingTop: 'clamp(32px, 6vw, 64px)', paddingBottom: 64 }}>
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / Feedback</nav>
      {state === 'loading' && <p className="muted" style={{ marginTop: 24 }}>Loading…</p>}

      {state === 'closed' && (
        <div className="card fb-card stack" style={{ gap: 14 }}>
          <h1 className="h2">Feedback link</h1>
          <p className="lead">{closed}</p>
          <div className="row" style={{ gap: 12 }}><Link to="/" className="btn btn-forest">Go to home page</Link><a className="btn btn-outline" href={CLINIC.whatsapp} target="_blank" rel="noreferrer">WhatsApp the clinic</a></div>
        </div>
      )}

      {state === 'sent' && (
        <div className="card fb-card stack" style={{ gap: 14, alignItems: 'flex-start' }}>
          <span className="fb-done" aria-hidden="true"><Icon name="check" size={28} /></span>
          <h1 className="h2">Thank you, {f.name.split(' ')[0]}!</h1>
          <p className="lead">Your feedback has been sent to Woods Clinic. It helps us care for every patient better.</p>
          {f.rating >= 4 && (
            <p className="muted">Would you also share it on Google? It helps other patients find us.</p>
          )}
          <div className="row" style={{ gap: 12 }}>
            {f.rating >= 4 && <a className="btn btn-lime" href={CLINIC.reviews} target="_blank" rel="noreferrer"><Icon name="star" size={16} />Review us on Google</a>}
            <Link to="/" className="btn btn-outline">Back to website</Link>
          </div>
        </div>
      )}

      {state === 'form' && (
        <form className="card fb-card stack" style={{ gap: 20 }} onSubmit={submit}>
          <div>
            <div className="eyebrow">Woods Clinic</div>
            <h1 className="h2" style={{ marginTop: 10 }}>How was your experience?</h1>
            <p className="muted" style={{ marginTop: 8 }}>Your feedback goes to the clinic team. It takes about a minute.</p>
          </div>
          <Stars value={f.rating} onChange={(rating) => setF({ ...f, rating })} />
          <div className="field">
            <label htmlFor="fb-text">Your review</label>
            <textarea id="fb-text" className="input" rows={6} minLength={10} maxLength={2000} required placeholder="How did the treatment help you? How were you looked after?" value={f.text} onChange={(e) => setF({ ...f, text: e.target.value })} />
            <span className="small muted" style={{ textAlign: 'right' }}>{f.text.length}/2000</span>
          </div>
          <div className="form-grid">
            <div className="field"><label htmlFor="fb-name">Your name</label><input id="fb-name" className="input" autoComplete="name" minLength={2} maxLength={80} required value={f.name} onChange={(e) => setF({ ...f, name: e.target.value })} /></div>
            <div className="field"><label htmlFor="fb-service">Treatment (optional)</label>
              <select id="fb-service" className="input" value={f.service} onChange={(e) => setF({ ...f, service: e.target.value })}>
                <option value="">Choose…</option>
                {services.map((s) => <option key={s} value={s}>{s}</option>)}
              </select>
            </div>
          </div>
          <label className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap', fontSize: 15 }}>
            <input type="checkbox" checked={f.publish} onChange={(e) => setF({ ...f, publish: e.target.checked })} style={{ marginTop: 4, width: 18, height: 18, flex: 'none' }} />
            <span>Woods Clinic may show my review and name on its website. <span className="small muted" style={{ display: 'block' }}>Untick to send it to the clinic only. Please do not write private medical details you do not want shown.</span></span>
          </label>
          {error && <div className="error-box" role="alert">{error}</div>}
          <button className="btn btn-forest" style={{ alignSelf: 'flex-start', minWidth: 200, justifyContent: 'center' }} disabled={busy}>{busy ? 'Sending…' : 'Send feedback'}</button>
          <p className="small muted" style={{ margin: 0 }}>See our <Link to="/privacy-policy" target="_blank">Privacy Policy</Link>.</p>
        </form>
      )}
    </section>
  );
}
