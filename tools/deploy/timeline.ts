// First-visit timeline of a deployed build: what arrives when. pnpm exec tsx tools/deploy/timeline.ts <url> [seconds] [query]
import { chromium } from 'playwright-core';
const url = process.argv[2], limit = Number(process.argv[3] ?? 180), qs = process.argv[4] ?? '';
const browser = await chromium.launch({ channel: 'chrome', headless: true, args: ['--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--mute-audio'] });
try {
  const page = await (await browser.newContext({ viewport: { width: 1600, height: 900 } })).newPage();
  const t0 = Date.now(), reqs = new Map<any, { u: string; s: number; e?: number; n?: number }>();
  let done = 0, bytes = 0, open = 0, failed = 0;
  page.on('request', (r) => { reqs.set(r, { u: new URL(r.url()).pathname.replace(/^\/odessa\//, ''), s: Date.now() - t0 }); open++; });
  page.on('requestfinished', async (r) => { const q = reqs.get(r); open--; done++; if (!q) return; q.e = Date.now() - t0; try { const z = await r.sizes(); q.n = z.responseBodySize; bytes += z.responseBodySize; } catch {} });
  page.on('requestfailed', (r) => { open--; failed++; const q = reqs.get(r); if (q) q.e = -1; });
  await page.goto(url + (qs ? '?' + qs : ''), { waitUntil: 'domcontentloaded' });
  let settled = 0;
  for (let t = 5; t <= limit; t += 5) {
    await page.waitForTimeout(5000);
    const st: any = await page.evaluate('(() => { const o = window.__odessa; return o ? { busy: o.busy.count, calls: o.renderer.info.render.calls, tris: o.renderer.info.render.triangles } : null; })()').catch(() => null);
    console.log(`${String(t).padStart(4)} s  done ${String(done).padStart(4)}  open ${String(open).padStart(3)}  failed ${failed}  ${(bytes / 1048576).toFixed(1).padStart(6)} MB  ${JSON.stringify(st)}`);
    if (st && st.busy === 0 && open === 0) { if (++settled >= 2) break; } else settled = 0;
  }
  const all = [...reqs.values()].filter((q) => q.e && q.e > 0);
  console.log('slowest:'); for (const q of all.sort((a, b) => (b.e! - b.s) - (a.e! - a.s)).slice(0, 14)) console.log(`  ${((q.e! - q.s) / 1000).toFixed(1).padStart(6)} s  start ${(q.s / 1000).toFixed(1).padStart(5)}  ${((q.n ?? 0) / 1048576).toFixed(2).padStart(6)} MB  ${q.u}`);
  const dirs: Record<string, [number, number, number]> = {};
  for (const q of all) { const d = q.u.split('/').slice(0, 2).join('/'); (dirs[d] ??= [0, 0, 0]); dirs[d][0]++; dirs[d][1] += q.n ?? 0; dirs[d][2] = Math.max(dirs[d][2], q.e!); }
  console.log('by folder (count, MB, last finished s):'); for (const [d, [c, n, e]] of Object.entries(dirs).sort((a, b) => b[1][1] - a[1][1]).slice(0, 16)) console.log(`  ${d.padEnd(26)} ${String(c).padStart(4)} ${(n / 1048576).toFixed(1).padStart(6)} ${(e / 1000).toFixed(0).padStart(5)}`);
} finally { await browser.close(); }
