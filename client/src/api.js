const b64 = (buf) => btoa(String.fromCharCode(...new Uint8Array(buf)));
const unb64 = (s) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));

/**
 * Encrypts the named fields of a request body (passwords) so they never travel or show
 * in DevTools as plain text: AES-256-GCM with a fresh key, that key wrapped with the
 * server's RSA-OAEP public key, plus a single-use nonce from the server (no replay).
 * Without WebCrypto (plain http on a LAN address) the body is sent as it is.
 */
async function sealFields(body, fields) {
  const secret = Object.fromEntries(fields.filter((k) => body[k] !== undefined && body[k] !== '').map((k) => [k, body[k]]));
  if (!Object.keys(secret).length || !globalThis.crypto?.subtle) return body;
  const ch = await fetch('/api/auth/login-key', { credentials: 'include', cache: 'no-store' }).then((r) => (r.ok ? r.json() : Promise.reject(new Error('Could not start a secure sign-in. Please try again.'))));
  const subtle = globalThis.crypto.subtle;
  const rsa = await subtle.importKey('spki', unb64(ch.publicKey), { name: 'RSA-OAEP', hash: 'SHA-256' }, false, ['encrypt']);
  const aes = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt']);
  const iv = globalThis.crypto.getRandomValues(new Uint8Array(12));
  const c = await subtle.encrypt({ name: 'AES-GCM', iv }, aes, new TextEncoder().encode(JSON.stringify({ nonce: ch.nonce, fields: secret })));
  const k = await subtle.encrypt({ name: 'RSA-OAEP' }, rsa, await subtle.exportKey('raw', aes));
  const rest = Object.fromEntries(Object.entries(body).filter(([key]) => !(key in secret)));
  return { ...rest, sealed: { k: b64(k), iv: b64(iv), c: b64(c) } };
}

/** Small fetch wrapper. Sends cookies; throws Error(message) on failure. seal: body fields to encrypt. */
export async function api(path, { method = 'GET', body, form, seal } = {}) {
  if (seal && body) body = await sealFields(body, seal);
  const opts = { method, credentials: 'include', headers: {} };
  if (form) {
    opts.body = form;
  } else if (body !== undefined) {
    opts.headers['Content-Type'] = 'application/json';
    opts.body = JSON.stringify(body);
  }
  const res = await fetch(`/api${path}`, opts);
  let data = null;
  try {
    data = await res.json();
  } catch {
    data = null;
  }
  if (!res.ok) {
    const err = new Error(data?.error || `Request failed (${res.status})`);
    err.status = res.status;
    err.data = data;
    throw err;
  }
  return data;
}

export const formatDate = (iso) => {
  if (!iso) return '';
  const d = new Date(iso.length === 10 ? `${iso}T00:00:00` : iso);
  return Number.isNaN(d.getTime()) ? iso : d.toLocaleDateString('en-GB', { day: '2-digit', month: 'short', year: 'numeric' });
};

export const slugify = (t) => String(t || '').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 90);
