// Serve the production build the way GitHub Pages will (under /odessa/, case-sensitive paths, real 404s),
// open it in headless Chrome and report what breaks.
//   pnpm exec tsx tools/deploy/check.ts [--dist data/work/deploy/dist] [--base /odessa/] [--url https://…] [--out shots/deploy]
import http from 'node:http';
import fs from 'node:fs';
import path from 'node:path';
import { chromium } from 'playwright-core';

const arg = (k: string, d: string) => { const i = process.argv.indexOf('--' + k); return i > 0 ? process.argv[i + 1] : d; };
const dist = path.resolve(arg('dist', 'data/work/deploy/dist')), BASE = arg('base', '/odessa/'), outDir = arg('out', 'shots/deploy'), remote = arg('url', '');
fs.mkdirSync(outDir, { recursive: true });
const TYPES: Record<string, string> = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.bin': 'application/octet-stream', '.binz': 'application/octet-stream', '.png': 'image/png', '.jpg': 'image/jpeg', '.svg': 'image/svg+xml', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.woff2': 'font/woff2', '.woff': 'font/woff', '.gz': 'application/gzip', '.wav': 'audio/wav' };
const listing = new Map<string, Set<string>>();
const exact = (abs: string): boolean => { // every path segment must match the on-disk name exactly (Linux hosts are case-sensitive)
  let dir = dist;
  for (const seg of path.relative(dist, abs).split(path.sep)) {
    let names = listing.get(dir); if (!names) { try { names = new Set(fs.readdirSync(dir)); } catch { names = new Set(); } listing.set(dir, names); }
    if (!names.has(seg)) return false; dir = path.join(dir, seg);
  }
  return true;
};
let served = 0, bytes = 0; const log = new Map<string, number>();
const server = http.createServer((req, res) => {
  let p = decodeURIComponent((req.url || '/').split('?')[0]);
  if (!p.startsWith(BASE)) { res.statusCode = 404; return res.end('not found'); }
  p = p.slice(BASE.length); if (p === '' || p.endsWith('/')) p += 'index.html';
  const abs = path.normalize(path.join(dist, p));
  if (!abs.startsWith(dist + path.sep) || !exact(abs) || !fs.statSync(abs).isFile()) { res.statusCode = 404; res.setHeader('Content-Type', 'text/html'); return res.end('<h1>404</h1>'); }
  const st = fs.statSync(abs); served++; bytes += st.size; log.set(p, st.size);
  res.setHeader('Content-Type', TYPES[path.extname(abs).toLowerCase()] || 'application/octet-stream'); res.setHeader('Content-Length', String(st.size));
  fs.createReadStream(abs).pipe(res);
});
let origin = remote.replace(/\/$/, '');
if (!remote) { await new Promise<void>((r) => server.listen(0, '127.0.0.1', r)); origin = `http://127.0.0.1:${(server.address() as any).port}${BASE.replace(/\/$/, '')}`; }

const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars', '--mute-audio'] });
let bad = 0;
try {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const errors: string[] = [], missing = new Map<string, number>(), outside: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 300)); });
  page.on('pageerror', (e) => errors.push('pageerror: ' + String(e).slice(0, 300)));
  page.on('response', (r) => { const u = new URL(r.url()); if (r.status() >= 400) missing.set(u.pathname, r.status()); });
  page.on('request', (r) => { const u = new URL(r.url()); if (/^https?:/.test(r.url()) && !r.url().startsWith(origin) && !/cloudflareinsights\.com$/.test(u.hostname) && !u.pathname.startsWith('/cdn-cgi/')) outside.push(u.origin + u.pathname); }); // the host's own analytics beacon is not ours
  const views: [string, string][] = [
    ['title', ''],
    ['derib', 'shot=1&t=18.5&camw=60,57,-215,265,-4'],
    ['privoz', 'shot=1&t=10.5&camw=-480.6,53.7,2190,300,-11'],
    ['beach', 'shot=1&t=16&camw=1946,1.6,1351,300,-2'],
  ];
  const want = arg('views', ''); const use = want ? views.filter((v) => want.split(',').includes(v[0])) : views;
  for (const [name, qs] of use) {
    const t0 = Date.now();
    await page.goto(`${origin}/${qs ? '?' + qs : ''}`, { waitUntil: 'domcontentloaded' });
    let ready = true; try { await page.waitForFunction('window.__ready === true', null, { timeout: 60000 }); } catch { ready = false; }
    const tReady = Date.now() - t0;
    await page.waitForTimeout(2500);
    try { await page.waitForFunction('window.__odessa && window.__odessa.busy.count === 0', null, { timeout: 90000 }); } catch { console.log(`[check] ${name}: still busy after 90 s`); }
    await page.waitForTimeout(1500);
    const info = await page.evaluate('(() => { const o = window.__odessa; if (!o) return null; const r = o.renderer?.info?.render; return { failed: window.__failed || o.failed || null, calls: r?.calls, tris: r?.triangles }; })()').catch(() => null);
    await page.screenshot({ path: `${outDir}/${name}.png` });
    console.log(`[check] ${name}: ready=${ready} in ${tReady} ms, settled in ${Date.now() - t0} ms`, JSON.stringify(info));
    if (!ready) bad++;
  }
  if (process.argv.includes('--log')) fs.writeFileSync(`${outDir}/served.json`, JSON.stringify([...log]));
  // 404s for map tiles outside the baked area are normal; everything else is a broken link
  const tile = /\/(t|tiles|cells|chunks)\/[^/]*$|\/-?\d+_-?\d+\.(json|bin)$/;
  const real = [...missing].filter(([p]) => !tile.test(p));
  console.log(`[check] requests served ${served} (${(bytes / 1048576).toFixed(1)} MB); 404s: ${missing.size} (${missing.size - real.length} look like absent tiles)`);
  for (const [p, s] of real.slice(0, 40)) console.log(`  ${s} ${p}`);
  console.log(`[check] requests outside the site: ${new Set(outside).size}`); for (const u of [...new Set(outside)].slice(0, 10)) console.log('  ' + u);
  console.log(`[check] console errors: ${errors.length}`); for (const e of [...new Set(errors)].slice(0, 25)) console.log('  ' + e);
  bad += real.length + new Set(outside).size;
} finally { await browser.close(); server.close(); }
console.log(bad ? `[check] PROBLEMS: ${bad}` : '[check] clean');
