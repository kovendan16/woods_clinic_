/**
 * Vercel entry point: every /api request, the sitemap, robots.txt and page requests
 * (for their SEO tags) are handled by the same Express app as the normal server.
 */
import app from '../server/src/app.js';
import { connectDB } from '../server/src/config/db.js';

export default async function handler(req, res) {
  try {
    await connectDB();
  } catch (e) {
    console.error('[db] could not connect:', e.message);
    res.statusCode = 503;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: 'The database is not reachable right now. Please try again in a minute.' }));
    return;
  }
  return app(req, res);
}
