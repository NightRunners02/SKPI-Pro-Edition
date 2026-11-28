import 'dotenv/config';
import express from 'express';
import path from 'node:path';
import { createServer as createViteServer } from 'vite';
import { createApiApp, notifyProfileSubscribers } from './server/app.ts';
import { skpiRepo } from './server/db.ts';

async function startServer() {
  const app = createApiApp();

  // ==================== VITE / STATIC SERVING ====================
  if (process.env.NODE_ENV !== 'production') {
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req, res) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  const port = Number(process.env.PORT || 3000);
  skpiRepo.watchSupabaseProfiles((profileId) => {
    void notifyProfileSubscribers(profileId);
  });
  app.listen(port, '0.0.0.0', () => {
    console.log(`SKPI UMM server running on http://0.0.0.0:${port} (storage: ${skpiRepo.mode})`);
  });
}

startServer();
