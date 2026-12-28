import { defineConfig } from 'vite';
import path from 'node:path';
import fs from 'node:fs';

// Dev-only directory listing so discovery of systems/landmarks never goes stale (import.meta.glob is only
// re-evaluated when its importer is re-transformed, which does not happen with hmr off).
//   GET /__ls?dir=src/systems&file=index.ts  ->  ["atmosphere", "roads", ...]  (sub-folders containing <file>)
function lsPlugin() {
  return {
    name: 'odessa-ls',
    configureServer(server: any) {
      server.middlewares.use('/__ls', (req: any, res: any) => {
        const u = new URL(req.url, 'http://x');
        const dir = (u.searchParams.get('dir') || '').replace(/\.\./g, '');
        const file = (u.searchParams.get('file') || 'index.ts').replace(/[\\/]|\.\./g, '');
        let out: string[] = [];
        if (/^src\/(systems|landmarks)$/.test(dir)) {
          const abs = path.resolve(__dirname, dir);
          try { out = fs.readdirSync(abs).filter((n) => fs.existsSync(path.join(abs, n, file))).sort(); } catch {}
        }
        res.setHeader('Content-Type', 'application/json');
        res.setHeader('Cache-Control', 'no-store');
        res.end(JSON.stringify(out));
      });

      // Serve /data/** and /assets/** straight from public/ on disk. Vite caches the public file list at
      // startup (and we do not watch public/data), so files written by pipelines later would otherwise be
      // answered with index.html. A missing file is a real 404 here.
      const TYPES: Record<string, string> = {
        '.json': 'application/json', '.bin': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg',
        '.webp': 'image/webp', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.gltf': 'model/gltf+json',
        '.ktx2': 'image/ktx2', '.wasm': 'application/wasm', '.txt': 'text/plain; charset=utf-8',
        '.woff2': 'font/woff2', '.wav': 'audio/wav', '.csv': 'text/csv; charset=utf-8', '.geojson': 'application/json',
      };
      const pub = path.resolve(__dirname, 'public');
      server.middlewares.use((req: any, res: any, next: any) => {
        const raw = (req.url || '').split('?')[0];
        if (!raw.startsWith('/data/') && !raw.startsWith('/assets/')) return next();
        let rel: string;
        try { rel = decodeURIComponent(raw); } catch { rel = raw; }
        const abs = path.normalize(path.join(pub, rel));
        if (!abs.startsWith(pub + path.sep)) { res.statusCode = 403; return res.end(); }
        fs.stat(abs, (err, st) => {
          if (err || !st.isFile()) { res.statusCode = 404; res.setHeader('Content-Type', 'text/plain'); return res.end('not found'); }
          res.setHeader('Content-Type', TYPES[path.extname(abs).toLowerCase()] || 'application/octet-stream');
          res.setHeader('Content-Length', String(st.size));
          res.setHeader('Cache-Control', 'no-cache');
          res.setHeader('Last-Modified', st.mtime.toUTCString());
          if (req.method === 'HEAD') return res.end();
          fs.createReadStream(abs).on('error', () => res.destroy()).pipe(res);
        });
      });
    },
  };
}

export default defineConfig({
  plugins: [lsPlugin()],
  resolve: { alias: { '@': path.resolve(__dirname, 'src') } },
  server: {
    port: 5173,
    strictPort: true,
    host: '127.0.0.1',
    // many agents edit files at once: never full-reload the page under a running screenshot
    hmr: false,
    watch: { ignored: ['**/data/raw/**', '**/data/work/**', '**/shots/**', '**/assets-src/**', '**/public/data/**'] },
  },
  worker: { format: 'es' },
  build: { target: 'es2023', chunkSizeWarningLimit: 4000 },
  optimizeDeps: { exclude: ['@dimforge/rapier3d-compat'] },
});
