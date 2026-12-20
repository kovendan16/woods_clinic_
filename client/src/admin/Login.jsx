import { useState } from 'react';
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

export function StaffLogin() {
  useTitle('Staff login');
  const { setUser } = useAuth();
  const nav = useNavigate();
  const loc = useLocation();
  const [f, setF] = useState({ email: '', password: '' });
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function submit(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api('/auth/login', { method: 'POST', body: { email: f.email, password: f.password }, seal: ['password'] });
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
      <form onSubmit={submit}>
        <BrandRow />
        <div><h1 style={{ fontSize: 30 }}>Sign in</h1><p className="muted" style={{ marginTop: 6 }}>Use the account your administrator created for you.</p></div>
        <div className="field"><label htmlFor="s-email">Email</label><input id="s-email" className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
        <div className="field"><label htmlFor="s-pass">Password</label><input id="s-pass" className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
        {error && <div className="error-box" role="alert">{error}</div>}
        <button className="abtn primary" style={{ justifyContent: 'center', minHeight: 50, fontSize: 16 }} disabled={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
        <p className="small muted" style={{ textAlign: 'center' }}>Forgot your password? Ask the clinic admin to reset it.</p>
        <p className="small muted" style={{ textAlign: 'center' }}>Are you the clinic admin? <Link to="/admin/login">Admin login</Link></p>
        <Link to="/" className="small muted" style={{ alignSelf: 'center' }}>← Back to website</Link>
      </form>
    </Shell>
  );
}

export function AdminLogin() {
  useTitle('Admin login');
  const { setUser } = useAuth();
  const nav = useNavigate();
  const [step, setStep] = useState(1);
  const [f, setF] = useState({ email: '', password: '', code: '' });
  const [sentTo, setSentTo] = useState('');
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);

  async function sendCode(e) {
    e?.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api('/auth/admin/login', { method: 'POST', body: { email: f.email, password: f.password }, seal: ['password'] });
      setSentTo(d.email);
      setStep(2);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  async function verify(e) {
    e.preventDefault();
    setError('');
    setBusy(true);
    try {
      const d = await api('/auth/admin/verify', { method: 'POST', body: { email: f.email, code: f.code } });
      setUser(d.user);
      nav('/admin', { replace: true });
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  }

  return (
    <Shell admin title="Admin control panel" text="Full access: staff accounts, permissions, appointments, blog and SEO settings. For the clinic administrator only.">
      <form onSubmit={step === 1 ? sendCode : verify}>
        <BrandRow />
        <span className="chip" style={{ alignSelf: 'flex-start', background: 'var(--forest-dark)', color: 'var(--soft)', gap: 6 }}><Icon name="shield" size={14} />Admin only</span>
        <div><h1 style={{ fontSize: 30 }}>Admin sign in</h1><p className="muted" style={{ marginTop: 6 }}>{step === 1 ? 'Sign in with the clinic admin account.' : `We sent a 6-digit code to ${sentTo}.`}</p></div>
        {step === 1 ? (
          <>
            <div className="field"><label htmlFor="a-email">Email</label><input id="a-email" className="input" type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} required /></div>
            <div className="field"><label htmlFor="a-pass">Password</label><input id="a-pass" className="input" type="password" autoComplete="current-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} required /></div>
          </>
        ) : (
          <div className="field">
            <label htmlFor="a-code">Verification code</label>
            <input id="a-code" className="input" inputMode="numeric" autoComplete="one-time-code" maxLength={6} pattern="\d{6}" style={{ letterSpacing: '.3em', fontSize: 20 }} value={f.code} onChange={(e) => setF({ ...f, code: e.target.value.replace(/\D/g, '') })} autoFocus required />
            <span className="small muted">The code expires in 10 minutes. <button type="button" className="mini text" onClick={sendCode} disabled={busy}>Resend code</button></span>
          </div>
        )}
        {error && <div className="error-box" role="alert">{error}</div>}
        <button className="abtn primary" style={{ justifyContent: 'center', minHeight: 50, fontSize: 16, background: 'var(--forest-dark)' }} disabled={busy}>
          {busy ? 'Please wait…' : step === 1 ? 'Continue' : 'Sign in as admin'}
        </button>
        {step === 2 && <button type="button" className="mini text" onClick={() => { setStep(1); setF({ ...f, code: '' }); }}>← Use a different account</button>}
        <p className="small muted" style={{ textAlign: 'center' }}>Staff member? <Link to="/staff/login">Staff login</Link></p>
        <Link to="/" className="small muted" style={{ alignSelf: 'center' }}>← Back to website</Link>
      </form>
    </Shell>
  );
}
