import express from 'express';
import fs from 'node:fs';
import path from 'node:path';
import helmet from 'helmet';
import cors from 'cors';
import cookieParser from 'cookie-parser';
import morgan from 'morgan';
import { env } from './config/env.js';
import { connectDB } from './config/db.js';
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
import seoRoutes from './routes/seo.js';
import { renderShell } from './services/htmlShell.js';

const app = express();
app.set('trust proxy', 1);

app.use(
  helmet({
    // The admin can add custom scripts (Analytics etc.), so the CSP is left to the host.
    contentSecurityPolicy: false,
    crossOriginEmbedderPolicy: false
  })
);
app.use(cors({ origin: env.clientOrigin, credentials: true }));
app.use(express.json({ limit: '1mb' }));
app.use(cookieParser());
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
app.use('/api', notFoundApi);

// sitemap.xml and robots.txt (built from the database and blog folder)
app.use(seoRoutes);

// The React app (after `npm run build` in /client)
if (fs.existsSync(path.join(env.clientDist, 'index.html'))) {
  // The service worker and manifest must always be fresh, or app updates would never reach phones.
  app.get(['/sw.js', '/manifest.webmanifest'], (req, res, next) => { res.set('Cache-Control', 'no-cache'); next(); });
  app.use(express.static(env.clientDist, { index: false, maxAge: env.isProd ? '7d' : 0, setHeaders: (res, file) => { if (/[\\/](sw\.js|manifest\.webmanifest)$/.test(file)) res.set('Cache-Control', 'no-cache'); } }));
  app.get('*', asyncHandler(renderShell));
} else {
  app.get('/', (req, res) => res.type('text').send('API is running. Start the React app in /client with `npm run dev`.'));
}

app.use(errorHandler);

connectDB()
  .then(() => {
    app.listen(env.port, () => console.log(`[server] http://localhost:${env.port}`));
  })
  .catch((err) => {
    console.error('[db] could not connect:', err.message);
    process.exit(1);
  });

export default app;
