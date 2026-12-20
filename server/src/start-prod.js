// Production entry point. Sets NODE_ENV here instead of in the npm script,
// because `NODE_ENV=production node ...` does not work in Windows shells.
process.env.NODE_ENV = 'production';
await import('./index.js');
