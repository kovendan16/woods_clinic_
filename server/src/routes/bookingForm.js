import { Router } from 'express';
import { asyncHandler } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { CUSTOM_TYPES, DEFAULT_FORM, getBookingForm, saveBookingForm } from '../models/FormConfig.js';

const router = Router();

/** Public: the website reads this to draw the booking form. */
router.get('/', asyncHandler(async (req, res) => {
  res.json({ form: await getBookingForm() });
}));

router.put('/', requireAuth, requirePermission('settings'), asyncHandler(async (req, res) => {
  res.json({ form: await saveBookingForm(req.body?.form) });
}));

router.get('/defaults', requireAuth, requirePermission('settings'), (req, res) => {
  res.json({ form: DEFAULT_FORM, customTypes: CUSTOM_TYPES });
});

export default router;
