import { useCallback, useEffect, useRef, useState } from 'react';
import { useParams } from 'react-router-dom';
import { api } from '../api.js';
import { CLINIC, IMG } from '../data/site.js';

/**
 * Video consultation room (WebRTC, up to 4 people).
 * Browsers connect directly to each other; the server only relays the handshake by polling.
 */
const fmtTime = (d) => new Date(d).toLocaleString('en-IN', { weekday: 'short', day: 'numeric', month: 'short', hour: 'numeric', minute: '2-digit' });
// ---- Files in the chat: sent straight to the people in the call (not stored on the server)
const MAX_FILE = 15 * 1024 * 1024; // 15 MB
const FILE_TYPES = ['pdf', 'jpg', 'jpeg', 'png', 'webp', 'gif', 'heic', 'heif', 'doc', 'docx', 'xls', 'xlsx', 'csv', 'txt', 'ppt', 'pptx', 'mp3', 'm4a', 'mp4', 'mov'];
const ACCEPT = FILE_TYPES.map((x) => `.${x}`).join(',');
const CHUNK = 16 * 1024;
const extOf = (n) => (String(n).toLowerCase().match(/\.([a-z0-9]+)$/) || [])[1] || '';
const safeName = (n) => String(n || 'file').replace(/[\\/:*?"<>|\u0000-\u001f]/g, '_').slice(-120);
const isImage = (n) => ['jpg', 'jpeg', 'png', 'webp', 'gif'].includes(extOf(n));
const fileSize = (b) => (b >= 1048576 ? `${(b / 1048576).toFixed(1)} MB` : `${Math.max(1, Math.round(b / 1024))} KB`);
/** Why a file cannot be sent, or '' when it can. */
function fileProblem(file) {
  if (!FILE_TYPES.includes(extOf(file.name))) return `${file.name}: this type of file cannot be sent. Use PDF, images, Word, Excel, text, audio or video.`;
  if (file.size > MAX_FILE) return `${file.name} is ${fileSize(file.size)}. Files can be up to 15 MB.`;
  if (!file.size) return `${file.name} is empty.`;
  return '';
}
const MIME = { pdf: 'application/pdf', jpg: 'image/jpeg', jpeg: 'image/jpeg', png: 'image/png', webp: 'image/webp', gif: 'image/gif', txt: 'text/plain', csv: 'text/csv' };

const clock = (s) => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;

const PATHS = {
  mic: 'M12 14c1.66 0 2.99-1.34 2.99-3L15 5c0-1.66-1.34-3-3-3S9 3.34 9 5v6c0 1.66 1.34 3 3 3zm5.3-3c0 3-2.54 5.1-5.3 5.1S6.7 14 6.7 11H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c3.28-.48 6-3.3 6-6.72h-1.7z',
  micOff: 'M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z',
  cam: 'M17 10.5V7c0-.55-.45-1-1-1H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.55 0 1-.45 1-1v-3.5l4 4v-11l-4 4z',
  camOff: 'M21 6.5l-4 4V7c0-.55-.45-1-1-1H9.82L21 17.18V6.5zM3.27 2 2 3.27 4.73 6H4c-.55 0-1 .45-1 1v10c0 .55.45 1 1 1h12c.21 0 .39-.08.54-.18L19.73 21 21 19.73 3.27 2z',
  screen: 'M21 3H3c-1.11 0-2 .89-2 2v14c0 1.11.89 2 2 2h18c1.11 0 2-.89 2-2V5c0-1.11-.89-2-2-2zm0 16.02H3V4.98h18v14.04zM10 12H8l4-4 4 4h-2v4h-4v-4z',
  link: 'M3.9 12c0-1.71 1.39-3.1 3.1-3.1h4V7H7c-2.76 0-5 2.24-5 5s2.24 5 5 5h4v-1.9H7c-1.71 0-3.1-1.39-3.1-3.1zM8 13h8v-2H8v2zm9-6h-4v1.9h4c1.71 0 3.1 1.39 3.1 3.1s-1.39 3.1-3.1 3.1h-4V17h4c2.76 0 5-2.24 5-5s-2.24-5-5-5z',
  chat: 'M20 2H4c-1.1 0-1.99.9-1.99 2L2 22l4-4h14c1.1 0 2-.9 2-2V4c0-1.1-.9-2-2-2zM6 9h12v2H6V9zm8 5H6v-2h8v2zm4-6H6V6h12v2z',
  end: 'M12 9c-1.6 0-3.15.25-4.6.72v3.1c0 .39-.23.74-.56.9-.98.49-1.87 1.12-2.66 1.85-.18.18-.43.28-.7.28-.28 0-.53-.11-.71-.29L.29 13.08c-.18-.17-.29-.42-.29-.7 0-.28.11-.53.29-.71C3.34 8.78 7.46 7 12 7s8.66 1.78 11.71 4.67c.18.18.29.43.29.71 0 .28-.11.53-.29.71l-2.48 2.48c-.18.18-.43.29-.71.29-.27 0-.52-.11-.7-.28-.79-.74-1.69-1.36-2.67-1.85-.33-.16-.56-.5-.56-.9v-3.1C15.15 9.25 13.6 9 12 9z',
  out: 'M19 19H5V5h7V3H5c-1.11 0-2 .9-2 2v14c0 1.1.89 2 2 2h14c1.1 0 2-.89 2-2v-7h-2v7zM14 3v2h3.59l-9.83 9.83 1.41 1.41L19 6.41V10h2V3h-7z',
  check: 'M9 16.17 4.83 12l-1.42 1.41L9 19 21 7l-1.41-1.41z',
  close: 'M19 6.41 17.59 5 12 10.59 6.41 5 5 6.41 10.59 12 5 17.59 6.41 19 12 13.41 17.59 19 19 17.59 13.41 12z',
  send: 'M2.01 21 23 12 2.01 3 2 10l15 2-15 2z',
  attach: 'M16.5 6v11.5c0 2.21-1.79 4-4 4s-4-1.79-4-4V5c0-1.38 1.12-2.5 2.5-2.5s2.5 1.12 2.5 2.5v10.5c0 .55-.45 1-1 1s-1-.45-1-1V6H10v9.5c0 1.38 1.12 2.5 2.5 2.5s2.5-1.12 2.5-2.5V5c0-2.21-1.79-4-4-4S7 2.79 7 5v12.5c0 3.04 2.46 5.5 5.5 5.5s5.5-2.46 5.5-5.5V6h-1.5z',
  file: 'M14 2H6c-1.1 0-1.99.9-1.99 2L4 20c0 1.1.89 2 1.99 2H18c1.1 0 2-.9 2-2V8l-6-6zm2 16H8v-2h8v2zm0-4H8v-2h8v2zm-3-5V3.5L18.5 9H13z'
};
const I = ({ n, size = 24 }) => <svg viewBox="0 0 24 24" width={size} height={size} aria-hidden="true" focusable="false"><path fill="currentColor" d={PATHS[n]} /></svg>;

const MicOffIcon = () => (
  <svg viewBox="0 0 24 24" width="16" height="16" aria-hidden="true"><path fill="currentColor" d="M19 11h-1.7c0 .74-.16 1.43-.43 2.05l1.23 1.23c.56-.98.9-2.09.9-3.28zm-4.02.17c0-.06.02-.11.02-.17V5c0-1.66-1.34-3-3-3S9 3.34 9 5v.18l5.98 5.99zM4.27 3 3 4.27l6.01 6.01V11c0 1.66 1.33 3 2.99 3 .22 0 .44-.03.65-.08l1.66 1.66c-.71.33-1.5.52-2.31.52-2.76 0-5.3-2.1-5.3-5.1H5c0 3.41 2.72 6.23 6 6.72V21h2v-3.28c.91-.13 1.77-.45 2.54-.9L19.73 21 21 19.73 4.27 3z"/></svg>
);

function Video({ stream, muted, mirror, label, off, micOff, initial }) {
  const ref = useRef(null);
  useEffect(() => { if (ref.current && ref.current.srcObject !== stream) ref.current.srcObject = stream || null; }, [stream]);
  const noVideo = !stream || off || stream.getVideoTracks().length === 0;
  return (
    <div className="mt-tile">
      <video ref={ref} autoPlay playsInline muted={muted} style={mirror ? { transform: 'scaleX(-1)' } : undefined} />
      {noVideo && <div className="mt-avatar"><span>{(initial || label || '?').trim().charAt(0).toUpperCase()}</span>{stream && <em>Camera off</em>}</div>}
      {label && <span className="mt-name">{micOff && <span className="mt-micoff" title="Microphone off"><MicOffIcon /></span>}{label}</span>}
      {!label && micOff && <span className="mt-micoff solo" title="Microphone off"><MicOffIcon /></span>}
    </div>
  );
}

export default function Meet() {
  const { room } = useParams();
  const [info, setInfo] = useState(null);
  const [error, setError] = useState('');
  const [phase, setPhase] = useState('lobby'); // lobby | joining | call | left
  const [name, setName] = useState(() => localStorage.getItem('wc-meet-name') || '');
  const [local, setLocal] = useState(null);
  const [mediaError, setMediaError] = useState('');
  const [mic, setMic] = useState(true);
  const [cam, setCam] = useState(true);
  const [sharing, setSharing] = useState(false);
  const [remotes, setRemotes] = useState({}); // id -> { name, role, stream, state }
  const [now, setNow] = useState(Date.now());
  const [startedAt, setStartedAt] = useState(0);
  const [copied, setCopied] = useState(false);
  const [knocking, setKnocking] = useState(false); // early patient asked to be let in
  const [knock, setKnock] = useState(null); // staff: { name } of a patient waiting to be let in
  const [chat, setChat] = useState([]); // { id, name, text, at, mine }
  const [chatOpen, setChatOpen] = useState(false);
  const [unread, setUnread] = useState(0);
  const [draft, setDraft] = useState('');
  const [moved, setMoved] = useState(''); // the doctor moved the call to the backup link (Google Meet)
  const chatOpenRef = useRef(false);
  const chatEnd = useRef(null);
  const fileInput = useRef(null);
  const urls = useRef([]); // object URLs of received files, freed when leaving

  const me = useRef(null); // { peer, iceServers }
  const pcs = useRef({}); // id -> { pc, queue: [] }
  const localRef = useRef(null);
  const screenRef = useRef(null);
  const polling = useRef(false);

  // Room details
  useEffect(() => {
    api(`/meet/${room}`).then((d) => { setInfo(d); if (d.staff && !localStorage.getItem('wc-meet-name')) setName(d.staff.name); }).catch((e) => setError(e.message));
  }, [room]);
  useEffect(() => { const t = setInterval(() => setNow(Date.now()), 1000); return () => clearInterval(t); }, []);
  // In the lobby, keep the room details fresh: a waiting patient learns when they are let in,
  // and staff see who is waiting.
  useEffect(() => {
    if (phase !== 'lobby' || !info || (!knocking && !info.staff)) return undefined;
    const t = setInterval(() => api(`/meet/${room}`).then(setInfo).catch(() => {}), knocking ? 3000 : 8000);
    return () => clearInterval(t);
  }, [phase, info, knocking, room]);
  // Keep the request to join alive (it expires after 2 minutes on the server)
  useEffect(() => {
    if (!knocking) return undefined;
    const t = setInterval(() => api(`/meet/${room}/knock`, { method: 'POST', body: { name } }).catch(() => {}), 60000);
    return () => clearInterval(t);
  }, [knocking, room, name]);
  useEffect(() => { chatOpenRef.current = chatOpen; if (chatOpen) setUnread(0); }, [chatOpen]);
  useEffect(() => { chatEnd.current?.scrollIntoView({ block: 'end' }); }, [chat, chatOpen]);
  useEffect(() => () => urls.current.forEach((u) => URL.revokeObjectURL(u)), []);

  useEffect(() => { document.title = 'Video consultation | Woods Clinic'; }, []);

  // Camera + microphone preview
  const startMedia = useCallback(async () => {
    setMediaError('');
    try {
      const s = await navigator.mediaDevices.getUserMedia({ video: { width: { ideal: 1280 }, height: { ideal: 720 }, facingMode: 'user' }, audio: { echoCancellation: true, noiseSuppression: true } });
      localRef.current = s; setLocal(s); setCam(true); setMic(true);
    } catch {
      try {
        const s = await navigator.mediaDevices.getUserMedia({ audio: true });
        localRef.current = s; setLocal(s); setCam(false);
        setMediaError('Camera not available. You can still join with audio.');
      } catch {
        setMediaError('Please allow camera and microphone access in your browser, then press "Try again".');
      }
    }
  }, []);
  useEffect(() => { if (navigator.mediaDevices?.getUserMedia) startMedia(); else setMediaError('This browser does not support video calls. Please use Chrome, Safari or Edge.'); }, [startMedia]);
  useEffect(() => () => { localRef.current?.getTracks().forEach((t) => t.stop()); screenRef.current?.getTracks().forEach((t) => t.stop()); }, []);

  // keepalive lets the request finish even while the tab is closing
  const sendLeave = () => { if (!me.current) return; fetch(`/api/meet/${room}/leave`, { method: 'POST', keepalive: true, credentials: 'include', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ peer: me.current.peer }) }).catch(() => {}); };
  const signal = (to, type, data) => api(`/meet/${room}/signal`, { method: 'POST', body: { peer: me.current.peer, to, type, data } }).catch(() => {});
  // Tell the others whether my mic and camera are on (they show "Camera off" / muted icon)
  const myState = () => JSON.stringify({
    type: 'state',
    mic: Boolean(localRef.current?.getAudioTracks().some((t) => t.enabled)),
    cam: Boolean(screenRef.current || localRef.current?.getVideoTracks().some((t) => t.enabled))
  });
  const sendState = () => { const m = myState(); for (const { dc } of Object.values(pcs.current)) if (dc?.readyState === 'open') dc.send(m); };
  const setRemote = (id, patch) => setRemotes((r) => ({ ...r, [id]: { ...(r[id] || {}), ...patch } }));
  const dropPeer = (id) => {
    const p = pcs.current[id]; if (p) { try { p.pc.close(); } catch { /* closed */ } delete pcs.current[id]; }
    setRemotes((r) => { const n = { ...r }; delete n[id]; return n; });
  };

  function makePc(id, meta, initiator) {
    const pc = new RTCPeerConnection({ iceServers: me.current.iceServers });
    // Chat over WebRTC: a pre-agreed data channel on both sides, so no extra handshake is needed
    const dc = pc.createDataChannel('chat', { negotiated: true, id: 0 });
    dc.onopen = () => { try { dc.send(myState()); } catch { /* closed */ } };
    dc.onmessage = (e) => {
      try {
        const m = JSON.parse(e.data);
        if (m.type === 'state') { setRemote(id, { mic: m.mic !== false, cam: m.cam !== false }); return; }
        if (m.type === 'switch' && /^https:\/\/\S+$/i.test(m.url || '')) { setMoved(m.url); return; }
        if (!m.text) return;
        setChat((c) => [...c.slice(-199), { id: `${id}-${m.at}-${Math.random()}`, name: String(m.name || 'Guest').slice(0, 60), text: String(m.text).slice(0, 1000), at: Date.now(), mine: false }]);
        if (!chatOpenRef.current) setUnread((n) => n + 1);
      } catch { /* not a chat message */ }
    };
    // Files: a second pre-agreed channel, so big files do not hold up chat and camera/mic updates
    const fc = pc.createDataChannel('files', { negotiated: true, id: 1, ordered: true });
    fc.binaryType = 'arraybuffer';
    fc.bufferedAmountLowThreshold = 1024 * 1024;
    let incoming = null; // { fid, name, size, got, parts, from }
    fc.onmessage = (e) => {
      if (typeof e.data === 'string') {
        let m; try { m = JSON.parse(e.data); } catch { return; }
        if (m.type === 'file-start') {
          const name = safeName(m.name);
          const size = Number(m.size) || 0;
          if (!FILE_TYPES.includes(extOf(name)) || size <= 0 || size > MAX_FILE) { incoming = { skip: true }; return; }
          incoming = { fid: `${id}-${m.fid}`, name, size, got: 0, parts: [], from: String(m.from || 'Guest').slice(0, 60) };
          setChat((c) => [...c.slice(-199), { id: incoming.fid, name: incoming.from, at: Date.now(), mine: false, file: { name, size, progress: 0 } }]);
          if (!chatOpenRef.current) setUnread((n) => n + 1);
        } else if (m.type === 'file-end' && incoming && !incoming.skip) {
          const f = incoming; incoming = null;
          if (f.got !== f.size) { setChat((c) => c.map((x) => (x.id === f.fid ? { ...x, file: { ...x.file, failed: true } } : x))); return; }
          const blob = new Blob(f.parts, { type: MIME[extOf(f.name)] || 'application/octet-stream' });
          const url = URL.createObjectURL(blob); urls.current.push(url);
          setChat((c) => c.map((x) => (x.id === f.fid ? { ...x, file: { ...x.file, url, progress: 1 } } : x)));
        }
        return;
      }
      if (!incoming || incoming.skip) return;
      incoming.got += e.data.byteLength;
      if (incoming.got > MAX_FILE || incoming.got > incoming.size) { incoming.skip = true; return; }
      incoming.parts.push(e.data);
      const f = incoming; const pct = f.got / f.size;
      if (Math.floor(pct * 20) !== Math.floor((f.got - e.data.byteLength) / f.size * 20)) setChat((c) => c.map((x) => (x.id === f.fid ? { ...x, file: { ...x.file, progress: pct } } : x)));
    };
    pcs.current[id] = { pc, dc, fc, sending: Promise.resolve(), queue: [], restarted: false };
    const src = localRef.current;
    if (src) src.getTracks().forEach((t) => pc.addTrack(t, src));
    if (screenRef.current) {
      const st = screenRef.current.getVideoTracks()[0];
      const sender = pc.getSenders().find((s) => s.track?.kind === 'video');
      if (sender && st) sender.replaceTrack(st);
    }
    pc.onicecandidate = (e) => { if (e.candidate) signal(id, 'ice', e.candidate.toJSON()); };
    pc.ontrack = (e) => setRemote(id, { stream: e.streams[0] });
    pc.onconnectionstatechange = async () => {
      setRemote(id, { state: pc.connectionState });
      if (pc.connectionState === 'failed' && initiator && !pcs.current[id]?.restarted) {
        pcs.current[id].restarted = true;
        const offer = await pc.createOffer({ iceRestart: true }); await pc.setLocalDescription(offer); signal(id, 'offer', pc.localDescription.toJSON());
      }
    };
    setRemote(id, { name: meta?.name || 'Guest', role: meta?.role, state: 'connecting' });
    if (initiator) {
      (async () => { const offer = await pc.createOffer(); await pc.setLocalDescription(offer); signal(id, 'offer', pc.localDescription.toJSON()); })();
    }
    return pcs.current[id];
  }

  async function onSignal(s, peersById) {
    let entry = pcs.current[s.from];
    if (s.type === 'bye') { dropPeer(s.from); return; }
    if (!entry && s.type === 'offer') entry = makePc(s.from, peersById[s.from], false);
    if (!entry) return;
    const { pc } = entry;
    if (s.type === 'offer') {
      // Both sides offered at once: the side with the smaller id gives way
      if (pc.signalingState !== 'stable' && me.current.peer > s.from) return;
      await pc.setRemoteDescription(s.data);
      const answer = await pc.createAnswer(); await pc.setLocalDescription(answer);
      signal(s.from, 'answer', pc.localDescription.toJSON());
      for (const c of entry.queue.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    } else if (s.type === 'answer') {
      if (pc.signalingState === 'have-local-offer') await pc.setRemoteDescription(s.data);
      for (const c of entry.queue.splice(0)) await pc.addIceCandidate(c).catch(() => {});
    } else if (s.type === 'ice') {
      if (pc.remoteDescription) await pc.addIceCandidate(s.data).catch(() => {}); else entry.queue.push(s.data);
    }
  }

  async function pollLoop() {
    if (!polling.current) return;
    try {
      const d = await api(`/meet/${room}/poll?peer=${me.current.peer}`);
      const byId = Object.fromEntries(d.peers.map((p) => [p.peer, p]));
      for (const s of d.signals) await onSignal(s, byId).catch(() => {});
      // People who stopped polling have left
      for (const id of Object.keys(pcs.current)) if (!byId[id]) dropPeer(id);
      for (const p of d.peers) if (pcs.current[p.peer]) setRemote(p.peer, { name: p.name, role: p.role });
      setKnock(d.knock || null);
    } catch (e) {
      if (/left this meeting/i.test(e.message)) { polling.current = false; setPhase('left'); return; }
    }
    const allUp = Object.values(pcs.current).length > 0 && Object.values(pcs.current).every(({ pc }) => pc.connectionState === 'connected');
    setTimeout(pollLoop, allUp ? 2500 : 900);
  }

  async function join() {
    setError(''); setPhase('joining');
    const nm = name.trim() || (info?.staff?.name ?? 'Guest');
    localStorage.setItem('wc-meet-name', nm);
    try {
      const d = await api(`/meet/${room}/join`, { method: 'POST', body: { name: nm } });
      me.current = { peer: d.peer, iceServers: d.iceServers };
      for (const p of d.peers) makePc(p.peer, p, true);
      setPhase('call'); setStartedAt(Date.now());
      polling.current = true; pollLoop();
    } catch (e) { setError(e.message); setPhase('lobby'); }
  }

  async function leave() {
    polling.current = false;
    if (me.current) {
      const byes = Object.keys(pcs.current).map((id) => signal(id, 'bye', null));
      await Promise.race([Promise.all(byes), new Promise((r) => setTimeout(r, 1500))]);
      sendLeave();
    }
    Object.keys(pcs.current).forEach(dropPeer);
    localRef.current?.getTracks().forEach((t) => t.stop());
    screenRef.current?.getTracks().forEach((t) => t.stop());
    setLocal(null); setPhase('left');
  }
  useEffect(() => {
    const bye = () => { if (polling.current) sendLeave(); };
    window.addEventListener('pagehide', bye);
    return () => window.removeEventListener('pagehide', bye);
  }, [room]);

  async function askToJoin() {
    setError('');
    const nm = name.trim();
    if (nm) localStorage.setItem('wc-meet-name', nm);
    try {
      const d = await api(`/meet/${room}/knock`, { method: 'POST', body: { name: nm } });
      if (d.state === 'open') join(); else setKnocking(true);
    } catch (e) { setError(e.message); }
  }
  // Let in: join automatically once the doctor opens the room
  useEffect(() => { if (knocking && info?.state === 'open' && phase === 'lobby') { setKnocking(false); join(); } }, [knocking, info, phase]); // eslint-disable-line react-hooks/exhaustive-deps
  async function admit() {
    try { await api(`/meet/${room}/admit`, { method: 'POST' }); setKnock(null); setInfo((i) => (i ? { ...i, knock: null, state: i.state === 'early' ? 'open' : i.state } : i)); } catch (e) { setError(e.message); }
  }
  /** Sends one file to one person, in small pieces, waiting when the connection is busy. */
  async function sendFileTo(fc, file, fid, from, onProgress) {
    fc.send(JSON.stringify({ type: 'file-start', fid, name: file.name, size: file.size, from }));
    const buf = await file.arrayBuffer();
    for (let off = 0; off < buf.byteLength; off += CHUNK) {
      if (fc.readyState !== 'open') throw new Error('closed');
      if (fc.bufferedAmount > 4 * 1024 * 1024) await new Promise((r) => { const go = () => { fc.removeEventListener('bufferedamountlow', go); fc.removeEventListener('close', go); r(); }; fc.addEventListener('bufferedamountlow', go); fc.addEventListener('close', go); });
      fc.send(buf.slice(off, off + CHUNK));
      onProgress(Math.min(1, (off + CHUNK) / buf.byteLength));
    }
    fc.send(JSON.stringify({ type: 'file-end', fid }));
  }

  function sendFiles(list) {
    for (const file of list) {
      const bad = fileProblem(file);
      if (bad) { setError(bad); setTimeout(() => setError(''), 5000); continue; }
      const peers = Object.values(pcs.current).filter((p) => p.fc?.readyState === 'open');
      if (!peers.length) { setError('Nobody else is connected yet, so the file was not sent.'); setTimeout(() => setError(''), 3000); return; }
      const fid = `${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
      const local = URL.createObjectURL(file); urls.current.push(local);
      const cid = `me-file-${fid}`;
      setChat((c) => [...c.slice(-199), { id: cid, name: 'You', at: Date.now(), mine: true, file: { name: safeName(file.name), size: file.size, url: local, progress: 0 } }]);
      const from = name.trim() || info?.staff?.name || 'Guest';
      const done = new Array(peers.length).fill(0);
      let shown = 0;
      peers.forEach((p, i) => {
        // one file at a time per person, so pieces of two files never mix
        p.sending = p.sending.then(() => sendFileTo(p.fc, file, fid, from, (v) => {
          done[i] = v;
          const pct = done.reduce((a, b) => a + b, 0) / done.length;
          if (pct === 1 || pct - shown >= 0.05) { shown = pct; setChat((c) => c.map((x) => (x.id === cid ? { ...x, file: { ...x.file, progress: pct } } : x))); }
        })).catch(() => setChat((c) => c.map((x) => (x.id === cid ? { ...x, file: { ...x.file, failed: true } } : x))));
      });
    }
  }

  function sendChat(e) {
    e.preventDefault();
    const text = draft.trim().slice(0, 1000);
    if (!text) return;
    const msg = JSON.stringify({ name: name.trim() || info?.staff?.name || 'Guest', text, at: Date.now() });
    let sent = 0;
    for (const { dc } of Object.values(pcs.current)) if (dc?.readyState === 'open') { dc.send(msg); sent += 1; }
    if (!sent) { setError('Nobody else is connected yet, so the message was not sent.'); setTimeout(() => setError(''), 3000); return; }
    setChat((c) => [...c.slice(-199), { id: `me-${Date.now()}`, name: 'You', text, at: Date.now(), mine: true }]);
    setDraft('');
  }

  // Doctor: move everyone to the backup link (e.g. Google Meet) when our call is not working well
  function switchToBackup() {
    const url = info?.altLink; if (!url) return;
    const msg = JSON.stringify({ type: 'switch', url });
    for (const { dc } of Object.values(pcs.current)) if (dc?.readyState === 'open') dc.send(msg);
    window.open(url, '_blank', 'noopener');
  }
  const isGMeet = /meet\.google\.com/i.test(info?.altLink || '');

  const toggleMic = () => { const v = !mic; localRef.current?.getAudioTracks().forEach((t) => { t.enabled = v; }); setMic(v); sendState(); };
  const toggleCam = () => { const v = !cam; localRef.current?.getVideoTracks().forEach((t) => { t.enabled = v; }); setCam(v); sendState(); };
  async function toggleShare() {
    const swap = (track) => Object.values(pcs.current).forEach(({ pc }) => { const s = pc.getSenders().find((x) => x.track?.kind === 'video' || (!x.track && x.transport)); s?.replaceTrack(track); });
    if (sharing) {
      screenRef.current?.getTracks().forEach((t) => t.stop()); screenRef.current = null;
      swap(localRef.current?.getVideoTracks()[0] || null); setSharing(false); sendState(); return;
    }
    try {
      const s = await navigator.mediaDevices.getDisplayMedia({ video: true });
      screenRef.current = s; const t = s.getVideoTracks()[0];
      swap(t); setSharing(true); sendState();
      t.onended = () => { screenRef.current = null; swap(localRef.current?.getVideoTracks()[0] || null); setSharing(false); sendState(); };
    } catch { /* cancelled */ }
  }
  const copyLink = async () => { await navigator.clipboard?.writeText(window.location.href.split('?')[0]); setCopied(true); setTimeout(() => setCopied(false), 1800); };

  // ---------- screens ----------
  const isStaff = Boolean(info?.staff);
  const opens = info ? new Date(info.opensAt).getTime() : 0;
  const early = info && info.state === 'early' && now < opens;
  const blocked = info && !isStaff && ['ended', 'completed', 'cancelled', 'replaced'].includes(info.state);
  const wait = early ? Math.max(0, Math.round((opens - now) / 1000)) : 0;
  const remoteList = Object.entries(remotes);

  if (error && !info) {
    return <div className="mt-page mt-center"><div className="mt-card"><img src={IMG.logo} alt="" className="mt-logo" /><h1>Meeting not found</h1><p>{error}</p><p className="mt-muted">Please check the link, or contact the clinic on {CLINIC.phone}.</p></div></div>;
  }
  if (phase === 'left') {
    return (
      <div className="mt-page mt-center"><div className="mt-card"><img src={IMG.logo} alt="" className="mt-logo" />
        <h1>You left the consultation</h1><p className="mt-muted">Thank you for choosing Woods Clinic.</p>
        <div className="mt-row"><button className="mt-btn primary" onClick={() => { setPhase('lobby'); startMedia(); }}>Rejoin</button><a className="mt-btn" href="/">Go to website</a></div>
      </div></div>
    );
  }

  if (phase !== 'call') {
    return (
      <div className="mt-page">
        <header className="mt-top"><a href="/" className="mt-brand"><img src={IMG.logo} alt="" />Woods Clinic</a><span className="mt-muted">Video consultation</span></header>
        <main className="mt-lobby">
          <div className="mt-preview">
            <Video stream={local} muted mirror label={name || 'You'} off={!cam} micOff={!mic} />
            <div className="mt-prev-ctrl">
              <button className={`mt-round${mic ? '' : ' off'}`} onClick={toggleMic} aria-label={mic ? 'Mute microphone' : 'Unmute microphone'} disabled={!local}><I n={mic ? 'mic' : 'micOff'} /></button>
              <button className={`mt-round${cam ? '' : ' off'}`} onClick={toggleCam} aria-label={cam ? 'Turn camera off' : 'Turn camera on'} disabled={!local?.getVideoTracks().length}><I n={cam ? 'cam' : 'camOff'} /></button>
            </div>
          </div>
          <div className="mt-join">
            <h1>{info?.title || 'Video consultation'}</h1>
            {info && <p className="mt-muted">{info.kind === 'instant' ? 'Instant meeting' : `Scheduled for ${fmtTime(info.startsAt)}`}{isStaff && info.patientName ? ` · ${info.patientName}` : ''}</p>}
            {info?.people > 0 && <p className="mt-live">● {info.people} {info.people === 1 ? 'person is' : 'people are'} in the room</p>}
            {mediaError && <p className="mt-warn">{mediaError} <button className="mt-link" onClick={startMedia}>Try again</button></p>}
            <label className="mt-label" htmlFor="mt-name">Your name</label>
            <input id="mt-name" className="mt-input" value={name} maxLength={60} onChange={(e) => setName(e.target.value)} placeholder="Enter your name" />
            {isStaff && info?.knock && (
              <div className="mt-knock"><span><strong>{info.knock.name}</strong> is waiting to join early.</span><button className="mt-btn primary" onClick={admit}>Let in</button></div>
            )}
            {early && !isStaff ? (
              knocking ? (
                <div className="mt-wait"><strong><span className="mt-dot" /> Waiting for the doctor to let you in…</strong><span>The clinic has been told you are here. You will join automatically. Keep this page open.</span><button className="mt-link" style={{ justifySelf: 'start' }} onClick={() => setKnocking(false)}>Cancel request</button></div>
              ) : (
                <>
                  <div className="mt-wait"><strong>Opens in {wait > 3600 ? `${Math.floor(wait / 3600)}h ${Math.floor((wait % 3600) / 60)}m` : clock(wait)}</strong><span>Your appointment is at {fmtTime(info.startsAt)}. Arrived early? Ask the doctor to let you in now.</span></div>
                  <button className="mt-btn primary big" onClick={askToJoin}>Ask to join now</button>
                </>
              )

            ) : blocked ? (
              <div className="mt-wait"><strong>{info.state === 'completed' ? 'This consultation has been completed' : info.state === 'cancelled' ? 'This appointment was cancelled' : info.state === 'replaced' ? 'This link has been replaced' : 'This consultation has ended'}</strong><span>Please contact the clinic on {CLINIC.phone}.</span></div>
            ) : (
              <button className="mt-btn primary big" onClick={join} disabled={phase === 'joining' || !info}>{phase === 'joining' ? 'Joining…' : isStaff ? 'Start consultation' : 'Join now'}</button>
            )}
            {error && <p className="mt-warn">{error}</p>}
            {info?.altLink && <p className="mt-muted small">Trouble joining? <a href={info.altLink} target="_blank" rel="noreferrer">{isGMeet ? 'Join on Google Meet instead' : 'Use the backup link'}</a></p>}
            <p className="mt-muted small">Private and secure: video goes directly between you and the clinic.</p>
          </div>
        </main>
      </div>
    );
  }

  return (
    <div className="mt-page mt-call">
      <header className="mt-top dark">
        <span className="mt-brand"><img src={IMG.logo} alt="" />{info?.title || 'Consultation'}</span>
        <span className="mt-timer">● {clock(Math.round((now - startedAt) / 1000))}</span>
      </header>
      <main className={`mt-grid n${Math.max(1, remoteList.length)}`}>
        {remoteList.length === 0 ? (
          <div className="mt-waiting">
            <div className="mt-pulse" />
            <h2>{isStaff ? 'Waiting for the patient to join…' : 'Waiting for the doctor to join…'}</h2>
            <p>{isStaff ? 'Share the link with the patient if they do not have it yet.' : 'Please stay on this page. The doctor will join shortly.'}</p>
            {isStaff && <button className="mt-btn" onClick={copyLink}>{copied ? 'Link copied' : 'Copy meeting link'}</button>}
          </div>
        ) : remoteList.map(([id, r]) => (
          <div key={id} className="mt-remote">
            <Video stream={r.stream} label={`${r.name}${r.role === 'host' ? ' · Woods Clinic' : ''}`} initial={r.name} off={r.cam === false} micOff={r.mic === false} />
            {r.state && r.state !== 'connected' && <span className="mt-state">{r.state === 'failed' ? 'Connection problem. Retrying…' : 'Connecting…'}</span>}
          </div>
        ))}
        <div className="mt-self"><Video stream={sharing ? screenRef.current : local} muted mirror={!sharing} label="You" initial={name || 'You'} off={!cam && !sharing} micOff={!mic} /></div>
      </main>
      {moved && (
        <div className="mt-knock floating" role="alert"><span>The doctor moved this consultation to {/meet\.google\.com/i.test(moved) ? 'Google Meet' : 'another link'}.</span><a className="mt-btn primary" href={moved} target="_blank" rel="noreferrer" onClick={() => setMoved('')}>Open</a></div>
      )}
      {knock && (
        <div className="mt-knock floating" role="status"><span><strong>{knock.name}</strong> is waiting to join.</span><button className="mt-btn primary" onClick={admit}>Let in</button></div>
      )}
      {chatOpen && (
        <aside className="mt-chat" aria-label="Chat">
          <div className="mt-chat-head"><strong>Chat</strong><button className="mt-x" onClick={() => setChatOpen(false)} aria-label="Close chat"><I n="close" size={20} /></button></div>
          <div className="mt-chat-list">
            {chat.length === 0 && <p className="mt-chat-empty">Messages and files (up to 15 MB) are sent directly to the people in this call and are not saved.</p>}
            {chat.map((m) => (
              <div key={m.id} className={`mt-msg${m.mine ? ' mine' : ''}`}>
                <span className="mt-msg-who">{m.name} · {new Date(m.at).toLocaleTimeString('en-IN', { hour: 'numeric', minute: '2-digit' })}</span>
                {m.file ? (
                  <span className="mt-msg-text mt-file">
                    {m.file.url && isImage(m.file.name) && <a href={m.file.url} download={m.file.name}><img src={m.file.url} alt={m.file.name} className="mt-file-img" /></a>}
                    <span className="mt-file-row">
                      <I n="file" size={20} />
                      <span className="mt-file-meta"><span className="mt-file-name">{m.file.name}</span><span className="mt-file-size">{fileSize(m.file.size)}{m.file.failed ? ' · not sent' : m.file.progress < 1 ? ` · ${m.mine ? 'sending' : 'receiving'} ${Math.round((m.file.progress || 0) * 100)}%` : ''}</span></span>
                      {m.file.url && (!m.mine || m.file.progress >= 1) && !m.file.failed && <a className="mt-file-dl" href={m.file.url} download={m.file.name} aria-label={`Download ${m.file.name}`}>Save</a>}
                    </span>
                    {m.file.progress < 1 && !m.file.failed && <span className="mt-file-bar"><span style={{ width: `${Math.round((m.file.progress || 0) * 100)}%` }} /></span>}
                  </span>
                ) : <span className="mt-msg-text">{m.text}</span>}
              </div>
            ))}
            <div ref={chatEnd} />
          </div>
          {error && <p className="mt-chat-err">{error}</p>}
          <form className="mt-chat-form" onSubmit={sendChat}>
            <input ref={fileInput} type="file" hidden multiple accept={ACCEPT} onChange={(e) => { sendFiles([...e.target.files]); e.target.value = ''; }} />
            <button type="button" className="mt-attach" onClick={() => fileInput.current?.click()} aria-label="Attach a file (up to 15 MB)" title="Attach a file (up to 15 MB)"><I n="attach" size={22} /></button>
            <input className="mt-input" value={draft} maxLength={1000} onChange={(e) => setDraft(e.target.value)} placeholder="Type a message" aria-label="Message" autoFocus />
            <button className="mt-send" disabled={!draft.trim()} aria-label="Send message"><I n="send" size={20} /></button>
          </form>
        </aside>
      )}
      <footer className="mt-bar">
        <button className={`mt-round${mic ? '' : ' off'}`} onClick={toggleMic} aria-label={mic ? 'Mute' : 'Unmute'} title={mic ? 'Mute' : 'Unmute'}><I n={mic ? 'mic' : 'micOff'} /></button>
        <button className={`mt-round${cam ? '' : ' off'}`} onClick={toggleCam} aria-label={cam ? 'Camera off' : 'Camera on'} title={cam ? 'Camera off' : 'Camera on'} disabled={!local?.getVideoTracks().length}><I n={cam ? 'cam' : 'camOff'} /></button>
        {navigator.mediaDevices?.getDisplayMedia && <button className={`mt-round hide-sm${sharing ? ' on' : ''}`} onClick={toggleShare} aria-label={sharing ? 'Stop sharing' : 'Share screen'} title={sharing ? 'Stop sharing' : 'Share screen'}><I n="screen" /></button>}
        {isStaff && <button className="mt-round" onClick={copyLink} aria-label="Copy meeting link" title="Copy meeting link"><I n={copied ? 'check' : 'link'} /></button>}
        <button className={`mt-round${chatOpen ? ' on' : ''}`} onClick={() => setChatOpen((o) => !o)} aria-label="Chat" title="Chat"><I n="chat" />{unread > 0 && <span className="mt-badge">{unread}</span>}</button>
        {isStaff && info?.altLink && <button className="mt-round" onClick={switchToBackup} aria-label={isGMeet ? 'Switch to Google Meet' : 'Switch to backup link'} title={isGMeet ? 'Switch everyone to Google Meet' : 'Switch everyone to the backup link'}><I n="out" /></button>}
        <button className="mt-round leave" onClick={leave} aria-label="Leave" title="Leave call"><I n="end" size={26} /></button>
      </footer>
      {info?.altLink && <a className="mt-backup" href={info.altLink} target="_blank" rel="noreferrer">{isGMeet ? 'Open in Google Meet' : 'Backup link'}</a>}
    </div>
  );
}
