import { Link } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import { CLINIC, DOCTOR, IMG, SERVICES } from '../data/site.js';

const STEPS = [
  ['Book your visit', 'Choose a date and time online, call us or send a WhatsApp message. We confirm every booking with you.'],
  ['Unhurried consultation', `${DOCTOR.name} listens to your concerns, health history and daily routine before suggesting anything.`],
  ['A plan made for you', 'Your remedies and therapies are chosen for you as a person, not only for the condition.'],
  ['Follow-up and review', 'We check in on your progress and adjust your care at each follow-up visit.']
];

const GALLERY = [
  [IMG.homeopathyConsult, 'A practitioner in conversation with a patient'],
  [IMG.acupuncture, 'Acupuncture treatment in progress'],
  [IMG.physio, 'Physiotherapy session'],
  [IMG.seed, 'Seed therapy on the hand']
];

export default function OurClinic() {
  useTitle('Our Clinic', `Visit Woods Clinic in Mandavelipakkam, Chennai: opening hours, what to expect at your visit and the care available under one roof.`);
  const facts = [
    ['pin', 'Address', CLINIC.address, CLINIC.maps, 'Get directions'],
    ['clock', 'Opening hours', CLINIC.hours],
    ['phone', 'Call or WhatsApp', CLINIC.phone, CLINIC.tel, 'Call now'],
    ['globe', 'Consultations', 'Online, or in person at the clinic']
  ];

  return (
    <>
      <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / Our Clinic</nav>
        <div className="split" style={{ marginTop: 24 }}>
          <div className="stack" style={{ gap: 18 }}>
            <div className="eyebrow">Our clinic</div>
            <h1 className="h1">A Calm Place to Start Feeling Better.</h1>
            <p className="lead">Woods Clinic is a quiet, welcoming space in Mandavelipakkam, Chennai, where flower medicine, homeopathy and supportive therapies come together under one roof.</p>
            <div className="row" style={{ gap: 10, marginTop: 6 }}>
              <Link to="/contact#book" className="btn btn-lime">Book a visit</Link>
              <a href={CLINIC.maps} target="_blank" rel="noreferrer" className="btn btn-outline">Get directions</a>
            </div>
          </div>
          <div className="ratio zoom" style={{ borderRadius: 28, aspectRatio: '4 / 3', maxWidth: 580 }}>
            <img src={IMG.featured} alt="Calm treatment room at Woods Clinic" fetchpriority="high" />
          </div>
        </div>
      </section>

      <section className="wrap" style={{ paddingTop: 48 }}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(230px, 100%), 1fr))' }}>
          {facts.map(([ic, label, text, href, cta]) => (
            <div key={label} className="card stack" style={{ padding: 24, gap: 10 }}>
              <span style={{ width: 42, height: 42, borderRadius: 12, background: 'var(--soft)', color: 'var(--forest)', display: 'grid', placeItems: 'center' }}><Icon name={ic} size={20} /></span>
              <strong>{label}</strong>
              <p className="muted small">{text}</p>
              {href && <a href={href} target={href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="link-arrow small" style={{ marginTop: 'auto' }}>{cta} <Icon name="arrow" size={14} /></a>}
            </div>
          ))}
        </div>
      </section>

      <section className="section">
        <div className="wrap split" style={{ alignItems: 'flex-start' }}>
          <div className="stack" style={{ gap: 16 }}>
            <div className="eyebrow">Your visit</div>
            <h2 className="h2">What to expect when you come in.</h2>
            <p className="muted">Every first visit begins with a conversation. There is no rush: we want to understand you before we recommend any treatment.</p>
            <Link to="/contact#book" className="btn btn-forest btn-sm" style={{ alignSelf: 'flex-start', marginTop: 6 }}>Book your first visit <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="steps-list">
            {STEPS.map(([t, d], i) => (
              <div key={t} className="step">
                <span className="num">{String(i + 1).padStart(2, '0')}</span>
                <div><h3 style={{ fontSize: 19 }}>{t}</h3><p className="muted small" style={{ marginTop: 4 }}>{d}</p></div>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section className="wrap">
        <div className="cta-band">
          <div className="eyebrow" style={{ color: 'var(--soft)' }}>Care under one roof</div>
          <h2 className="h2" style={{ marginTop: 14 }}>Treatments available at the clinic.</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', marginTop: 32 }}>
            {SERVICES.map((s) => (
              <Link key={s.slug} to={`/services/${s.slug}`} style={{ borderTop: '1px solid rgba(255,255,255,.25)', paddingTop: 18, color: '#fff', textDecoration: 'none' }}>
                <strong style={{ display: 'block', fontSize: 18, lineHeight: 1.35 }}>{s.short}<span style={{ whiteSpace: 'nowrap' }}>&nbsp;<Icon name="arrow" size={15} style={{ color: 'var(--lime)', verticalAlign: '-2px' }} /></span></strong>
                <p style={{ marginTop: 6, fontSize: 14, color: 'rgba(255,255,255,.78)' }}>{s.main ? 'Main service' : 'Supportive therapy'}</p>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* "Inside Woods Clinic" photo gallery: hidden for now. Remove this comment wrapper to show it again.
      <section className="section">
        <div className="wrap stack" style={{ gap: 28 }}>
          <div className="split" style={{ alignItems: 'flex-end' }}>
            <div><div className="eyebrow">Inside Woods Clinic</div><h2 className="h2" style={{ marginTop: 14 }}>Care in a comfortable setting.</h2></div>
            <p className="muted">From consultations to hands-on therapy, every session takes place in a calm, private room.</p>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
            {GALLERY.map(([src, alt]) => (
              <div key={src} className="ratio zoom" style={{ borderRadius: 22, aspectRatio: '4 / 5' }}><img src={src} alt={alt} loading="lazy" /></div>
            ))}
          </div>
        </div>
      </section>
      */}

      <section className="wrap" style={{ paddingTop: 'clamp(48px, 6vw, 80px)', paddingBottom: 48 }}>
        <div style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
          <div className="card" style={{ flex: '1.4 1 420px', overflow: 'hidden', minHeight: 320 }}>
            <iframe title="Map to Woods Clinic" src={`https://www.google.com/maps?q=${encodeURIComponent('2nd Trust Main Rd, Mandavelipakkam, Chennai 600028')}&output=embed`} style={{ border: 0, width: '100%', height: '100%', minHeight: 320 }} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <div className="card stack" style={{ flex: '1 1 300px', padding: 28, gap: 14, background: 'var(--soft)', borderColor: 'var(--soft)' }}>
            <h2 className="h3">Come and see us</h2>
            <p className="muted small">{CLINIC.address}</p>
            <p className="small"><strong>{CLINIC.hours}</strong></p>
            <div className="row" style={{ gap: 10, marginTop: 'auto', flexWrap: 'wrap' }}>
              <Link to="/contact#book" className="btn btn-forest btn-sm">Book an Appointment</Link>
              <a href={CLINIC.whatsapp} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">WhatsApp us</a>
            </div>
          </div>
        </div>
      </section>
    </>
  );
}
