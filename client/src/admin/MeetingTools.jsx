import { useState } from 'react';
import { api, formatDate } from '../api.js';
import { useToast } from './ui.jsx';
import Icon from '../components/Icons.jsx';

/** Our own video room on this site (whatever address the admin is open on). */
export const roomLink = (room) => `${window.location.origin}/meet/${room}`;
const waShare = (phone, text) => `https://wa.me/${String(phone || '').replace(/\D/g, '').replace(/^(\d{10})$/, '91$1')}?text=${encodeURIComponent(text)}`;
const isHttps = (s) => !s || /^https:\/\/\S+$/i.test(s.trim());

async function copy(text, toast) {
  try { await navigator.clipboard.writeText(text); toast('Link copied'); } catch { window.prompt('Copy this link', text); }
}

function LinkBox({ url }) {
  return <input className="input" readOnly value={url} onFocus={(e) => e.target.select()} style={{ minHeight: 38, fontSize: 13 }} aria-label="Meeting link" />;
}

/** Video consultation links for one Online appointment (inside the appointment details). */
export function VideoCard({ a, onChanged, Section }) {
  const toast = useToast();
  const m = a.meeting || {};
  const [edit, setEdit] = useState(null);
  const [busy, setBusy] = useState('');
  const main = m.link || (m.room ? roomLink(m.room) : '');

  async function send(body, msg) {
    setBusy(Object.keys(body)[0]);
    try { await api(`/meet/appointment/${a.id}`, { method: 'POST', body }); toast(msg); setEdit(null); onChanged(); } catch (err) { toast(err.message); } finally { setBusy(''); }
  }
  async function save(e) {
    e.preventDefault();
    if (!isHttps(edit.link) || !isHttps(edit.altLink)) { toast('Links must start with https://'); return; }
    await send({ link: edit.link.trim(), altLink: edit.altLink.trim() }, 'Meeting links saved');
  }
  const text = `Hello ${a.name}, your Woods Clinic video consultation is on ${formatDate(a.date)} at ${a.time}.\nJoin here: ${main}${m.altLink ? `\nBackup link: ${m.altLink}` : ''}\nThe link opens 30 minutes before your time.`;

  return (
    <Section title="Video consultation" right={main && !edit && <button className="mini" onClick={() => setEdit({ link: m.link || '', altLink: m.altLink || '' })}>Edit links</button>}>
      {edit ? (
        <form className="stack" style={{ gap: 8 }} onSubmit={save}>
          <label className="small muted" htmlFor={`ml-${a.id}`}>Meeting link</label>
          <input id={`ml-${a.id}`} className="input" style={{ minHeight: 40 }} placeholder="Leave blank to use the clinic video room" value={edit.link} onChange={(e) => setEdit({ ...edit, link: e.target.value })} />
          <span className="small muted">Paste a Google Meet or Zoom link here to use it instead of the clinic video room.</span>
          <label className="small muted" htmlFor={`ma-${a.id}`}>Backup link (Google Meet)</label>
          <input id={`ma-${a.id}`} className="input" style={{ minHeight: 40 }} placeholder="https://meet.google.com/…" value={edit.altLink} onChange={(e) => setEdit({ ...edit, altLink: e.target.value })} />
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <button className="mini primary" disabled={!!busy}>{busy === 'link' ? 'Saving…' : 'Save'}</button>
            <button type="button" className="mini" onClick={() => setEdit(null)}>Cancel</button>
            {m.room && <button type="button" className="mini" style={{ marginLeft: 'auto' }} disabled={!!busy} onClick={() => window.confirm('Make a new clinic video link? The old link will stop working.') && send({ regenerate: true }, 'New video link created')}>New clinic link</button>}
          </div>
        </form>
      ) : main ? (
        <>
          <LinkBox url={main} />
          {m.link && <span className="small muted">Custom link (used instead of the clinic video room)</span>}
          {m.altLink && <div className="small">Backup: <a href={m.altLink} target="_blank" rel="noreferrer" style={{ wordBreak: 'break-all' }}>{m.altLink}</a></div>}
          <div className="row" style={{ gap: 6, flexWrap: 'wrap' }}>
            <a className="mini primary" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }} href={main} target="_blank" rel="noreferrer">{m.link ? 'Open link' : 'Join as doctor'}</a>
            <button className="mini" onClick={() => copy(main, toast)}>Copy</button>
            <a className="mini" style={{ textDecoration: 'none', display: 'inline-flex', alignItems: 'center' }} href={waShare(a.phone, text)} target="_blank" rel="noreferrer">Send link on WhatsApp</a>
          </div>
          {!m.link && <span className="small muted">Opens 30 minutes before {a.time} and closes 3 hours after.</span>}
        </>
      ) : (
        <>
          <p className="small muted" style={{ margin: 0 }}>{a.status === 'Cancelled' ? 'This appointment was cancelled.' : 'The video link is created automatically when the appointment is confirmed.'}</p>
          {a.status !== 'Cancelled' && <div><button className="mini" disabled={!!busy} onClick={() => send({ create: true }, 'Video link created')}>{busy === 'create' ? 'Creating…' : 'Create link now'}</button></div>}
        </>
      )}
    </Section>
  );
}

