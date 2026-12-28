// Production build of the game for a sub-path of a static host (GitHub Pages): https://<site>/odessa/
//   pnpm exec vite build -c tools/deploy/vite.deploy.config.ts
// Differences from the dev config: base path, own output folder, and a transform that puts the base in front of
// every absolute '/data/…' and '/assets/…' string in the source (many systems fetch those paths directly).
import { defineConfig, mergeConfig, type Plugin } from 'vite';
import path from 'node:path';
import base from '../../vite.config';

const BASE = process.env.ODESSA_BASE || '/odessa/';
const root = path.resolve(__dirname, '../..');
const src = path.join(root, 'src') + path.sep;
const zfetch = path.join(root, 'tools/deploy/zfetch.ts');

function basePaths(): Plugin {
  const re = /(['"`])\/(data|assets)\//g;
  return {
    name: 'odessa-base-paths',
    enforce: 'pre',
    transform(code, id) {
      const file = id.split('?')[0];
      if (!file.startsWith(src) || !/\.(ts|js)$/.test(file)) return null;
      // the page entry and every worker entry load the .bin → .binz fetch wrapper before anything else
      const entry = file === path.join(src, 'main.ts') || /(^|[\\/.])worker\.ts$/.test(file);
      re.lastIndex = 0;
      if (!entry && !re.test(code)) return null;
      re.lastIndex = 0;
      const out = code.replace(re, (_m, q, d) => `${q}${BASE}${d}/`);
      return { code: entry ? `import ${JSON.stringify(zfetch)};\n${out}` : out, map: null };
    },
  };
}

export default mergeConfig(base, defineConfig({
  root,
  base: BASE,
  plugins: [basePaths()],
  worker: { format: 'es', plugins: () => [basePaths()] },
  build: {
    outDir: path.join(root, 'data/work/deploy/dist'),
    emptyOutDir: true,
    assetsDir: 'app', // public/assets is game content; keep the bundles apart from it
    sourcemap: false,
    reportCompressedSize: false,
  },
}));
