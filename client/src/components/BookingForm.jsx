import { useEffect, useState } from 'react';
import Icon from './Icons.jsx';
import { api, formatDate } from '../api.js';
import { CLINIC, TIME_SLOTS, waLink } from '../data/site.js';
import { genderOptions, serviceOptions, todayISO, useBookingForm, useSlotAvailability } from './booking.js';

const EMPTY = { name: '', phone: '+91 ', email: '', age: '', gender: '', consultationType: 'At the clinic', service: 'General consultation', date: '', time: '', reason: '', consent: false, website: '', extra: {} };
/** The booking as a WhatsApp message to the clinic (the patient taps Send). */
function bookingText(f) {
  const lines = [
    'Hello Woods Clinic, I have just requested an appointment on your website.',
    '',
    `Name: ${f.name}`,
    `Phone: ${f.phone}`,
    f.age || f.gender ? `Age / gender: ${[f.age, f.gender].filter(Boolean).join(' / ')}` : '',
    `Service: ${f.service}`,
    f.consultationType ? `Consultation: ${f.consultationType}` : '',
    `Date: ${formatDate(f.date)}`,
    `Time: ${f.time}`,
    f.reason ? `Reason: ${f.reason}` : ''
  ];
  return lines.filter((l, i) => l || i === 1).join('\n');
}

const tick = { width: 20, height: 20, accentColor: 'var(--forest)', flex: 'none' };

/**
 * Website booking form. Its fields come from the admin "Booking form" page.
 * `config` + `preview` let that page show a live preview that cannot be submitted.
 */
