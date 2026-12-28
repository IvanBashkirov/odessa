// Screenshot the running game with headless Chrome (GPU). This is how you LOOK at your work.
//
//   pnpm shot --out shots/<you>/name.png [options]
//
//   --at <anchor>            named anchor from src/shared/coords.ts ANCHORS (duke, opera, privoz, ...)
//   --cam lat,lon,alt,heading,pitch[,fov]   free camera; alt = metres above ground; heading compass deg; pitch deg (negative = down)
//   --camw x,y,z,heading,pitch[,fov]        free camera in world coordinates
//   --alt 40 --heading 200 --pitch -15      used with --at
//   --t 18.5                 time of day (hours)
//   --sys a,b                load only these systems      --nosys a,b   skip systems
//   --q high                 quality preset
//   --size 1600x900          viewport
//   --wait 1500              extra ms to wait after the world settles (default 800)
//   --timeout 60000          max ms to wait for settle
//   --eval "js"              run JS in the page before the shot (after settle). `ctx` = window.__odessa
//   --query "a=b&c=d"        extra URL params
//   --hud                    keep the HUD (default: shot=1 hides it)
//   --play                   do not pin the free camera (use the game's own camera / player spawn)
//   --port 5173              dev server port (started automatically if nothing is listening)
//   --frames N               capture N shots 500 ms apart -> name_0.png, name_1.png ... (to check motion)
//   --bench                  uncapped frame rate: prints real frame time (median / p95 over 240 frames) and JS ms per system
//
// Prints console errors, failed systems, frame time and renderer stats (draw calls, triangles).
// Then READ the png with the Read tool and judge it honestly.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import net from 'node:net';
import os from 'node:os';
import { ANCHORS } from '../src/shared/coords.ts';

const argv = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = argv.indexOf('--' + k); return i >= 0 ? (argv[i + 1] ?? '') : d; };
const flag = (k: string) => argv.includes('--' + k);

const port = Number(arg('port', '5173'));
const out = arg('out', 'shots/shot.png')!;
const [W, Hh] = (arg('size', '1600x900')!).split('x').map(Number);

function portOpen(p: number): Promise<boolean> {
  return new Promise((res) => {
    const s = net.connect(p, '127.0.0.1');
    s.once('connect', () => { s.destroy(); res(true); });
    s.once('error', () => res(false));
    s.setTimeout(800, () => { s.destroy(); res(false); });
  });
}
async function ensureServer() {
  if (await portOpen(port)) return;
  console.log(`[shot] no dev server on :${port} — starting one`);
  const child = spawn('pnpm', ['exec', 'vite', '--port', String(port), '--strictPort', '--host', '127.0.0.1'], { detached: true, stdio: 'ignore' });
  child.unref();
  for (let i = 0; i < 60; i++) { if (await portOpen(port)) return; await new Promise((r) => setTimeout(r, 500)); }
  throw new Error('dev server did not start');
}

const qs = new URLSearchParams();
if (!flag('hud')) qs.set('shot', '1');
if (!flag('play')) {
  if (arg('camw')) qs.set('camw', arg('camw')!);
  else if (arg('cam')) qs.set('cam', arg('cam')!);
  else {
    const a = ANCHORS[arg('at', 'duke')!];
    if (!a) { console.error('unknown anchor; known:', Object.keys(ANCHORS).join(', ')); process.exit(1); }
    qs.set('cam', [a.lat, a.lon, arg('alt', '40'), arg('heading', '200'), arg('pitch', '-15')].join(','));
  }
}
for (const k of ['t', 'sys', 'nosys', 'q', 'spawn', 'lang']) if (arg(k) !== undefined) qs.set(k, arg(k)!);
if (arg('query')) for (const [k, v] of new URLSearchParams(arg('query')!)) qs.set(k, v);

