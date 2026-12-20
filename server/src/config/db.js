import mongoose from 'mongoose';
import { env } from './env.js';

let connecting = null;

/** Connects once and reuses the connection (important on Vercel, where the app is started many times). */
export function connectDB() {
  if (mongoose.connection.readyState === 1) return Promise.resolve();
  if (!connecting) {
    mongoose.set('strictQuery', true);
    connecting = mongoose
      .connect(env.mongoUri, { serverSelectionTimeoutMS: 10000, maxPoolSize: 10 })
      .then(async () => {
        console.log('[db] connected to MongoDB');
        const { ensureAdmin } = await import('../bootstrap.js');
        await ensureAdmin().catch((e) => console.error('[setup]', e.message));
      })
      .catch((e) => { connecting = null; throw e; });
  }
  return connecting;
}
