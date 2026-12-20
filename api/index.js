/**
 * Vercel entry point: every /api request, the sitemap, robots.txt and page requests
 * (for their SEO tags) are handled by the same Express app as the normal server.
 * The app is loaded lazily so a setup problem (missing env value, missing package)
 * shows a clear message instead of a blank FUNCTION_INVOCATION_FAILED.
 */
let loading = null;

function load() {
  if (!loading) {
    loading = Promise.all([
      import('../server/src/app.js'),
      import('../server/src/config/db.js')
    ]).then(([a, d]) => ({ app: a.default, connectDB: d.connectDB }));
    loading.catch(() => { loading = null; });
  }
  return loading;
}

function fail(res, status, message) {
  res.statusCode = status;
  res.setHeader('Content-Type', 'application/json');
  res.setHeader('Cache-Control', 'no-store');
  res.end(JSON.stringify({ error: message }));
}

export default async function handler(req, res) {
  let mod;
  try {
    mod = await load();
  } catch (e) {
    console.error('[startup]', e);
    return fail(res, 500, `Server setup problem: ${e.message}`);
  }
  try {
    await mod.connectDB();
  } catch (e) {
    console.error('[db] could not connect:', e.message);
    return fail(res, 503, 'The database is not reachable right now. Check MONGODB_URI and Atlas Network Access (0.0.0.0/0).');
  }
  return mod.app(req, res);
}
