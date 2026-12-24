import { Link } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import { CLINIC, DOCTOR, IMG } from '../data/site.js';

const VALUES = [
  ['user', 'Personalised Attention', 'Time to listen, explain and plan care that fits you.'],
  ['shield', 'Professional Medical Care', 'Careful, considered medicine from qualified professionals.'],
  ['heart', 'Patient-Focused Approach', 'Your questions, comfort and choices come first.'],
  ['leaf', 'Comfortable Environment', 'A calm, welcoming space designed for your visit.']
];

export default function About() {
  useTitle('About Woods Clinic', 'Meet Dr Mercy Thomas and learn about our holistic approach to care in Chennai.');
  return (
    <>
      <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / About Us</nav>
        <div className="split" style={{ marginTop: 24 }}>
          <div className="stack" style={{ gap: 18 }}>
            <h1 className="h1">Care That Puts You First.</h1>
            <p className="lead">At Woods Clinic, we believe healthcare should be personal, thoughtful and centred around every individual&rsquo;s needs.</p>
          </div>
          <div className="ratio zoom" style={{ borderRadius: 28, aspectRatio: '3 / 2', maxWidth: 560 }}><img src={IMG.aboutPage} alt="Practitioner talking with a patient on a sofa" /></div>
        </div>
      </section>

      <section className="section">
        <div className="wrap split" style={{ alignItems: 'flex-start' }}>
          <div className="stack" style={{ gap: 16 }}>
            <div className="eyebrow">Our story</div>
            <h2 className="h2">Flower medicine and homeopathy, with a holistic approach.</h2>
            <p className="muted">Woods Clinic provides treatment to patients with all kinds of physical and psychological problems. Each treatment is chosen to suit the ailment, with Bach flower medicine and homeopathy as our main services, supported by physiotherapy, acupuncture and acupressure, and yoga therapy.</p>
            <p className="muted">Bach flower medicine uses gentle flower essences to support emotional wellbeing, helping with feelings such as fear, worry, impatience and low mood. {DOCTOR.name} is a certified Bach flower remedy practitioner and chooses each blend for the individual.</p>
            <p className="muted">The clinic is led by {DOCTOR.name} and takes a holistic approach, bringing together medical and alternative treatment methods.</p>
            <div className="card" style={{ background: 'var(--soft)', borderColor: 'var(--soft)', padding: 24, marginTop: 8 }}>
              <div className="eyebrow small">Our goal</div>
              <h3 className="h3" style={{ marginTop: 6 }}>Holistic wellness</h3>
              <p className="muted">through medical and alternative treatment methods.</p>
            </div>
          </div>
          <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', alignItems: 'end' }}>
            <div className="ratio" style={{ borderRadius: 24, aspectRatio: '3 / 4' }}><img src={IMG.yogaCalm} alt="Woman in a calm yoga pose with hands together" loading="lazy" /></div>
            <div className="stack" style={{ gap: 12 }}>
              <div className="ratio" style={{ borderRadius: 24, aspectRatio: '4 / 5' }}><img src={IMG.flowerBowl} alt="Daisies floating in a bowl of water" loading="lazy" /></div>
              <Link to="/services/flower-medicine" className="card" style={{ background: 'var(--forest)', color: '#fff', padding: 16, textDecoration: 'none' }}>
                <div className="small" style={{ color: 'var(--soft)', letterSpacing: '.1em', textTransform: 'uppercase' }}>Our main service</div>
                <strong className="row" style={{ gap: 6 }}>Bach Flower Medicine <Icon name="arrow" size={15} /></strong>
              </Link>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap">
        <div className="cta-band">
          <div className="eyebrow" style={{ color: 'var(--soft)' }}>What we stand for</div>
          <h2 className="h2" style={{ marginTop: 14 }}>Our values guide every visit.</h2>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(200px, 100%), 1fr))', marginTop: 36 }}>
            {VALUES.map(([ic, t, d]) => (
              <div key={t} style={{ borderTop: '1px solid rgba(255,255,255,.25)', paddingTop: 22 }}>
                <Icon name={ic} size={22} style={{ color: 'var(--lime)' }} />
                <h3 style={{ color: '#fff', fontSize: 18, marginTop: 16 }}>{t}</h3>
                <p style={{ marginTop: 8, fontSize: 15, color: 'rgba(255,255,255,.8)' }}>{d}</p>
              </div>
            ))}
          </div>
        </div>
      </section>

      <section id="doctors" className="section" style={{ scrollMarginTop: 140 }}>
        <div className="wrap stack" style={{ gap: 28 }}>
          <div className="split" style={{ alignItems: 'flex-end' }}>
            <div><div className="eyebrow">Our doctors</div><h2 className="h2" style={{ marginTop: 14 }}>Meet your practitioner.</h2></div>
            <p className="muted">Consultations are available online and at the clinic in Chennai.</p>
          </div>
          <div className="card split" style={{ padding: 12, alignItems: 'stretch' }}>
            {IMG.doctor
              ? <div className="ratio" style={{ borderRadius: 18, minHeight: 380 }}><img src={IMG.doctor} alt={DOCTOR.name} /></div>
              : <div className="placeholder" style={{ borderRadius: 18, minHeight: 380 }}>{DOCTOR.name} photo</div>}
            <div className="stack" style={{ gap: 14, padding: 'clamp(16px, 3vw, 32px)' }}>
              <div className="eyebrow small">Lead practitioner</div>
              <h3 className="h2" style={{ fontSize: 34 }}>{DOCTOR.name}</h3>
              <p style={{ fontWeight: 500 }}>{DOCTOR.qual}</p>
              <div className="row" style={{ gap: 8 }}>{DOCTOR.roles.map((r) => <span key={r} className="chip">{r}</span>)}</div>
              <p className="muted">With {DOCTOR.years} years of experience in the health field, {DOCTOR.name} brings Bach flower medicine, physiotherapy, acupuncture and yoga therapy together to support holistic wellness.</p>
              <p className="small muted">Experience includes care for: Thyroid, Sinusitis, Asthma, Sciatica, Muscle problems, Joint pain.</p>
              <div className="row" style={{ gap: 10, marginTop: 8 }}>
                <Link to="/contact#book" className="btn btn-lime btn-sm">Book with Dr Mercy</Link>
                <a href={CLINIC.youtube} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm">Watch on YouTube</a>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="wrap" style={{ paddingBottom: 40 }}>
        <div className="card row" style={{ background: 'var(--soft)', borderColor: 'var(--soft)', padding: 'clamp(28px, 4vw, 48px)', justifyContent: 'space-between', gap: 20 }}>
          <div><h2 className="h2" style={{ fontSize: 'clamp(26px,3vw,36px)' }}>Take the First Step Towards Better Health.</h2><p className="muted" style={{ marginTop: 8 }}>Book a consultation and our team will be in touch to confirm.</p></div>
          <Link to="/contact#book" className="btn btn-forest">Book an Appointment</Link>
        </div>
      </section>
    </>
  );
}
