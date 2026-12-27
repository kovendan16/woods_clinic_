import { Router } from 'express';
import multer from 'multer';
import { asyncHandler, HttpError } from '../middleware/errors.js';
import { requireAuth, requirePermission } from '../middleware/auth.js';
import { cloudinaryReady, uploadBuffer, deleteImage } from '../config/cloudinary.js';
import { env } from '../config/env.js';
import { uploadLimiter } from '../middleware/rateLimits.js';
import { checkImage } from '../services/fileCheck.js';

const router = Router();

const ALLOWED = ['image/jpeg', 'image/png', 'image/webp', 'image/gif', 'image/avif'];
const upload = multer({
  storage: multer.memoryStorage(),
  limits: { fileSize: (process.env.VERCEL ? 4 : 5) * 1024 * 1024, files: 1 }, // Vercel accepts about 4.5 MB per request
  fileFilter: (req, file, cb) => (ALLOWED.includes(file.mimetype) ? cb(null, true) : cb(new HttpError(400, 'Please upload a JPG, PNG, WebP, GIF or AVIF image.')))
});

router.use(requireAuth, requirePermission('blog'));

router.post('/image', uploadLimiter, upload.single('image'), asyncHandler(async (req, res) => {
  if (!cloudinaryReady) throw new HttpError(503, 'Image uploads are not set up yet (Cloudinary keys missing).');
  if (!req.file) throw new HttpError(400, 'Please choose an image.');
  checkImage(req.file.buffer); // the real contents, not just the type the browser reported
  const folder = `${env.cloudinary.folder}/${req.query.folder === 'site' ? 'site' : 'blog'}`;
  const r = await uploadBuffer(req.file.buffer, { folder });
  res.status(201).json({ url: r.secure_url, publicId: r.public_id, width: r.width, height: r.height });
}));

router.delete('/image', asyncHandler(async (req, res) => {
  if (!cloudinaryReady) throw new HttpError(503, 'Cloudinary is not set up.');
  const publicId = String(req.body?.publicId || '');
  if (!publicId.startsWith(`${env.cloudinary.folder}/`)) throw new HttpError(400, 'Unknown image.');
  await deleteImage(publicId);
  res.json({ ok: true });
}));

export default router;
