import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import NotFound from './NotFound.jsx';
import { CLINIC, serviceBySlug, waLink } from '../data/site.js';

export default function ServicePage() {
  const { slug } = useParams();
  const s = serviceBySlug(slug);
  useTitle(s?.title, s?.intro);
  if (!s) return <NotFound />;
  const [prac, qual] = s.slug === 'homeopathy' ? ['[Homeopathy practitioner]', '[Qualification, e.g. BHMS]'] : ['Dr Mercy Thomas', 'BPT, DYT, MD (Acu)'];

  return (
    <>
      <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 64px)' }}>
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to="/#services">Services</Link> / {s.short}</nav>
        <div className="split" style={{ marginTop: 24 }}>
          <div className="stack" style={{ gap: 18 }}>
            <span className="chip" style={{ alignSelf: 'flex-start' }}>{s.tag}</span>
            <h1 className="h1">{s.title}</h1>
            <p className="lead">{s.intro}</p>
            <div className="row" style={{ gap: 12 }}>
              <Link to={`/contact?service=${encodeURIComponent(s.short)}#book`} className="btn btn-lime">Book {s.short}</Link>
              <a href={waLink(`Hello Woods Clinic, I would like to know more about ${s.title}`)} target="_blank" rel="noreferrer" className="btn btn-outline">Ask on WhatsApp</a>
            </div>
          </div>
          <div className="ratio zoom" style={{ borderRadius: 28, aspectRatio: '5 / 4' }}>
            <img src={s.img} alt={s.alt} />
            <div className="row" style={{ position: 'absolute', left: 18, bottom: 18, gap: 10, background: '#fff', borderRadius: 14, padding: '10px 14px', flexWrap: 'nowrap' }}>
              <span className="chip" style={{ padding: 6 }}><Icon name="shield" size={16} /></span>
              <div className="small"><strong>{prac}</strong><br /><span className="muted">{qual}</span></div>
            </div>
          </div>
        </div>
      </section>

      <section className="section">
        <div className="wrap" style={{ display: 'flex', flexWrap: 'wrap', gap: 40, alignItems: 'flex-start' }}>
          <div className="stack" style={{ gap: 48, flex: '999 1 560px', minWidth: 0 }}>
            <div className="stack" style={{ gap: 14 }}>
              <h2 className="h3" style={{ fontSize: 30 }}>About {s.short.toLowerCase()}</h2>
              {s.about.map((p) => <p key={p} className="muted">{p}</p>)}
              <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))', marginTop: 16 }}>
                <div className="ratio" style={{ borderRadius: 20, minHeight: 200 }}><img src={s.img2} alt="" loading="lazy" /></div>
                <div className="card" style={{ background: 'var(--soft)', borderColor: 'var(--soft)', padding: 22 }}><h3 style={{ fontSize: 18 }}>{s.boxTitle}</h3><p className="muted" style={{ marginTop: 8, fontSize: 15 }}>{s.boxText}</p></div>
              </div>
            </div>
            <div className="stack" style={{ gap: 18 }}>
              <h2 className="h3" style={{ fontSize: 30 }}>{s.helpTitle}</h2>
              <div className="help-grid">{s.help.map((h) => <div key={h}><Icon name="check" size={16} />{h}</div>)}</div>
            </div>
            <div className="stack" style={{ gap: 8 }}>
              <h2 className="h3" style={{ fontSize: 30 }}>What to expect</h2>
              <div className="steps-list">
                {s.steps.map(([t, d], i) => <div key={t} className="step"><span className="num">{String(i + 1).padStart(2, '0')}</span><div><strong>{t}</strong><p className="muted small">{d}</p></div></div>)}
              </div>
            </div>
            <div className="stack" style={{ gap: 12 }}>
              <h2 className="h3" style={{ fontSize: 30 }}>Common questions</h2>
              {s.faqs.map(([q, a], i) => (
                <details key={q} className="faq" open={i === 0}>
                  <summary>{q}<span className="pm"><Icon name="plus" size={14} /></span></summary>
                  <p>{a}</p>
                </details>
              ))}
              <p className="note-box" style={{ marginTop: 12 }}>{s.note}</p>
            </div>
          </div>
          <aside style={{ flex: '1 1 280px' }}>
            <div className="glance">
              <h2>At a glance</h2>
              <dl>{s.glance.map(([k, v]) => <div key={k} className="r"><dt>{k}</dt><dd>{v}</dd></div>)}</dl>
              <Link to={`/contact?service=${encodeURIComponent(s.short)}#book`} className="btn btn-lime btn-sm" style={{ width: '100%' }}>Book {s.short}</Link>
              <p className="small" style={{ textAlign: 'center', marginTop: 10 }}>Or call <a href={CLINIC.tel} style={{ color: '#fff' }}>{CLINIC.phone}</a></p>
            </div>
          </aside>
        </div>
      </section>

      <section className="wrap" style={{ paddingBottom: 40 }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 20 }}>
          <h2 className="h3" style={{ fontSize: 30 }}>Related care</h2>
          <Link to="/#services" className="link-arrow">All services <Icon name="arrow" size={15} /></Link>
        </div>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(240px, 100%), 1fr))' }}>
          {s.related.map((r) => serviceBySlug(r)).filter(Boolean).map((r, i) => (
            <Link key={r.slug} to={`/services/${r.slug}`} className="card lift" style={{ padding: 22, textDecoration: 'none', color: 'var(--text)', background: i === 0 ? 'var(--soft)' : '#fff' }}>
              <h3 style={{ fontSize: 18 }}>{r.title}</h3><p className="small muted" style={{ marginTop: 6 }}>{r.summary}</p>
              <span className="link-arrow small" style={{ marginTop: 12, color: 'var(--forest)' }}>View details <Icon name="arrow" size={14} /></span>
            </Link>
          ))}
          <Link to="/contact#book" className="card lift" style={{ padding: 22, textDecoration: 'none', color: 'var(--text)' }}>
            <h3 style={{ fontSize: 18 }}>Book a Consultation</h3><p className="small muted" style={{ marginTop: 6 }}>Online or at the clinic, Monday to Saturday.</p>
            <span className="link-arrow small" style={{ marginTop: 12, color: 'var(--forest)' }}>View details <Icon name="arrow" size={14} /></span>
          </Link>
        </div>
      </section>
    </>
  );
}
