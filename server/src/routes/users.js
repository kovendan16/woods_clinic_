import { Router } from 'express';
import { User, ROLES, PERMISSIONS } from '../models/User.js';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { unseal } from '../services/sealed.js';
import { importLimiter } from '../middleware/rateLimits.js';
import { PasswordReset } from '../models/PasswordReset.js';

const router = Router();
router.use(requireAuth, requirePermission('staff'));
// New and reset passwords (also inside CSV import rows) arrive encrypted.
router.use(unseal((b) => Boolean(b.password) || (Array.isArray(b.rows) && b.rows.some((r) => r?.password))));

function pickPermissions(p = {}) {
  return Object.fromEntries(PERMISSIONS.map((k) => [k, Boolean(p[k])]));
}

router.get('/', asyncHandler(async (req, res) => {
  const users = await User.find().sort({ role: 1, name: 1 });
  res.json({ items: users.map((u) => u.toPublic()) });
}));

/** Waiting "Forgot password?" requests from the staff login page. */
router.get('/reset-requests', asyncHandler(async (req, res) => {
  const list = await PasswordReset.find({ status: 'pending' }).sort({ createdAt: -1 }).limit(100)
    .populate('user', 'name email role active').lean();
  res.json({
    items: list.map((r) => ({
      id: String(r._id), userId: r.user ? String(r.user._id) : '', name: r.user?.name || '', email: r.user?.email || '', role: r.user?.role || '',
      matchedBy: r.matchedBy || '', who: r.who || '', note: r.note || '', device: r.device, ip: r.ip, at: r.createdAt
    }))
  });
}));

router.post('/reset-requests/:id/dismiss', asyncHandler(async (req, res) => {
  if (!/^[a-f0-9]{24}$/i.test(req.params.id)) throw new HttpError(404, 'Request not found.');
  await PasswordReset.updateOne({ _id: req.params.id, status: 'pending' }, { status: req.body?.done === true ? 'done' : 'dismissed', handledBy: req.user.name, handledAt: new Date() });
  res.json({ ok: true });
}));

router.post('/', asyncHandler(async (req, res) => {
  const { name, email, password, role, permissions } = req.body || {};
  if (!String(name || '').trim()) throw new HttpError(400, 'Please add a name.');
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(String(email || ''))) throw new HttpError(400, 'Please add a valid email.');
  if (String(password || '').length < 10) throw new HttpError(400, 'The first password needs at least 10 characters.');
  const r = ROLES.includes(role) ? role : 'receptionist';
  if (r === 'admin' && req.user.role !== 'admin') throw new HttpError(403, 'Only the admin can create another admin.');
  const user = new User({ name: String(name).trim(), email: String(email).toLowerCase().trim(), role: r, permissions: pickPermissions(permissions) });
  await user.setPassword(String(password));
  await user.save();
  res.status(201).json({ item: user.toPublic() });
}));

/**
 * Bulk create/update from a CSV the browser has already parsed into rows.
 * Rows are matched by email: existing accounts are updated, new ones created.
 * Fields left out of a row (or a blank password) leave the account unchanged.
 */
