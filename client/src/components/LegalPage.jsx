import { Link } from 'react-router-dom';
import useTitle from './useTitle.js';
import { CLINIC } from '../data/site.js';

/** Shared layout for the Privacy Policy and Terms pages: title, date, contents list, sections, contact. */
export default function LegalPage({ title, description, updated, intro, sections, other }) {
  useTitle(title, description);
  return (
    <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
      <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / {title}</nav>
      <div style={{ maxWidth: 760, margin: '24px auto 0' }}>
        <h1 className="h1">{title}</h1>
        <p className="muted" style={{ marginTop: 10 }}>Last updated: {updated}</p>
        <div className="prose legal" style={{ marginTop: 24 }}>
          {intro}
          <nav className="card legal-toc" aria-label="Contents">
            <strong>Contents</strong>
            <ol>{sections.map((s) => <li key={s.id}><a href={`#${s.id}`}>{s.title}</a></li>)}<li><a href="#contact">Contact us</a></li></ol>
          </nav>
          {sections.map((s) => (
            <div key={s.id}>
              <h2 id={s.id}>{s.title}</h2>
              {s.body}
            </div>
          ))}
          <h2 id="contact">Contact us</h2>
          <p>For any question about this page:</p>
          <ul>
            <li>Phone: <a href={CLINIC.tel}>{CLINIC.phone}</a></li>
            <li>WhatsApp: <a href={CLINIC.whatsapp} target="_blank" rel="noreferrer">message us</a></li>
            <li>Visit: {CLINIC.address}</li>
          </ul>
          {other && <p className="muted" style={{ marginTop: 32 }}>See also our <Link to={other.to}>{other.label}</Link>.</p>}
        </div>
      </div>
    </section>
  );
}
