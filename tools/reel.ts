// Record smooth moving shots of the running game, frame by frame, for a trailer.
//
//   pnpm exec tsx tools/reel.ts data/work/trailer/shots.json [--only id,id] [--outdir data/work/trailer/clips]
//                               [--size 1920x1080] [--dsf 2] [--fps 30] [--q high] [--jpeg 95] [--fovmul 1.5]
// --fovmul widens every shot's field of view: for portrait sizes (1080x1920), where the frame is narrow.
//
// The page's clock is virtual while recording: requestAnimationFrame and performance.now are stepped by exactly
// 1/fps per captured frame, so motion is perfectly even however long a screenshot takes. Each shot is piped to
// ffmpeg as JPEGs and written as <outdir>/<id>.mp4 (downscaled to --size when --dsf > 1: supersampling).
//
// shots.json: [{ id, t: 18.5 | [from, to], dur: 4.1, warm: 6, keys: [{ at: 0, ...pose }, { at: 1, ...pose }],
//               pre: "js run once after warm-up (ctx = __odessa); its return value is window.__reelv",
//               follow: "js expression evaluated per frame -> [x,y,z,heading,pitch,fov]; u = 0..1, s = seconds, v = __reelv",
//               query: "a=b", prewarm: true, fresh: true }]
// pose = { x, y, z, h, p, fov } in world metres, or { lat, lon, alt, h, p, fov } / { x, z, alt, ... } (alt above ground).
//
// ONE heavy command at a time on this machine: never run this next to `pnpm shot`.
import { chromium } from 'playwright-core';
import { spawn } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

const argv = process.argv.slice(2);
const arg = (k: string, d?: string) => { const i = argv.indexOf('--' + k); return i >= 0 ? (argv[i + 1] ?? '') : d; };
const file = argv[0];
if (!file) { console.error('usage: reel.ts shots.json'); process.exit(1); }
const all: any[] = JSON.parse(fs.readFileSync(file, 'utf8'));
const only = arg('only')?.split(',');
const shots = all.filter((s) => !only || only.includes(s.id));
const [W, H] = arg('size', '1920x1080')!.split('x').map(Number);
const dsf = Number(arg('dsf', '2')), fps = Number(arg('fps', '30')), quality = arg('q', 'high')!, jpegQ = Number(arg('jpeg', '95'));
const outdir = arg('outdir', 'data/work/trailer/clips')!;
fs.mkdirSync(outdir, { recursive: true });

const INIT = `(() => {
  const realNow = performance.now.bind(performance), realRAF = window.requestAnimationFrame.bind(window), realCAF = window.cancelAnimationFrame.bind(window);
  let on = false, V = 0, off = 0, q = [], id = 1e9;
  performance.now = () => (on ? V : realNow() + off);
  window.requestAnimationFrame = (cb) => { if (!on) return realRAF(cb); q.push([++id, cb]); return id; };
  window.cancelAnimationFrame = (i) => { if (i > 1e9) q = q.filter((e) => e[0] !== i); else realCAF(i); };
  window.__reel = {
    start() { V = realNow() + off; on = true; },
    stop() { off = V - realNow(); on = false; const p = q; q = []; for (const e of p) realRAF(e[1]); },
    step(ms) { V += ms; const p = q; q = []; for (const e of p) { try { e[1](V); } catch (err) { console.error(err); } } return p.length; },
    pose(x, y, z, h, p, fov) { const o = window.__odessa; o.debugCam.set(x, y, z, h, p); if (fov) { fov = Math.min(88, fov * (window.__fovMul || 1)); if (Math.abs(o.camera.fov - fov) > 1e-3) { o.camera.fov = fov; o.camera.updateProjectionMatrix(); } } },
  };
})();`;

const lerp = (a: number, b: number, u: number) => a + (b - a) * u;
const lerpAng = (a: number, b: number, u: number) => a + ((((b - a) % 360) + 540) % 360 - 180) * u;
function poseAt(keys: any[], u: number): number[] {
  let i = 0; while (i < keys.length - 2 && u > keys[i + 1].at) i++;
  const a = keys[i], b = keys[i + 1] ?? a;
  let v = b === a ? 0 : Math.max(0, Math.min(1, (u - a.at) / (b.at - a.at)));
  if (b.ease === 'inout') v = v * v * (3 - 2 * v); else if (b.ease === 'out') v = 1 - (1 - v) * (1 - v);
  return [lerp(a.x, b.x, v), lerp(a.y, b.y, v), lerp(a.z, b.z, v), lerpAng(a.h, b.h, v), lerp(a.p, b.p, v), lerp(a.fov ?? 50, b.fov ?? a.fov ?? 50, v)];
}

