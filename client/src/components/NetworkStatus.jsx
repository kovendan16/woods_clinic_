import { useEffect, useRef, useState } from 'react';

/**
 * Shows a toast when the internet connection drops ("You are offline"),
 * and a short "Back online" toast when it returns. Used on the website and the admin panel.
 */
export default function NetworkStatus() {
  const [online, setOnline] = useState(() => (typeof navigator === 'undefined' ? true : navigator.onLine));
  const [showBack, setShowBack] = useState(false);
  const timer = useRef(null);

  useEffect(() => {
    const goOffline = () => { clearTimeout(timer.current); setShowBack(false); setOnline(false); };
    const goOnline = () => {
      setOnline(true); setShowBack(true);
      clearTimeout(timer.current);
      timer.current = setTimeout(() => setShowBack(false), 3000);
    };
    window.addEventListener('offline', goOffline);
    window.addEventListener('online', goOnline);
    return () => { window.removeEventListener('offline', goOffline); window.removeEventListener('online', goOnline); clearTimeout(timer.current); };
  }, []);

  if (online && !showBack) return null;
  return (
    <div className={`net-toast ${online ? 'is-online' : 'is-offline'}`} role="status" aria-live="assertive">
      <span className="net-dot" aria-hidden="true" />
      <span className="net-text">
        <strong>{online ? 'Back online' : 'You are offline'}</strong>
        <span>{online ? 'Your connection is restored.' : 'Check your internet connection. We will reconnect automatically.'}</span>
      </span>
    </div>
  );
}
