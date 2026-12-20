import { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { api, formatDate } from '../api.js';
import { Status, useToast, useBulkSelect, SelectBox, BulkBar } from './ui.jsx';
import { IMG } from '../data/site.js';
import { PageHead } from './AdminLayout.jsx';

export default function Posts() {
  const toast = useToast();
  const nav = useNavigate();
  const [items, setItems] = useState(null);
  const [filter, setFilter] = useState('All');

  const load = () => api('/posts/admin/all').then((d) => setItems(d.items)).catch((e) => toast(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function toggle(p) {
    try {
      const full = (await api(`/posts/admin/${p.slug}`)).post;
      const status = p.status === 'Published' ? 'Draft' : 'Published';
      await api(`/posts/admin/${p.slug}`, { method: 'PUT', body: { ...full, status } });
      toast(status === 'Published' ? 'Post published' : 'Post moved to drafts');
      load();
    } catch (e) { toast(e.message); }
  }

  async function remove(p) {
    if (!window.confirm(`Delete "${p.title}"? The file will be removed from the blog folder.`)) return;
    try {
      await api(`/posts/admin/${p.slug}`, { method: 'DELETE' });
      toast('Post deleted');
      load();
    } catch (e) { toast(e.message); }
  }

  const list = (items || []).filter((p) => filter === 'All' || p.status === filter);
  const bulk = useBulkSelect(list.map((p) => p.slug));
  const [bulkBusy, setBulkBusy] = useState('');

  async function bulkStatus(status) {
    const picked = list.filter((p) => bulk.has(p.slug) && p.status !== status);
    if (!picked.length) { toast(`All selected posts are already ${status === 'Published' ? 'published' : 'drafts'}`); return; }
    setBulkBusy(status);
    let done = 0;
    for (const p of picked) {
      try {
        const full = (await api(`/posts/admin/${p.slug}`)).post;
        await api(`/posts/admin/${p.slug}`, { method: 'PUT', body: { ...full, status } });
        done += 1;
      } catch (e) { toast(`${p.title}: ${e.message}`); }
    }
    toast(`${done} post${done === 1 ? '' : 's'} ${status === 'Published' ? 'published' : 'moved to drafts'}`);
    setBulkBusy(''); bulk.clear(); load();
  }

  async function bulkDelete() {
    const slugs = bulk.ids();
    if (!window.confirm(`Delete ${slugs.length} post${slugs.length === 1 ? '' : 's'}? The files will be removed from the blog folder. This cannot be undone.`)) return;
    setBulkBusy('delete');
    try {
      const r = await api('/posts/admin/bulk-delete', { method: 'POST', body: { slugs } });
      toast(`Deleted ${r.deleted} post${r.deleted === 1 ? '' : 's'}`);
      bulk.clear(); load();
    } catch (e) { toast(e.message); } finally { setBulkBusy(''); }
  }

  return (
    <>
      <PageHead title="Blog posts" text="Posts are saved as Markdown files in the blog folder on the server.">
        <Link to="/admin/posts/new" className="abtn primary"><Icon name="plus" size={16} />New post</Link>
      </PageHead>
      <BlogHeroPanel />
      <div className="row" style={{ gap: 8 }}>
        {['All', 'Published', 'Draft'].map((x) => (
          <button key={x} className="mini" aria-pressed={filter === x} onClick={() => setFilter(x)} style={filter === x ? { background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)' } : undefined}>{x}</button>
        ))}
      </div>
      <BulkBar bulk={bulk} noun="post">
        <button className="mini" disabled={!!bulkBusy} onClick={() => bulkStatus('Published')}>{bulkBusy === 'Published' ? 'Publishing…' : 'Publish'}</button>
        <button className="mini" disabled={!!bulkBusy} onClick={() => bulkStatus('Draft')}>{bulkBusy === 'Draft' ? 'Moving…' : 'Move to drafts'}</button>
        <button className="mini danger" disabled={!!bulkBusy} onClick={bulkDelete}>{bulkBusy === 'delete' ? 'Deleting…' : `Delete selected (${bulk.count})`}</button>
      </BulkBar>
      <div className="panel table-wrap">
        <table className="t" style={{ minWidth: 860 }}>
          <thead><tr><th scope="col" style={{ width: 40 }}><SelectBox label="Select all posts" title="Select all" ref={bulk.headerRef} checked={bulk.all} disabled={!bulk.total} onChange={bulk.toggleAll} /></th><th scope="col" style={{ width: '40%' }}>Title</th><th scope="col" style={{ width: '14%' }}>Category</th><th scope="col" style={{ width: '11%' }}>Status</th><th scope="col" style={{ width: '8%' }}>SEO</th><th scope="col" style={{ width: '10%' }}>Updated</th><th scope="col" style={{ width: '17%', textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {items === null && <tr><td colSpan={7} className="muted">Loading…</td></tr>}
            {items && list.length === 0 && <tr><td colSpan={7} className="muted">No posts yet.</td></tr>}
            {list.map((p) => (
              <tr key={p.slug} style={bulk.has(p.slug) ? { background: '#FFF8F6' } : undefined}>
                <td><SelectBox label={`Select ${p.title}`} checked={bulk.has(p.slug)} onChange={() => bulk.toggle(p.slug)} /></td>
                <td>
                  <div style={{ display: 'flex', alignItems: 'center', gap: 12 }}>
                    <Link to={`/admin/posts/${p.slug}`} tabIndex={-1} aria-hidden="true" style={{ flex: '0 0 auto', width: 72, height: 48, borderRadius: 6, overflow: 'hidden', background: 'linear-gradient(135deg, #eef5ef, #dfeee2)', border: '1px solid var(--border, #e3e8e4)', display: 'block' }}>
                      {p.cover
                        ? <img src={p.cover} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
                        : <img src={IMG.logo} alt="" loading="lazy" style={{ width: '100%', height: '100%', objectFit: 'contain', padding: 6, boxSizing: 'border-box', display: 'block' }} />}
                    </Link>
                    <div style={{ minWidth: 0 }}>
                      <Link to={`/admin/posts/${p.slug}`} style={{ fontWeight: 500, color: 'var(--text)', textDecoration: 'none' }}>{p.title}</Link>
                      <div className="small muted">/blog/{p.slug} · {p.author}</div>
                    </div>
                  </div>
                </td>
                <td>{p.category || '—'}</td>
                <td><Status value={p.status} /></td>
                <td className="small">{p.index ? 'index' : 'noindex'}, {p.follow ? 'follow' : 'nofollow'}</td>
                <td className="small">{formatDate(p.updatedAt)}</td>
                <td style={{ textAlign: 'right' }}>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <button className="mini" onClick={() => nav(`/admin/posts/${p.slug}`)}>Edit</button>
                    <button className="mini primary" onClick={() => toggle(p)}>{p.status === 'Published' ? 'Unpublish' : 'Publish'}</button>
                    <button className="mini danger" aria-label={`Delete ${p.title}`} onClick={() => remove(p)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
    </>
  );
}

/** Lets blog editors change the banner photo at the top of the public Blog page. */
function BlogHeroPanel() {
  const toast = useToast();
  const [hero, setHero] = useState(null);
  const [saved, setSaved] = useState(null);
  const [busy, setBusy] = useState('');

  useEffect(() => {
    api('/posts/hero').then((d) => { setHero(d); setSaved(d); }).catch(() => setHero({ image: '', alt: '' }));
  }, []);

  async function onFile(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setBusy('upload');
    try {
      const form = new FormData();
      form.append('image', file);
      const r = await api('/uploads/image?folder=site', { method: 'POST', form });
      setHero((h) => ({ ...h, image: r.url }));
      toast('Image uploaded. Click "Save banner" to put it on the blog page.');
    } catch (err) { toast(err.message); } finally { setBusy(''); }
  }

  async function save(next = hero) {
    setBusy('save');
    try {
      const d = await api('/posts/admin/hero', { method: 'PUT', body: next });
      setHero(d); setSaved(d);
      toast(d.image ? 'Blog banner saved' : 'Blog banner reset to the default photo');
    } catch (err) { toast(err.message); } finally { setBusy(''); }
  }

  if (!hero) return null;
  const changed = !saved || hero.image !== saved.image || hero.alt !== saved.alt;
  return (
    <section className="panel pad" style={{ display: 'flex', flexWrap: 'wrap', gap: 18, alignItems: 'center' }}>
      <div style={{ flex: '0 0 auto', width: 220, aspectRatio: '16 / 7', borderRadius: 10, overflow: 'hidden', background: 'var(--forest)', position: 'relative' }}>
        <img src={hero.image || IMG.blogHero} alt="" style={{ width: '100%', height: '100%', objectFit: 'cover', display: 'block' }} />
        {!hero.image && <span className="small" style={{ position: 'absolute', left: 8, bottom: 6, color: '#fff', textShadow: '0 1px 3px rgba(0,0,0,.6)' }}>Default photo</span>}
      </div>
      <div className="stack" style={{ flex: '1 1 300px', gap: 8, minWidth: 0 }}>
        <h2 style={{ fontSize: 17 }}>Blog page banner</h2>
        <p className="small muted">The big picture at the top of the public Blog page. A wide photo works best (about 1600 × 600 px, max 5 MB).</p>
        <input className="input" aria-label="Banner image description (alt text)" placeholder="Describe the banner photo (alt text)" value={hero.alt} onChange={(e) => setHero({ ...hero, alt: e.target.value })} />
        <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
          <label className="mini" style={{ cursor: 'pointer' }}>
            <input type="file" accept="image/jpeg,image/png,image/webp,image/avif,image/gif" onChange={onFile} hidden disabled={!!busy} />
            {busy === 'upload' ? 'Uploading…' : hero.image ? 'Change image' : 'Upload image'}
          </label>
          {hero.image && <button className="mini danger" disabled={!!busy} onClick={() => save({ image: '', alt: '' })}>Use default</button>}
          <button className="abtn primary" disabled={!!busy || !changed} onClick={() => save()}>{busy === 'save' ? 'Saving…' : 'Save banner'}</button>
        </div>
      </div>
    </section>
  );
}
