// Boot: create renderer + context, discover systems under src/systems/*/index.ts, init them in order with
// fault isolation (a broken system is logged and skipped — it must never take the game down), run the loop.
//
// URL parameters (all optional):
//   sys=a,b        load ONLY these systems          nosys=a,b   skip these systems
//   cam=lat,lon,alt,heading,pitch[,fov]   pin a free camera (see debugcam.ts)   camw=x,y,z,heading,pitch
//   spawn=lat,lon[,heading]               player start position
//   t=18.5         time of day (hours)    q=low|medium|high|ultra    lang=en|uk|ru
//   shot=1         screenshot mode: no HUD/intro/menus, deterministic
//   hud=0          hide HUD only

import * as THREE from 'three';
import type { GameContext, System, Quality } from './api';
import { createContext, qualityPreset } from './context';
import { setupDebugCam } from './debugcam';
import { devList } from './net';
import { RENDERER_OPTS, CAMERA_NEAR, CAMERA_FAR } from './renderer-config';

declare global {
  interface Window {
    __odessa: GameContext & { systems: Record<string, System>; failed: Record<string, string>; debugCam: ReturnType<typeof setupDebugCam> };
    __ready: boolean;
  }
}

/** `parent.add(undefined)` only prints "object not an instance" with no clue who called it: name the caller (once per call site) and drop the bad argument. */
function guardSceneAdd() {
  const proto = THREE.Object3D.prototype as unknown as { add: (...o: unknown[]) => unknown };
  const add = proto.add;
  const seen = new Set<string>();
  proto.add = function (this: unknown, ...objs: unknown[]) {
    for (let i = 0; i < objs.length; i++) {
      const o = objs[i] as { isObject3D?: boolean } | undefined | null;
      if (o && o.isObject3D) continue;
      const at = (new Error().stack || '').split('\n').slice(2, 6).map((s) => s.trim().replace(/https?:\/\/[^/]+/, '')).join(' < ');
      if (!seen.has(at)) { seen.add(at); console.error(`[core] Object3D.add(${o === undefined ? 'undefined' : o === null ? 'null' : typeof o}) ignored — called from ${at}`); }
      return add.apply(this, objs.filter((x) => x && (x as { isObject3D?: boolean }).isObject3D));
    }
    return add.apply(this, objs);
  };
}

