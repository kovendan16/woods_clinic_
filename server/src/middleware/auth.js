import jwt from 'jsonwebtoken';
import { env } from '../config/env.js';
import { User } from '../models/User.js';

export const COOKIE_NAME = 'wc_session';

export function issueSession(res, user) {
  const token = jwt.sign({ sub: user._id.toString(), role: user.role }, env.jwtSecret, {
    expiresIn: `${env.jwtDays}d`
  });
  res.cookie(COOKIE_NAME, token, {
    httpOnly: true,
    secure: env.isProd,
    sameSite: 'lax',
    maxAge: env.jwtDays * 24 * 60 * 60 * 1000,
    path: '/'
  });
}

export function clearSession(res) {
  res.clearCookie(COOKIE_NAME, { httpOnly: true, secure: env.isProd, sameSite: 'lax', path: '/' });
}

/** Loads the signed-in user into req.user, or answers 401. */
export async function requireAuth(req, res, next) {
  try {
    const token = req.cookies?.[COOKIE_NAME];
    if (!token) return res.status(401).json({ error: 'Please sign in.' });
    const payload = jwt.verify(token, env.jwtSecret);
    const user = await User.findById(payload.sub);
    if (!user || !user.active) {
      clearSession(res);
      return res.status(401).json({ error: 'Your account is not active.' });
    }
    req.user = user;
    next();
  } catch {
    clearSession(res);
    return res.status(401).json({ error: 'Your session has ended. Please sign in again.' });
  }
}

export function requireAdmin(req, res, next) {
  if (req.user?.role !== 'admin') return res.status(403).json({ error: 'Only the admin can do this.' });
  next();
}

export function requirePermission(permission) {
  return (req, res, next) => {
    if (!req.user?.can(permission)) {
      return res.status(403).json({ error: 'You do not have permission for this.' });
    }
    next();
  };
}
