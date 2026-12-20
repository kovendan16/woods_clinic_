import { useEffect, useState } from 'react';
import Icon from '../components/Icons.jsx';
import { api } from '../api.js';
import { Switch, useToast } from './ui.jsx';
import { PageHead } from './AdminLayout.jsx';
import BookingForm from '../components/BookingForm.jsx';
import { DEFAULT_SERVICES } from '../components/booking.js';

const TYPES = [['text', 'Short answer'], ['textarea', 'Long answer'], ['number', 'Number'], ['email', 'Email'], ['tel', 'Phone'], ['date', 'Date'], ['select', 'Dropdown'], ['radio', 'Choice buttons'], ['checkbox', 'Tick box']];
const BUILTIN_TYPE = { text: 'Text', tel: 'Phone', email: 'Email', number: 'Number', select: 'Dropdown', choice: 'Clinic / Online', date: 'Date', slots: 'Time slots', textarea: 'Long answer' };
const HAS_OPTIONS = (x) => ['select', 'radio'].includes(x.type) && (!x.builtIn || x.key === 'gender' || x.key === 'service');
const newKey = () => `c_${Math.random().toString(36).slice(2, 10)}`;

export default function BookingFormEditor() {
  const toast = useToast();
  const [form, setForm] = useState(null);
  const [saved, setSaved] = useState('');
  const [open, setOpen] = useState(null);
  const [saving, setSaving] = useState(false);
  const [showPreview, setShowPreview] = useState(true);

  useEffect(() => {
    api('/booking-form').then((d) => { setForm(d.form); setSaved(JSON.stringify(d.form)); }).catch((e) => toast(e.message));
  }, [toast]);

  if (!form) return <p className="muted">Loading…</p>;
  const dirty = JSON.stringify(form) !== saved;
  const setTop = (k) => (e) => setForm({ ...form, [k]: e.target.value });
  const update = (i, patch) => setForm({ ...form, fields: form.fields.map((x, j) => (j === i ? { ...x, ...patch } : x)) });
  const move = (i, d) => {
    const j = i + d;
    if (j < 0 || j >= form.fields.length) return;
    const fields = [...form.fields];
    [fields[i], fields[j]] = [fields[j], fields[i]];
    setForm({ ...form, fields });
    if (open === i) setOpen(j);
  };
  const remove = (i) => {
    if (!window.confirm(`Remove the question "${form.fields[i].label}"? Answers already received stay on those appointments.`)) return;
    setForm({ ...form, fields: form.fields.filter((_, j) => j !== i) });
    setOpen(null);
  };
  const add = () => {
    const at = form.fields.findIndex((x) => x.key === 'reason');
    const field = { key: newKey(), type: 'text', label: 'New question', placeholder: '', help: '', options: [], width: 'half', required: false, enabled: true, builtIn: false, locked: false };
    const fields = [...form.fields];
    const pos = at >= 0 ? at + 1 : fields.length;
    fields.splice(pos, 0, field);
    setForm({ ...form, fields });
    setOpen(pos);
  };

  async function save() {
    setSaving(true);
    try {
      const d = await api('/booking-form', { method: 'PUT', body: { form } });
      setForm(d.form);
      setSaved(JSON.stringify(d.form));
      toast('Booking form saved. The website now shows this version.');
    } catch (e) { toast(e.message); } finally { setSaving(false); }
  }

  async function resetDefaults() {
    if (!window.confirm('Reset the booking form to the original fields? Your custom questions will be removed (after you press Save).')) return;
    try {
      const d = await api('/booking-form/defaults');
      setForm(d.form);
      setOpen(null);
    } catch (e) { toast(e.message); }
  }

  const small = { minHeight: 38, fontSize: 14 };

  return (
    <>
      <PageHead title="Booking form" text="Choose the questions patients answer when they book on the website. Changes go live when you press Save.">
        <button className="abtn secondary" onClick={resetDefaults}>Reset to default</button>
        <button className="abtn primary" onClick={save} disabled={!dirty || saving}>{saving ? 'Saving…' : dirty ? 'Save changes' : 'Saved'}</button>
      </PageHead>

      <div className="panel pad stack" style={{ gap: 12 }}>
        <h2 style={{ fontSize: 17, margin: 0 }}>Form text</h2>
        <div className="form-grid">
          <div className="field"><label htmlFor="bf-title">Heading</label><input id="bf-title" className="input" style={small} maxLength={120} value={form.title} onChange={setTop('title')} /></div>
          <div className="field"><label htmlFor="bf-btn">Button text</label><input id="bf-btn" className="input" style={small} maxLength={40} value={form.submitLabel} onChange={setTop('submitLabel')} /></div>
        </div>
        <div className="field"><label htmlFor="bf-intro">Introduction</label><textarea id="bf-intro" className="input" rows={2} maxLength={600} style={{ padding: 10 }} value={form.intro} onChange={setTop('intro')} /></div>
        <div className="field"><label htmlFor="bf-ok">Message after booking</label><input id="bf-ok" className="input" style={small} maxLength={400} value={form.successText} onChange={setTop('successText')} /></div>
      </div>

      <div className="panel pad stack" style={{ gap: 10 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>Questions ({form.fields.filter((x) => x.enabled).length} shown)</h2>
          <button className="abtn secondary" style={{ minHeight: 38 }} onClick={add}><Icon name="plus" size={16} />Add question</button>
        </div>
        <p className="small muted" style={{ margin: 0 }}>Name, WhatsApp number, date and time are always asked, because a booking needs them. Use the arrows to change the order.</p>

        {form.fields.map((x, i) => (
          <div key={x.key} style={{ border: '1px solid var(--line)', borderRadius: 14, background: x.enabled ? '#fff' : 'var(--ivory)', opacity: x.enabled ? 1 : 0.75 }}>
            <div className="row" style={{ gap: 10, padding: '10px 12px', flexWrap: 'wrap' }}>
              <div className="row" style={{ gap: 2, flexWrap: 'nowrap' }}>
                <button className="mini" style={{ minHeight: 30, padding: '0 8px' }} aria-label={`Move ${x.label} up`} disabled={i === 0} onClick={() => move(i, -1)}>↑</button>
                <button className="mini" style={{ minHeight: 30, padding: '0 8px' }} aria-label={`Move ${x.label} down`} disabled={i === form.fields.length - 1} onClick={() => move(i, 1)}>↓</button>
              </div>
              <input className="input" style={{ ...small, flex: '1 1 200px' }} aria-label="Question label" maxLength={80} value={x.label} onChange={(e) => update(i, { label: e.target.value })} />
              {x.builtIn
                ? <span className="small muted" style={{ minWidth: 110 }}>{BUILTIN_TYPE[x.type] || x.type}{x.locked ? ' · always on' : ''}</span>
                : (
                  <select className="input" style={{ ...small, width: 150, flex: 'none' }} aria-label={`Answer type for ${x.label}`} value={x.type}
                    onChange={(e) => update(i, { type: e.target.value, options: ['select', 'radio'].includes(e.target.value) && !x.options.length ? ['Option 1', 'Option 2'] : x.options })}>
                    {TYPES.map(([v, l]) => <option key={v} value={v}>{l}</option>)}
                  </select>
                )}
              {!x.locked && <Switch checked={x.enabled} label={`Show ${x.label}`} on="Shown" off="Hidden" onChange={(v) => update(i, { enabled: v })} />}
              {!x.locked && <label className="row small" style={{ gap: 6 }}><input type="checkbox" style={{ width: 18, height: 18, accentColor: 'var(--forest)' }} checked={x.required} onChange={(e) => update(i, { required: e.target.checked })} />Required</label>}
              <button className="mini text" aria-expanded={open === i} onClick={() => setOpen(open === i ? null : i)}>{open === i ? 'Less' : 'More'}</button>
              {!x.builtIn && <button className="mini danger" onClick={() => remove(i)}>Remove</button>}
            </div>
            {open === i && (
              <div className="form-grid" style={{ padding: '0 12px 12px' }}>
                {!['choice', 'slots', 'checkbox', 'radio'].includes(x.type) && (
                  <div className="field"><label htmlFor={`ph-${x.key}`}>Placeholder (hint inside the box)</label><input id={`ph-${x.key}`} className="input" style={small} maxLength={120} value={x.placeholder} onChange={(e) => update(i, { placeholder: e.target.value })} /></div>
                )}
                <div className="field"><label htmlFor={`hp-${x.key}`}>Help text (under the question)</label><input id={`hp-${x.key}`} className="input" style={small} maxLength={200} value={x.help} onChange={(e) => update(i, { help: e.target.value })} /></div>
                {!x.builtIn && !['textarea', 'checkbox'].includes(x.type) && (
                  <div className="field"><label htmlFor={`w-${x.key}`}>Width</label>
                    <select id={`w-${x.key}`} className="input" style={small} value={x.width} onChange={(e) => update(i, { width: e.target.value })}><option value="half">Half width</option><option value="full">Full width</option></select>
                  </div>
                )}
                {HAS_OPTIONS(x) && (
                  <div className="field" style={{ gridColumn: '1 / -1' }}>
                    <label htmlFor={`op-${x.key}`}>Options (one per line)</label>
                    <textarea id={`op-${x.key}`} className="input" rows={Math.min(10, Math.max(3, (x.options.length || DEFAULT_SERVICES.length) + 1))} style={{ padding: 10 }}
                      placeholder={x.key === 'service' ? `Leave empty to use the website's services:\n${DEFAULT_SERVICES.join('\n')}` : ''}
                      value={x.options.join('\n')} onChange={(e) => update(i, { options: e.target.value.split('\n') })} />
                    {x.key === 'service' && <span className="small muted">Leave empty to list the website's services automatically.</span>}
                  </div>
                )}
              </div>
            )}
          </div>
        ))}
      </div>

      <div className="panel pad stack" style={{ gap: 12 }}>
        <div className="row" style={{ justifyContent: 'space-between' }}>
          <h2 style={{ fontSize: 17, margin: 0 }}>Preview{dirty ? ' (not saved yet)' : ''}</h2>
          <button className="mini" onClick={() => setShowPreview(!showPreview)}>{showPreview ? 'Hide preview' : 'Show preview'}</button>
        </div>
        {showPreview && <BookingForm config={{ ...form, fields: form.fields.map((x) => ({ ...x, options: x.options.map((o) => o.trim()).filter(Boolean) })) }} preview />}
      </div>
    </>
  );
}
