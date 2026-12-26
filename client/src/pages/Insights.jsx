import { useEffect, useState } from 'react';
import { Link, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import { CLINIC, DOCTOR, VIDEOS } from '../data/site.js';

const PER_PAGE = 9;

/** Plays a YouTube video in a pop-up over the page. Esc or the backdrop closes it. */
function Player({ video, onClose }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    const prev = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    return () => { document.removeEventListener('keydown', esc); document.body.style.overflow = prev; };
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label={video.title} onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 100, background: 'rgba(10, 25, 15, .82)', display: 'grid', placeItems: 'center', padding: 20 }}>
      <div onClick={(e) => e.stopPropagation()} style={{ width: 'min(960px, 100%)' }}>
        <div className="row" style={{ justifyContent: 'space-between', marginBottom: 10, color: '#fff', gap: 12 }}>
          <strong style={{ fontSize: 17 }}>{video.title}</strong>
          <button type="button" onClick={onClose} aria-label="Close video" autoFocus
            style={{ background: 'rgba(255,255,255,.15)', color: '#fff', border: 0, borderRadius: '50%', width: 40, height: 40, display: 'grid', placeItems: 'center', cursor: 'pointer' }}>
            <Icon name="close" size={18} />
          </button>
        </div>
        <div style={{ position: 'relative', aspectRatio: '16 / 9', borderRadius: 16, overflow: 'hidden', background: '#000' }}>
          <iframe title={video.title} src={`https://www.youtube-nocookie.com/embed/${video.id}?autoplay=1&rel=0`}
            allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowFullScreen referrerPolicy="strict-origin-when-cross-origin"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', border: 0 }} />
        </div>
        <a href={`https://www.youtube.com/watch?v=${video.id}`} target="_blank" rel="noreferrer" className="small" style={{ display: 'inline-block', marginTop: 10, color: '#fff', textDecoration: 'underline' }}>Open on YouTube</a>
      </div>
    </div>
  );
}

export default function Insights() {
  useTitle('Insights: Health Videos', `Short videos from ${DOCTOR.name} on common health problems and how holistic care can help.`);
  const [params, setParams] = useSearchParams();
  const [playing, setPlaying] = useState(null);

  const pages = Math.max(1, Math.ceil(VIDEOS.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(params.get('page')) || 1));
  const shown = VIDEOS.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const goPage = (n) => {
    const next = new URLSearchParams(params);
    if (n <= 1) next.delete('page'); else next.set('page', String(n));
    setParams(next);
    document.getElementById('videos')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / Resources / Insights</nav>
        <div className="split" style={{ marginTop: 20, alignItems: 'flex-end' }}>
          <div><div className="eyebrow">Insights</div><h1 className="h1" style={{ marginTop: 14 }}>Watch &amp; Learn with {DOCTOR.name}.</h1></div>
          <div className="stack" style={{ gap: 16 }}>
            <p className="lead">Short video talks on common health problems, emotions and wellbeing, and how holistic care can help.</p>
            <div className="row" style={{ gap: 10 }}>
              <a href={CLINIC.youtube} target="_blank" rel="noreferrer" className="btn btn-forest btn-sm"><Icon name="youtube" size={16} />Subscribe on YouTube</a>
              <a href={CLINIC.instagram} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm"><Icon name="insta" size={16} />Follow on Instagram</a>
            </div>
          </div>
        </div>
      </section>

      <section id="videos" className="wrap section" style={{ paddingTop: 56, scrollMarginTop: 120 }}>
        <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fill, minmax(min(280px, 100%), 1fr))', gap: 28 }}>
          {shown.map((v) => (
            <button key={v.id} type="button" className="lift" onClick={() => setPlaying(v)} aria-label={`Play video: ${v.title}`}
              style={{ textAlign: 'left', background: 'none', border: 0, padding: 0, cursor: 'pointer', color: 'var(--text)', font: 'inherit' }}>
              <div className="video-thumb"><img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" /><span className="play"><Icon name="play" size={18} /></span></div>
              <span className="chip" style={{ marginTop: 12, background: '#FDECEA', color: '#A12B1D', display: 'inline-flex', alignItems: 'center', gap: 5 }}><Icon name="youtube" size={14} />YouTube</span>
              <div style={{ marginTop: 6, fontWeight: 600, fontSize: 17 }}>{v.title}</div>
            </button>
          ))}
        </div>

        {pages > 1 && (
          <nav aria-label="Video pages" className="row" style={{ justifyContent: 'center', gap: 8, marginTop: 44 }}>
            <button type="button" className="tab" disabled={page === 1} onClick={() => goPage(page - 1)}>← Previous</button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button key={n} type="button" className="tab" aria-current={n === page ? 'page' : undefined} aria-label={`Page ${n}`} onClick={() => goPage(n)}>{n}</button>
            ))}
            <button type="button" className="tab" disabled={page === pages} onClick={() => goPage(page + 1)}>Next →</button>
          </nav>
        )}
        <p className="small muted" style={{ textAlign: 'center', marginTop: 16 }}>
          Showing {(page - 1) * PER_PAGE + 1}–{Math.min(page * PER_PAGE, VIDEOS.length)} of {VIDEOS.length} videos
        </p>
      </section>

      <section className="wrap" style={{ paddingBottom: 40 }}>
        <div className="card row" style={{ background: 'var(--soft)', borderColor: 'var(--soft)', padding: 'clamp(28px, 4vw, 48px)', justifyContent: 'space-between', gap: 20 }}>
          <div><h2 className="h2" style={{ fontSize: 'clamp(26px,3vw,36px)' }}>Have a question about your health?</h2><p className="muted" style={{ marginTop: 8 }}>Book a consultation with {DOCTOR.name}, online or at the clinic.</p></div>
          <Link to="/contact#book" className="btn btn-forest">Book an Appointment</Link>
        </div>
      </section>

      {playing && <Player video={playing} onClose={() => setPlaying(null)} />}
    </>
  );
}
