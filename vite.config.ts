import fs from 'node:fs';
import path from 'node:path';
import { build, type Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

const MIME_TYPES: Record<string, string> = {
  '.html': 'text/html; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.mjs': 'application/javascript; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.jpg': 'image/jpeg',
  '.jpeg': 'image/jpeg',
  '.png': 'image/png',
  '.webp': 'image/webp',
  '.svg': 'image/svg+xml',
  '.ico': 'image/x-icon',
  '.woff2': 'font/woff2',
  '.woff': 'font/woff',
};

/**
 * Serves the compact bundled output during `vite` dev mode so opening the app
 * triggers ~5 HTTP requests instead of 135+ simultaneous unbundled ES module
 * requests (which exceed preview proxy rate limits). Automatically rebuilds
 * when source files change.
 */
function serveBundledDev(): Plugin {
  return {
    name: 'serve-bundled-dev',
    apply: 'serve',
    configureServer(server) {
      if (process.env.VITEST) return;

      const rootDir = server.config.root;
      const distDir = path.resolve(rootDir, 'dist');
      const srcDir = path.resolve(rootDir, 'src');
      const publicDir = path.resolve(rootDir, 'public');
      const indexFile = path.resolve(rootDir, 'index.html');

      let activeBuild: Promise<void> | null = null;
      let pendingRebuild = false;
      let debounceTimer: ReturnType<typeof setTimeout> | null = null;

      const runBuild = (): Promise<void> => {
        if (activeBuild) {
          pendingRebuild = true;
          return activeBuild;
        }
        activeBuild = (async () => {
          try {
            await build({
              root: rootDir,
              configFile: false,
              logLevel: 'warn',
              build: {
                outDir: distDir,
                emptyOutDir: true,
              },
            });
          } catch (err) {
            server.config.logger.error(`[serve-bundled-dev] Build failed: ${String(err)}`);
          } finally {
            activeBuild = null;
            if (pendingRebuild) {
              pendingRebuild = false;
              void runBuild();
            }
          }
        })();
        return activeBuild;
      };

      const scheduleRebuild = (filePath: string) => {
        const resolved = path.resolve(filePath);
        if (resolved.startsWith(distDir)) return;
        const isWatched =
          resolved === indexFile ||
          resolved.startsWith(srcDir + path.sep) ||
          resolved.startsWith(publicDir + path.sep);
        if (!isWatched) return;
        if (debounceTimer) clearTimeout(debounceTimer);
        debounceTimer = setTimeout(() => {
          debounceTimer = null;
          void runBuild();
        }, 120);
      };

      // Build immediately on dev server startup so dist/ is always fresh.
      void runBuild();

      server.watcher.on('change', scheduleRebuild);
      server.watcher.on('add', scheduleRebuild);
      server.watcher.on('unlink', scheduleRebuild);

      server.middlewares.use(async (req, res, next) => {
        if (!req.url || (req.method !== 'GET' && req.method !== 'HEAD')) {
          next();
          return;
        }

        if (activeBuild) {
          await activeBuild;
        }

        const rawPath = req.url.split('?')[0] ?? '/';
        let decodedPath: string;
        try {
          decodedPath = decodeURIComponent(rawPath);
        } catch {
          next();
          return;
        }

        const relPath = decodedPath === '/' ? 'index.html' : decodedPath.replace(/^\/+/, '');
        const candidate = path.resolve(distDir, relPath);
        if (candidate !== distDir && !candidate.startsWith(distDir + path.sep)) {
          next();
          return;
        }

        const targetFile = fs.existsSync(candidate) && fs.statSync(candidate).isFile()
          ? candidate
          : decodedPath === '/' || decodedPath === '/index.html'
            ? path.join(distDir, 'index.html')
            : null;

        if (!targetFile || !fs.existsSync(targetFile)) {
          next();
          return;
        }

        const ext = path.extname(targetFile).toLowerCase();
        const contentType = MIME_TYPES[ext] ?? 'application/octet-stream';
        const isHashedAsset = targetFile.startsWith(path.join(distDir, 'assets') + path.sep);

        res.statusCode = 200;
        res.setHeader('Content-Type', contentType);
        res.setHeader(
          'Cache-Control',
          isHashedAsset ? 'public, max-age=31536000, immutable' : 'no-cache',
        );

        if (req.method === 'HEAD') {
          res.end();
          return;
        }

        fs.createReadStream(targetFile).pipe(res);
      });
    },
  };
}

export default defineConfig({
  base: './', // masaüstü kabuğu dist/'i app:// üzerinden göreli yollarla yükler
  plugins: [serveBundledDev()],
  server: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
    hmr: false,
  },
  preview: {
    port: 3000,
    host: '0.0.0.0',
    allowedHosts: true,
  },
  test: { include: ['tests/**/*.test.ts'] },
});
