// After the client build on Vercel: rename index.html to _shell.html so no page is served as a
// plain static file. Every page then goes through the server, which adds the right title,
// SEO tags, FAQ markup and the admin's custom code (see server/src/services/htmlShell.js).
import fs from 'node:fs';
const from = 'client/dist/index.html';
const to = 'client/dist/_shell.html';
if (fs.existsSync(from)) { fs.renameSync(from, to); console.log('[vercel] page template ready: client/dist/_shell.html'); }
else if (!fs.existsSync(to)) { console.error('[vercel] client/dist/index.html is missing: did the client build run?'); process.exit(1); }
