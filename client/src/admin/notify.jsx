import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { api } from '../api.js';
import Icon from '../components/Icons.jsx';
import { todayISO } from '../components/booking.js';
import { useToast } from './ui.jsx';

const POLL_MS = 60000; // backup only while the live stream is connected
const POLL_FALLBACK_MS = 15000; // hosts without live streams (Vercel): check every 15 seconds
const Ctx = createContext({ summary: {}, refresh: () => {} });
export const useNotify = () => useContext(Ctx);

// ---------------------------------------------------------------- sound
const SOUND_KEY = 'wc-sound';
export const soundOn = () => localStorage.getItem(SOUND_KEY) !== 'off';
let audioCtx = null;
function unlockAudio() {
  try {
    audioCtx = audioCtx || new (window.AudioContext || window.webkitAudioContext)();
    if (audioCtx.state === 'suspended') audioCtx.resume();
  } catch { /* no audio */ }
}
/** A short two-note chime made in the browser (no sound file needed). */
export function playChime() {
  if (!soundOn()) return;
  try {
    unlockAudio();
    const t = audioCtx.currentTime;
    [[880, 0], [1320, 0.16]].forEach(([freq, at]) => {
      const o = audioCtx.createOscillator();
      const g = audioCtx.createGain();
      o.type = 'sine';
      o.frequency.value = freq;
      g.gain.setValueAtTime(0.0001, t + at);
      g.gain.exponentialRampToValueAtTime(0.35, t + at + 0.02);
      g.gain.exponentialRampToValueAtTime(0.0001, t + at + 0.45);
      o.connect(g).connect(audioCtx.destination);
      o.start(t + at);
      o.stop(t + at + 0.5);
    });
  } catch { /* audio blocked */ }
}

// ---------------------------------------------------------------- push (outside the browser)
export const pushSupported = () => 'serviceWorker' in navigator && 'PushManager' in window && 'Notification' in window && window.isSecureContext;

function keyToBytes(b64) {
  const pad = '='.repeat((4 - (b64.length % 4)) % 4);
  const raw = atob((b64 + pad).replace(/-/g, '+').replace(/_/g, '/'));
  return Uint8Array.from(raw, (c) => c.charCodeAt(0));
}

async function currentSubscription() {
  if (!pushSupported()) return null;
  const reg = await navigator.serviceWorker.getRegistration();
  return reg ? reg.pushManager.getSubscription() : null;
}

export async function enablePush() {
  if (!pushSupported()) throw new Error('This browser cannot show notifications outside the site. On iPhone, first add the site to the Home Screen, then open it from there.');
  const perm = await Notification.requestPermission();
  if (perm !== 'granted') throw new Error('Notifications are blocked. Allow them for this site in the browser settings (the icon left of the address), then try again.');
  const reg = await navigator.serviceWorker.register('/sw.js');
  await navigator.serviceWorker.ready;
  const { publicKey } = await api('/notifications/push/key');
  let sub = await reg.pushManager.getSubscription();
  if (!sub) sub = await reg.pushManager.subscribe({ userVisibleOnly: true, applicationServerKey: keyToBytes(publicKey) });
  await api('/notifications/push/subscribe', { method: 'POST', body: { subscription: sub.toJSON() } });
  localStorage.setItem(PUSH_KEY, 'on');
}

// Push is on by default. It stays off only after someone switches it off on this device.
const PUSH_KEY = 'wc-push';
const pushWanted = () => localStorage.getItem(PUSH_KEY) !== 'off';

/**
 * Switches push on without the bell menu: silently when the browser already allows notifications,
 * otherwise on the first tap (browsers only show the "Allow notifications" prompt after a tap).
 */
function useAutoPush() {
  useEffect(() => {
    if (!pushSupported() || !pushWanted() || Notification.permission === 'denied') return undefined;
    if (Notification.permission === 'granted') { enablePush().catch(() => {}); return undefined; }
    if (sessionStorage.getItem('wc-push-asked')) return undefined; // asked once this visit already
    const ask = () => {
      window.removeEventListener('click', ask, true);
      sessionStorage.setItem('wc-push-asked', '1');
      enablePush().catch(() => {});
    };
    window.addEventListener('click', ask, true);
    return () => window.removeEventListener('click', ask, true);
  }, []);
}

