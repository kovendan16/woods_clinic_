import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const here = path.dirname(fileURLToPath(import.meta.url));
export const SERVER_ROOT = path.resolve(here, '..', '..');

export const env = {
  port: Number(process.env.PORT) || 5000,
  isProd: process.env.NODE_ENV === 'production',
  siteUrl: (process.env.SITE_URL || 'http://localhost:5173').replace(/\/+$/, ''),
  clientOrigin: process.env.CLIENT_ORIGIN || 'http://localhost:5173',
  mongoUri: process.env.MONGODB_URI || 'mongodb://127.0.0.1:27017/woods-clinic',
  jwtSecret: process.env.JWT_SECRET || '',
  jwtDays: Number(process.env.JWT_EXPIRES_DAYS) || 7,
  blogDir: process.env.BLOG_DIR ? path.resolve(process.env.BLOG_DIR) : path.join(SERVER_ROOT, 'content', 'blog'),
  // Private patient files (never served statically). Use a persistent disk in production.
  filesDir: process.env.FILES_DIR ? path.resolve(process.env.FILES_DIR) : path.join(SERVER_ROOT, 'storage', 'appointment-files'),
  clientDist: path.resolve(SERVER_ROOT, '..', 'client', 'dist'),
  // The page template. On Vercel the build renames index.html to _shell.html so every page goes through the server.
  get shellFile() {
    const dir = path.resolve(SERVER_ROOT, '..', 'client', 'dist');
    return fs.existsSync(path.join(dir, '_shell.html')) ? path.join(dir, '_shell.html') : path.join(dir, 'index.html');
  },
  cloudinary: {
    cloudName: process.env.CLOUDINARY_CLOUD_NAME,
    apiKey: process.env.CLOUDINARY_API_KEY,
    apiSecret: process.env.CLOUDINARY_API_SECRET,
    folder: process.env.CLOUDINARY_FOLDER || 'woods-clinic'
  },
  smtp: {
    host: process.env.SMTP_HOST,
    port: Number(process.env.SMTP_PORT) || 587,
    user: process.env.SMTP_USER,
    pass: process.env.SMTP_PASS,
    from: process.env.MAIL_FROM || 'Woods Clinic <no-reply@woodsclinic.online>'
  }
};

if (!env.jwtSecret || env.jwtSecret.length < 32) {
  if (env.isProd) {
    throw new Error('JWT_SECRET must be set to a random string of at least 32 characters.');
  }
  console.warn('[warn] JWT_SECRET is missing or short. Set a long random value in .env before going live.');
  if (!env.jwtSecret) env.jwtSecret = 'dev-only-secret-change-me-dev-only-secret';
}
