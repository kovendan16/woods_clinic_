import { useEffect, useRef, useState, useLayoutEffect } from 'react';
import { api } from '../api.js';
import { Link } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import BookingForm from '../components/BookingForm.jsx';
import useTitle from '../components/useTitle.js';
import { CLINIC, CONDITIONS, DOCTOR, IMG, SERVICES, VIDEOS } from '../data/site.js';

const WHY = [
  ['Patient-Centred Care', 'Every visit starts by listening to you and your concerns.'],
  ['Experienced Practitioner', `Led by ${DOCTOR.name}, with ${DOCTOR.years} years in the health field.`],
  ['Treatment Matched to You', 'Flower medicine, homeopathy, physiotherapy or acupuncture, chosen for your condition.'],
  ['Online & In-Clinic Care', 'Consult online or visit us, Monday to Saturday, 9 am to 9:30 pm.']
];

// Reviews from the clinic's Google listing (5 stars each).
/** Review text, shortened with a Read more toggle when it is long. */
function StoryText({ text }) {
  const [open, setOpen] = useState(false);
  const long = text.length > 300;
  return (
    <div style={{ flex: 1 }}>
      <blockquote className={long && !open ? 'story-clamp' : undefined} style={{ margin: 0, fontStyle: 'italic', fontSize: 17, whiteSpace: 'pre-line' }}>{text}</blockquote>
      {long && <button type="button" className="mini text" style={{ marginTop: 6, paddingLeft: 0 }} aria-expanded={open} onClick={() => setOpen(!open)}>{open ? 'Show less' : 'Read more'}</button>}
    </div>
  );
}

const STORIES = [
  {
    id: 'gopal', name: 'Gopal Tamang', service: 'Back pain',
    text: "I came to this clinic for severe back pain before 5 months. I couldn’t sit longer than 10min on the floor, but now am able to sit and get up so easily and do my work most comfortably. I don’t eat underground food for the past 8 months since…"
  },
  {
    id: 'josan', name: 'A Josan', service: 'Flower medicine & acupuncture',
    text: "We are very satisfied with the treatment given in the clinic. My son suffered from fits for 4 yrs. Had several problems and was weak. He had irregular bowel movements. After taking flower medicine and acupuncture treatment, he is completely…"
  },
  {
    id: 'sam', name: 'Sam Josh', service: 'Physiotherapy',
    text: "We have been taking physiotherapy for a patient with Parkinson’s disease, and we are very happy with the care and improvement. The treatment focused on improving posture, balance, strength, mobility, and overall stability. The exercises were given according to the patient’s condition, and we could see a positive difference over time.\n\nThe physiotherapist is very caring, friendly, patient, and approachable. She always interacts with the patient with a smile and makes them feel comfortable and motivated during the sessions. She also provides good guidance and support during home visits.\n\nI would definitely recommend this physiotherapy clinic to patients with Parkinson’s disease and other neurological conditions. If you or your loved one is facing mobility, balance, or posture-related difficulties, you can confidently approach this clinic for proper physiotherapy and rehabilitation support."
  }
];

