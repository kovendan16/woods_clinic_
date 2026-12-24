import { useEffect, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import { api, formatDate } from '../api.js';
import { IMG } from '../data/site.js';

const PER_PAGE = 9;

/** Article image, or the Woods Clinic logo on a soft background when there is none. */
export function Cover({ src, alt, style, eager, className }) {
  if (src) return <div className={`ratio${className ? ` ${className}` : ''}`} style={style}><img src={src} alt={alt || ''} loading={eager ? undefined : 'lazy'} /></div>;
  return (
    <div className={`ratio${className ? ` ${className}` : ''}`} style={{ background: 'linear-gradient(135deg, #EEF7DC 0%, #DDF5A5 100%)', ...style }}>
      <img src={IMG.logo} alt="Woods Clinic" loading={eager ? undefined : 'lazy'} style={{ objectFit: 'contain', padding: '12%', inset: 0 }} />
    </div>
  );
}

export function PostCard({ p }) {
  return (
    <Link to={`/blog/${p.slug}`} className="post-card lift">
      <Cover src={p.cover} alt={p.coverAlt} style={{ aspectRatio: '16 / 10' }} />
      <div className="body">
        {p.category && <span className="chip" style={{ alignSelf: 'flex-start' }}>{p.category}</span>}
        <h3>{p.title}</h3>
        {p.excerpt && <p className="muted" style={{ fontSize: 15 }}>{p.excerpt}</p>}
        <div className="row small muted" style={{ marginTop: 'auto', paddingTop: 12, justifyContent: 'space-between' }}><span>{p.author}</span><span>{p.readTime}</span></div>
      </div>
    </Link>
  );
}

export default function Blog() {
  const { category } = useParams(); // /blog/category/:category
  const navigate = useNavigate();
  const [cats, setCats] = useState([]);
  const [posts, setPosts] = useState(null);
  const [error, setError] = useState('');
  const [params, setParams] = useSearchParams();
  const [hero, setHero] = useState({ image: '', alt: '' });
  useEffect(() => { api('/posts/hero').then(setHero).catch(() => {}); }, []);
  const current = cats.find((c) => c.slug === category);
  useTitle(current ? `${current.name} articles` : 'Health & Wellness Blog', current?.description || 'Articles on flower medicine, homeopathy, physiotherapy and everyday wellbeing from Woods Clinic.');

  useEffect(() => {
    api('/categories').then((d) => setCats(d.items.filter((c) => c.published > 0))).catch(() => {});
  }, []);
  useEffect(() => {
    setPosts(null);
    api(`/posts${category ? `?category=${encodeURIComponent(category)}` : ''}`)
      .then((d) => setPosts(d.items))
      .catch((e) => setError(e.message));
  }, [category]);

  // The newest article is featured at the top of "All" once there are enough articles;
  // with only a few, every article goes in the list so "All" is never empty.
  const all = posts || [];
  const useFeatured = !category && all.length >= 4;
  const featured = useFeatured ? all[0] : null;
  const list = useFeatured ? all.slice(1) : all;
  const pages = Math.max(1, Math.ceil(list.length / PER_PAGE));
  const page = Math.min(pages, Math.max(1, Number(params.get('page')) || 1));
  const shown = list.slice((page - 1) * PER_PAGE, page * PER_PAGE);
  const goPage = (n) => {
    const next = new URLSearchParams(params);
    if (n <= 1) next.delete('page'); else next.set('page', String(n));
    setParams(next);
    document.getElementById('articles')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  };

  return (
    <>
      <section className="wrap fade" style={{ paddingTop: 'clamp(40px, 6vw, 72px)' }}>
        <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / {current ? <><Link to="/blog">Blog</Link> / {current.name}</> : 'Blog'}</nav>
        <div className="blog-hero" style={{ position: 'relative', marginTop: 20, borderRadius: 32, overflow: 'hidden', minHeight: 'clamp(300px, 36vw, 440px)', display: 'flex', alignItems: 'flex-end', background: 'var(--forest)' }}>
          <img src={hero.image || IMG.blogHero} alt={hero.image ? hero.alt : 'Two people doing a gentle seated yoga stretch at home'} fetchpriority="high"
            style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'cover', objectPosition: hero.image ? 'center' : 'center 35%' }} />
          <div aria-hidden="true" className="blog-hero-shade" style={{ position: 'absolute', inset: 0, background: 'linear-gradient(90deg, rgba(14,40,24,.88) 0%, rgba(14,40,24,.62) 45%, rgba(14,40,24,.12) 100%)' }} />
          <div className="stack blog-hero-text" style={{ position: 'relative', gap: 14, padding: 'clamp(28px, 5vw, 64px)', maxWidth: 720 }}>
            <div className="eyebrow" style={{ color: 'var(--lime)' }}>Woods Clinic blog</div>
            <h1 className="h1" style={{ color: '#fff' }}>{current ? current.name : 'Health & Wellness Notes'}</h1>
            <p className="lead" style={{ color: 'rgba(255,255,255,.9)' }}>{current?.description || 'Simple, practical articles on flower medicine, homeopathy, physiotherapy and everyday wellbeing.'}</p>
          </div>
        </div>

        {featured && page === 1 && (
          <Link to={`/blog/${featured.slug}`} className="lift blog-featured" style={{ display: 'flex', flexWrap: 'wrap', borderRadius: 32, overflow: 'hidden', background: 'var(--forest)', color: '#fff', textDecoration: 'none', marginTop: 40 }}>
            <Cover src={featured.cover} alt={featured.coverAlt} eager className="blog-featured-cover" style={{ flex: '1.2 1 420px', minHeight: 340 }} />
            <div className="stack blog-featured-text" style={{ flex: '1 1 360px', padding: 'clamp(28px, 4vw, 52px)', gap: 14, justifyContent: 'center' }}>
              <span className="chip" style={{ alignSelf: 'flex-start', background: 'var(--lime)', color: 'var(--text)' }}>Featured{featured.category ? ` · ${featured.category}` : ''}</span>
              <h2 className="h2" style={{ color: '#fff', fontSize: 'clamp(28px,3vw,40px)' }}>{featured.title}</h2>
              <p style={{ color: 'rgba(255,255,255,.86)' }}>{featured.excerpt}</p>
              <span className="small" style={{ color: 'rgba(255,255,255,.8)' }}>{featured.author} · {featured.readTime}</span>
              <span className="btn btn-white btn-sm" style={{ alignSelf: 'flex-start' }}>Read article <Icon name="arrow" size={15} /></span>
            </div>
          </Link>
        )}
      </section>

      <section id="articles" className="wrap section" style={{ paddingTop: 56, scrollMarginTop: 120 }}>
        <div className="row blog-bar" style={{ justifyContent: 'space-between', gap: 16 }}>
          <h2 className="h3">{category ? 'Articles' : 'Latest articles'}</h2>
          <div className="tabs blog-tabs" role="tablist" aria-label="Filter by topic">
            <button role="tab" className="tab" aria-selected={!category} onClick={() => navigate('/blog')}>All</button>
            {cats.map((c) => <button key={c.slug} role="tab" className="tab" aria-selected={category === c.slug} onClick={() => navigate(`/blog/category/${c.slug}`)}>{c.name}</button>)}
          </div>
        </div>
        {error && <p className="error-box" style={{ marginTop: 20 }}>{error}</p>}
        {posts === null && !error && <p className="muted" style={{ marginTop: 24 }}>Loading articles…</p>}
        {posts && posts.length === 0 && <p className="muted" style={{ marginTop: 24 }}>No articles yet. Please check back soon.</p>}
        <div className="grid-auto" style={{ marginTop: 28 }}>
          {shown.map((p) => <PostCard key={p.slug} p={p} />)}
        </div>
        {pages > 1 && (
          <nav aria-label="Article pages" className="row blog-pages" style={{ justifyContent: 'center', gap: 8, marginTop: 36 }}>
            <button className="tab" disabled={page === 1} onClick={() => goPage(page - 1)} aria-label="Previous page" style={page === 1 ? { opacity: 0.45, cursor: 'default' } : undefined}>← Previous</button>
            {Array.from({ length: pages }, (_, i) => i + 1).map((n) => (
              <button key={n} className="tab" aria-selected={n === page} aria-current={n === page ? 'page' : undefined} onClick={() => goPage(n)} style={{ minWidth: 44 }}>{n}</button>
            ))}
            <button className="tab" disabled={page === pages} onClick={() => goPage(page + 1)} aria-label="Next page" style={page === pages ? { opacity: 0.45, cursor: 'default' } : undefined}>Next →</button>
          </nav>
        )}
        {posts && posts.length > 0 && <p className="small muted" style={{ textAlign: 'center', marginTop: 14 }}>Showing {shown.length ? `${(page - 1) * PER_PAGE + 1 + (featured ? 1 : 0)}–${(page - 1) * PER_PAGE + shown.length + (featured ? 1 : 0)}` : 0} of {all.length} article{all.length === 1 ? '' : 's'}</p>}
      </section>

      <section className="wrap" style={{ paddingBottom: 40 }}>
        <div className="card row blog-cta" style={{ background: 'var(--soft)', borderColor: 'var(--soft)', padding: 'clamp(28px, 4vw, 48px)', justifyContent: 'space-between', gap: 20 }}>
          <div><h2 className="h2" style={{ fontSize: 'clamp(26px,3vw,36px)' }}>Have a question about your health?</h2><p className="muted" style={{ marginTop: 8 }}>Book a consultation with Dr Mercy Thomas, online or at the clinic.</p></div>
          <Link to="/contact#book" className="btn btn-forest">Book a Consultation</Link>
        </div>
      </section>
    </>
  );
}
