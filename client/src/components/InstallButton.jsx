import { useEffect, useState } from 'react';
import Icon from './Icons.jsx';
import { useInstall } from './install.js';

/** "Install app" button. Hidden when the browser cannot install the site or it is already installed. */
export default function InstallButton({ className = 'btn btn-outline btn-sm', label = 'Install app', style }) {
  const { canInstall, ios, install } = useInstall();
  const [help, setHelp] = useState(false);
  if (!canInstall) return null;
  return (
    <>
      <button type="button" className={className} style={style} onClick={() => (ios ? setHelp(true) : install())}>
        <Icon name="download" size={16} />{label}
      </button>
      {help && <IOSHelp onClose={() => setHelp(false)} />}
    </>
  );
}

function IOSHelp({ onClose }) {
  useEffect(() => {
    const esc = (e) => { if (e.key === 'Escape') onClose(); };
    document.addEventListener('keydown', esc);
    return () => document.removeEventListener('keydown', esc);
  }, [onClose]);
  return (
    <div role="dialog" aria-modal="true" aria-label="Install Woods Clinic" onClick={onClose}
      style={{ position: 'fixed', inset: 0, zIndex: 120, background: 'rgba(10,25,15,.55)', display: 'flex', alignItems: 'flex-end', justifyContent: 'center', padding: 16 }}>
      <div onClick={(e) => e.stopPropagation()} className="card" style={{ width: 'min(420px, 100%)', padding: 22, color: 'var(--text)', textAlign: 'left' }}>
        <div className="row" style={{ gap: 12, flexWrap: 'nowrap' }}>
          <img src="/icons/icon-192.png" alt="" width="48" height="48" style={{ borderRadius: 12, flex: 'none' }} />
          <div><strong style={{ fontSize: 17 }}>Install Woods Clinic</strong><div className="small muted">Add it to your Home Screen like an app.</div></div>
        </div>
        <ol style={{ margin: '16px 0 0', paddingLeft: 20, display: 'grid', gap: 8, fontSize: 15 }}>
          <li>Tap the <strong>Share</strong> button <span aria-hidden="true">(□↑)</span> at the bottom of Safari.</li>
          <li>Scroll down and tap <strong>Add to Home Screen</strong>.</li>
          <li>Tap <strong>Add</strong>. Open Woods Clinic from your Home Screen.</li>
        </ol>
        <button type="button" className="btn btn-forest btn-sm" style={{ marginTop: 18, width: '100%' }} onClick={onClose}>Got it</button>
      </div>
    </div>
  );
}
