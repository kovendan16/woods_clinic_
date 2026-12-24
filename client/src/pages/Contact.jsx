import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import BookingForm from '../components/BookingForm.jsx';
import useTitle from '../components/useTitle.js';
import { CLINIC } from '../data/site.js';

export default function Contact() {
  useTitle('Contact & Book an Appointment', 'Call, WhatsApp or visit Woods Clinic in Mandavelipakkam, Chennai, or request an appointment online.');
  const [params] = useSearchParams();
  const cards = [
    { ic: 'phone', k: 'Call us', v: CLINIC.phone, href: CLINIC.tel, dark: true },
    { ic: 'chat', k: 'WhatsApp', v: 'Chat with us', href: CLINIC.whatsapp },
    { ic: 'pin', k: 'Visit us', v: 'New No. 123, 73, 2nd Trust Main Rd, Mandavelipakkam, Raja Annamalai Puram, Chennai 600028', href: CLINIC.maps, small: true },
    { ic: 'clock', k: 'Opening hours', v: 'Mon – Sat\n9:00 am – 9:30 pm', soft: true }
  ];
  return (
    <>
      <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / Contact</nav>
        <div className="split" style={{ marginTop: 20, alignItems: 'flex-end' }}>
          <h1 className="h1">We&rsquo;re Here to Help.</h1>
          <p className="lead">Call, WhatsApp or visit us in Chennai, or request an appointment below.</p>
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))', marginTop: 36 }}>
          {cards.map((c) => {
            const style = { padding: 22, minHeight: 170, display: 'flex', flexDirection: 'column', gap: 10, textDecoration: 'none', color: c.dark ? '#fff' : 'var(--text)', background: c.dark ? 'var(--forest)' : c.soft ? 'var(--soft)' : '#fff', borderColor: c.dark ? 'var(--forest)' : c.soft ? 'var(--soft)' : '#ECEADF' };
            const inner = (<><Icon name={c.ic} size={22} style={{ color: c.dark ? 'var(--lime)' : 'var(--forest)' }} /><span className="small" style={{ marginTop: 'auto', opacity: 0.8 }}>{c.k}</span><strong style={{ whiteSpace: 'pre-line', fontSize: c.small ? 15 : 20 }}>{c.v}</strong></>);
            return c.href ? <a key={c.k} href={c.href} target={c.href.startsWith('http') ? '_blank' : undefined} rel="noreferrer" className="card lift" style={style}>{inner}</a> : <div key={c.k} className="card" style={style}>{inner}</div>;
          })}
        </div>
      </section>

      <section className="section" style={{ paddingBottom: 48 }}>
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 24 }}>
          <div className="card" style={{ flex: '1.4 1 420px', overflow: 'hidden', minHeight: 340 }}>
            <iframe title="Map to Woods Clinic" src={`https://www.google.com/maps?q=${encodeURIComponent('2nd Trust Main Rd, Mandavelipakkam, Chennai 600028')}&output=embed`} style={{ border: 0, width: '100%', height: '100%', minHeight: 340 }} loading="lazy" referrerPolicy="no-referrer-when-downgrade" />
          </div>
          <div className="card stack" style={{ flex: '1 1 300px', padding: 26, gap: 14 }}>
            <h2 className="h3">Getting here</h2>
            <div><strong className="small">Area</strong><p className="muted small">Mandavelipakkam, Raja Annamalai Puram, Chennai 600028</p></div>
            <div><strong className="small">Consultations</strong><p className="muted small">Online or at the clinic</p></div>
            <a href={CLINIC.maps} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm" style={{ marginTop: 'auto' }}>Get Directions</a>
          </div>
        </div>
      </section>

      <section id="book" className="wrap" style={{ scrollMarginTop: 120, paddingBottom: 40 }}>
        <BookingForm defaultService={params.get('service') || undefined} />
      </section>
    </>
  );
}
