import type { IncomingMessage, ServerResponse } from 'node:http';
import { createApiApp } from './app.js';

type ExpressApp = ReturnType<typeof createApiApp>;
let cachedApp: ExpressApp | null = null;

function normalizeVercelApiUrl(req: IncomingMessage): void {
  const rawUrl = req.url || '/';
  const parsed = new URL(rawUrl, 'http://localhost');

  const forwardedParts = parsed.searchParams
    .getAll('__skpi_path')
    .map((part) => part.replace(/^\/+/, '').trim())
    .filter(Boolean);

  if (parsed.searchParams.has('__skpi_path')) {
    parsed.searchParams.delete('__skpi_path');
    const cleanPath = forwardedParts.join('/');
    const qs = parsed.searchParams.toString();
    req.url = cleanPath ? `/api/${cleanPath}${qs ? `?${qs}` : ''}` : `/api${qs ? `?${qs}` : ''}`;
    return;
  }

  const currentPathname = parsed.pathname.replace(/\/+$/, '');
  if (
    currentPathname === '' ||
    currentPathname === '/' ||
    currentPathname === '/api' ||
    currentPathname === '/api/index' ||
    currentPathname === '/api/index.ts'
  ) {
    const routeMatchesHeader =
      typeof req.headers['x-now-route-matches'] === 'string' ? req.headers['x-now-route-matches'] : '';
    if (routeMatchesHeader) {
      const matchParams = new URLSearchParams(routeMatchesHeader);
      const matchedPath = matchParams.get('1') || matchParams.get('path') || '';
      const cleanMatched = matchedPath.replace(/^\/+/, '').trim();
      if (cleanMatched && cleanMatched !== 'index' && cleanMatched !== 'index.ts') {
        const qs = parsed.searchParams.toString();
        req.url = `/api/${cleanMatched}${qs ? `?${qs}` : ''}`;
        return;
      }
    }

    const originalHeader =
      (typeof req.headers['x-vercel-original-url'] === 'string' && req.headers['x-vercel-original-url']) ||
      (typeof req.headers['x-invoke-path'] === 'string' && req.headers['x-invoke-path']) ||
      (typeof req.headers['x-forwarded-uri'] === 'string' && req.headers['x-forwarded-uri']) ||
      '';
    if (
      originalHeader.startsWith('/api/') &&
      originalHeader !== '/api/index' &&
      originalHeader !== '/api/index.ts'
    ) {
      const qs = parsed.searchParams.toString();
      req.url = originalHeader.includes('?') || !qs ? originalHeader : `${originalHeader}?${qs}`;
      return;
    }
  }

  if (!rawUrl.startsWith('/api')) {
    req.url = rawUrl.startsWith('/') ? `/api${rawUrl}` : `/api/${rawUrl}`;
  }
}

export default function handler(req: IncomingMessage, res: ServerResponse) {
  try {
    if (!cachedApp) {
      cachedApp = createApiApp();
    }
    normalizeVercelApiUrl(req);
    return cachedApp(req as never, res as never);
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Gagal memuat layanan API SKPI.';
    res.statusCode = 500;
    res.setHeader('Content-Type', 'application/json');
    res.end(JSON.stringify({ error: message }));
  }
}
