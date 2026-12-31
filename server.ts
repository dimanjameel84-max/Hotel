import dotenv from 'dotenv';
import express, { NextFunction, Request, Response } from 'express';
import http from 'http';
import path from 'path';
import { createServer as createViteServer } from 'vite';

dotenv.config();

const PORT = Number(process.env.PORT || 3000);
const DEFAULT_PACKAGE_NAME = 'com.rtm.hotel';
const ZERO_FINGERPRINT =
  '00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00:00';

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

if (process.env.NODE_ENV === 'production') {
  const cfg = getAssetLinksConfig();
  if (cfg.usingPlaceholder) {
    console.warn(
      '[TWA] TWA_SHA256_FINGERPRINTS is not configured; /.well-known/assetlinks.json is returning a placeholder fingerprint. Set TWA_SHA256_FINGERPRINTS before publishing to Google Play.'
    );
  }
}

async function startServer() {
  const app = express();
  app.set('trust proxy', true);
  app.disable('x-powered-by');

  // Basic security headers for responses served by Node/Express
  app.use((_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('X-Content-Type-Options', 'nosniff');
    res.setHeader('Referrer-Policy', 'strict-origin-when-cross-origin');
    next();
  });

  // Google Play Digital Asset Links endpoint for TWA (Trusted Web Activity)
  app.get('/.well-known/assetlinks.json', (_req: Request, res: Response) => {
    const { packageName, fingerprints } = getAssetLinksConfig();
    res.setHeader('Content-Type', 'application/json; charset=utf-8');
    res.setHeader('Cache-Control', 'public, max-age=300');
    res.json([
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

  const httpServer = http.createServer(app);

  // Ensure version manifest is never cached in dev or production
  app.use('/version.json', (_req: Request, res: Response, next: NextFunction) => {
    res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
    res.setHeader('Pragma', 'no-cache');
    res.setHeader('Expires', '0');
    next();
  });

  // Vite dev middleware or production static SPA fallback
  if (process.env.NODE_ENV !== 'production') {
    const disableHmr = process.env.DISABLE_HMR === 'true';
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        allowedHosts: true,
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
        setHeaders: (res, filePath) => {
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
        },
      })
    );
    app.get('*', (_req, res) => {
      res.setHeader('Cache-Control', 'no-cache, no-store, must-revalidate');
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  // Error handler (registered after all routes so it catches downstream errors)
  app.use((err: unknown, _req: Request, res: Response, next: NextFunction) => {
    if (res.headersSent) {
      return next(err);
    }
    const isProd = process.env.NODE_ENV === 'production';
    const msg =
      !isProd && err instanceof Error ? err.message : 'Internal server error.';
    console.error('Server error:', err);
    return res.status(500).json({ error: msg });
  });

  httpServer.on('error', (err) => {
    console.error('HTTP server error:', err);
    process.exitCode = 1;
  });

  httpServer.listen(PORT, '0.0.0.0', () => {
    console.log(`RTM Hotel Server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start RTM Hotel Server:', err);
  process.exitCode = 1;
});
