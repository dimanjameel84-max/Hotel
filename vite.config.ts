import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import fs from 'fs';
import path from 'path';
import { fileURLToPath } from 'url';
import {defineConfig} from 'vite';
import {VitePWA} from 'vite-plugin-pwa';

const CONFIG_DIR = path.dirname(fileURLToPath(import.meta.url));

function readPackageVersion(): string {
  try {
    const pkgPath = path.resolve(CONFIG_DIR, 'package.json');
    const pkg = JSON.parse(fs.readFileSync(pkgPath, 'utf-8')) as { version?: string };
    const ver = String(pkg.version || '').trim();
    if (/^\d+\.\d+\.\d+(-[0-9A-Za-z.-]+)?$/.test(ver)) {
      return ver;
    }
  } catch {
    // Fallback if package.json cannot be read
  }
  return '1.0.0';
}

const APP_VERSION = readPackageVersion();

export default defineConfig(() => {
  return {
    define: {
      __APP_VERSION__: JSON.stringify(APP_VERSION),
    },
    plugins: [
      {
        name: 'rtm-sync-version-and-icons',
        transformIndexHtml(html) {
          return html.replace(
            /(\/(?:favicon\.ico|favicon-32x32\.png|favicon-48x48\.png|pwa-192x192\.png|pwa-256x256\.png|pwa-512x512\.png|apple-touch-icon\.png))(?:\?v=[^"'\s>]*)?/g,
            `$1?v=${APP_VERSION}`
          );
        },
      },
      react(),
      tailwindcss(),
      VitePWA({
        registerType: 'prompt',
        includeManifestIcons: false,
        includeAssets: ['favicon.ico'],
        manifest: {
          id: '/',
          name: 'RTM Hotel',
          short_name: 'RTM Hotel',
          description: 'نظام متكامل لإدارة الفنادق والغرف والحجوزات والفواتير.',
          theme_color: '#0f172a',
          background_color: '#0f172a',
          display: 'standalone',
          display_override: ['standalone', 'minimal-ui'],
          orientation: 'any',
          dir: 'rtl',
          lang: 'ar',
          start_url: '/',
          scope: '/',
          prefer_related_applications: false,
          launch_handler: {
            client_mode: 'navigate-existing',
          },
          categories: ['business', 'productivity'],
          icons: [
            {
              src: '/favicon-48x48.png',
              sizes: '48x48',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-192x192.png',
              sizes: '192x192',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-256x256.png',
              sizes: '256x256',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'any',
            },
            {
              src: '/pwa-maskable-512x512.png',
              sizes: '512x512',
              type: 'image/png',
              purpose: 'maskable',
            },
          ],
          screenshots: [
            {
              src: '/screenshots/desktop-wide.png',
              sizes: '1280x720',
              type: 'image/png',
              form_factor: 'wide',
              label: 'لوحة إدارة الغرف والحجوزات على سطح المكتب',
            },
            {
              src: '/screenshots/mobile-narrow.png',
              sizes: '720x1280',
              type: 'image/png',
              form_factor: 'narrow',
              label: 'واجهة إدارة الفندق والغرف على الجوال',
            },
          ],
          shortcuts: [
            {
              name: 'لوحة الغرف',
              short_name: 'الغرف',
              description: 'عرض وإدارة حالات الغرف والحجوزات',
              url: '/?tab=rooms',
              icons: [
                {
                  src: '/pwa-192x192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
            {
              name: 'لوحة الإدارة',
              short_name: 'الإدارة',
              description: 'التقارير المالية والمصروفات وإعدادات الفندق',
              url: '/?tab=admin',
              icons: [
                {
                  src: '/pwa-192x192.png',
                  sizes: '192x192',
                  type: 'image/png',
                },
              ],
            },
          ],
        },
        workbox: {
          maximumFileSizeToCacheInBytes: 5 * 1024 * 1024,
          globPatterns: ['**/*.{js,css,html,png,woff,woff2}'],
          globIgnores: ['**/screenshots/**'],
          ignoreURLParametersMatching: [/^v$/],
          navigateFallbackDenylist: [/^\/api/, /^\/\.well-known/, /^\/version\.json/, /^\/healthz/],
          runtimeCaching: [
            {
              urlPattern: /^https:\/\/fonts\.googleapis\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'google-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
            {
              urlPattern: /^https:\/\/fonts\.gstatic\.com\/.*/i,
              handler: 'CacheFirst',
              options: {
                cacheName: 'gstatic-fonts-cache',
                expiration: {
                  maxEntries: 10,
                  maxAgeSeconds: 60 * 60 * 24 * 365,
                },
                cacheableResponse: {
                  statuses: [0, 200],
                },
              },
            },
          ],
        },
        devOptions: {
          enabled: false,
        },
      }),
    ],
    build: {
      rollupOptions: {
        output: {
          manualChunks(id: string) {
            if (!id.includes('node_modules')) return undefined;
            if (id.includes('/firebase/storage') || id.includes('@firebase/storage')) {
              return 'vendor-firebase-storage';
            }
            if (id.includes('/firebase/') || id.includes('@firebase/')) {
              return 'vendor-firebase';
            }
            if (id.includes('/lucide-react/')) {
              return 'vendor-icons';
            }
            if (id.includes('/html-to-image/')) {
              return 'vendor-capture';
            }
            if (
              id.includes('/react/') ||
              id.includes('/react-dom/') ||
              id.includes('/scheduler/')
            ) {
              return 'vendor-react';
            }
            return undefined;
          },
        },
      },
    },
    resolve: {
      alias: {
        '@': path.resolve(CONFIG_DIR, '.'),
      },
    },
    server: {
      host: '0.0.0.0',
      port: 3000,
      allowedHosts:
        process.env.ALLOWED_HOSTS === '*'
          ? true
          : process.env.ALLOWED_HOSTS
            ? process.env.ALLOWED_HOSTS.split(',').map((s) => s.trim()).filter(Boolean)
            : true,
      hmr: process.env.DISABLE_HMR !== 'true',
      watch: process.env.DISABLE_HMR === 'true' ? null : {},
    },
  };
});