export default function Home() {
  useTitle('');
  /** Moves the stories strip by one card. */
  const scrollStories = (dir) => {
    const el = strip.current; const card = el?.firstElementChild;
    if (!el || !card) return;
    el.scrollBy({ left: dir * (card.getBoundingClientRect().width + 18), behavior: 'smooth' });
  };
  const [cond, setCond] = useState(0);
  const strip = useRef(null);
  // Patient reviews approved in the admin portal come first, then the Google reviews.
  const [reviews, setReviews] = useState([]);
  useEffect(() => { api('/reviews').then((d) => setReviews(d.items.map((r) => ({ ...r, id: `r-${r.id}`, patient: true })))).catch(() => {}); }, []);
  // New cards are added in front, so the browser would keep the old first card in view: start from the beginning.
  useLayoutEffect(() => { if (reviews.length && strip.current) strip.current.scrollLeft = 0; }, [reviews]);
  const main = SERVICES.filter((s) => s.main);
  const other = SERVICES.filter((s) => !s.main);
  const c = CONDITIONS[cond];

  return (
    <>
      {/* Hero */}
      <section className="wrap fade">
        <div className="hero">
          <img src={IMG.hero} alt="" />
          <div className="inner">
            <div className="stack" style={{ gap: 18, maxWidth: 640 }}>
              <span className="pill" style={{ alignSelf: 'flex-start' }}>Flower Medicine &amp; Homeopathy · Chennai</span>
              <h1 className="h1">Better Health Begins With Better Care.</h1>
              <p style={{ fontSize: 18, color: 'rgba(255,255,255,.88)' }}>Gentle Bach flower medicine and homeopathy for body and mind, supported by physiotherapy, acupuncture and yoga therapy.</p>
              <div className="row" style={{ gap: 12 }}>
                <Link to="/contact#book" className="btn btn-lime">Book an Appointment <Icon name="arrow" size={16} /></Link>
                <a href="#services" className="btn btn-ghost-light">Explore Our Services</a>
              </div>
            </div>
            <div className="doc-card">
              <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
                <span className="avatar">{IMG.doctor ? <img src={IMG.doctor} alt="" className="img-cover" /> : null}</span>
                <div><strong>{DOCTOR.name}</strong><div className="small muted">{DOCTOR.qual}</div></div>
              </div>
              <div className="stack small" style={{ gap: 8, margin: '16px 0', paddingTop: 14, borderTop: '1px solid var(--line)', color: '#3E4B41' }}>
                <span className="row" style={{ gap: 8 }}><Icon name="clock" size={15} />{CLINIC.hoursShort}</span>
                <span className="row" style={{ gap: 8, flexWrap: 'nowrap' }}><Icon name="calendar" size={15} style={{ flex: 'none' }} />Flower medicine &amp; homeopathy consultations</span>
              </div>
              <Link to="/contact#book" className="btn btn-forest btn-sm" style={{ width: '100%' }}>Book a consultation</Link>
            </div>
          </div>
        </div>
      </section>

      {/* Services */}
      <section id="services" className="section" style={{ scrollMarginTop: 120 }}>
        <div className="wrap stack" style={{ gap: 40 }}>
          <div className="split" style={{ alignItems: 'flex-end' }}>
            <div><div className="eyebrow">Our therapies</div><h2 className="h2" style={{ marginTop: 14 }}>Comprehensive Care, Designed Around You.</h2></div>
            <p className="muted">Our main services are Bach flower medicine and homeopathy, with physiotherapy, acupuncture, seed therapy and yoga therapy to support your care.</p>
          </div>
          <div className="main-svc">
            {main.map((s, i) => (
              <article key={s.slug} className={`card lift${i === 0 ? ' dark' : ''}`}>
                <div className="ratio" style={{ aspectRatio: '16 / 10' }}><img src={s.img} alt={s.alt} /></div>
                <div className="body">
                  <span className="chip" style={{ alignSelf: 'flex-start' }}>Main service</span>
                  <h3 className="h2" style={{ fontSize: 30 }}>{s.title}</h3>
                  <p style={{ opacity: 0.88 }}>{s.summary}</p>
                  <ul className="ticks">{s.points.map((p) => <li key={p}><Icon name="check" size={15} />{p}</li>)}</ul>
                  <Link to={`/services/${s.slug}`} className={`btn ${i === 0 ? 'btn-lime' : 'btn-forest'} btn-sm`} style={{ alignSelf: 'flex-start', marginTop: 'auto' }}>Explore {s.short} <Icon name="arrow" size={15} /></Link>
                </div>
              </article>
            ))}
          </div>
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h3 className="h3">Also at Woods Clinic</h3>
          </div>
          <div className="grid" style={{ gridTemplateColumns: 'repeat(auto-fit, minmax(min(220px, 100%), 1fr))' }}>
            {other.map((s) => (
              <Link key={s.slug} to={`/services/${s.slug}`} className="post-card lift">
                <div className="ratio" style={{ aspectRatio: '4 / 3' }}><img src={s.img} alt={s.alt} loading="lazy" /></div>
                <div className="body"><h3 style={{ fontSize: 18 }}>{s.short}</h3><p className="small muted">{s.summary}</p><span className="link-arrow small" style={{ marginTop: 'auto', color: 'var(--forest)' }}>Learn more <Icon name="arrow" size={14} /></span></div>
              </Link>
            ))}
          </div>
        </div>
      </section>

      {/* Conditions */}
      <section id="conditions" style={{ background: '#F3F2EA' }} className="section">
        <div className="wrap stack" style={{ gap: 28 }}>
          <div className="split" style={{ alignItems: 'flex-end' }}>
            <div><div className="eyebrow">Conditions we treat</div><h2 className="h2" style={{ marginTop: 14 }}>Treatment for Body and Mind.</h2></div>
            <p className="muted">Choose a concern to see how Woods Clinic can help.</p>
          </div>
          <div className="tabs" role="tablist" aria-label="Conditions">
            {CONDITIONS.map((x, i) => (
              <button key={x.name} role="tab" className="tab" aria-selected={i === cond} aria-controls="cond-panel" onClick={() => setCond(i)}>{x.name}</button>
            ))}
          </div>
          <div id="cond-panel" role="tabpanel" className="card split fade" key={c.name} style={{ padding: 12, alignItems: 'stretch' }}>
            <div className="ratio" style={{ borderRadius: 18, minHeight: 320 }}><img src={c.img} alt={c.alt} loading="lazy" /></div>
            <div className="stack" style={{ gap: 14, padding: 'clamp(12px, 3vw, 28px)' }}>
              <h3 className="h2" style={{ fontSize: 32 }}>{c.name}</h3>
              <p className="muted">{c.text}</p>
              <div className="eyebrow small" style={{ color: 'var(--muted)' }}>Common concerns</div>
              <div className="row" style={{ gap: 8 }}>{c.concerns.map((x) => <span key={x} className="chip chip-outline">{x}</span>)}</div>
              <div className="eyebrow small" style={{ color: 'var(--muted)' }}>How we help</div>
              <div className="row" style={{ gap: 8 }}>{c.help.map((x) => <span key={x} className="chip"><Icon name="leaf" size={12} style={{ marginRight: 4 }} />{x}</span>)}</div>
              <div className="row" style={{ gap: 10, marginTop: 8 }}>
                <Link to="/contact#book" className="btn btn-lime btn-sm">Book a Consultation</Link>
                {c.video && <a href={c.video} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm"><Icon name="play" size={12} />Watch our video</a>}
              </div>
            </div>
          </div>
          <p className="small muted">Our therapies work alongside medical care. Please keep taking any medicines prescribed by your doctor.</p>
        </div>
      </section>

      {/* About */}
      <section id="about" className="section">
        <div className="wrap split">
          <div className="ratio zoom" style={{ borderRadius: 28, aspectRatio: '4 / 5', maxWidth: 520 }}>
            <img src={IMG.about} alt="Practitioner talking with a patient" loading="lazy" />
            <div className="row" style={{ position: 'absolute', left: 20, bottom: 20, gap: 12, background: '#fff', borderRadius: 16, padding: '12px 16px', flexWrap: 'nowrap' }}>
              <span className="chip" style={{ padding: 8 }}><Icon name="shield" size={18} /></span>
              <div><strong>{DOCTOR.years} years</strong><div className="small muted">in the health field</div></div>
            </div>
          </div>
          <div className="stack" style={{ gap: 18 }}>
            <div className="eyebrow">About Woods Clinic</div>
            <h2 className="h2">Care That Puts You First.</h2>
            <p className="muted">Woods Clinic treats physical and psychological problems with a holistic approach. Our main services are Bach flower medicine and homeopathy, supported by physiotherapy, acupuncture and acupressure, and yoga therapy.</p>
            <div className="grid" style={{ gridTemplateColumns: '1fr 1fr', gap: 0 }}>
              {['Flower Medicine (Bach)', 'Homeopathy', 'Physiotherapy', 'Acupuncture & Acupressure'].map((x) => (
                <span key={x} className="row" style={{ gap: 10, padding: '14px 0', borderTop: '1px solid var(--line)', fontWeight: 500, fontSize: 15 }}><Icon name="leaf" size={16} style={{ color: 'var(--leaf)' }} />{x}</span>
              ))}
            </div>
            <Link to="/about" className="btn btn-forest btn-sm" style={{ alignSelf: 'flex-start' }}>Discover More <Icon name="arrow" size={15} /></Link>
          </div>
        </div>
      </section>

      {/* Featured */}
      <section className="wrap">
        <div className="hero" style={{ minHeight: 460, marginTop: 0 }}>
          <img src={IMG.featured} alt="" loading="lazy" />
          <div className="inner">
            <div className="stack" style={{ gap: 16, maxWidth: 560 }}>
              <h2 className="h2" style={{ color: '#fff' }}>Your Wellbeing Is Our Priority.</h2>
              <p style={{ color: 'rgba(255,255,255,.88)' }}>Gentle, natural therapies in a calm space, at our clinic in Mandavelipakkam or online.</p>
              <Link to="/about" className="btn btn-white btn-sm" style={{ alignSelf: 'flex-start' }}>Explore Our Approach <Icon name="arrow" size={15} /></Link>
            </div>
            <div className="doc-card" style={{ width: 'auto', padding: '12px 16px' }}><span className="row small" style={{ gap: 8 }}><Icon name="clock" size={16} /><span><strong>Visiting hours</strong><br />{CLINIC.hoursShort}</span></span></div>
          </div>
        </div>
      </section>

      {/* Why choose us */}
      <section className="section">
        <div className="wrap split" style={{ alignItems: 'flex-start' }}>
          <div className="stack" style={{ gap: 14 }}>
            <div className="eyebrow">Why choose us</div>
            <h2 className="h2">Why Choose Woods Clinic</h2>
            <div className="ratio" style={{ borderRadius: 24, aspectRatio: '4 / 3', marginTop: 12 }}><img src={IMG.physio} alt="Therapist working on a patient's shoulder" loading="lazy" /></div>
          </div>
          <div className="stack" style={{ gap: 12 }}>
            {WHY.map(([t, d], i) => (
              <div key={t} className="row" style={{ gap: 18, flexWrap: 'nowrap', padding: '22px 22px', borderRadius: 20, alignItems: 'flex-start', background: i === 0 ? 'var(--forest)' : i === 3 ? 'var(--soft)' : 'transparent', color: i === 0 ? '#fff' : 'inherit', borderBottom: i === 1 || i === 2 ? '1px solid var(--line)' : 'none' }}>
                <span style={{ fontWeight: 700, fontSize: 30, lineHeight: 1, color: i === 0 ? 'var(--lime)' : 'var(--forest)' }}>{String(i + 1).padStart(2, '0')}</span>
                <span><strong style={{ fontSize: 18 }}>{t}</strong><br /><span style={{ fontSize: 15, opacity: 0.85 }}>{d}</span></span>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Stories */}
      <section id="stories" className="section" style={{ background: '#fff', scrollMarginTop: 120 }}>
        <div className="wrap stack" style={{ gap: 28 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <div><div className="eyebrow">Patient stories</div><h2 className="h2" style={{ marginTop: 14 }}>Stories of Care. Experiences That Matter.</h2></div>
            <div className="row" style={{ gap: 8 }}>
              <button className="mini" aria-label="Previous stories" onClick={() => scrollStories(-1)}>‹</button>
              <button className="mini primary" aria-label="Next stories" onClick={() => scrollStories(1)}>›</button>
            </div>
          </div>
          <div ref={strip} className="story-strip">
            {[...reviews, ...STORIES].map((s) => (
              <figure key={s.id} className="card" style={{ margin: 0, padding: 26, background: 'var(--ivory)', display: 'flex', flexDirection: 'column', gap: 18 }}>
                <div className="row" style={{ justifyContent: 'space-between', gap: 10 }}>
                  <span style={{ fontSize: 48, lineHeight: 0.6, color: 'var(--lime)', fontWeight: 900 }}>“</span>
                  <span aria-label={`${s.rating || 5} out of 5 stars`} style={{ color: '#F5B301', fontSize: 18, letterSpacing: 2 }}>{'★'.repeat(s.rating || 5)}<span style={{ color: '#E2DFD2' }}>{'★'.repeat(5 - (s.rating || 5))}</span></span>
                </div>
                <StoryText text={s.text} />
                <figcaption className="story-foot">
                  <strong>{s.name}</strong>
                  {s.patient ? <span className="small muted">Patient review · {new Date(s.at).toLocaleDateString('en-IN', { month: 'short', year: 'numeric' })}</span> : <a className="small muted" href={CLINIC.reviews} target="_blank" rel="noreferrer">Google review</a>}
                  {s.service && <span className="chip">{s.service}</span>}
                </figcaption>
              </figure>
            ))}
          </div>
          <a href={CLINIC.reviews} target="_blank" rel="noreferrer" className="link-arrow">Read our reviews on Google <Icon name="arrow" size={15} /></a>
        </div>
      </section>

      {/* Videos */}
      <section id="videos" className="section">
        <div className="wrap stack" style={{ gap: 28 }}>
          <div className="row" style={{ justifyContent: 'space-between', alignItems: 'flex-end', gap: 16 }}>
            <div><div className="eyebrow">Videos</div><h2 className="h2" style={{ marginTop: 14 }}>Watch {DOCTOR.name}.</h2><p className="muted" style={{ marginTop: 8 }}>Short talks on common health problems and how holistic care can help.</p></div>
            <div className="row" style={{ gap: 10 }}>
              <Link to="/insights" className="btn btn-lime btn-sm">See all videos <Icon name="arrow" size={15} /></Link>
              <a href={CLINIC.youtube} target="_blank" rel="noreferrer" className="btn btn-forest btn-sm"><Icon name="youtube" size={16} />Subscribe on YouTube</a>
              <a href={CLINIC.instagram} target="_blank" rel="noreferrer" className="btn btn-outline btn-sm"><Icon name="insta" size={16} />Follow on Instagram</a>
            </div>
          </div>
          <div className="video-strip">
            {VIDEOS.map((v) => (
              <a key={v.id} href={`https://www.youtube.com/watch?v=${v.id}`} target="_blank" rel="noreferrer" style={{ textDecoration: 'none', color: 'var(--text)' }}>
                <div className="video-thumb"><img src={`https://i.ytimg.com/vi/${v.id}/hqdefault.jpg`} alt="" loading="lazy" /><span className="play"><Icon name="play" size={18} /></span></div>
                <span className="chip" style={{ marginTop: 10, background: '#FDECEA', color: '#A12B1D' }}>YouTube</span>
                <div style={{ marginTop: 6, fontWeight: 500, fontSize: 15 }}>{v.title}</div>
              </a>
            ))}
          </div>
        </div>
      </section>

      {/* Booking */}
      <section id="book" className="wrap" style={{ scrollMarginTop: 120, paddingBottom: 40 }}>
        <BookingForm />
      </section>
    </>
  );
}