/** byUser: the person switched it off (stays off). Sign-out passes false, so it comes back on next sign-in. */
export async function disablePush(byUser = false) {
  if (byUser) localStorage.setItem(PUSH_KEY, 'off');
  const sub = await currentSubscription();
  if (!sub) return;
  await api('/notifications/push/unsubscribe', { method: 'POST', body: { endpoint: sub.endpoint } }).catch(() => {});
  await sub.unsubscribe().catch(() => {});
}

// ---------------------------------------------------------------- provider
const ALERT_TYPES = new Set(['booking', 'meeting', 'password', 'feedback', 'test']); // these get sound + pop-up; others only update counts

/**
 * Live notifications for the admin/staff panel: a stream from the server pushes each new
 * booking the moment it arrives (sound + pop-up). Counts are also re-checked every minute as a backup.
 */
export function NotifyProvider({ children }) {
  const [summary, setSummary] = useState({ newBookings: 0 });
  const [live, setLive] = useState(false);
  const lastSeen = useRef(null); // newest notification seen, to alert on new bookings when checking by timer
  const baseTitle = useRef(document.title);
  const toast = useToast();
  useAutoPush();

  const liveRef = useRef(false);
  const refresh = useCallback(async () => {
    try {
      const s = await api(`/notifications/summary?today=${todayISO()}`);
      setSummary(s);
      const id = s.latest?._id || '';
      // Without the live stream, a booking that arrived since the last check gets the chime + pop-up here.
      if (!liveRef.current && lastSeen.current !== null && id && id !== lastSeen.current && s.latest.type === 'booking') {
        playChime();
        toast(`🔔 ${s.latest.title}${s.latest.body ? ` · ${s.latest.body}` : ''}`);
      }
      lastSeen.current = id;
    } catch { /* signed out or offline */ }
  }, [toast]);

  // Browsers only allow sound after the person has clicked somewhere on the page once.
  useEffect(() => {
    const once = () => { unlockAudio(); window.removeEventListener('pointerdown', once); window.removeEventListener('keydown', once); };
    window.addEventListener('pointerdown', once);
    window.addEventListener('keydown', once);
    return once;
  }, []);

  useEffect(() => {
    refresh();
    let t = setInterval(refresh, POLL_FALLBACK_MS);
    const pace = (isLive) => { liveRef.current = isLive; setLive(isLive); clearInterval(t); t = setInterval(refresh, isLive ? POLL_MS : POLL_FALLBACK_MS); };
    const onFocus = () => refresh();
    window.addEventListener('focus', onFocus);

    const es = new EventSource('/api/notifications/stream');
    es.onopen = () => pace(true);
    es.onerror = () => pace(false); // the browser reconnects by itself (or stops, on hosts without live streams)
    es.addEventListener('notification', (e) => {
      let n;
      try { n = JSON.parse(e.data); } catch { return; }
      lastSeen.current = n.id;
      refresh();
      if (!ALERT_TYPES.has(n.type)) return;
      playChime();
      toast(`🔔 ${n.title}${n.body ? ` · ${n.body}` : ''}`);
      // Tab open but in the background, and push is not set up: show a system notification from the page.
      if (document.hidden && 'Notification' in window && Notification.permission === 'granted') {
        currentSubscription().then((sub) => {
          if (sub) return; // the push message already shows one
          const note = new Notification(n.title, { body: n.body, icon: '/icons/icon-192.png', tag: `wc-${n.id}` });
          note.onclick = () => { window.focus(); window.location.assign(n.link || '/admin'); note.close(); };
        }).catch(() => {});
      }
    });

    return () => { clearInterval(t); window.removeEventListener('focus', onFocus); es.close(); };
  }, [refresh, toast]);

  // "(2) Woods Clinic" in the browser tab while new appointments are waiting.
  useEffect(() => {
    const base = baseTitle.current.replace(/^\(\d+\)\s*/, '');
    document.title = summary.newBookings ? `(${summary.newBookings}) ${base}` : base;
    return () => { document.title = base; };
  }, [summary.newBookings]);

  return <Ctx.Provider value={{ summary, refresh, live }}>{children}</Ctx.Provider>;
}

export function Badge({ n, danger }) {
  if (!n) return null;
  return (
    <span aria-label={`${n} new`} style={{ marginLeft: 'auto', minWidth: 22, height: 22, padding: '0 7px', borderRadius: 999, background: danger ? '#E5533D' : 'var(--lime, #C8F06E)', color: danger ? '#fff' : '#1F3A1F', fontSize: 12, fontWeight: 800, display: 'inline-flex', alignItems: 'center', justifyContent: 'center' }}>
      {n > 99 ? '99+' : n}
    </span>
  );
}