/** "Instant meeting" button with its panel: start a video call now and share the link. */
export function InstantMeeting() {
  const toast = useToast();
  const [open, setOpen] = useState(false);
  const [f, setF] = useState({ title: '', altLink: '' });
  const [made, setMade] = useState(null);
  const [busy, setBusy] = useState(false);
  const close = () => { setOpen(false); setMade(null); setF({ title: '', altLink: '' }); };

  async function create(e) {
    e.preventDefault();
    if (!isHttps(f.altLink)) { toast('The backup link must start with https://'); return; }
    setBusy(true);
    try { const d = await api('/meet/instant/new', { method: 'POST', body: f }); setMade({ ...d, url: roomLink(d.room) }); } catch (err) { toast(err.message); } finally { setBusy(false); }
  }
  const text = made ? `Please join the Woods Clinic video consultation: ${made.url}${made.altLink ? `\nBackup link: ${made.altLink}` : ''}` : '';

  return (
    <>
      <button className="abtn secondary" onClick={() => setOpen(true)}><Icon name="link" size={16} />Instant meeting</button>
      {open && (
        <div className="im-back" role="presentation" onClick={(e) => e.target === e.currentTarget && close()}>
          <div className="im-box panel pad stack" role="dialog" aria-modal="true" aria-labelledby="im-title" style={{ gap: 12 }}>
            <div className="row" style={{ justifyContent: 'space-between' }}><h2 id="im-title" style={{ margin: 0, fontSize: 18 }}>Instant meeting</h2><button className="mini text" onClick={close} aria-label="Close">✕</button></div>
            {!made ? (
              <form className="stack" style={{ gap: 10 }} onSubmit={create}>
                <p className="small muted" style={{ margin: 0 }}>Start a video call now and send the link to the patient. The link works for 12 hours.</p>
                <div className="field"><label htmlFor="im-t">Title (optional)</label><input id="im-t" className="input" maxLength={120} placeholder="e.g. Follow-up with Priya" value={f.title} onChange={(e) => setF({ ...f, title: e.target.value })} /></div>
                <div className="field"><label htmlFor="im-a">Backup Google Meet link (optional)</label><input id="im-a" className="input" placeholder="https://meet.google.com/…" value={f.altLink} onChange={(e) => setF({ ...f, altLink: e.target.value })} /></div>
                <div className="row" style={{ gap: 8 }}><button className="abtn primary" disabled={busy}>{busy ? 'Creating…' : 'Create meeting'}</button><button type="button" className="abtn secondary" onClick={close}>Cancel</button></div>
              </form>
            ) : (
              <div className="stack" style={{ gap: 10 }}>
                <p className="small" style={{ margin: 0, color: 'var(--forest)', fontWeight: 600 }}>✓ Meeting ready. Share this link:</p>
                <LinkBox url={made.url} />
                {made.altLink && <div className="small">Backup: <a href={made.altLink} target="_blank" rel="noreferrer">{made.altLink}</a></div>}
                <div className="row" style={{ gap: 8, flexWrap: 'wrap' }}>
                  <a className="abtn primary" style={{ textDecoration: 'none' }} href={made.url} target="_blank" rel="noreferrer">Join now</a>
                  <button className="abtn secondary" onClick={() => copy(made.url, toast)}>Copy link</button>
                  <a className="abtn secondary" style={{ textDecoration: 'none' }} href={`https://wa.me/?text=${encodeURIComponent(text)}`} target="_blank" rel="noreferrer">Share on WhatsApp</a>
                </div>
              </div>
            )}
          </div>
        </div>
      )}
    </>
  );
}
