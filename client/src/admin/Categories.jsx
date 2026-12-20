import { useEffect, useState } from 'react';
import Icon from '../components/Icons.jsx';
import { api, slugify } from '../api.js';
import { useToast } from './ui.jsx';
import { PageHead } from './AdminLayout.jsx';

const BLANK = { id: null, name: '', slug: '', description: '' };

export default function Categories() {
  const toast = useToast();
  const [items, setItems] = useState([]);
  const [f, setF] = useState(null); // null = form closed

  const load = () => api('/categories').then((d) => setItems(d.items)).catch((e) => toast(e.message));
  useEffect(() => { load(); }, []); // eslint-disable-line react-hooks/exhaustive-deps

  async function save(e) {
    e.preventDefault();
    try {
      const body = { name: f.name, slug: f.slug || slugify(f.name), description: f.description };
      if (f.id) await api(`/categories/${f.id}`, { method: 'PUT', body });
      else await api('/categories', { method: 'POST', body });
      toast(f.id ? 'Category updated' : 'Category added');
      setF(null);
      load();
    } catch (err) { toast(err.message); }
  }

  async function remove(c) {
    if (!window.confirm(`Delete the category "${c.name}"?`)) return;
    try {
      await api(`/categories/${c.id}`, { method: 'DELETE' });
      toast('Category deleted');
      load();
    } catch (err) { toast(err.message); }
  }

  const set = (k) => (e) => setF({ ...f, [k]: e.target.value });

  return (
    <>
      <PageHead title="Blog categories" text="Create your own categories. They appear as filters on the blog and in the post editor.">
        <button className="abtn primary" onClick={() => setF(f ? null : BLANK)}><Icon name="plus" size={16} />New category</button>
      </PageHead>
      {f && (
        <form onSubmit={save} className="panel pad form-grid" style={{ alignItems: 'end' }}>
          <div className="field"><label htmlFor="c-name">Category name</label><input id="c-name" className="input" value={f.name} onChange={set('name')} placeholder="e.g. Women's health" required /></div>
          <div className="field"><label htmlFor="c-slug">URL slug</label><input id="c-slug" className="input" value={f.slug} onChange={set('slug')} placeholder={slugify(f.name) || 'category-url'} /></div>
          <div className="field"><label htmlFor="c-desc">Description (for SEO)</label><input id="c-desc" className="input" value={f.description} onChange={set('description')} /></div>
          <div className="row" style={{ gap: 8 }}><button className="abtn primary">{f.id ? 'Update' : 'Save'}</button><button type="button" className="abtn secondary" onClick={() => setF(null)}>Cancel</button></div>
        </form>
      )}
      <div className="panel table-wrap">
        <table className="t" style={{ minWidth: 720 }}>
          <thead><tr><th scope="col" style={{ width: '24%' }}>Category</th><th scope="col" style={{ width: '26%' }}>URL</th><th scope="col" style={{ width: '28%' }}>Description</th><th scope="col" style={{ width: '8%' }}>Posts</th><th scope="col" style={{ width: '14%', textAlign: 'right' }}>Actions</th></tr></thead>
          <tbody>
            {items.length === 0 && <tr><td colSpan={5} className="muted">No categories yet.</td></tr>}
            {items.map((c) => (
              <tr key={c.id}>
                <td style={{ fontWeight: 500 }}>{c.name}</td>
                <td className="small">/blog/category/{c.slug}</td>
                <td className="small muted">{c.description || '—'}</td>
                <td>{c.count}</td>
                <td style={{ textAlign: 'right' }}>
                  <div className="row" style={{ gap: 6, justifyContent: 'flex-end' }}>
                    <button className="mini" onClick={() => setF({ id: c.id, name: c.name, slug: c.slug, description: c.description })}>Edit</button>
                    <button className="mini danger" onClick={() => remove(c)}>Delete</button>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <p className="small muted">A category that still has posts cannot be deleted. Renaming a category updates its posts too.</p>
    </>
  );
}
