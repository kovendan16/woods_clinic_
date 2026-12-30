/** The Express app (routes and middleware). Started by index.js locally, or by api/index.js on Vercel. */
import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { asyncHandler, errorHandler, notFoundApi } from './middleware/errors.js';
import authRoutes from './routes/auth.js';
import appointmentRoutes from './routes/appointments.js';
import postRoutes from './routes/posts.js';
import categoryRoutes from './routes/categories.js';
import userRoutes from './routes/users.js';
import settingRoutes from './routes/settings.js';
import uploadRoutes from './routes/uploads.js';
import adminRoutes from './routes/admin.js';
import bookingFormRoutes from './routes/bookingForm.js';
import notificationRoutes from './routes/notifications.js';
import meetRoutes from './routes/meet.js';
import reviewRoutes from './routes/reviews.js';
import seoRoutes from './routes/seo.js';
import { renderShell } from './services/htmlShell.js';
import { blockInjection, securityHeaders } from './middleware/security.js';
import { apiLimiter, writeLimiter, meetTrafficLimiter } from './middleware/rateLimits.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    // The admin can add custom scripts (Analytics etc.), so the CSP is left to the host.
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false,
    // YouTube embeds need to know which site they are on (error 153 otherwise).
    // This sends only the site address to other sites, never full page URLs.
    referrerPolicy: { policy: 'strict-origin-when-cross-origin' }
  })
);
app.use(securityHeaders);
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
app.use('/api', apiLimiter, meetTrafficLimiter, writeLimiter, blockInjection);
if (!env.isProd) app.use(morgan('dev'));

// Simple CSRF guard: state-changing API calls must be JSON or multipart from our own pages.
app.use('/api', (req, res, next) => {
  if (['GET', 'HEAD', 'OPTIONS'].includes(req.method)) return next();
  const type = req.headers['content-type'] || '';
  if (type.startsWith('application/json') || type.startsWith('multipart/form-data') || !req.headers['content-length'] || req.headers['content-length'] === '0') {
    return next();
  }
  return res.status(415).json({ error: 'Unsupported request.' });
});

app.get('/api/health', (req, res) => res.json({ ok: true }));
app.use('/api/auth', authRoutes);
app.use('/api/appointments', appointmentRoutes);
app.use('/api/posts', postRoutes);
app.use('/api/categories', categoryRoutes);
app.use('/api/users', userRoutes);
app.use('/api/settings', settingRoutes);
app.use('/api/uploads', uploadRoutes);
app.use('/api/admin', adminRoutes);
app.use('/api/booking-form', bookingFormRoutes);
app.use('/api/notifications', notificationRoutes);
app.use('/api/meet', meetRoutes);
app.use('/api/reviews', reviewRoutes);
app.use('/api', notFoundApi);

// sitemap.xml and robots.txt (built from the database and blog folder)
app.use(seoRoutes);

// The React app (after `npm run build` in /client). On Vercel the files are served by Vercel
// itself and only page requests reach this app, to get the right title and SEO tags.
if (fs.existsSync(env.shellFile)) {
  // The service worker and manifest must always be fresh, or app updates would never reach phones.
  app.get(['/sw.js', '/manifest.webmanifest'], (req, res, next) => { res.set('Cache-Control', 'no-cache'); next(); });
  app.use(express.static(env.clientDist, { index: false, maxAge: env.isProd ? '7d' : 0, setHeaders: (res, file) => { if (/[\\/](sw\.js|manifest\.webmanifest)$/.test(file)) res.set('Cache-Control', 'no-cache'); } }));
  app.get('*', asyncHandler(renderShell));
} else {
  app.get('/', (req, res) => res.type('text').send('API is running. Start the React app in /client with `npm run dev`.'));
}

app.use(errorHandler);

export default app;
