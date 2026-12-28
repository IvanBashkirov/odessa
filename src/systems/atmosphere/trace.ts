// ?trace=1 : what happened in the slow frames. __odessa.debug.trace.report() / .walk(points, seconds). Costs nothing when absent.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { SunCascades } from './shadows';

type Bag = Record<string, number>;
interface Rec { ms: number; js: number; sys: Bag; gl: Bag; shadow: string[]; programs: string[]; adds: Bag; big: string[]; heap: number; at: number; scripts?: string[] }
const OWN = /\/src\/(systems|landmarks|core)\/([\w-]+)/;
const owner = () => { const l = (new Error().stack ?? '').split('\n').slice(3).filter((x) => !x.includes('/trace.ts')); for (const x of l) { const m = OWN.exec(x); if (m) return m[1] === 'landmarks' ? 'landmarks/' + m[2] : m[2]; } return '?'; };

export function installTrace(ctx: GameContext, cascades: SunCascades) {
  const gl = ctx.renderer.getContext() as WebGL2RenderingContext, info = ctx.renderer.info;
  const fresh = (): Rec => ({ ms: 0, js: 0, sys: {}, gl: {}, shadow: [], programs: [], adds: {}, big: [], heap: 0, at: 0 });
  let cur = fresh(), t0 = performance.now(), prof0: Bag = {}, heap0 = 0, frames: Rec[] = [], known = new Set<unknown>(), rendering = false;
  const loaf: { s: number; e: number; scripts: string[] }[] = [];
  try {
    new PerformanceObserver((l) => { for (const e of l.getEntries() as any[]) loaf.push({ s: e.startTime, e: e.startTime + e.duration, scripts: e.scripts.map((q: any) => `${q.duration.toFixed(0)}ms ${q.invokerType}:${String(q.sourceURL).replace(/^.*\/(src|node_modules)\//, '').replace(/\?.*/, '')}:${q.sourceFunctionName} force=${q.forcedStyleAndLayoutDuration.toFixed(0)}`) }); }).observe({ type: 'long-animation-frame', buffered: false } as any);
  } catch { /* not supported */ }
  // time blocked inside GL calls that can stall; uploads outside three's draw (rare) are booked to their system
  const wrap = (n: string, kind: string) => { const f = (gl as any)[n]; if (!f) return; (gl as any)[n] = function (...a: any[]) { const p = performance.now(), r = f.apply(gl, a), d = performance.now() - p; cur.gl[kind] = (cur.gl[kind] ?? 0) + d; if (kind !== 'draw') cur.gl[kind + '#'] = (cur.gl[kind + '#'] ?? 0) + 1; if (d > 3 && kind !== 'draw') { const src = a.find((x) => x && typeof x === 'object'); cur.big.push(`${n} ${d.toFixed(0)}ms [${a.filter((x) => typeof x === 'number').join(',')}] ${src?.constructor?.name ?? ''}${src?.width ? ' ' + src.width + 'x' + src.height : src?.length ? ' ' + src.length : ''}`); } return r; }; };
  for (const n of ['texImage2D', 'texSubImage2D', 'texStorage2D', 'texStorage3D', 'texImage3D', 'texSubImage3D', 'compressedTexImage2D', 'compressedTexSubImage2D', 'generateMipmap']) wrap(n, 'tex');
  for (const n of ['bufferData', 'bufferSubData']) wrap(n, 'buf');
  for (const n of ['linkProgram', 'compileShader', 'getProgramParameter', 'getProgramInfoLog', 'getShaderInfoLog', 'getActiveUniform', 'getActiveAttrib', 'getUniformLocation']) wrap(n, 'prog');
  for (const n of ['readPixels', 'getError', 'finish', 'clientWaitSync', 'getBufferSubData', 'checkFramebufferStatus']) wrap(n, 'sync');
  for (const n of ['drawElements', 'drawArrays', 'drawElementsInstanced', 'drawArraysInstanced']) wrap(n, 'draw');
  const add = THREE.Object3D.prototype.add;
  THREE.Object3D.prototype.add = function (this: THREE.Object3D, ...o: THREE.Object3D[]) { if (!rendering) { const w = owner(); cur.adds[w] = (cur.adds[w] ?? 0) + o.length; } return add.apply(this, o); } as typeof add;
  const orig = ctx.renderer.renderBufferDirect as any; const cams = new Map<THREE.Camera, number>(); const tri: number[] = [];
  (ctx.renderer as any).renderBufferDirect = function (cam: THREE.Camera, ...a: any[]) { const b = info.render.triangles; orig.call(ctx.renderer, cam, ...a); const i = cams.get(cam); if (i !== undefined) tri[i] = (tri[i] ?? 0) + info.render.triangles - b; };

  const api = {
    get frames() { return frames; },
    reset() { frames = []; loaf.length = 0; },
    report(limit = 40, top = 25) {
      for (const f of frames) if (f.ms > limit) { const l = loaf.filter((x) => x.s < f.at && x.e > f.at - f.ms); if (l.length) f.scripts = l.flatMap((x) => x.scripts).slice(0, 8); }
      const s = frames.map((f) => f.ms).sort((a, b) => a - b), n = s.length;
      const fmt = (b: Bag, min: number, d = 1) => Object.entries(b).filter((e) => e[1] >= min).sort((a, c) => c[1] - a[1]).map((e) => `${e[0]} ${e[1].toFixed(d)}`).join(', ');
      return { frames: n, median: +(s[n >> 1] ?? 0).toFixed(1), p95: +(s[Math.floor(n * 0.95)] ?? 0).toFixed(1), worst: +(s[n - 1] ?? 0).toFixed(1), over40: s.filter((x) => x > 40).length, over50: s.filter((x) => x > 50).length,
        slow: frames.map((f, i) => [f, i] as const).filter(([f]) => f.ms > limit).sort((a, b) => b[0].ms - a[0].ms).slice(0, top).map(([f, i]) => `#${i} ${f.ms.toFixed(0)}ms js ${f.js.toFixed(0)} | sys: ${fmt(f.sys, 1.5)} | gl: ${fmt(f.gl, 0.8)} | ${f.big.join(' & ')} | shadow ${f.shadow.join('+')} | new programs ${f.programs.join(',')} | adds ${fmt(f.adds, 3, 0)} | heap ${f.heap.toFixed(0)}MB | ${(f.scripts ?? []).join(' ; ')}`) };
    },
    /** drive the debug camera along [[x, z], …] at eye level for `seconds`, then report */
    async walk(pts: [number, number][], seconds = 20, eye = 1.7) {
      const L = pts.slice(1).map((p, i) => Math.hypot(p[0] - pts[i][0], p[1] - pts[i][1])), total = L.reduce((a, b) => a + b, 0), cam = (ctx as any).debugCam; api.reset();
      const s0 = performance.now(); let head = NaN;
      await new Promise<void>((done) => { const step = () => { const k = (performance.now() - s0) / 1000 / seconds; if (k >= 1) return done(); let d = k * total, i = 0; while (i < L.length - 1 && d > L[i]) d -= L[i++]; const a = pts[i], b = pts[i + 1], u = d / L[i], x = a[0] + (b[0] - a[0]) * u, z = a[1] + (b[1] - a[1]) * u, h = Math.atan2(b[0] - a[0], a[1] - b[1]) * 57.2958; const e = ((h - head + 540) % 360) - 180; head = Number.isNaN(head) ? h : head + e * 0.05; cam.set(x, ctx.terrain.heightAt(x, z) + eye, z, head, 0); requestAnimationFrame(step); }; step(); });
      return api.report();
    },
  };
  (ctx.debug as any).trace = api; (ctx.debug as any).cascades = cascades; (ctx.debug as any).shadowCfg = (c: any) => cascades.force(c);
  let hooked: unknown = null;
  return {
    /** first thing in a frame: close the previous one */
    begin() {
      const now = performance.now(), P = (window as any).__prof; cur.ms = now - t0; cur.at = now; t0 = now;
      if (P) { for (const k in P.t) { const d = P.t[k] - (prof0[k] ?? 0); if (d > 0) { cur.sys[k] = d; cur.js += d; } } prof0 = { ...P.t }; }
      const h = ((performance as any).memory?.usedJSHeapSize ?? 0) / 1e6; cur.heap = h - heap0; heap0 = h;
      for (const p of (info.programs ?? []) as any[]) if (!known.has(p)) { known.add(p); cur.programs.push(p.name || p.cacheKey?.slice(0, 24) || '?'); }
      frames.push(cur); if (frames.length > 6000) frames.shift(); cur = fresh();
      if (ctx.gfx.render && ctx.gfx.render !== hooked) { const g = ctx.gfx.render; hooked = ctx.gfx.render = (dt: number) => { cams.clear(); cascades.lights.forEach((l, i) => cams.set(l.shadow.camera, i)); tri.length = 0; rendering = true; try { g(dt); } finally { rendering = false; } tri.forEach((t, i) => cur.shadow.push(`c${i}:${(t / 1000).toFixed(0)}k`)); }; }
    },
  };
}
