import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import fs from 'fs';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const IS_PROD = process.env.NODE_ENV === 'production';
const DEFAULT_PACKAGE_NAME = 'com.rtm.hotel';
const ZERO_FINGERPRINT =
  '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';
const STATIC_ASSET_EXT_RE =
  /\.(?:js|mjs|cjs|css|png|jpe?g|webp|gif|svg|ico|json|webmanifest|woff2?|ttf|map|txt|xml)$/i;

function parseAllowedHosts(): true | string[] {
  const raw = String(process.env.ALLOWED_HOSTS || '').trim();
  if (raw === '*') return true;
  if (raw.length > 0) {
    return raw
      .split(',')
      .map((s) => s.trim())
      .filter(Boolean);
  }
  return IS_PROD ? [] : true;
}

function getAssetLinksConfig(): {
  packageName: string;
  fingerprints: string[];
  usingPlaceholder: boolean;
} {
  const envPkg = String(process.env.TWA_PACKAGE_NAME || '').trim();
  const packageName = /^[a-zA-Z][a-zA-Z0-9_]*(\.[a-zA-Z0-9_]+)+$/.test(envPkg)
    ? envPkg
    : DEFAULT_PACKAGE_NAME;

  const envFps = String(process.env.TWA_SHA256_FINGERPRINTS || '')
    .split(/[\n,]+/)
    .map((s) => s.trim().toUpperCase())
    .filter((fp) => /^([0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(fp));

  const usingPlaceholder = envFps.length === 0;
  return {
    packageName,
    fingerprints: usingPlaceholder ? [ZERO_FINGERPRINT] : envFps,
    usingPlaceholder,
  };
}

function applyStaticAssetHeaders(res: Response, filePath: string): void {
  const base = path.basename(filePath);
  if (
    base === 'sw.js' ||
    base === 'index.html' ||
    base === 'manifest.webmanifest' ||
    base === 'version.json'
  ) {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
  } else if (filePath.includes(`${path.sep}assets${path.sep}`)) {
    res.setHeader('Cache-Control', 'public, max-age=31536000, immutable');
  } else if (base === 'favicon.ico') {
    res.setHeader('Content-Type', 'image/x-icon');
    res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
  } else if (
    /^(favicon-\d+x\d+\.png|pwa-\d+x\d+\.png|pwa-maskable-\d+x\d+\.png|apple-touch-icon\.png)$/.test(
      base
    )
  ) {
    res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
  }
}

function readStaticAssetLinks(): string | null {
  const candidates = IS_PROD
    ? [
        path.resolve(process.cwd(), 'dist', '.well-known', 'assetlinks.json'),
        path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json'),
      ]
    : [path.resolve(process.cwd(), 'public', '.well-known', 'assetlinks.json')];

  for (const filePath of candidates) {
    try {
      if (!fs.existsSync(filePath)) continue;
      const raw = fs.readFileSync(filePath, 'utf-8').trim();
      const parsed = JSON.parse(raw) as Array<{
        target?: { sha256_cert_fingerprints?: string[] };
      }>;
      const fps = parsed?.[0]?.target?.sha256_cert_fingerprints || [];
      const hasRealFingerprint =
        Array.isArray(fps) && fps.some((fp) => fp && fp !== ZERO_FINGERPRINT);
      if (hasRealFingerprint) {
        return raw;
      }
    } catch {
      // Ignore unreadable or malformed fallback file
    }
  }
  return null;
}

if (IS_PROD) {
  const cfg = getAssetLinksConfig();
  if (cfg.usingPlaceholder && !readStaticAssetLinks()) {
    console.warn(
      '[TWA] TWA_SHA256_FINGERPRINTS is not configured and no valid .well-known/assetlinks.json file was found; /.well-known/assetlinks.json will return 503 in production until configured (or set ASSETLINKS_ALLOW_PLACEHOLDER=true for debugging).'
    );
  }
}

async function startServer() {
  const app = express();
  const proxyHops = Number(process.env.TRUST_PROXY_HOPS || (IS_PROD ? 1 : 0));
  if (Number.isInteger(proxyHops) && proxyHops > 0) {
    app.set('trust proxy', proxyHops);
  } else {
    app.set('trust proxy', false);
  }
  app.disable('x-powered-by');

  // Security headers compatible with Firebase Auth popups, PWA, and TWA
  app.use((req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('X-Frame-Options', 'SAMEORIGIN');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    res.setHeader('Cross-Origin-Opener-Policy', 'same-origin-allow-popups');
    res.setHeader('Permissions-Policy', 'camera=(self), microphone=(), geolocation=(self)');
    if (IS_PROD && (req.secure || req.headers['x-forwarded-proto'] === 'https')) {
      res.setHeader('Strict-Transport-Security', 'max-age=31536000; includeSubDomains');
    }
    next();
  });

  // Lightweight liveness probe for container/hosting platforms
  app.get('/healthz', (_req: Request, res: Response) => {
    res.setHeader('Cache-Control', 'no-store');
    res.status(200).json({ status: 'ok' });
  });

  // Google Play Digital Asset Links endpoint for TWA (Trusted Web Activity)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const { packageName, fingerprints, usingPlaceholder } = getAssetLinksConfig();
    const allowPlaceholder = process.env.ASSETLINKS_ALLOW_PLACEHOLDER === 'true';
    res.setHeader('Content-Type', 'application/json; charset=utf-8');

    if (usingPlaceholder) {
      const staticAssetLinks = readStaticAssetLinks();
      if (staticAssetLinks) {
        res.setHeader('Cache-Control', 'public, max-age=300');
        return res.send(staticAssetLinks);
      }
      if (IS_PROD && !allowPlaceholder) {
        res.setHeader('Cache-Control', 'no-store');
        return res.status(503).json({
          error: 'TWA_SHA256_FINGERPRINTS is not configured.',
        });
      }
    }

    res.setHeader('Cache-Control', 'public, max-age=300');
    return res.json([
      {
        relation: ['delegate_permission/common.handle_all_urls'],
        target: {
          namespace: 'android_app',
          package_name: packageName,
          sha256_cert_fingerprints: fingerprints,
        },
      },
    ]);
  });

  // Ensure version manifest is never cached in dev or production
  app.use('/version.json', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  const httpServer = http.createServer(app);

  // Vite dev middleware or production static SPA fallback
  if (!IS_PROD) {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: parseAllowedHosts(),
        hmr: disableHmr ? false : { server: httpServer },
        ws: disableHmr ? false : { server: httpServer },
      },
      appType: 'spa',
    });

    if (disableHmr) {
      app.get('/@vite/client', async (_req, res, next) => {
        try {
          const transformed = await vite.transformRequest('/@vite/client');
          if (!transformed) return next();
          const code = transformed.code
            .replace('await wsTransport.connect(handlers);', 'return;')
            .replace(
              'ws.send(JSON.stringify(data));',
              'if (ws && ws.readyState === 1) ws.send(JSON.stringify(data));'
            );
          res.type('application/javascript').send(code);
        } catch (err) {
          next(err);
        }
      });
    }

    app.use((req: Request, res: Response, next: NextFunction) => {
      if (req.path === '/favicon.ico') {
        res.setHeader('Content-Type', 'image/x-icon');
        res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
      } else if (
        /^\/(favicon-\d+x\d+\.png|pwa-\d+x\d+\.png|pwa-maskable-\d+x\d+\.png|apple-touch-icon\.png)$/.test(
          req.path
        )
      ) {
        res.setHeader('Cache-Control', 'public, max-age=86400, must-revalidate');
      }
      next();
    });

    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(
      express.static(distDir, {
        setHeaders: applyStaticAssetHeaders,
      })
    );

    // Return 404 for unknown API paths or missing static assets instead of SPA HTML
    app.use('/api', (_req: Request, res: Response) => {
      res.status(404).json({ error: 'Not found.' });
    });

    app.get('*', (req: Request, res: Response) => {
      if (STATIC_ASSET_EXT_RE.test(req.path)) {
        return res.status(404).type('text/plain').send('Not found');
      }
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      return res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Error handler (registered after all routes so it catches downstream errors)
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const msg =
      !IS_PROD && err instanceof Error ? err.message : 'Internal server error.';
    console.error('Server error:', err);
    return res.status(500).json({ error: msg });
  });

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exitCode = 1;
  });

  const server = httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RTM Hotel Server listening on http://0.0.0.0:${PORT}`);
  });

  const shutdown = (signal: string) => {
    console.log(`[Server] Received ${signal}, shutting down gracefully...`);
    server.close((err) => {
      if (err) {
        console.error('Error closing HTTP server:', err);
        process.exit(1);
      }
      process.exit(0);
    });
    setTimeout(() => process.exit(1), 10_000).unref();
  };

  process.on('SIGTERM', () => shutdown('SIGTERM'));
  process.on('SIGINT', () => shutdown('SIGINT'));
}

startServer().catch((err) => {
  console.error('Failed to start RTM Hotel Server:', err);
  process.exitCode = 1;
});
