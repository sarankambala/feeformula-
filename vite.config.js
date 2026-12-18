import fs from 'node:fs';
import path from 'node:path';
import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';
import tailwindcss from '@tailwindcss/vite';

/**
 * Local dev middleware for /api/reviews so cross-browser review sync
 * works locally using Data/reviews.json during `npm run dev`.
 */
function localReviewsPlugin() {
  const filePath = path.resolve(process.cwd(), 'Data', 'reviews.json');

  const readLocal = () => {
    try {
      if (!fs.existsSync(filePath)) return {};
      return JSON.parse(fs.readFileSync(filePath, 'utf8'));
    } catch {
      return {};
    }
  };

  const writeLocal = (data) => {
    fs.mkdirSync(path.dirname(filePath), { recursive: true });
    fs.writeFileSync(filePath, JSON.stringify(data, null, 2));
  };

  return {
    name: 'local-reviews-api',
    configureServer(server) {
      server.middlewares.use('/api/reviews', (req, res, next) => {
        res.setHeader('Content-Type', 'application/json');
        if (req.method === 'GET') {
          res.end(JSON.stringify({ synced: true, reviews: readLocal() }));
          return;
        }
        if (req.method === 'POST') {
          let body = '';
          req.on('data', (chunk) => {
            body += chunk;
          });
          req.on('end', () => {
            try {
              const parsed = JSON.parse(body || '{}');
              const existing = readLocal();
              const merged = { ...existing, ...(parsed.reviews || {}) };
              writeLocal(merged);
              res.end(JSON.stringify({ synced: true, reviews: merged }));
            } catch (err) {
              res.statusCode = 400;
              res.end(JSON.stringify({ synced: false, error: err.message }));
            }
          });
          return;
        }
        next();
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), tailwindcss(), localReviewsPlugin()],
});
