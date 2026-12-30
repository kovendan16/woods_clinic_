/**
 * API rate limits.
 *
 * On Vercel each request may run on a different copy of the server, so counts kept in memory
 * reset all the time. The limits that protect sign-in, bookings, uploads and imports therefore
 * keep their counts in MongoDB (collection "ratelimits", cleaned up automatically).
 * The general limit for the whole API stays in memory: it is cheap and still stops floods
 * that reach the same copy.
 */
import mongoose from 'mongoose';
import rateLimit from 'express-rate-limit';

/** express-rate-limit store that counts in MongoDB, so every server copy shares the same count. */
class MongoStore {
  constructor(name) {
    this.name = name;
    this.localKeys = false;
    // Tells express-rate-limit each limit has its own counts, so two limits on one request (e.g. "write"
    // and "login") are not reported as the same count going up twice (ERR_ERL_DOUBLE_COUNT).
    this.prefix = `${name}:`;
  }

  init(options) { this.windowMs = options.windowMs; }

  col() {
    const db = mongoose.connection.db;
    if (!db) throw new Error('database not connected');
    const c = db.collection('ratelimits');
    if (!MongoStore.indexed) {
      MongoStore.indexed = true;
      c.createIndex({ resetAt: 1 }, { expireAfterSeconds: 60 }).catch(() => { MongoStore.indexed = false; });
    }
    return c;
  }

  id(key) { return `${this.name}:${key}`; }

  async increment(key) {
    const c = this.col();
    const now = new Date();
    const _id = this.id(key);
    let doc = await c.findOneAndUpdate({ _id, resetAt: { $gt: now } }, { $inc: { hits: 1 } }, { returnDocument: 'after' });
    if (!doc) {
      // No count yet, or the window is over: start a new one.
      doc = { hits: 1, resetAt: new Date(now.getTime() + this.windowMs) };
      await c.updateOne({ _id }, { $set: doc }, { upsert: true });
    }
    return { totalHits: doc.hits, resetTime: doc.resetAt };
  }

  async decrement(key) { await this.col().updateOne({ _id: this.id(key) }, { $inc: { hits: -1 } }); }

  async resetKey(key) { await this.col().deleteOne({ _id: this.id(key) }); }
}

/**
 * A rate limit. name: a short unique id (counts are kept per name and visitor IP).
 * shared: keep the count in MongoDB (default). If the database cannot be reached the request
 * is let through rather than blocking the site.
 */
export function limiter({ name, minutes = 15, limit, message, shared = true, skip, onlyFailures = false }) {
  return rateLimit({
    windowMs: minutes * 60 * 1000,
    limit,
    standardHeaders: 'draft-7',
    legacyHeaders: false,
    passOnStoreError: true,
    skip,
    skipSuccessfulRequests: onlyFailures, // count only answers with an error (e.g. a wrong password)
    store: shared ? new MongoStore(name) : undefined,
    message: { error: message || 'Too many requests. Please wait a few minutes and try again.' }
  });
}

// Video rooms poll the API about once a second during a call; they have their own, higher limit.
const isMeetTraffic = (req) => /^\/meet\/[\w-]+\/(poll|signal)$/.test(req.path);

/** General limit for every API call from one IP address (in memory, see above). */
export const apiLimiter = limiter({
  name: 'api', limit: 1500, shared: false,
  skip: (req) => req.path === '/health' || req.path === '/notifications/stream' || isMeetTraffic(req)
});

/** Video call signalling: one call polls about 1000 times in 15 minutes. */
export const meetTrafficLimiter = limiter({
  name: 'meet', limit: 4000, shared: false, skip: (req) => !isMeetTraffic(req),
  message: 'Too many requests from this connection. Please rejoin the call in a few minutes.'
});

/**
 * Every request that changes something (save, delete, send) from one IP address, counted in MongoDB so
 * it holds on Vercel too. Plenty for a busy day at reception; stops scripts hammering the API.
 * Video-call traffic and the admin sign-in check have their own limits.
 */
const READ = new Set(['GET', 'HEAD', 'OPTIONS']);
export const writeLimiter = limiter({
  name: 'write', limit: 300,
  skip: (req) => READ.has(req.method) || isMeetTraffic(req) || req.path === '/auth/admin/login/status',
  message: 'Too many changes in a short time. Please wait a few minutes and try again.'
});

/** Sign-in: at most 5 wrong tries per IP address in 15 minutes (a correct sign-in does not count). */
export const loginLimiter = limiter({ name: 'login', limit: 5, onlyFailures: true, message: 'Too many wrong sign-in attempts. Please wait 15 minutes and try again.' });
/** Opening and answering the admin approval email link. */
export const approveLimiter = limiter({ name: 'approve', limit: 20, message: 'Too many requests. Please wait 15 minutes and try again.' });
export const loginKeyLimiter = limiter({ name: 'loginkey', limit: 120, message: 'Too many requests. Please wait a few minutes.' });
export const bookingLimiter = limiter({ name: 'booking', minutes: 60, limit: 10, message: 'Too many requests. Please call or WhatsApp the clinic instead.' });
export const joinLimiter = limiter({ name: 'join', limit: 60, message: 'Too many attempts. Please wait a few minutes and try again.' });
export const uploadLimiter = limiter({ name: 'upload', limit: 40, message: 'Too many uploads. Please wait a few minutes and try again.' });
export const importLimiter = limiter({ name: 'import', minutes: 60, limit: 20, message: 'Too many imports. Please wait a while and try again.' });
export const statusLimiter = limiter({ name: 'status', limit: 600, message: 'Too many requests. Please sign in again in a few minutes.' });
export const passwordLimiter = limiter({ name: 'password', limit: 10, message: 'Too many password attempts. Please wait 15 minutes and try again.' });
export const forgotLimiter = limiter({ name: 'forgot', minutes: 60, limit: 5, message: 'Too many requests. Please wait an hour, or call the clinic admin.' });
