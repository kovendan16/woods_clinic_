import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

// In development the React app runs on :5173 and forwards API calls to Express on :5000.
export default defineConfig({
  plugins: [react()],
  // Patient file upload limit shown in the admin: Vercel accepts about 4.5 MB per upload.
  define: { __FILE_MAX_MB__: JSON.stringify(Number(process.env.FILE_MAX_MB) || (process.env.VERCEL ? 4 : 12)) },
  server: {
    port: 5173,
    proxy: {
      '/api': 'http://localhost:5000',
      '/sitemap.xml': 'http://localhost:5000',
      '/robots.txt': 'http://localhost:5000'
    }
  }
});