export default function BookingForm({ defaultService, config, preview = false }) {
  const loaded = useBookingForm();
  const form = config || loaded.form;
  const [f, setF] = useState({ ...EMPTY, service: defaultService || EMPTY.service });
  const [error, setError] = useState('');
  const [sending, setSending] = useState(false);
  const [done, setDone] = useState(false);
  const slots = useSlotAvailability(preview ? '' : f.date);

  // Drop a chosen time that has just become unavailable for the chosen date.
  useEffect(() => {
    if (f.time && slots.reason(f.time)) setF((x) => ({ ...x, time: '' }));
  }, [slots.booked, f.date]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setF({ ...f, [k]: e.target.type === 'checkbox' ? e.target.checked : e.target.value });
  const setExtra = (k, v) => setF({ ...f, extra: { ...f.extra, [k]: v } });
  const fields = (form?.fields || []).filter((x) => x.enabled);

  async function submit(e) {
    e.preventDefault();
    if (preview) return;
    setError('');
    const missing = fields.filter((x) => x.required && !(x.builtIn ? (x.key === 'phone' ? f.phone.replace(/\D/g, '').length >= 10 : String(f[x.key] ?? '').trim()) : x.type === 'checkbox' ? f.extra[x.key] : String(f.extra[x.key] ?? '').trim()));
    if (missing.length) { setError(`Please fill in: ${missing.map((x) => x.label).join(', ')}.`); return; }
    if (!f.consent) { setError('Please agree to be contacted about this appointment.'); return; }
    setSending(true);
    try {
      await api('/appointments', { method: 'POST', body: f });
      setDone(true);
      // Also send the request to the clinic on WhatsApp. If the browser blocks the new tab,
      // the button on the thank-you screen does the same.
      try { window.open(waLink(bookingText(f)), '_blank', 'noopener'); } catch { /* button below */ }
    } catch (err) {
      setError(err.message);
    } finally {
      setSending(false);
    }
  }

  function renderField(x) {
    const id = `b-${x.key}`;
    const lab = <label htmlFor={id}>{x.label}{x.required ? ' *' : ''}</label>;
    const help = x.help ? <span className="small muted">{x.help}</span> : null;
    const span = x.width === 'full' ? { gridColumn: '1 / -1' } : undefined;
    const wrap = (control, asGroup) => (asGroup
      ? <fieldset key={x.key} style={{ border: 'none', padding: 0, margin: 0, ...span }}><legend className="label" style={{ marginBottom: 8 }}>{x.label}{x.required ? ' *' : ''}</legend>{control}{help}</fieldset>
      : <div key={x.key} className="field" style={span}>{lab}{control}{help}</div>);

    if (x.builtIn) {
      switch (x.key) {
        case 'name': return wrap(<input id={id} className="input" autoComplete="name" placeholder={x.placeholder} value={f.name} onChange={set('name')} />);
        case 'phone': return wrap(<input id={id} className="input" type="tel" autoComplete="tel" placeholder={x.placeholder} value={f.phone} onChange={set('phone')} />);
        case 'email': return wrap(<input id={id} className="input" type="email" autoComplete="email" placeholder={x.placeholder} value={f.email} onChange={set('email')} />);
        case 'age': return wrap(<input id={id} className="input" type="number" inputMode="numeric" min={0} max={120} placeholder={x.placeholder} value={f.age} onChange={set('age')} />);
        case 'gender': return wrap(
          <select id={id} className="input" value={f.gender} onChange={set('gender')}>
            <option value="">{x.placeholder || 'Select'}</option>
            {genderOptions(form).map((o) => <option key={o}>{o}</option>)}
          </select>);
        case 'service': return wrap(
          <select id={id} className="input" value={f.service} onChange={set('service')}>
            {[...new Set([f.service, ...serviceOptions(form)])].filter(Boolean).map((o) => <option key={o}>{o}</option>)}
          </select>);
        case 'consultationType': return wrap(
          <div className="seg two">
            {['At the clinic', 'Online'].map((t) => <button type="button" key={t} aria-pressed={f.consultationType === t} onClick={() => setF({ ...f, consultationType: t })}>{t === 'At the clinic' ? 'At the clinic (offline)' : 'Online consultation'}</button>)}
          </div>, true);
        case 'date': return wrap(<input id={id} className="input" type="date" min={todayISO()} value={f.date} onChange={set('date')} />);
        case 'time': return wrap(
          !f.date && !preview ? <p className="small muted" style={{ margin: 0 }}>Choose a date first to see the free times.</p> : (
            <>
              <div className="seg">
                {TIME_SLOTS.map((t) => {
                  const why = preview ? '' : slots.reason(t);
                  return (
                    <button type="button" key={t} aria-pressed={f.time === t} disabled={!!why} title={why ? `${t} is ${why === 'Booked' ? 'already booked' : 'over for today'}` : undefined}
                      onClick={() => setF({ ...f, time: t })}
                      style={why ? { opacity: 0.45, cursor: 'not-allowed', background: '#EFEEE6', lineHeight: 1.1 } : undefined}>
                      {t}{why === 'Booked' && <span style={{ display: 'block', fontSize: 10 }}>Booked</span>}
                    </button>
                  );
                })}
              </div>
              {slots.full && <p className="small" style={{ margin: '8px 0 0', color: 'var(--danger)' }}>{formatDate(f.date)} is fully booked. Please choose another date.</p>}
            </>
          ), true);
        case 'reason': return wrap(<textarea id={id} className="input" placeholder={x.placeholder} value={f.reason} onChange={set('reason')} />);
        default: return null;
      }
    }

    const v = f.extra[x.key] ?? '';
    switch (x.type) {
      case 'textarea': return wrap(<textarea id={id} className="input" placeholder={x.placeholder} value={v} onChange={(e) => setExtra(x.key, e.target.value)} />);
      case 'select': return wrap(
        <select id={id} className="input" value={v} onChange={(e) => setExtra(x.key, e.target.value)}>
          <option value="">{x.placeholder || 'Select'}</option>
          {x.options.map((o) => <option key={o}>{o}</option>)}
        </select>);
      case 'radio': return wrap(
        <div className="seg">{x.options.map((o) => <button type="button" key={o} aria-pressed={v === o} onClick={() => setExtra(x.key, v === o ? '' : o)}>{o}</button>)}</div>, true);
      case 'checkbox': return (
        <label key={x.key} className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap', fontSize: 14, gridColumn: '1 / -1' }}>
          <input type="checkbox" style={tick} checked={!!v} onChange={(e) => setExtra(x.key, e.target.checked)} />
          <span>{x.label}{x.required ? ' *' : ''}{x.help && <span className="small muted" style={{ display: 'block' }}>{x.help}</span>}</span>
        </label>);
      default: return wrap(<input id={id} className="input" type={['number', 'email', 'tel', 'date'].includes(x.type) ? x.type : 'text'} placeholder={x.placeholder} value={v} onChange={(e) => setExtra(x.key, e.target.value)} />);
    }
  }

  return (
    <div className="booking">
      <div className="side">
        <div className="eyebrow" style={{ color: 'var(--soft)' }}>Book a consultation</div>
        <h2 className="h2" style={{ fontSize: 'clamp(30px,3vw,40px)' }}>{form?.title || 'Request an Appointment'}</h2>
        {form?.intro && <p style={{ color: 'rgba(255,255,255,.86)' }}>{form.intro}</p>}
        <ol style={{ listStyle: 'none', padding: 0, margin: 0, display: 'flex', flexDirection: 'column', gap: 14 }}>
          {[['Share your details', 'Tell us who the visit is for and when suits you.'], ['We confirm your slot', 'We message you on WhatsApp to confirm.'], ['Meet your doctor', 'Visit the clinic in Chennai or consult online.']].map(([t, d], i) => (
            <li key={t} className="row" style={{ gap: 12, alignItems: 'flex-start', flexWrap: 'nowrap' }}>
              <span style={{ width: 28, height: 28, borderRadius: '50%', background: 'var(--lime)', color: 'var(--text)', fontWeight: 700, fontSize: 13, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', flex: 'none' }}>{i + 1}</span>
              <span><strong>{t}</strong><br /><span style={{ fontSize: 14, color: 'rgba(255,255,255,.8)' }}>{d}</span></span>
            </li>
          ))}
        </ol>
        <div style={{ marginTop: 'auto', paddingTop: 18, borderTop: '1px solid rgba(255,255,255,.2)', fontSize: 14, display: 'flex', flexDirection: 'column', gap: 8 }}>
          <span className="row" style={{ gap: 8 }}><Icon name="phone" size={15} />Prefer to call or WhatsApp? <a href={CLINIC.tel} style={{ color: '#fff' }}>{CLINIC.phone}</a></span>
          <span className="row" style={{ gap: 8 }}><Icon name="clock" size={15} />{CLINIC.hours}</span>
          <span style={{ marginTop: 8, padding: '10px 12px', borderRadius: 12, background: 'rgba(0,0,0,.18)' }}>This form is not for emergencies. If you need urgent help, call your local emergency number.</span>
        </div>
      </div>

      <div className="main">
        {!form ? (
          <p className="muted" style={{ padding: '24px 0' }}>{loaded.error ? `The booking form could not load. Please call or WhatsApp ${CLINIC.phone}.` : 'Loading form…'}</p>
        ) : done ? (
          <div className="stack fade" role="status" style={{ gap: 14, alignItems: 'flex-start', padding: '24px 0' }}>
            <span style={{ width: 56, height: 56, borderRadius: '50%', background: 'var(--soft)', color: 'var(--forest)', display: 'flex', alignItems: 'center', justifyContent: 'center' }}><Icon name="check" size={28} /></span>
            <h3 className="h3">Thank you, we have your request.</h3>
            <p className="muted">Requested: {formatDate(f.date)} at {f.time}. {form.successText}</p>
            <p className="small muted" style={{ margin: 0 }}>Please also send your request to us on WhatsApp so we can confirm it faster.</p>
            <div className="row" style={{ gap: 10, flexWrap: 'wrap' }}>
              <a className="btn btn-lime" href={waLink(bookingText(f))} target="_blank" rel="noreferrer">Send on WhatsApp<Icon name="arrow" size={16} /></a>
              <button className="btn btn-outline" onClick={() => { setF({ ...EMPTY }); setDone(false); }}>Book another appointment</button>
            </div>
          </div>
        ) : (
          <form onSubmit={submit} noValidate className="stack" style={{ gap: 18 }}>
            <div className="form-grid">{fields.map(renderField)}</div>
            {/* Hidden field that only bots fill in */}
            <input type="text" name="website" tabIndex={-1} autoComplete="off" value={f.website} onChange={set('website')} style={{ position: 'absolute', left: -9999 }} aria-hidden="true" />
            <label className="row" style={{ gap: 10, alignItems: 'flex-start', flexWrap: 'nowrap', fontSize: 14, color: 'var(--muted)' }}>
              <input type="checkbox" checked={f.consent} onChange={set('consent')} style={{ ...tick, marginTop: 2 }} />
              I agree that Woods Clinic may contact me about this appointment, as described in the Privacy Policy. *
            </label>
            {error && <div className="error-box" role="alert">{error}</div>}
            <div className="row" style={{ justifyContent: 'space-between', gap: 12 }}>
              <span className="small muted">* Required</span>
              <button className="btn btn-lime" type="submit" disabled={sending || preview} title={preview ? 'Preview only' : undefined}>{sending ? 'Sending…' : form.submitLabel}<Icon name="arrow" size={16} /></button>
            </div>
          </form>
        )}
      </div>
    </div>
  );
}
