/**
 * One-time encrypted passwords ("sealed" request fields).
 *
 * The browser asks GET /api/auth/login-key for this server's RSA public key and a
 * single-use nonce, encrypts the secret fields (AES-256-GCM, with the AES key wrapped
 * by RSA-OAEP/SHA-256) and sends { sealed: { k, iv, c } } instead of the plain values.
 * The nonce sits inside the ciphertext and is deleted on first use, so a copied
 * request cannot be replayed. This hides passwords from DevTools, saved HAR files and
 * proxy logs; HTTPS is still what protects them on the network.
 *
 * Keys live in memory and change on each restart (a page open across a restart just
 * fetches a new key). Run a single server process, or nonces will not be shared.
 */
import crypto from 'node:crypto';
import { env } from '../config/env.js';

const NONCE_TTL_MS = 5 * 60 * 1000;
const MAX_NONCES = 10000;

const { publicKey, privateKey } = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
const publicKeyB64 = publicKey.export({ type: 'spki', format: 'der' }).toString('base64');
const nonces = new Map(); // nonce -> expiry time

export function issueChallenge() {
  const now = Date.now();
  if (nonces.size >= MAX_NONCES) for (const [n, exp] of nonces) if (exp < now) nonces.delete(n);
  if (nonces.size >= MAX_NONCES) nonces.delete(nonces.keys().next().value); // oldest
  const nonce = crypto.randomBytes(18).toString('base64url');
  nonces.set(nonce, now + NONCE_TTL_MS);
  return { publicKey: publicKeyB64, nonce, expiresIn: NONCE_TTL_MS / 1000, alg: 'RSA-OAEP-256+A256GCM' };
}

function open(sealed) {
  const k = Buffer.from(String(sealed.k || ''), 'base64');
  const iv = Buffer.from(String(sealed.iv || ''), 'base64');
  const c = Buffer.from(String(sealed.c || ''), 'base64');
  if (iv.length !== 12 || c.length < 17) throw new Error('bad envelope');
  const aesKey = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, k);
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(c.subarray(c.length - 16)); // WebCrypto puts the tag at the end
  const plain = Buffer.concat([decipher.update(c.subarray(0, c.length - 16)), decipher.final()]).toString('utf8');
  const { nonce, fields } = JSON.parse(plain);
  const exp = nonces.get(nonce);
  nonces.delete(nonce); // single use, even if expired
  if (!exp || exp < Date.now()) throw new Error('expired or reused nonce');
  if (!fields || typeof fields !== 'object') throw new Error('no fields');
  return fields;
}

/**
 * Express middleware: replaces req.body.sealed with the decrypted fields.
 * hasPlainSecret(body) says whether a request carries a password in plain text;
 * in production such requests are refused.
 */
export function unseal(hasPlainSecret) {
  return (req, res, next) => {
    const b = req.body || {};
    if (b.sealed) {
      try {
        const fields = open(b.sealed);
        const { sealed, ...rest } = b; // eslint-disable-line no-unused-vars
        req.body = { ...rest, ...fields };
        return next();
      } catch {
        return res.status(400).json({ error: 'Your sign-in form timed out. Please try again.', resealed: true });
      }
    }
    if (env.isProd && hasPlainSecret(b)) {
      return res.status(400).json({ error: 'Please refresh the page and try again (passwords must be sent encrypted).' });
    }
    return next();
  };
}
