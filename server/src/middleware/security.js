/**
 * Request guards that run before every route.
 *
 * Injection: this site uses MongoDB, not SQL. The way to "inject" into MongoDB is to send an
 * object such as { "email": { "$ne": "" } } where text is expected, so that a query matches
 * every record. Any request whose body, query or URL contains keys starting with "$"
 * (MongoDB operators) or "__proto__"/"constructor"/"prototype" (prototype pollution) is refused.
 */
import { HttpError } from './errors.js';
import { env } from '../config/env.js';

const BAD_KEY = /^\$|^(__proto__|constructor|prototype)$/;
const MAX_DEPTH = 20;

function findBadKey(value, depth = 0) {
  if (depth > MAX_DEPTH) return 'nesting too deep';
  if (Array.isArray(value)) {
    for (const v of value) { const bad = findBadKey(v, depth + 1); if (bad) return bad; }
    return null;
  }
  if (value && typeof value === 'object') {
    for (const k of Object.keys(value)) {
      if (BAD_KEY.test(k)) return k;
      const bad = findBadKey(value[k], depth + 1);
      if (bad) return bad;
    }
  }
  return null;
}

/** Refuses requests that carry MongoDB operators or prototype keys. */
export function blockInjection(req, res, next) {
  const bad = findBadKey(req.body) || findBadKey(req.query) || findBadKey(req.params);
  if (bad) return next(new HttpError(400, 'Invalid request.'));
  // Express turns ?a[b]=1 into objects; text fields should never arrive as objects in the URL.
  for (const v of Object.values(req.query || {})) {
    if (v && typeof v === 'object' && !Array.isArray(v)) return next(new HttpError(400, 'Invalid request.'));
  }
  return next();
}

/**
 * Extra browser protection headers.
 * Pages: a Content Security Policy that blocks plugins (object/embed), changing the page's base
 * address (a common XSS trick) and other sites framing our pages (clickjacking). Scripts are not
 * restricted because the admin can add analytics code in SEO settings.
 * API: JSON answers can never run as a page.
 */
export function securityHeaders(req, res, next) {
  res.setHeader('Permissions-Policy', 'camera=(self), microphone=(self), display-capture=(self), geolocation=(), payment=(), usb=()');
  if (req.path.startsWith('/api/')) {
    res.setHeader('Content-Security-Policy', "default-src 'none'; frame-ancestors 'none'");
  } else {
    res.setHeader('Content-Security-Policy', `object-src 'none'; base-uri 'self'; frame-ancestors 'self'; form-action 'self'${env.isProd ? '; upgrade-insecure-requests' : ''}`);
  }
  next();
}

const TAG_RX = /<\/?[a-z!?][^>]*>/gi;
/** Removes HTML tags from plain text a visitor typed (names, reasons). React shows text safely anyway; this is a second layer. */
export const stripTags = (s) => String(s ?? '').replace(TAG_RX, '').replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
