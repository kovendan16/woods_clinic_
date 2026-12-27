import { useEffect, useRef, useState } from 'react';
import { Link, useLocation, useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import { useAuth } from './auth.jsx';
import { IMG } from '../data/site.js';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';

function Shell({ admin, title, text, children }) {
  return (
    <div className="login-wrap">
      <div className={`login-art${admin ? ' admin' : ''}`}>
        <img src={IMG.flowerBowl} alt="" />
        <div className="txt">
          <div className="eyebrow" style={{ color: 'var(--soft)' }}>Woods Clinic</div>
          <div style={{ marginTop: 10, fontWeight: 700, fontSize: 'clamp(28px,3vw,40px)', lineHeight: 1.15 }}>{title}</div>
          <p style={{ marginTop: 12, color: 'rgba(255,255,255,.86)' }}>{text}</p>
        </div>
      </div>
      <div className="login-form">{children}</div>
    </div>
  );
}

function BrandRow() {
  return <div className="row" style={{ gap: 10 }}><img src={IMG.logo} alt="" style={{ height: 44 }} /><strong style={{ fontSize: 20 }}>Woods <span style={{ color: 'var(--forest)' }}>Clinic</span></strong></div>;
}

// The last staff email that signed in on this device, so a "Forgot password?" message shows who it is.
const LAST_EMAIL = 'wc-staff-email';
const lastEmail = () => { try { return localStorage.getItem(LAST_EMAIL) || ''; } catch { return ''; } };

export function StaffLogin() {
  useTitle('Staff login');
  const { setUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: lastEmail(), password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [forgot, setForgot] = useState(null); // { note, sent } while asking the admin for a new password

  async function askReset(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      await api('/auth/forgot-password', { method: 'POST', body: { who: forgot.who, note: forgot.note } });
      setForgot({ ...forgot, sent: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api('/auth/login', { method: 'POST', body: { email: f.email, password: f.password }, seal: ['password'] });
      try { localStorage.setItem(LAST_EMAIL, d.user.email); } catch { /* private mode */ }
      setUser(d.user);
      nav(loc.state?.from || '/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell title="Staff area" text="For reception, doctors and content staff: manage appointments and blog posts.">
      {forgot ? (
        <form onSubmit={askReset}>
          <BrandRow />
          {forgot.sent ? (
            <div className="approve-wait" role="status">
              <div className="approve-icon ok" aria-hidden="true"><Icon name="check" size={28} /></div>
              <h1 style={{ fontSize: 28 }}>Request sent</h1>
              <p className="muted">Your request is now in the admin dashboard. The clinic admin will set a new password and share it with you.</p>
              <p className="small muted">In a hurry? Call or message the admin and tell them you sent the request.</p>
              <button type="button" className="abtn secondary" style={{ justifyContent: 'center' }} onClick={() => { setForgot(null); setF({ ...f, password: '' }); }}>← Back to sign in</button>
            </div>
          ) : (
            <>
              <div><h1 style={{ fontSize: 30 }}>Forgot password?</h1><p className="muted" style={{ marginTop: 6 }}>Send a request to the clinic admin. They will set a new password for you.</p></div>
              <div className="field"><label htmlFor="f-who">Your email or name</label><input id="f-who" className="input" autoComplete="username" maxLength={200} required minLength={2} autoFocus placeholder="For example: priya@woodsclinic.in or Priya Raman" value={forgot.who} onChange={(e) => setForgot({ ...forgot, who: e.target.value })} /></div>
              <div className="field"><label htmlFor="f-note">Message to the admin (optional)</label><textarea id="f-note" className="input" rows={3} maxLength={500} placeholder="For example: please call me on my mobile" value={forgot.note} onChange={(e) => setForgot({ ...forgot, note: e.target.value })} /></div>
              {error && <div className="error-box" role="alert">{error}</div>}
              <button className="abtn primary" style={{ justifyContent: 'center', minHeight: 50, fontSize: 16 }} disabled={busy}>{busy ? 'Sending…' : 'Send request to admin'}</button>
              <button type="button" className="mini text" style={{ alignSelf: 'center' }} onClick={() => { setForgot(null); setError(''); }}>← Back to sign in</button>
            </>
          )}
        </form>
      ) : (
        <form onSubmit={submit}>
          <BrandRow />
          <div><h1 style={{ fontSize: 30 }}>Sign in</h1><p className="muted" style={{ marginTop: 6 }}>Use the account your administrator created for you.</p></div>
          <div className="field"><label htmlFor="s-email">Email</label><input id="s-email" className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
          <div className="field"><label htmlFor="s-pass">Password</label><input id="s-pass" className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
          {error && <div className="error-box" role="alert">{error}</div>}
          <button className="abtn primary" style={{ justifyContent: 'center', minHeight: 50, fontSize: 16 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
          <button type="button" className="mini text" style={{ alignSelf: 'center' }} onClick={() => { setForgot({ who: f.email || lastEmail(), note: '', sent: false }); setError(''); }}>Forgot password?</button>
          <p className="small muted" style={{ textAlign: 'center' }}>Are you the clinic admin? <Link to="/admin/login">Admin login</Link></p>
          <Link to="/" className="small muted" style={{ alignSelf: 'center' }}>← Back to website</Link>
        </form>
      )}
    </Shell>
  );
}

export function AdminLogin() {
  useTitle('Admin login');
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [f, setF] = useState({ email: '', password: '' });
  const [wait, setWait] = useState(null); // { request, key, email, until } while waiting for the email approval
  const [left, setLeft] = useState(0);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const done = useRef(false);

  async function start(e) {
    e?.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api('/auth/admin/login', { method: 'POST', body: { email: f.email, password: f.password }, seal: ['password'] });
      done.current = false;
      setWait({ request: d.request, key: d.key, email: d.email, ip: d.ip, device: d.device, until: Date.now() + d.expiresIn * 1000 });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  // Ask every 2.5 seconds whether the admin approved the sign-in from the email.
  useEffect(() => {
    if (!wait) return undefined;
    let stop = false;
    const tick = async () => {
      if (stop || done.current) return;
      setLeft(Math.max(0, Math.round((wait.until - Date.now()) / 1000)));
      try {
        const d = await api('/auth/admin/login/status', { method: 'POST', body: { request: wait.request, key: wait.key } });
        if (d.user && !done.current) {
          done.current = true;
          setUser(d.user);
          nav('/admin', { replace: true });
        }
      } catch (err) {
        stop = true;
        setWait(null);
        setError(err.message);
      }
    };
    tick();
    const t = setInterval(tick, 2500);
    return () => { stop = true; clearInterval(t); };
  }, [wait, nav, setUser]);

  const mm = `${Math.floor(left / 60)}:${String(left % 60).padStart(2, '0')}`;
  return (
    <Shell admin title="Admin control panel" text="Full access: staff accounts, permissions, appointments, blog and SEO settings. For the clinic administrator only.">
      <form onSubmit={start}>
        <BrandRow />
        <span className="chip" style={{ alignSelf: 'flex-start', background: 'var(--forest-dark)', color: 'var(--soft)', gap: 6 }}><Icon name="shield" size={14} />Admin only</span>
        {!wait ? (
          <>
            <div><h1 style={{ fontSize: 30 }}>Admin sign in</h1><p className="muted" style={{ marginTop: 6 }}>Sign in with the clinic admin account. You will then approve the sign-in from your email.</p></div>
            <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
            <div className="field"><label htmlFor="a-pass">Password</label><input id="a-pass" className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
            {error && <div className="error-box" role="alert">{error}</div>}
            <button className="abtn primary" style={{ justifyContent: 'center', minHeight: 50, fontSize: 16, background: 'var(--forest-dark)' }} disabled={busy}>{busy ? 'Please wait…' : 'Continue'}</button>
          </>
        ) : (
          <div className="approve-wait" role="status" aria-live="polite">
            <div className="approve-icon" aria-hidden="true"><Icon name="mail" size={28} /></div>
            <h1 style={{ fontSize: 28 }}>Check your email</h1>
            <p className="muted">We sent an approval email to <b>{wait.email}</b>. Open it on any device and tap <b>Approve</b>. This page signs you in by itself.</p>
            <dl className="approve-facts">
              <dt>Your IP address</dt><dd>{wait.ip}</dd>
              <dt>Device</dt><dd>{wait.device}</dd>
            </dl>
            <p className="small muted" style={{ marginTop: -4 }}>The email shows the same IP address. Approve only if they match.</p>
            <div className="row" style={{ gap: 10, alignItems: 'center' }}><span className="spin" aria-hidden="true" /><span className="small muted">Waiting for approval… link expires in {mm}</span></div>
            <p className="small muted">No email? Check the spam folder, or <button type="button" className="mini text" onClick={start} disabled={busy}>send it again</button>.</p>
            <button type="button" className="mini text" onClick={() => { setWait(null); setF({ ...f, password: '' }); }}>← Cancel and use a different account</button>
          </div>
        )}
        <p className="small muted" style={{ textAlign: 'center' }}>Staff member? <Link to="/staff/login">Staff login</Link></p>
        <Link to="/" className="small muted" style={{ alignSelf: 'center' }}>← Back to website</Link>
      </form>
    </Shell>
  );
}

/** Opened from the approval email (often on a phone): approve or deny the admin sign-in. */
export function AdminApprove() {
  useTitle('Approve admin sign-in');
  const q = new URLSearchParams(window.location.search);
  const r = q.get('r') || '';
  const t = q.get('t') || '';
  const intent = q.get('d') === 'deny' ? 'deny' : 'approve';
  const [info, setInfo] = useState(null);
  const [result, setResult] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    api(`/auth/admin/approve?r=${encodeURIComponent(r)}&t=${encodeURIComponent(t)}`)
      .then((d) => { setInfo(d); if (d.status !== 'pending') setResult(d.status === 'denied' ? 'denied' : 'approved'); })
      .catch((e) => setError(e.message));
  }, [r, t]);

  async function decide(decision) {
    setBusy(true);
    setError('');
    try {
      const d = await api('/auth/admin/approve', { method: 'POST', body: { r, t, decision } });
      setResult(d.status);
    } catch (e) { setError(e.message); } finally { setBusy(false); }
  }

  const when = info?.at ? new Date(info.at).toLocaleString('en-IN', { dateStyle: 'medium', timeStyle: 'short' }) : '';
  return (
    <Shell admin title="Approve admin sign-in" text="Only approve a sign-in that you started yourself, just now.">
      <div className="approve-wait" style={{ gap: 16 }}>
        <BrandRow />
        {!info && !error && <div className="row" style={{ gap: 10 }}><span className="spin" aria-hidden="true" /><span className="muted">Loading…</span></div>}
        {error && !result && <div className="error-box" role="alert">{error}</div>}
        {info && !result && (
          <>
            <h1 style={{ fontSize: 28 }}>Is this you signing in?</h1>
            <dl className="approve-facts">
              <dt>Account</dt><dd>{info.name} ({info.email})</dd>
              <dt>When</dt><dd>{when}</dd>
              <dt>Device</dt><dd>{info.device}</dd>
              <dt>IP address</dt><dd>{info.ip}</dd>
            </dl>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <button type="button" className="abtn primary" style={{ minHeight: 48, background: 'var(--forest-dark)', order: intent === 'deny' ? 2 : 1 }} disabled={busy} onClick={() => decide('approve')}><Icon name="check" size={16} />Yes, approve</button>
              <button type="button" className="abtn danger" style={{ minHeight: 48, order: intent === 'deny' ? 1 : 2 }} disabled={busy} onClick={() => decide('deny')}>No, deny</button>
            </div>
            <p className="small muted">If you did not just try to sign in, choose <b>Deny</b> and change your password.</p>
          </>
        )}
        {result === 'approved' && (
          <>
            <div className="approve-icon ok" aria-hidden="true"><Icon name="check" size={28} /></div>
            <h1 style={{ fontSize: 28 }}>Sign-in approved</h1>
            <p className="muted">The admin panel opens by itself on the device where you entered the password. You can close this page.</p>
          </>
        )}
        {result === 'denied' && (
          <>
            <div className="approve-icon bad" aria-hidden="true"><Icon name="shield" size={28} /></div>
            <h1 style={{ fontSize: 28 }}>Sign-in denied</h1>
            <p className="muted">Nobody was signed in. If you did not start this sign-in, someone else knows your admin password. Change it as soon as possible.</p>
          </>
        )}
        <Link to="/" className="small muted">← Back to website</Link>
      </div>
    </Shell>
  );
}
