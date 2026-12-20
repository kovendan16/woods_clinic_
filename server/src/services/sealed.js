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
 * The key pair and the one-time nonces are kept in MongoDB, so every server copy
 * (several at once on Vercel) uses the same key and a nonce works only once overall.
 */
import crypto from 'node:crypto';
import mongoose from 'mongoose';
import { env } from '../config/env.js';

const NONCE_TTL_MS = 5 * 60 * 1000;

let keysP = null;
function keys() {
  if (!keysP) {
    keysP = (async () => {
      const col = mongoose.connection.db.collection('appkeys');
      let doc = await col.findOne({ _id: 'login-rsa' });
      if (!doc) {
        const kp = crypto.generateKeyPairSync('rsa', { modulusLength: 2048 });
        doc = {
          _id: 'login-rsa',
          publicKey: kp.publicKey.export({ type: 'spki', format: 'der' }).toString('base64'),
          privateKey: kp.privateKey.export({ type: 'pkcs8', format: 'pem' }),
          createdAt: new Date()
        };
        try { await col.insertOne(doc); } catch { doc = await col.findOne({ _id: 'login-rsa' }); } // another copy made it first
      }
      return { publicKeyB64: doc.publicKey, privateKey: crypto.createPrivateKey(doc.privateKey) };
    })().catch((e) => { keysP = null; throw e; });
  }
  return keysP;
}

let indexed = false;
const nonceCol = () => {
  const col = mongoose.connection.db.collection('loginnonces');
  if (!indexed) { indexed = true; col.createIndex({ exp: 1 }, { expireAfterSeconds: 0 }).catch(() => { indexed = false; }); }
  return col;
};

export async function issueChallenge() {
  const { publicKeyB64 } = await keys();
  const nonce = crypto.randomBytes(18).toString('base64url');
  await nonceCol().insertOne({ _id: nonce, exp: new Date(Date.now() + NONCE_TTL_MS) });
  return { publicKey: publicKeyB64, nonce, expiresIn: NONCE_TTL_MS / 1000, alg: 'RSA-OAEP-256+A256GCM' };
}

async function open(sealed) {
  const { privateKey } = await keys();
  const k = Buffer.from(String(sealed.k || ''), 'base64');
  const iv = Buffer.from(String(sealed.iv || ''), 'base64');
  const c = Buffer.from(String(sealed.c || ''), 'base64');
  if (iv.length !== 12 || c.length < 17) throw new Error('bad envelope');
  const aesKey = crypto.privateDecrypt({ key: privateKey, padding: crypto.constants.RSA_PKCS1_OAEP_PADDING, oaepHash: 'sha256' }, k);
  const decipher = crypto.createDecipheriv('aes-256-gcm', aesKey, iv);
  decipher.setAuthTag(c.subarray(c.length - 16)); // WebCrypto puts the tag at the end
  const plain = Buffer.concat([decipher.update(c.subarray(0, c.length - 16)), decipher.final()]).toString('utf8');
  const { nonce, fields } = JSON.parse(plain);
  const used = await nonceCol().findOneAndDelete({ _id: String(nonce) }); // single use, even if expired
  const exp = used?.exp || used?.value?.exp; // driver 6 returns the document, older drivers { value }
  if (!exp || new Date(exp).getTime() < Date.now()) throw new Error('expired or reused nonce');
  if (!fields || typeof fields !== 'object') throw new Error('no fields');
  return fields;
}

/**
 * Express middleware: replaces req.body.sealed with the decrypted fields.
 * hasPlainSecret(body) says whether a request carries a password in plain text;
 * in production such requests are refused.
 */
export function unseal(hasPlainSecret) {
  return async (req, res, next) => {
    const b = req.body || {};
    if (b.sealed) {
      try {
        const fields = await open(b.sealed);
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
