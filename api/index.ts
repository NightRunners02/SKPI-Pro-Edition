import 'dotenv/config';
import type { Request, Response } from 'express';
import { createApiApp } from '../server/app.js';

let cachedApp: ReturnType<typeof createApiApp> | null = null;

export default function handler(req: Request, res: Response) {
  try {
    if (!cachedApp) {
      cachedApp = createApiApp();
    }
    // Ensure req.url always has /api prefix for Express router matching
    if (req.url && !req.url.startsWith('/api')) {
      req.url = req.url.startsWith('/') ? `/api${req.url}` : `/api/${req.url}`;
    }
    return cachedApp(req, res);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat layanan API SKPI.';
    res.status(500).json({ error: message });
  }
}