export async function boot() {
  guardSceneAdd();
  const canvas = document.getElementById('game') as HTMLCanvasElement;
  const renderer = new THREE.WebGLRenderer({ canvas, ...RENDERER_OPTS });
  renderer.outputColorSpace = THREE.SRGBColorSpace;
  renderer.toneMapping = THREE.ACESFilmicToneMapping;
  renderer.toneMappingExposure = 1.0;

  const ctx = createContext(canvas, renderer);
  ctx.camera.near = CAMERA_NEAR; ctx.camera.far = CAMERA_FAR;
  const params = ctx.debug.params;

  // dynamic resolution: `dyn` scales the preset's pixel ratio down when frames run long (see the loop)
  let dyn = 1;
  const resize = () => {
    const w = innerWidth, h = innerHeight;
    renderer.setPixelRatio(Math.max(0.5, Math.min(devicePixelRatio, qualityPreset(ctx.settings.quality).pixelRatio) * dyn));
    renderer.setSize(w, h, false);
    ctx.camera.aspect = w / h;
    ctx.camera.updateProjectionMatrix();
    ctx.bus.emit('resize', { width: w, height: h });
  };
  addEventListener('resize', resize);
  ctx.bus.on('settings:changed', (e) => { if (e.key === 'quality') resize(); });
  resize();

  // ── discover systems
  // In dev, list folders from disk (never stale); in a production build use the bundler's glob.
  let modules: Record<string, () => Promise<unknown>> = import.meta.glob('../systems/*/index.ts');
  const live_names = await devList('src/systems');
  if (live_names) {
    modules = Object.fromEntries(live_names.map((n) => [`../systems/${n}/index.ts`, () => import(/* @vite-ignore */ `/src/systems/${n}/index.ts`)]));
  }
  const only = params.get('sys')?.split(',').filter(Boolean);
  const skip = new Set(params.get('nosys')?.split(',').filter(Boolean) ?? []);
  const systems: System[] = [];
  const failed: Record<string, string> = {};
  await Promise.all(Object.entries(modules).map(async ([path, load]) => {
    const name = path.split('/').slice(-2)[0];
    if (name.startsWith('_')) return;
    if (only && !only.includes(name)) return;
    if (skip.has(name)) return;
    try {
      const mod: any = await load();
      const sys: System | undefined = typeof mod.default === 'function' ? mod.default() : mod.default;
      if (!sys || typeof sys.init !== 'function') throw new Error('default export is not a System');
      sys.name = name;
      systems.push(sys);
    } catch (e: any) {
      failed[name] = String(e?.stack || e);
      console.error(`[boot] system "${name}" failed to load:`, e);
    }
  }));
  systems.sort((a, b) => (a.order ?? 150) - (b.order ?? 150) || a.name.localeCompare(b.name));

  // ── fallback look so anything is visible before the atmosphere system exists
  const fallback = new THREE.Group();
  fallback.name = 'core-fallback-lights';
  const hemi = new THREE.HemisphereLight(0xbfd8ff, 0x8a7a60, 1.1);
  const sun = new THREE.DirectionalLight(0xfff0d8, 2.6);
  sun.position.copy(ctx.gfx.uniforms.uSunDir.value).multiplyScalar(1000);
  fallback.add(hemi, sun);
  ctx.scene.add(fallback);
  ctx.scene.background = new THREE.Color(0x9fc4e8);
  ctx.scene.fog = new THREE.FogExp2(0xb9d2e6, 0.00009);

  const debugCam = setupDebugCam(ctx);

  // ── init
  const live: System[] = [];
  for (const s of systems) {
    const t0 = performance.now();
    try {
      await s.init(ctx);
      live.push(s);
      console.log(`[boot] ${s.name} ok (${(performance.now() - t0).toFixed(0)} ms)`);
    } catch (e: any) {
      failed[s.name] = String(e?.stack || e);
      console.error(`[boot] system "${s.name}" init failed:`, e);
    }
  }
  // the atmosphere system owns lighting; drop the fallback when it is present
  if (ctx.has('time')) ctx.scene.remove(fallback);

  window.__odessa = Object.assign(ctx, { systems: Object.fromEntries(live.map((s) => [s.name, s])), failed, debugCam });

  // ── loop
  const clock = new THREE.Clock();
  const dead = new Map<System, number>();
  // CPU time per system (update + lateUpdate) and for the render call, summed since the last reset: `__prof.report()` in the console
  const prof = {
    t: {} as Record<string, number>, frames: 0, ms: 16.7, scale: 1,
    reset() { prof.t = {}; prof.frames = 0; },
    report() {
      const n = Math.max(1, prof.frames);
      return Object.entries(prof.t).map(([k, v]) => [k, +(v / n).toFixed(3)] as [string, number]).sort((a, b) => b[1] - a[1]);
    },
  };
  (window as any).__prof = prof;
  const guard = (s: System, fn: 'update' | 'lateUpdate', dt: number) => {
    const f = s[fn];
    if (!f) return;
    const p0 = performance.now();
    try { f.call(s, dt, ctx); prof.t[s.name] = (prof.t[s.name] ?? 0) + performance.now() - p0; } catch (e) {
      const n = (dead.get(s) ?? 0) + 1;
      dead.set(s, n);
      if (n <= 3) console.error(`[loop] ${s.name}.${fn} threw`, e);
      if (n === 30) { console.error(`[loop] ${s.name} disabled after repeated errors`); live.splice(live.indexOf(s), 1); }
    }
  };
  let settledFrames = 0;
  // ── automatic resolution scaling. Never in screenshots (`shot=1`) or with `dyn=0`; the user's quality preset is the ceiling.
  const dynOn = params.get('shot') !== '1' && params.get('dyn') !== '0';
  const DYN_MIN = 0.55, DYN_STEP = 0.1;
  let last = performance.now(), ema = 16.7, slow = 0, fast = 0, dynCeil = 1, dynCeilUntil = 0, lastChange = 0;
  // a step-down is a trial: if frames do not get faster the cost is not pixels (CPU, draw calls), so give the pixels back
  let trial: { from: number; ema: number; at: number } | null = null, noDownUntil = 0;
  // a step-up that has to be undone doubles the wait before the next attempt (45 s … 10 min)
  let hold = 45_000, lastUp = 0;
  const dynSet = (next: number, now: number) => {
    dyn = +next.toFixed(2); slow = fast = 0; lastChange = now;
    resize();
    ctx.bus.emit('perf:scale' as any, { scale: dyn, frameMs: ema } as any);
  };
  const dynTick = (now: number) => {
    const raw = now - last; last = now;
    if (raw > 250 || document.hidden) return;             // tab switch, a load hitch: not a trend
    ema += (raw - ema) * 0.08;
    if (!dynOn || ctx.busy.count > 0) { slow = fast = 0; return; }
    if (trial && now - trial.at > 2200) {
      const t = trial; trial = null;
      if (ema > t.ema * 0.93) {                           // no gain: not fill-rate bound
        noDownUntil = now + 90_000;
        ctx.bus.emit('perf:cpu' as any, { frameMs: ema } as any);
        dynSet(t.from, now);
        return;
      }
    }
    if (now - lastChange < 1500) { slow = fast = 0; return; }
    if (ema > 21.5) { slow += raw; fast = 0; } else if (ema < 17.4) { fast += raw; slow = 0; } else { slow = fast = 0; }
    if (now > dynCeilUntil) dynCeil = 1;
    if (lastUp && now - lastUp > 30_000) { hold = 45_000; lastUp = 0; }   // the last step-up held
    let next = dyn;
    if (slow > 1800 && dyn > DYN_MIN && now > noDownUntil && !trial) next = Math.max(DYN_MIN, dyn - (ema > 30 ? 2 : 1) * DYN_STEP);
    else if (fast > 7000 && dyn < dynCeil) next = Math.min(dynCeil, dyn + DYN_STEP);
    if (next === dyn) return;
    if (next < dyn) {
      if (lastUp && now - lastUp < 12_000) hold = Math.min(hold * 2, 600_000);
      lastUp = 0;
      dynCeil = dyn - DYN_STEP / 2; dynCeilUntil = now + hold;           // do not bounce straight back up
      trial = { from: dyn, ema, at: now };
    } else lastUp = now;
    dynSet(next, now);
  };
  // ── automatic starting quality. Once per visit, shortly after the world first settles (behind the title), and only when
  // the player has not chosen a tier (no `q=`, nothing saved by the menu). Frame intervals are useless here (vsync hides
  // any headroom), so a few frames are timed to completion: render, then a 1-pixel read-back that waits for the GPU.
  // Thresholds from the measured tier costs (docs/contracts/atmosphere.md): medium costs ~0.4x high on a retina screen.
  const autoQ = { on: params.get('shot') !== '1' && params.get('autoq') !== '0' && !params.get('q') && !localStorage.getItem('odessa.quality'),
    samples: [] as number[], done: false, px: new Uint8Array(4) };
  const autoQuality = (r0: number) => {
    if (!autoQ.on || autoQ.done || settledFrames < 40 || document.hidden) return;
    if (localStorage.getItem('odessa.quality')) { autoQ.done = true; return; }   // the player picked a tier meanwhile: theirs wins
    if (settledFrames % 8 !== 0) return;
    const gl = renderer.getContext();
    renderer.setRenderTarget(null);
    gl.readPixels(0, 0, 1, 1, gl.RGBA, gl.UNSIGNED_BYTE, autoQ.px);
    autoQ.samples.push(performance.now() - r0);
    if (autoQ.samples.length < 9) return;
    autoQ.done = true;
    const ms = autoQ.samples.slice(1).sort((a, b) => a - b)[4] + Number(params.get('autoqtest') || 0);   // median of 8, first one dropped (`autoqtest=ms` pretends to be a slower machine)
    const cur = ctx.settings.quality;
    let next: Quality = cur;
    if (cur === 'ultra' || cur === 'high') next = ms > 50 ? 'low' : ms > 22 ? 'medium' : cur;
    else if (cur === 'medium') next = ms > 24 ? 'low' : ms < 7.5 ? 'high' : cur;
    else if (cur === 'low') next = ms < 5 ? 'medium' : cur;
    console.info(`[quality] ${ms.toFixed(1)} ms per finished frame on ${cur}` + (next !== cur ? ` -> starting on ${next}` : ''));
    (window as any).__autoQuality = { ms, from: cur, to: next };
    if (next !== cur) {
      ctx.settings.set('quality', next);
      localStorage.removeItem('odessa.quality');                           // not the player's choice: keep measuring on later visits
      dyn = 1; trial = null; slow = fast = 0; lastChange = performance.now(); resize();
      ctx.bus.emit('perf:quality' as any, { quality: next, frameMs: ms } as any);
    }
    localStorage.setItem('odessa.quality.auto', next);
  };
  const frame = () => {
    const now = performance.now();
    dynTick(now);
    prof.frames++; prof.ms = ema; prof.scale = dyn;
    const dt = Math.min(clock.getDelta(), 0.1);
    ctx.elapsed += dt;
    ctx.frame++;
    ctx.gfx.uniforms.uTime.value = ctx.elapsed;
    debugCam.update(dt);
    if (ctx.debug.freeCam || ctx.cameraOwner === null) ctx.focus.copy(ctx.camera.position);
    for (const s of [...live]) guard(s, 'update', dt);
    for (const s of [...live]) guard(s, 'lateUpdate', dt);
    const r0 = performance.now();
    if (ctx.gfx.render) {
      try { ctx.gfx.render(dt); } catch (e) { console.error('[loop] gfx.render threw; falling back', e); ctx.gfx.render = null; }
    } else {
      renderer.render(ctx.scene, ctx.camera);
    }
    prof.t['(render)'] = (prof.t['(render)'] ?? 0) + performance.now() - r0;
    settledFrames = ctx.busy.count === 0 ? settledFrames + 1 : 0;
    autoQuality(r0);
    (window as any).__settled = settledFrames;
    requestAnimationFrame(frame);
  };
  requestAnimationFrame(frame);
  window.__ready = true;
  console.log(`[boot] ready: ${live.map((s) => s.name).join(', ') || '(no systems)'}` + (Object.keys(failed).length ? ` | FAILED: ${Object.keys(failed).join(', ')}` : ''));
}