router.post('/import', importLimiter, asyncHandler(async (req, res) => {
  const rows = Array.isArray(req.body?.rows) ? req.body.rows : null;
  if (!rows || rows.length === 0) throw new HttpError(400, 'The file has no rows to import.');
  if (rows.length > 500) throw new HttpError(400, 'Import at most 500 rows at a time.');

  const isAdmin = req.user.role === 'admin';
  let created = 0;
  let updated = 0;
  const errors = [];
  const seen = new Set();

  for (const [i, row] of rows.entries()) {
    const line = Number(row?.line) || i + 2;
    const fail = (error) => errors.push({ line, error });
    const email = String(row?.email || '').toLowerCase().trim();
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email)) { fail('Missing or invalid email.'); continue; }
    if (seen.has(email)) { fail(`${email} appears more than once in the file.`); continue; }
    seen.add(email);

    const name = row.name === undefined ? undefined : String(row.name).trim().slice(0, 120);
    const role = row.role === undefined || row.role === '' ? undefined : String(row.role);
    if (role !== undefined && !ROLES.includes(role)) { fail(`Unknown role "${row.role}".`); continue; }
    const password = String(row.password || '');
    if (password && password.length < 10) { fail('Password needs at least 10 characters.'); continue; }
    const perms = row.permissions && typeof row.permissions === 'object' ? row.permissions : {};

    try {
      const user = await User.findOne({ email });
      if (user) {
        if ((user.role === 'admin' || role === 'admin') && !isAdmin) { fail('Only the admin can change admin accounts.'); continue; }
        const self = user._id.equals(req.user._id);
        if (self && ((role && role !== user.role) || row.active === false)) { fail('You cannot switch off or change the role of your own account.'); continue; }
        if (user.role === 'admin' && role && role !== 'admin') {
          const admins = await User.countDocuments({ role: 'admin', active: true });
          if (admins <= 1) { fail('The site needs at least one admin.'); continue; }
        }
        if (name) user.name = name;
        if (role) user.role = role;
        for (const k of PERMISSIONS) if (k in perms) user.permissions[k] = Boolean(perms[k]);
        if (typeof row.active === 'boolean') user.active = row.active;
        if (password) await user.setPassword(password);
        await user.save();
        updated += 1;
      } else {
        if (!name) { fail('New staff need a name.'); continue; }
        if (!password) { fail('New staff need a password (10+ characters).'); continue; }
        const r = role || 'receptionist';
        if (r === 'admin' && !isAdmin) { fail('Only the admin can create another admin.'); continue; }
        const nu = new User({ name, email, role: r, permissions: pickPermissions(perms), active: row.active !== false });
        await nu.setPassword(password);
        await nu.save();
        created += 1;
      }
    } catch (e) {
      fail(e.message);
    }
  }

  res.json({ created, updated, errors });
}));

router.patch('/:id',asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found.');
  const editingAdmin = user.role === 'admin' || req.body?.role === 'admin';
  if (editingAdmin && req.user.role !== 'admin') throw new HttpError(403, 'Only the admin can change admin accounts.');
  if (user._id.equals(req.user._id) && (req.body?.active === false || (req.body?.role && req.body.role !== user.role))) {
    throw new HttpError(400, 'You cannot switch off or change the role of your own account.');
  }
  const { name, role, permissions, active, password } = req.body || {};
  if (name !== undefined) user.name = String(name).trim().slice(0, 120);
  if (role !== undefined && ROLES.includes(role)) user.role = role;
  if (permissions !== undefined) user.permissions = pickPermissions(permissions);
  if (active !== undefined) user.active = Boolean(active);
  if (password) {
    if (String(password).length < 10) throw new HttpError(400, 'The password needs at least 10 characters.');
    await user.setPassword(String(password));
    user.failedLogins = 0; // a new password also unlocks the account
    user.lockedUntil = undefined;
  }
  await user.save();
  if (password) await PasswordReset.updateMany({ user: user._id, status: 'pending' }, { status: 'done', handledBy: req.user.name, handledAt: new Date() });
  res.json({ item: user.toPublic() });
}));

/** Remove several accounts at once. Skips your own account and protects the last admin. Body: { ids: [...] } */
router.post('/bulk-delete', asyncHandler(async (req, res) => {
  const ids = [...new Set((Array.isArray(req.body?.ids) ? req.body.ids : []).map(String))].filter((id) => /^[a-f0-9]{24}$/i.test(id));
  if (!ids.length) throw new HttpError(400, 'Select at least one account to remove.');
  const users = await User.find({ _id: { $in: ids } });
  const skipped = [];
  let deleted = 0;
  for (const u of users) {
    if (u._id.equals(req.user._id)) { skipped.push(`${u.name} (your own account)`); continue; }
    if (u.role === 'admin') {
      if (req.user.role !== 'admin') { skipped.push(`${u.name} (only the admin can remove an admin)`); continue; }
      if ((await User.countDocuments({ role: 'admin', active: true })) <= 1) { skipped.push(`${u.name} (the site needs at least one admin)`); continue; }
    }
    await u.deleteOne();
    deleted += 1;
  }
  res.json({ deleted, skipped });
}));

router.delete('/:id', asyncHandler(async (req, res) => {
  const user = await User.findById(req.params.id);
  if (!user) throw new HttpError(404, 'User not found.');
  if (user._id.equals(req.user._id)) throw new HttpError(400, 'You cannot remove your own account.');
  if (user.role === 'admin') {
    if (req.user.role !== 'admin') throw new HttpError(403, 'Only the admin can remove an admin.');
    const admins = await User.countDocuments({ role: 'admin', active: true });
    if (admins <= 1) throw new HttpError(400, 'The site needs at least one admin.');
  }
  await user.deleteOne();
  res.json({ ok: true });
}));

export default router;