// ---------------------------------------------------------------- top-bar control
/** Bell button in the admin top bar: sound on/off, notifications on this device, send a test. */
export function NotifySettings() {
  const { live } = useNotify();
  const toast = useToast();
  const nav = useNavigate();
  const [open, setOpen] = useState(false);
  const [sound, setSound] = useState(soundOn());
  const [pushOn, setPushOn] = useState(false);
  const [busy, setBusy] = useState('');
  const box = useRef(null);
  const supported = pushSupported();

  useEffect(() => { currentSubscription().then((s) => setPushOn(Boolean(s) && Notification.permission === 'granted')).catch(() => {}); }, [open]);
  useEffect(() => {
    if (!open) return undefined;
    const away = (e) => { if (box.current && !box.current.contains(e.target)) setOpen(false); };
    const esc = (e) => { if (e.key === 'Escape') setOpen(false); };
    document.addEventListener('mousedown', away);
    document.addEventListener('keydown', esc);
    return () => { document.removeEventListener('mousedown', away); document.removeEventListener('keydown', esc); };
  }, [open]);

  const toggleSound = () => {
    const next = !sound;
    localStorage.setItem(SOUND_KEY, next ? 'on' : 'off');
    setSound(next);
    if (next) playChime();
  };
  const togglePush = async () => {
    setBusy('push');
    try {
      if (pushOn) { await disablePush(true); setPushOn(false); toast('Notifications switched off on this device'); }
      else { await enablePush(); setPushOn(true); toast('Notifications switched on for this device'); }
    } catch (e) { toast(e.message); } finally { setBusy(''); }
  };
  const test = async () => {
    setBusy('test');
    try {
      const r = await api('/notifications/test', { method: 'POST' });
      if (!r.devices) toast('Test sent to this tab. Switch on "Notifications on this device" to also get it when the site is closed.');
    } catch (e) { toast(e.message); } finally { setBusy(''); }
  };

  const row = { display: 'flex', alignItems: 'center', justifyContent: 'space-between', gap: 12, padding: '10px 4px' };
  return (
    <div ref={box} style={{ position: 'relative' }}>
      <button type="button" className="icon-btn" aria-haspopup="true" aria-expanded={open} aria-label={`Notification settings (${live ? 'live' : 'reconnecting'})`} title="Notification settings"
        onClick={() => setOpen(!open)}>
        <Icon name="bell" size={20} />
        <span aria-hidden="true" className={`icon-btn-dot${live ? ' on' : ''}`} />
      </button>
      {open && (
        <div role="dialog" aria-label="Notification settings" className="panel notify-pop"
          style={{ position: 'absolute', right: 0, top: 'calc(100% + 8px)', width: 'min(330px, 90vw)', padding: 14, zIndex: 70, boxShadow: '0 14px 36px rgba(20,50,30,.16)' }}>
          <strong style={{ display: 'block', marginBottom: 2 }}>Notifications</strong>
          <p className="small muted" style={{ margin: '0 0 6px' }}>{live ? '● Live: new bookings appear instantly.' : 'Checking for new bookings every 15 seconds.'}</p>
          <div style={{ ...row, borderTop: '1px solid var(--line)' }}>
            <span><span style={{ display: 'block', fontWeight: 500 }}>Sound</span><span className="small muted">Chime when a booking arrives</span></span>
            <button type="button" role="switch" aria-checked={sound} className="switch" onClick={toggleSound} aria-label="Sound"><span className="track"><span className="knob" /></span></button>
          </div>
          <div style={{ ...row, borderTop: '1px solid var(--line)' }}>
            <span><span style={{ display: 'block', fontWeight: 500 }}>Notifications on this device</span><span className="small muted">{supported ? 'Alerts even when the site is closed' : 'Not supported in this browser'}</span></span>
            <button type="button" role="switch" aria-checked={pushOn} className="switch" disabled={!supported || busy === 'push'} onClick={togglePush} aria-label="Notifications on this device" style={!supported ? { opacity: 0.45 } : undefined}><span className="track"><span className="knob" /></span></button>
          </div>
          <div className="row notify-pop-actions" style={{ gap: 8, borderTop: '1px solid var(--line)', paddingTop: 12 }}>
            <button type="button" className="mini" disabled={busy === 'test'} onClick={test}>{busy === 'test' ? 'Sending…' : 'Send a test'}</button>
            <button type="button" className="mini" onClick={() => { setOpen(false); nav('/admin/appointments'); }}>Open appointments</button>
          </div>
        </div>
      )}
    </div>
  );
}
