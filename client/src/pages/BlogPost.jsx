import { useEffect, useRef, useState } from 'react';
import { Link, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import useTitle from '../components/useTitle.js';
import NotFound from './NotFound.jsx';
import { Cover, PostCard } from './Blog.jsx';
import { api, formatDate } from '../api.js';
import { mountEmbeds } from '../components/embeds.js';

/** "In this article" box, built from the post's H2/H3 headings. */
function TableOfContents({ items }) {
  const [active, setActive] = useState('');
  useEffect(() => {
    const els = items.map((t) => document.getElementById(t.id)).filter(Boolean);
    if (!els.length || !('IntersectionObserver' in window)) return undefined;
    const io = new IntersectionObserver((entries) => {
      const vis = entries.filter((e) => e.isIntersecting).sort((a, b) => a.boundingClientRect.top - b.boundingClientRect.top)[0];
      if (vis) setActive(vis.target.id);
    }, { rootMargin: '-120px 0px -65% 0px' });
    els.forEach((el) => io.observe(el));
    return () => io.disconnect();
  }, [items]);
  const go = (e, id) => {
    e.preventDefault();
    document.getElementById(id)?.scrollIntoView({ behavior: 'smooth', block: 'start' });
    history.replaceState(null, '', `#${id}`);
  };
  return (
    <details className="toc" open>
      <summary>In this article <span className="small muted">({items.length})</span></summary>
      <ol>
        {items.map((t) => (
          <li key={t.id} className={`lvl${t.level}${active === t.id ? ' on' : ''}`}><a href={`#${t.id}`} onClick={(e) => go(e, t.id)}>{t.text}</a></li>
        ))}
      </ol>
    </details>
  );
}

function Faq({ items }) {
  return (
    <section className="faq" aria-labelledby="faq-title">
      <h2 id="faq-title" className="h3" style={{ fontSize: 28 }}>Frequently asked questions</h2>
      <div className="stack" style={{ gap: 10, marginTop: 18 }}>
        {items.map((x, i) => (
          <details key={i} className="faq-item" open={i === 0}>
            <summary>{x.q}</summary>
            <div className="faq-a">{x.a.split(/\n{2,}/).map((para, j) => <p key={j}>{para.split('\n').map((line, k) => (k ? [<br key={k} />, line] : line))}</p>)}</div>
          </details>
        ))}
      </div>
    </section>
  );
}

export default function BlogPost() {
  const { slug } = useParams();
  const [data, setData] = useState(null);
  const [missing, setMissing] = useState(false);
  const [copied, setCopied] = useState(false);
  const body = useRef(null);
  useTitle(data?.post ? data.post.seoTitle || data.post.title : 'Blog', data?.post?.seoDesc || data?.post?.excerpt);

  useEffect(() => {
    setData(null);
    setMissing(false);
    api(`/posts/by-slug/${encodeURIComponent(slug)}`).then(setData).catch(() => setMissing(true));
  }, [slug]);

  // Custom HTML blocks, and jumping to #heading when the page is opened from a contents link.
  useEffect(() => {
    if (!data?.post) return undefined;
    const stop = mountEmbeds(body.current, data.post.embeds);
    if (window.location.hash) setTimeout(() => document.getElementById(decodeURIComponent(window.location.hash.slice(1)))?.scrollIntoView({ block: 'start' }), 60);
    return stop;
  }, [data]);

  if (missing) return <NotFound />;
  if (!data) return <section className="wrap section"><p className="muted">Loading…</p></section>;
  const { post, related } = data;
  const url = typeof window !== 'undefined' ? window.location.href : '';

  async function copy() {
    try {
      await navigator.clipboard.writeText(url);
      setCopied(true);
      setTimeout(() => setCopied(false), 2000);
    } catch { /* ignore */ }
  }

  return (
    <>
      <article>
        <header className="fade" style={{ maxWidth: 880, margin: '0 auto', padding: 'clamp(40px, 6vw, 72px) var(--pad) 0' }}>
          <nav className="breadcrumb" aria-label="Breadcrumb"><Link to="/">Home</Link> / <Link to="/blog">Blog</Link>{post.category ? <> / {post.category}</> : null}</nav>
          {post.category && <span className="chip" style={{ marginTop: 24 }}>{post.category}</span>}
          <h1 className="h1" style={{ marginTop: 16, fontSize: 'clamp(34px, 4.6vw, 54px)' }}>{post.title}</h1>
          <div className="row post-meta" style={{ marginTop: 24, justifyContent: 'space-between', gap: 16 }}>
            <div><strong>{post.author}</strong><div className="small muted">{formatDate(post.publishedAt)} · {post.readTime}</div></div>
            <div className="row" style={{ gap: 8 }}>
              <a className="mini" style={{ display: 'inline-flex', alignItems: 'center', gap: 6, textDecoration: 'none', color: 'var(--forest)' }} href={`https://wa.me/?text=${encodeURIComponent(`${post.title} ${url}`)}`} target="_blank" rel="noreferrer"><Icon name="chat" size={15} />Share</a>
              <button className="mini" onClick={copy} style={{ display: 'inline-flex', alignItems: 'center', gap: 6, color: 'var(--forest)' }}><Icon name="link" size={15} />{copied ? 'Copied' : 'Copy link'}</button>
            </div>
          </div>
        </header>
        <div style={{ maxWidth: 1080, margin: '40px auto 0', padding: '0 var(--pad)' }}>
          <Cover src={post.cover} alt={post.coverAlt} eager className="post-cover" style={{ borderRadius: 28, aspectRatio: post.cover ? '16 / 8' : '16 / 5' }} />
        </div>
        {post.tocItems?.length >= 2 && (
          <div style={{ maxWidth: 760, margin: '32px auto 0', padding: '0 var(--pad)' }}><TableOfContents items={post.tocItems} /></div>
        )}
        <div ref={body} className="prose" style={{ maxWidth: 760, margin: '0 auto', padding: '24px var(--pad) 0' }} dangerouslySetInnerHTML={{ __html: post.html }} />
        {post.faq?.length > 0 && (
          <div style={{ maxWidth: 760, margin: '48px auto 0', padding: '0 var(--pad)' }}><Faq items={post.faq} /></div>
        )}
        <div style={{ maxWidth: 760, margin: '40px auto 0', padding: '0 var(--pad)' }}>
          <div className="row blog-cta" style={{ padding: 28, borderRadius: 24, background: 'var(--forest)', color: '#fff', justifyContent: 'space-between', gap: 16 }}>
            <div><strong style={{ fontSize: 20 }}>Have a question about this?</strong><div style={{ color: 'rgba(255,255,255,.85)' }}>Book a consultation with Dr Mercy Thomas.</div></div>
            <Link to="/contact#book" className="btn btn-lime btn-sm">Book a Consultation</Link>
          </div>
        </div>
      </article>
      {related.length > 0 && (
        <section className="wrap section">
          <div className="row" style={{ justifyContent: 'space-between' }}>
            <h2 className="h3" style={{ fontSize: 30 }}>More articles</h2>
            <Link to="/blog" className="link-arrow">All articles <Icon name="arrow" size={15} /></Link>
          </div>
          <div className="grid-auto" style={{ marginTop: 24 }}>{related.map((p) => <PostCard key={p.slug} p={p} />)}</div>
        </section>
      )}
    </>
  );
}