const browser = await chromium.launch({
  channel: 'chrome', headless: true,
  args: ['--use-mock-keychain', '--password-store=basic', '--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist', '--enable-webgl', '--hide-scrollbars', '--mute-audio'],
});
let code = 0;
try {
  let page: any = null, pageQuery = '';
  const errors: string[] = [];
  const open = async (s: any) => {
    if (page) await page.close();
    page = await browser.newPage({ viewport: { width: W, height: H }, deviceScaleFactor: dsf });
    page.on('console', (m: any) => { if (m.type() === 'error' && !/status of 404/.test(m.text())) errors.push(m.text().slice(0, 300)); });
    page.on('pageerror', (e: any) => errors.push('PAGEERROR ' + String(e.stack || e).slice(0, 400)));
    await page.addInitScript(`window.__fovMul = ${Number(arg('fovmul', '1'))};`);
    await page.addInitScript(INIT);
    const qs = new URLSearchParams({ shot: '1', camw: '0,60,0,0,-10', t: String(Array.isArray(s.t) ? s.t[0] : s.t ?? 18.5), q: quality });
    if (s.query) for (const [k, v] of new URLSearchParams(s.query)) qs.set(k, v);
    pageQuery = s.query ?? '';
    await page.goto(`http://127.0.0.1:5173/?${qs}`, { waitUntil: 'domcontentloaded' });
    await page.waitForFunction('window.__ready === true', null, { timeout: 30000 });
  };
  const settle = async (ms: number) => {
    await page.waitForTimeout(700);
    try { await page.waitForFunction('window.__odessa.busy.count === 0', null, { timeout: 60000 }); } catch { console.log('[reel] WARNING: still busy after 60 s'); }
    await page.waitForTimeout(ms);
    try { await page.waitForFunction('window.__odessa.busy.count === 0', null, { timeout: 30000 }); } catch {}
  };
  for (const s of shots) {
    const t0 = Date.now();
    if (!page || s.fresh || (s.query ?? '') !== pageQuery) await open(s);
    const tA = Array.isArray(s.t) ? s.t[0] : s.t ?? 18.5, tB = Array.isArray(s.t) ? s.t[1] : tA;
    await page.evaluate(`window.__odessa.time.set(${tA})`);
    // resolve ground-relative keys in the page
    let keys: any[] | null = null;
    const resolve = async () => {
      keys = await page.evaluate(`(() => { const o = window.__odessa, K = ${JSON.stringify(s.keys ?? [])}; return K.map((k) => {
        let x = k.x, z = k.z; if (k.lat !== undefined) { x = (k.lon - 30.741) * 76560; z = (46.488 - k.lat) * 111195; }
        const y = k.y !== undefined ? k.y : o.collision.groundAt(x, z) + (k.alt ?? 1.7);
        return { ...k, x, y, z }; }); })()`);
    };
    await resolve();
    const first = keys!.length ? poseAt(keys!, 0) : null, last = keys!.length ? poseAt(keys!, 1) : null;
    if (s.prewarm && last) { await page.evaluate(`window.__reel.pose(${last.join(',')})`); await settle(1500); }
    if (first) await page.evaluate(`window.__reel.pose(${first.join(',')})`);
    if (s.at) await page.evaluate(`window.__reel.pose(${s.at.join(',')})`);
    await settle((s.warm ?? 6) * 1000);
    await resolve(); // ground heights are right only once the tiles are in
    if (s.pre) {
      const r = await page.evaluate(`(async () => { const ctx = window.__odessa; ${s.pre} })().then((v) => { window.__reelv = v; return v; }, (e) => ({ preError: String(e) }))`);
      console.log(`[reel] ${s.id} pre ->`, JSON.stringify(r)?.slice(0, 3000));
    }
    const N = Math.round(s.dur * fps);
    const out = path.join(outdir, `${s.id}.mp4`);
    const ff = spawn('ffmpeg', ['-y', '-loglevel', 'error', '-f', 'image2pipe', '-framerate', String(fps), '-c:v', 'mjpeg', '-i', '-',
      '-vf', `scale=${W}:${H}:flags=lanczos:in_range=full:out_range=tv,format=yuv420p`, '-c:v', 'libx264', '-preset', 'medium', '-crf', '12', '-g', '15', '-color_range', 'tv', out], { stdio: ['pipe', 'inherit', 'inherit'] });
    const done = new Promise<void>((res, rej) => ff.on('close', (c) => (c === 0 ? res() : rej(new Error('ffmpeg ' + c)))));
    await page.evaluate('window.__reel.start()');
    await page.waitForTimeout(120); // the pending real rAF lands in the virtual queue
    for (let i = 0; i < N; i++) {
      const u = N > 1 ? i / (N - 1) : 0;
      const tt = tB !== tA ? `window.__odessa.time.set(${lerp(tA, tB, u)});` : '';
      const pose = s.follow
        ? `{ const u = ${u}, s = ${i / fps}, v = window.__reelv, ctx = window.__odessa; const P = (${s.follow}); if (P) window.__reel.pose(...P); }`
        : `window.__reel.pose(${poseAt(keys!, u).join(',')});`;
      await page.evaluate(`(() => { ${tt} ${pose} return window.__reel.step(${1000 / fps}); })()`);
      const buf = await page.screenshot({ type: 'jpeg', quality: jpegQ });
      if (!ff.stdin.write(buf)) await new Promise((r) => ff.stdin.once('drain', r));
    }
    ff.stdin.end();
    await done;
    await page.evaluate('window.__reel.stop()');
    const info: any = await page.evaluate(`(() => { const i = window.__odessa.renderer.info; return { calls: i.render.calls, tris: i.render.triangles, failed: Object.keys(window.__odessa.failed) }; })()`);
    console.log(`[reel] ${s.id}: ${N} frames -> ${out} in ${((Date.now() - t0) / 1000).toFixed(0)} s | draws ${info.calls} tris ${info.tris}${info.failed.length ? ' FAILED ' + info.failed : ''}`);
  }
  if (errors.length) { console.log(`[reel] ${errors.length} console error(s):`); for (const e of [...new Set(errors)].slice(0, 12)) console.log('  ' + e); }
} catch (e) {
  console.error('[reel] failed:', e);
  code = 1;
} finally {
  await browser.close();
}
process.exit(code);
