import { useEffect, useState } from 'react';

/**
 * "Install app" support. Chrome/Edge/Android fire `beforeinstallprompt` when the site can be installed;
 * we keep that event so a button can open the install dialog later. iPhone/iPad have no such event,
 * so there we show "Share → Add to Home Screen" instructions instead.
 */
let deferred = null;
const listeners = new Set();
const emit = () => listeners.forEach((fn) => fn());

export const isStandalone = () =>
  window.matchMedia?.('(display-mode: standalone)').matches || window.navigator.standalone === true;
export const isIOS = () =>
  /iphone|ipad|ipod/i.test(navigator.userAgent) || (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);

/** Call once at start-up, before React renders, so the event is never missed. */
export function captureInstallPrompt() {
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault(); // we show our own button instead of the browser's mini bar
    deferred = e;
    emit();
  });
  window.addEventListener('appinstalled', () => { deferred = null; emit(); });
}

/** { canInstall, ios, installed, install() } */
export function useInstall() {
  const [, force] = useState(0);
  useEffect(() => {
    const fn = () => force((n) => n + 1);
    listeners.add(fn);
    const mq = window.matchMedia?.('(display-mode: standalone)');
    mq?.addEventListener?.('change', fn);
    return () => { listeners.delete(fn); mq?.removeEventListener?.('change', fn); };
  }, []);
  const installed = isStandalone();
  const ios = !installed && isIOS();
  return {
    installed,
    ios,
    canInstall: !installed && (Boolean(deferred) || ios),
    async install() {
      if (!deferred) return 'unavailable';
      deferred.prompt();
      const { outcome } = await deferred.userChoice;
      deferred = null;
      emit();
      return outcome; // 'accepted' | 'dismissed'
    }
  };
}
