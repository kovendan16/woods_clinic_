import VisualEditor from './VisualEditor.jsx';
import { useEffect, useRef, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import Icon from '../components/Icons.jsx';
import { api, slugify } from '../api.js';
import { Field, Status, ToggleRow, useToast } from './ui.jsx';

const BLANK = { title: '', slug: '', category: '', author: 'Dr Mercy Thomas', status: 'Draft', excerpt: '', cover: '', coverAlt: '', seoTitle: '', seoDesc: '', keyword: '', canonical: '', index: true, follow: true, sitemap: true, toc: true, faq: [], content: '' };

/** Headings in the Markdown, for the table of contents panel. */
const headingsOf = (md) => String(md || '').split('\n').map((l) => l.match(/^(#{2,3})\s+(.+?)\s*#*$/)).filter(Boolean)
  .map((m) => ({ level: m[1].length, text: m[2].replace(/[*_`[\]]|\(.*?\)/g, '').trim() }));

async function uploadImage(file) {
  const form = new FormData();
  form.append('image', file);
  return api('/uploads/image', { method: 'POST', form });
}

export default function PostEditor() {
  const { slug } = useParams(); // undefined for a new post
  const isNew = !slug;
  const nav = useNavigate();
  const toast = useToast();
  const [p, setP] = useState(BLANK);
  const [cats, setCats] = useState([]);
  const [domain, setDomain] = useState('woodsclinic.online');
  const [mode, setMode] = useState('visual'); // visual (see the real article) | markdown (raw text)
  const ve = useRef(null);
  const [htmlBox, setHtmlBox] = useState(null); // { code, apply? } while the custom HTML dialog is open

  function saveHtml(code) {
    const c = code.trim();
    if (htmlBox?.apply) htmlBox.apply(c); // editing an existing block ('' removes it)
    else if (c) {
      if (mode === 'visual') ve.current.embed(c);
      else { const fence = c.includes('```') ? '````' : '```'; insertBlock(`${fence}html-embed\n${c}\n${fence}`); }
    }
    setHtmlBox(null);
  }
  const [busy, setBusy] = useState(false);
  const [uploading, setUploading] = useState('');
  const ta = useRef(null);

  useEffect(() => {
    api('/categories').then((d) => {
      setCats(d.items);
      if (isNew && d.items[0]) setP((x) => ({ ...x, category: x.category || d.items[0].name }));
    });
    api('/settings').then((d) => setDomain(d.settings.domain)).catch(() => {}); // admin only; others keep the default
    if (!isNew) api(`/posts/admin/${slug}`).then((d) => setP({ ...BLANK, ...d.post })).catch((e) => { toast(e.message); nav('/admin/posts'); });
  }, [slug]); // eslint-disable-line react-hooks/exhaustive-deps

  const set = (k) => (e) => setP({ ...p, [k]: e.target.value });
  const finalSlug = slugify(p.slug) || slugify(p.title) || 'new-post';
  const url = `https://${domain}/blog/${finalSlug}`;
  const seoTitleLen = (p.seoTitle || p.title).length + ' | Woods Clinic'.length;

  // Where the cursor was last in the article box. Toolbar buttons and the image picker take focus away,
  // so we remember it; before the box is ever clicked, new text goes at the end (never the top).
  const sel = useRef(null);
  const remember = () => { const el = ta.current; if (el) sel.current = [el.selectionStart, el.selectionEnd]; };
  const range = (value) => (sel.current ? [Math.min(sel.current[0], value.length), Math.min(sel.current[1], value.length)] : [value.length, value.length]);

  /** Replaces the text from s to e and selects the part the person will probably type over. */
  function put(value, s, e, text, pickFrom, pickTo) {
    const next = value.slice(0, s) + text + value.slice(e);
    setP((x) => ({ ...x, content: next }));
    const a = s + pickFrom;
    const b = s + pickTo;
    sel.current = [a, b];
    requestAnimationFrame(() => { const el = ta.current; if (el) { el.focus(); el.setSelectionRange(a, b); } });
  }

  /** Bold, italic, link text…: wraps the selected words. */
  function wrap(before, after = '', placeholder = 'text') {
    const value = p.content;
    const [s, e] = range(value);
    const chosen = value.slice(s, e) || placeholder;
    put(value, s, e, before + chosen + after, before.length, before.length + chosen.length);
  }

  /** Headings, lists, quotes: applied to the whole line(s) the cursor is on. */
  function block(prefix, placeholder) {
    const value = p.content;
    const [s, e] = range(value);
    const lineStart = value.lastIndexOf('\n', s - 1) + 1;
    let lineEnd = value.indexOf('\n', e);
    if (lineEnd === -1) lineEnd = value.length;
    const lines = value.slice(lineStart, lineEnd).split('\n');
    if (lines.length === 1 && !lines[0].trim()) { // empty line: start a new block
      const lead = lineStart > 0 && value[lineStart - 2] !== '\n' ? '\n' : '';
      put(value, lineStart, lineEnd, lead + prefix + placeholder, lead.length + prefix.length, lead.length + prefix.length + placeholder.length);
      return;
    }
    const clean = (l) => l.replace(/^(#{1,6}\s+|>\s+|[-*]\s+)/, '');
    const out = lines.map((l) => (l.trim() ? prefix + clean(l) : l)).join('\n');
    put(value, lineStart, lineEnd, out, 0, out.length);
  }

  /** Puts something on its own lines at the cursor (images, videos). */
  function insertBlock(text) {
    const value = p.content;
    const [s, e] = range(value);
    const before = s === 0 || value.slice(0, s).endsWith('\n\n') ? '' : value.slice(0, s).endsWith('\n') ? '\n' : '\n\n';
    const after = value.slice(e).startsWith('\n') ? '\n' : '\n\n';
    const full = before + text + after;
    put(value, s, e, full, full.length, full.length);
  }

  function addLink() {
    if (mode === 'visual') {
      const chosen = ve.current?.selectedText().trim();
      const href = window.prompt('Paste the web address for the link:', 'https://');
      if (!href || href.trim() === 'https://') return;
      if (!/^(https?:\/\/|mailto:|tel:|\/)/i.test(href.trim())) { toast('Please enter a full web address starting with https://'); return; }
      const text = chosen || window.prompt('Text to show for the link:', 'Read more') || href.trim();
      ve.current.link(href.trim(), text);
      return;
    }
    const value = p.content;
    const [s, e] = range(value);
    const chosen = value.slice(s, e).trim();
    const href = window.prompt('Paste the web address for the link:', 'https://');
    if (!href || !/^(https?:\/\/|mailto:|tel:|\/)/i.test(href.trim()) || href.trim() === 'https://') { if (href) toast('Please enter a full web address starting with https://'); return; }
    const text = chosen || window.prompt('Text to show for the link:', 'Read more') || 'link';
    put(value, s, e, `[${text}](${href.trim()})`, 1, 1 + text.length);
  }

  function addImageByUrl() {
    const src = window.prompt('Paste the image address (https://…):', 'https://');
    if (!src || src.trim() === 'https://') return;
    if (!/^https:\/\//i.test(src.trim())) { toast('The image address must start with https://'); return; }
    const alt = window.prompt('Describe the image in a few words (helps Google and screen readers):', '') || 'Image';
    if (mode === 'visual') ve.current.image(src.trim(), alt); else insertBlock(`![${alt.replace(/[[\]]/g, '')}](${src.trim()})`);
  }

  function addVideo() {
    const link = window.prompt('Paste the YouTube link:', 'https://www.youtube.com/watch?v=');
    const id = String(link || '').match(/(?:v=|youtu\.be\/|embed\/|shorts\/)([\w-]{11})/)?.[1];
    if (!link) return;
    if (!id) { toast('That does not look like a YouTube link'); return; }
    const src = `https://www.youtube.com/embed/${id}`;
    if (mode === 'visual') ve.current.video(src); else insertBlock(`<iframe src="${src}" title="Video" allowfullscreen></iframe>`);
  }

  async function onCover(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading('cover');
    try {
      const r = await uploadImage(file);
      setP((x) => ({ ...x, cover: r.url }));
      toast('Cover image uploaded');
    } catch (err) { toast(err.message); } finally { setUploading(''); }
  }

  async function onInlineImage(e) {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    setUploading('inline');
    try {
      const r = await uploadImage(file);
      const guess = file.name.replace(/\.[^.]+$/, '').replace(/[-_]+/g, ' ').trim();
      const alt = window.prompt('Describe the image in a few words (helps Google and screen readers):', guess) || guess || 'Image';
      if (mode === 'visual') ve.current.image(r.url, alt); else insertBlock(`![${alt.replace(/[[\]]/g, '')}](${r.url})`);
      toast('Image added to the article');
    } catch (err) { toast(err.message); } finally { setUploading(''); }
  }



  async function save(status) {
    if (!p.title.trim()) { toast('Please add a title first'); return; }
    setBusy(true);
    try {
      const body = { ...p, slug: finalSlug, status };
      const d = isNew
        ? await api('/posts/admin', { method: 'POST', body })
        : await api(`/posts/admin/${slug}`, { method: 'PUT', body });
      toast(status === 'Published' ? 'Post published' : 'Draft saved');
      setP({ ...BLANK, ...d.post });
      if (isNew || d.post.slug !== slug) nav(`/admin/posts/${d.post.slug}`, { replace: true });
    } catch (e) { toast(e.message); } finally { setBusy(false); }
  }

  return (
    <>
      <div className="page-head">
        <div>
          <Link to="/admin/posts" className="small">← All posts</Link>
          <h1 style={{ marginTop: 4 }}>{isNew ? 'New post' : 'Edit post'} {!isNew && <Status value={p.status} />}</h1>
        </div>
        <div className="row" style={{ gap: 8 }}>
          {!isNew && p.status === 'Published' && <a className="abtn secondary" href={`/blog/${slug}`} target="_blank" rel="noreferrer">View post ↗</a>}
          <button className="abtn secondary" disabled={busy} onClick={() => save('Draft')}>Save draft</button>
          <button className="abtn primary" disabled={busy} onClick={() => save('Published')}>{p.status === 'Published' ? 'Update' : 'Publish'}</button>
        </div>
      </div>

      <div className="row" style={{ gap: 20, alignItems: 'flex-start' }}>
        {/* Main column */}
        <div className="panel pad stack" style={{ flex: '999 1 520px', minWidth: 0, gap: 16 }}>
          <Field label="Title" id="p-title"><input id="p-title" className="input" style={{ minHeight: 54, fontSize: 20, fontWeight: 700 }} placeholder="Article title" value={p.title} onChange={set('title')} /></Field>

          <div className="field">
            <span className="label">Cover image</span>
            {p.cover ? (
              <div style={{ position: 'relative', borderRadius: 14, overflow: 'hidden', aspectRatio: '16 / 9', maxHeight: 420, background: 'repeating-conic-gradient(#F1F1EA 0% 25%, #FAFAF5 0% 50%) 0 0 / 22px 22px', border: '1px solid var(--line)' }}>
                <img src={p.cover} alt={p.coverAlt} style={{ position: 'absolute', inset: 0, width: '100%', height: '100%', objectFit: 'contain' }} />
                <div className="row" style={{ position: 'absolute', right: 10, top: 10, gap: 6 }}>
                  <label className="mini" style={{ display: 'inline-flex', alignItems: 'center' }}>Change<input type="file" accept="image/*" hidden onChange={onCover} /></label>
                  <button type="button" className="mini danger" onClick={() => setP({ ...p, cover: '' })}>Remove</button>
                </div>
              </div>
            ) : (
              <label className="placeholder" style={{ borderRadius: 14, aspectRatio: '16 / 7', cursor: 'pointer', border: '2px dashed #C9CDBE', flexDirection: 'column', gap: 6 }}>
                <Icon name="image" size={26} />{uploading === 'cover' ? 'Uploading to Cloudinary…' : 'Click to upload a cover image (max 5 MB)'}
                <input type="file" accept="image/*" hidden onChange={onCover} />
              </label>
            )}
            <input className="input" aria-label="Cover image description (alt text)" placeholder="Describe the cover image (alt text)" value={p.coverAlt} onChange={set('coverAlt')} />
          </div>

          <Field label="Short summary" id="p-ex" hint="Shown on the blog list and used as the description if the SEO one is empty.">
            <textarea id="p-ex" className="input" rows={2} style={{ minHeight: 70 }} value={p.excerpt} onChange={set('excerpt')} />
          </Field>

          <div className="field">
            <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
              <label htmlFor="p-body" onClick={() => ve.current?.focus()}>Article</label>
              <div className="row" role="tablist" aria-label="Editor mode" style={{ gap: 4 }}>
                {[['visual', 'Visual'], ['markdown', 'Markdown']].map(([k, l]) => (
                  <button key={k} type="button" role="tab" aria-selected={mode === k} className="mini" onClick={() => setMode(k)} title={k === 'markdown' ? 'Edit the raw Markdown text (advanced)' : 'See the article as it will look'}
                    style={mode === k ? { background: 'var(--forest)', color: '#fff', borderColor: 'var(--forest)' } : undefined}>{l}</button>
                ))}
              </div>
            </div>
            <div style={{ border: '1px solid #8F978C', borderRadius: 12, overflow: 'hidden', background: '#fff' }}>
              <div className="toolbar" role="toolbar" aria-label="Formatting" onMouseDown={(e) => { if (e.target.closest('button')) e.preventDefault(); }}>
                <button type="button" title="Bold" aria-label="Bold" onClick={() => (mode === 'visual' ? ve.current.bold() : wrap('**', '**', 'bold text'))} style={{ fontWeight: 900 }}>B</button>
                <button type="button" title="Italic" aria-label="Italic" onClick={() => (mode === 'visual' ? ve.current.italic() : wrap('*', '*', 'italic text'))} style={{ fontStyle: 'italic' }}>I</button>
                <button type="button" title="Heading (press again to undo)" aria-label="Heading" onClick={() => (mode === 'visual' ? ve.current.heading(2) : block('## ', 'Heading'))} style={{ fontWeight: 700 }}>H2</button>
                <button type="button" title="Small heading (press again to undo)" aria-label="Small heading" onClick={() => (mode === 'visual' ? ve.current.heading(3) : block('### ', 'Small heading'))} style={{ fontWeight: 700 }}>H3</button>
                <button type="button" title="Bulleted list" aria-label="Bulleted list" onClick={() => (mode === 'visual' ? ve.current.list() : block('- ', 'List item'))}>• List</button>
                <button type="button" title="Quote" aria-label="Quote" onClick={() => (mode === 'visual' ? ve.current.quote() : block('> ', 'Quote'))}>❝ Quote</button>
                <button type="button" title="Link" aria-label="Link" onClick={addLink}>🔗 Link</button>
                <label title="Upload an image" style={{ display: 'inline-flex', alignItems: 'center', padding: '0 10px', cursor: 'pointer', fontSize: 13, borderRadius: 8 }} onMouseDown={() => (mode === 'visual' ? ve.current?.saveRange() : remember())}>
                  🖼 {uploading === 'inline' ? 'Uploading…' : 'Upload image'}<input type="file" accept="image/*" hidden onChange={onInlineImage} disabled={uploading === 'inline'} />
                </label>
                <button type="button" title="Image from a web address" onClick={addImageByUrl}>Image link</button>
                <button type="button" title="YouTube video" aria-label="YouTube video" onClick={addVideo}>▶ YouTube</button>
                <button type="button" title="Custom HTML code (embeds, forms, widgets)" aria-label="Custom HTML" onClick={() => { if (mode === 'visual') ve.current?.saveRange(); else remember(); setHtmlBox({ code: '' }); }}>&lt;/&gt; HTML</button>
              </div>
              {mode === 'visual'
                ? <VisualEditor ref={ve} value={p.content} onChange={(md) => setP((x) => ({ ...x, content: md }))} placeholder="Start writing your article here…"
                    onEditEmbed={(code, apply) => setHtmlBox({ code, apply })} />
                : <textarea id="p-body" ref={ta} className="input code"
                    style={{ width: '100%', border: 'none', borderRadius: 0, minHeight: 460, fontSize: 14, lineHeight: 1.6, resize: 'vertical' }}
                    value={p.content} onChange={set('content')} onSelect={remember} onKeyUp={remember} onClick={remember} onBlur={remember} />}
            </div>
            <span className="small muted">Click where you want something, then use the buttons. Select words first to make them bold, a heading or a link. Images are uploaded to Cloudinary.</span>
          </div>

          <div className="field">
            <div className="row" style={{ justifyContent: 'space-between' }}>
              <span className="label">FAQ <span className="small muted">({(p.faq || []).length})</span></span>
              <button type="button" className="mini" onClick={() => setP((x) => ({ ...x, faq: [...(x.faq || []), { q: '', a: '' }] }))}>+ Add question</button>
            </div>
            <p className="small muted" style={{ margin: '-2px 0 4px' }}>Shown at the end of the article as tap-to-open questions, and marked up for Google so they can appear in search results.</p>
            {(p.faq || []).length === 0 && <p className="small muted" style={{ padding: '14px 16px', border: '1px dashed var(--line)', borderRadius: 12 }}>No questions yet. Click <strong>+ Add question</strong>.</p>}
            {(p.faq || []).map((x, i) => {
              const upd = (k, v) => setP((st) => ({ ...st, faq: st.faq.map((y, j) => (j === i ? { ...y, [k]: v } : y)) }));
              const move = (d) => setP((st) => { const a = [...st.faq]; const [it] = a.splice(i, 1); a.splice(i + d, 0, it); return { ...st, faq: a }; });
              return (
                <div key={i} className="stack" style={{ gap: 8, padding: 14, border: '1px solid var(--line)', borderRadius: 12, background: '#FBFBF7' }}>
                  <div className="row" style={{ justifyContent: 'space-between', gap: 8 }}>
                    <strong className="small">Question {i + 1}</strong>
                    <span className="row" style={{ gap: 4 }}>
                      <button type="button" className="mini" disabled={i === 0} onClick={() => move(-1)} aria-label="Move up">↑</button>
                      <button type="button" className="mini" disabled={i === p.faq.length - 1} onClick={() => move(1)} aria-label="Move down">↓</button>
                      <button type="button" className="mini danger" onClick={() => setP((st) => ({ ...st, faq: st.faq.filter((_, j) => j !== i) }))}>Remove</button>
                    </span>
                  </div>
                  <input className="input" aria-label={`Question ${i + 1}`} placeholder="e.g. Are Bach flower remedies safe for children?" value={x.q} onChange={(e) => upd('q', e.target.value)} maxLength={300} />
                  <textarea className="input" aria-label={`Answer ${i + 1}`} rows={3} placeholder="Answer" value={x.a} onChange={(e) => upd('a', e.target.value)} maxLength={3000} />
                </div>
              );
            })}
          </div>
        </div>

        {/* Settings column */}
        <aside className="stack" style={{ flex: '1 1 300px', gap: 16, minWidth: 0 }}>
          <div className="panel pad stack" style={{ gap: 14 }}>
            <h2 style={{ fontSize: 16 }}>Post settings</h2>
            <Field label="Category" id="p-cat">
              <select id="p-cat" className="input" value={p.category} onChange={set('category')}>
                <option value="">No category</option>
                {cats.map((c) => <option key={c.id} value={c.name}>{c.name}</option>)}
              </select>
            </Field>
            <Link to="/admin/categories" className="small">+ Manage categories</Link>
            <Field label="Author" id="p-author"><input id="p-author" className="input" value={p.author} onChange={set('author')} /></Field>
          </div>
          <div className="panel pad stack" style={{ gap: 10 }}>
            <ToggleRow label="Table of contents" hint="Built automatically from the H2 and H3 headings" checked={p.toc !== false} on="Show" off="Hide" onChange={(v) => setP({ ...p, toc: v })} />
            {p.toc !== false && (() => {
              const hs = headingsOf(p.content);
              if (hs.length < 2) return <p className="small muted" style={{ margin: 0 }}>Add at least 2 headings (H2 or H3) to the article and the contents list appears at the top of the post.</p>;
              return (
                <ol className="small" style={{ margin: 0, paddingLeft: 18, display: 'grid', gap: 4, color: 'var(--muted)' }}>
                  {hs.map((h, i) => <li key={i} style={{ marginLeft: h.level === 3 ? 14 : 0, listStyle: h.level === 3 ? 'circle' : undefined }}>{h.text}</li>)}
                </ol>
              );
            })()}
          </div>

          <div className="panel pad stack" style={{ gap: 14 }}>
            <h2 style={{ fontSize: 16 }}>SEO for this post</h2>
            <div className="serp">
              <div className="small" style={{ fontWeight: 700, letterSpacing: '.06em', textTransform: 'uppercase', color: 'var(--muted)' }}>Google preview</div>
              <div className="small" style={{ marginTop: 8, overflowWrap: 'anywhere' }}>{url}</div>
              <div className="t1">{(p.seoTitle || p.title || 'Your post title')} | Woods Clinic</div>
              <div className="small" style={{ color: '#4D5156', marginTop: 4 }}>{p.seoDesc || p.excerpt || 'Add a meta description so people know what the article is about.'}</div>
            </div>
            <Field label="URL slug" id="p-slug" hint="Leave empty to create it from the title.">
              <input id="p-slug" className="input" placeholder={slugify(p.title) || 'post-url'} value={p.slug} onChange={set('slug')} />
            </Field>
            <Field label="SEO title" id="p-seo" right={<span className="small" style={{ color: seoTitleLen > 60 ? 'var(--danger)' : 'var(--muted)' }}>{seoTitleLen} / 60</span>}>
              <input id="p-seo" className="input" placeholder={p.title || 'Shown in Google results'} value={p.seoTitle} onChange={set('seoTitle')} />
            </Field>
            <Field label="Meta description" id="p-desc" right={<span className="small" style={{ color: p.seoDesc.length > 160 ? 'var(--danger)' : 'var(--muted)' }}>{p.seoDesc.length} / 160</span>}>
              <textarea id="p-desc" className="input" rows={3} style={{ minHeight: 80 }} value={p.seoDesc} onChange={set('seoDesc')} />
            </Field>
            <Field label="Focus keyword" id="p-kw"><input id="p-kw" className="input" placeholder="e.g. bach flower remedy chennai" value={p.keyword} onChange={set('keyword')} /></Field>
            <Field label="Canonical URL (optional)" id="p-can"><input id="p-can" className="input" type="url" placeholder={url} value={p.canonical} onChange={set('canonical')} /></Field>
            <div>
              <ToggleRow label="Show in Google" hint="index or noindex" checked={p.index} on="index" off="noindex" onChange={(v) => setP({ ...p, index: v })} />
              <ToggleRow label="Follow links" hint="follow or nofollow" checked={p.follow} on="follow" off="nofollow" onChange={(v) => setP({ ...p, follow: v })} />
              <ToggleRow label="Include in sitemap" checked={p.sitemap && p.index} on="Yes" off="No" onChange={(v) => setP({ ...p, sitemap: v })} />
            </div>
            <div className="small muted">Robots tag: <code className="code" style={{ background: '#F4F3EC', padding: '2px 6px', borderRadius: 6 }}>{p.index ? 'index' : 'noindex'}, {p.follow ? 'follow' : 'nofollow'}</code></div>
          </div>
        </aside>
      </div>
      {htmlBox && <HtmlDialog initial={htmlBox.code} editing={Boolean(htmlBox.apply)} onSave={saveHtml} onClose={() => setHtmlBox(null)} />}
    </>
  );
}

/** Pop-up to paste or edit a custom HTML block. */
function HtmlDialog({ initial, editing, onSave, onClose }) {
  const [code, setCode] = useState(initial || '');
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Custom HTML" onMouseDown={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 90, background: 'rgba(10,25,15,.5)', display: 'grid', placeItems: 'center', padding: 16 }}>
      <div className="panel pad stack" onMouseDown={(e) => e.stopPropagation()} style={{ width: 'min(720px, 100%)', gap: 12 }}>
        <h2 style={{ fontSize: 18 }}>{editing ? 'Edit custom HTML' : 'Add custom HTML'}</h2>
        <p className="small muted" style={{ margin: 0 }}>Paste embed code (Google Form, map, booking widget, Instagram post, table…). It is shown in a safe, separate frame inside the article, so it cannot affect the rest of the website.</p>
        <textarea className="input code" autoFocus rows={12} spellCheck={false} value={code} onChange={(e) => setCode(e.target.value)}
          placeholder={'<iframe src="https://…"></iframe>'} style={{ fontSize: 13, lineHeight: 1.5, minHeight: 240 }} />
        <div className="row" style={{ gap: 8, justifyContent: 'space-between' }}>
          <span>{editing && <button type="button" className="mini danger" onClick={() => onSave('')}>Remove block</button>}</span>
          <span className="row" style={{ gap: 8 }}>
            <button type="button" className="abtn secondary" onClick={onClose}>Cancel</button>
            <button type="button" className="abtn primary" disabled={!code.trim()} onClick={() => onSave(code)}>{editing ? 'Save' : 'Insert'}</button>
          </span>
        </div>
      </div>
    </div>
  );
}