// ---- machine guard --------------------------------------------------------------------------------------
// Many agents call this tool at once and each headless Chrome renders a multi-million-triangle scene. Unbounded,
// that took the load average past 100 and froze the laptop (24 Dec, 19:25). So: at most SLOTS browsers at a
// time across ALL callers, and none while the machine is already saturated. Callers just wait their turn.
const SLOTS = Math.max(1, Number(process.env.ODESSA_SHOT_SLOTS || 2));
const SLOT_DIR = path.join(os.tmpdir(), 'odessa-shot-slots');
fs.mkdirSync(SLOT_DIR, { recursive: true });
let slotFile: string | null = null;
function alive(pid: number) { try { process.kill(pid, 0); return true; } catch (e: any) { return e?.code === 'EPERM'; } }
function tryAcquire(): boolean {
  for (let i = 0; i < SLOTS; i++) {
    const f = path.join(SLOT_DIR, `slot-${i}`);
    try { fs.writeFileSync(f, String(process.pid), { flag: 'wx' }); slotFile = f; return true; } catch {
      // held: reclaim if the holder died
      try { const pid = Number(fs.readFileSync(f, 'utf8')); if (!pid || !alive(pid)) fs.unlinkSync(f); } catch {}
    }
  }
  return false;
}
function releaseSlot() { if (slotFile) { try { fs.unlinkSync(slotFile); } catch {} slotFile = null; } }
process.on('exit', releaseSlot);
for (const sig of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(sig, () => { releaseSlot(); process.exit(130); });
{
  const t0 = Date.now(); let said = false;
  const busyLoad = os.cpus().length * 1.5;
  for (;;) {
    const overloaded = os.loadavg()[0] > busyLoad && Date.now() - t0 < 240_000; // never wait on load for more than 4 min
    if (!overloaded && tryAcquire()) break;
    if (!said) { console.log(`[shot] waiting for a free screenshot slot (${SLOTS} at a time, load ${os.loadavg()[0].toFixed(0)})…`); said = true; }
    if (Date.now() - t0 > 900_000) { console.error('[shot] gave up waiting for a slot after 15 min'); process.exit(1); }
    await new Promise((r) => setTimeout(r, 1500 + (process.pid % 700)));
  }
  if (said) console.log(`[shot] got a slot after ${((Date.now() - t0) / 1000).toFixed(0)} s`);
}

await ensureServer();
const url = `http://127.0.0.1:${port}/?${qs.toString()}`;
const browser = await chromium.launch({
  channel: 'chrome',
  headless: true,
  // --use-mock-keychain: never touch the macOS keychain (otherwise the user gets a "Chromium Safe Storage" prompt)
  args: ['--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars', '--mute-audio', '--autoplay-policy=no-user-gesture-required',
    // --bench: let frames run as fast as the machine can, so the frame time is the real cost and not the 60 Hz cap
    ...(flag('bench') ? ['--disable-frame-rate-limit', '--disable-gpu-vsync'] : [])],
});
let code = 0;
try {
  const page = await browser.newPage({ viewport: { width: W, height: Hh }, deviceScaleFactor: 1 });
  const errors: string[] = [];
  page.on('console', (m) => { if (m.type() === 'error') errors.push(m.text().slice(0, 600)); });
  page.on('pageerror', (e) => errors.push('PAGEERROR ' + String(e.stack || e).slice(0, 800)));
  await page.goto(url, { waitUntil: 'domcontentloaded' });
  const timeout = Number(arg('timeout', '60000'));
  await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
  try {
    await page.waitForFunction('window.__settled > 20', null, { timeout });
  } catch { console.log(`[shot] WARNING: world did not settle within ${timeout} ms (busy=${await page.evaluate('window.__odessa && window.__odessa.busy.count')})`); }
  await page.waitForTimeout(Number(arg('wait', '800')));
  if (arg('eval')) {
    const r = await page.evaluate(`(async () => { const ctx = window.__odessa; ${arg('eval')} })()`);
    if (r !== undefined) console.log('[shot] eval ->', JSON.stringify(r));
    await page.waitForTimeout(400);
  }
  // NOTE: page code is passed as strings — tsx/esbuild injects helpers (__name) into function literals that do not exist in the page.
  const info: any = await page.evaluate(`(async () => {
    const o = window.__odessa;
    const t0 = performance.now();
    await new Promise((res) => { let n = 0; const f = () => { if (++n >= 30) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
    const ms = (performance.now() - t0) / 30;
    const i = o.renderer.info;
    return {
      systems: Object.keys(o.systems), failed: o.failed, frameMs: +ms.toFixed(2),
      calls: i.render.calls, triangles: i.render.triangles, geometries: i.memory.geometries, textures: i.memory.textures,
      cam: o.debugCam.pose(), terrainReady: o.terrain.ready,
    };
  })()`);
  if (flag('bench')) {
    const b: any = await page.evaluate(`(async () => {
      const N = 240, d = []; window.__prof.reset();
      await new Promise((res) => { let p = performance.now(); const f = () => { const n = performance.now(); d.push(n - p); p = n; if (d.length >= N) res(); else requestAnimationFrame(f); }; requestAnimationFrame(f); });
      d.sort((a, b) => a - b);
      return { median: d[N >> 1], p95: d[Math.floor(N * 0.95)], max: d[N - 1], cpu: window.__prof.report().slice(0, 14) };
    })()`);
    const cpuSum = b.cpu.reduce((a: number, e: [string, number]) => a + e[1], 0);
    console.log(`[bench] ${W}x${Hh} q=${arg('q', 'high')} | frame median ${b.median.toFixed(1)} ms (${(1000 / b.median).toFixed(0)} fps) | p95 ${b.p95.toFixed(1)} ms | worst ${b.max.toFixed(1)} ms | JS per frame ${cpuSum.toFixed(1)} ms`);
    console.log('[bench] JS ms/frame: ' + b.cpu.map((e: [string, number]) => `${e[0]} ${e[1].toFixed(2)}`).join(' · '));
  }
  // another agent's half-saved file can raise vite's error overlay over the whole page: never let it into a shot
  const overlay = await page.evaluate(`(() => { const o = document.querySelectorAll('vite-error-overlay'); let t = ''; o.forEach((e) => { t += (e.shadowRoot?.querySelector('.message-body')?.textContent || '') + ' @ ' + (e.shadowRoot?.querySelector('.file')?.textContent || ''); e.remove(); }); return t; })()`);
  if (overlay) console.log('[shot] (removed vite error overlay: ' + String(overlay).replace(/\s+/g, ' ').slice(0, 300) + ')');
  fs.mkdirSync(path.dirname(path.resolve(out)), { recursive: true });
  const frames = Number(arg('frames', '1'));
  if (frames > 1) {
    for (let i = 0; i < frames; i++) {
      const f = out.replace(/\.png$/, `_${i}.png`);
      await page.screenshot({ path: f });
      console.log('[shot] wrote', f);
      await page.waitForTimeout(500);
    }
  } else {
    await page.screenshot({ path: out });
    console.log('[shot] wrote', out);
  }
  console.log('[shot] url', url);
  console.log(`[shot] systems: ${info.systems.join(', ') || '(none)'}`);
  if (Object.keys(info.failed).length) { console.log('[shot] FAILED SYSTEMS:'); for (const [k, v] of Object.entries(info.failed)) console.log(`  ${k}: ${String(v).split('\n').slice(0, 4).join(' | ')}`); }
  console.log(`[shot] frame ${info.frameMs} ms (headless; vsync-capped at ~16.7) | draw calls ${info.calls} | triangles ${info.triangles} | geometries ${info.geometries} | textures ${info.textures} | terrain ${info.terrainReady ? 'ready' : 'STUB(flat)'}`);
  console.log(`[shot] ${info.cam}`);
  // missing tiles are normal (real 404s): count them instead of listing them
  const n404 = errors.filter((e) => /status of 404/.test(e)).length;
  const real = errors.filter((e) => !/status of 404/.test(e));
  if (n404) console.log(`[shot] ${n404} request(s) returned 404 (missing data files — normal for tiles that do not exist)`);
  if (real.length) { console.log(`[shot] ${real.length} console error(s):`); for (const e of real.slice(0, 25)) console.log('  ' + e.replace(/\n/g, '\n  ')); }
} catch (e) {
  console.error('[shot] failed:', e);
  code = 1;
} finally {
  await browser.close();
}
process.exit(code);
