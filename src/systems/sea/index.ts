// The Black Sea. See docs/contracts/sea.md.
import * as THREE from 'three';
import type { GameContext, System } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import type { HeightfieldMeta } from '@/shared/heightfield';
import type { SeaApi } from './api';
import { ShoreFields, halfTexture, rectOf } from './fields';
import { LEVELS, LEVEL_START, makeClipmap } from './grid';
import { Sight } from './sight';
import { InlandWater } from './inland';
import { makeSeaMaterial } from './material';
import { Underwater } from './underwater';
import { NW, RippleTile, Swell, makeNoiseTexture } from './waves';

export default function create(): System {
  const fields = new ShoreFields(), swell = new Swell(), inland = new InlandWater();
  let ripA: RippleTile, ripB: RippleTile, mesh: THREE.Mesh, uw: Underwater;
  let U: Record<string, THREE.IUniform>;
  let state = 0.35, pinned: number | null = null, stateNow = -1, windDirNow = NaN, under = false, cell0 = 0.5;
  const origins = Array.from({ length: LEVELS }, () => new THREE.Vector2());
  const windDir = new THREE.Vector2(-0.8, -0.6);
  const e = { h: 0, dx: 0, dz: 0, nx: 0, nz: 0 };
  let ctxRef: GameContext;

  const sstep = (a: number, b: number, x: number) => { const t = Math.max(0, Math.min(1, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
  const depthAt = (x: number, z: number) => {
    const T = ctxRef.terrain;
    if (T.ready && T.waterAt(x, z) === 2) { const b = inland.bodyAt(x, z); return b ? Math.max(0, b.level! - T.heightAt(x, z)) : 0; }
    const d = fields.sdfAt(x, z); if (d < 0) return 0;
    const g = T.ready ? Math.max(0, -T.heightAt(x, z)) : 5; return fields.auxAt(x, z, 2) > 0.4 ? Math.max(g, 4) : Math.max(g, sstep(6, 220, d) * 9);
  };
  const evalAt = (x: number, z: number) => {
    const open = sstep(0, 0.75, fields.auxAt(x, z, 1)), sh = 0.12 + 0.88 * sstep(-0.1, 2.2, depthAt(x, z));
    const kS = (0.07 + 0.93 * open) * sh, kC = (0.3 + 0.7 * open) * sh, t = U.uTimeS.value;
    let px = x, pz = z;
    for (let i = 0; i < 2; i++) { swell.eval(px, pz, t, kS, kC, e); px = x - e.dx; pz = z - e.dz; }
    swell.eval(px, pz, t, kS, kC, e);
    return e;
  };
  const isSea = (x: number, z: number) => fields.far ? fields.sdfAt(x, z) > 0 : ctxRef.terrain.waterAt(x, z) === 1;
  const sight = new Sight((x, z) => ctxRef.terrain.heightAt(x, z), (x, z) => fields.sdfAt(x, z)); let inView = true, fromLevel = 0;
  const lamps = { pos: Array.from({ length: 10 }, () => new THREE.Vector4()), col: Array.from({ length: 10 }, () => new THREE.Vector3()) };
  const api: SeaApi & { lamps: typeof lamps } = {
    lamps,
    levelAt(x, z) {
      if (isSea(x, z)) return evalAt(x, z).h;
      const b = inland.bodyAt(x, z); return b ? b.level! : null;
    },
    depthAt,
    waveNormalAt(x, z, out = new THREE.Vector3()) { if (!isSea(x, z)) return out.set(0, 1, 0); const q = evalAt(x, z); return out.set(q.nx, 1, q.nz).normalize(); },
    coastDistance: (x, z) => fields.sdfAt(x, z),
    exposureAt: (x, z) => fields.auxAt(x, z, 1),
    seen: (x, z, r = 20) => sight.seen(x, z, r),
    get sightVersion() { return sight.version; },
    get inView() { return inView; },
    get state() { return state; },
    setState(v) { pinned = v; },
    get underwater() { return under; },
  };

  let inlandMat: THREE.Material | null = null;
  const buildInland = (ctx: GameContext) => { if (!ctx.terrain.ready || !inland.bodies.length) return; const m = inland.build(ctx, U, inlandMat); if (m) { inlandMat = m.material as THREE.Material; ctx.scene.add(m); } };

  async function loadGround(ctx: GameContext) {
    const [meta, buf] = await Promise.all([fetchJson<HeightfieldMeta>('data/terrain/meta.json'), fetchBin('data/terrain/height.bin')]);
    if (!meta || !buf) return;
    await new Promise((r) => setTimeout(r, 0));
    U.uHeight.value = halfTexture(new Uint16Array(buf), meta.cols, meta.rows, meta.heightScale, meta.heightOffset, false);
    U.uHeightRect.value.copy(rectOf(meta)); U.uHasHeight.value = 1;
    ctx.busy.count += 0;
  }

  return {
    name: 'sea', order: 130,
    init(ctx) {
      ctxRef = ctx;
      const g = ctx.gfx.uniforms, blank = new THREE.DataTexture(new Uint8Array([255, 255, 0, 255]), 1, 1); blank.needsUpdate = true;
      const lin = (h: number) => { const c = new THREE.Color(h); return new THREE.Vector3(c.r, c.g, c.b); };
      const res = ctx.settings.quality === 'low' ? 256 : 512;
      ripA = new RippleTile(23, res, 3.1, 0.22, 11); ripB = new RippleTile(6.1, res, 0.7, 0.05, 23);
      const noise = makeNoiseTexture(ctx.renderer);
      U = {
        uTime: g.uTime, uTimeS: { value: 0 }, uSunDir: g.uSunDir, uSunColor: g.uSunColor, uAmbientColor: g.uAmbientColor, uNight: g.uNight,
        uNearSdf: { value: blank }, uNearAux: { value: blank }, uFarSdf: { value: blank }, uFarAux: { value: blank }, uHeight: { value: blank }, uNoise: { value: noise.texture },
        uNearRect: { value: new THREE.Vector4() }, uFarRect: { value: new THREE.Vector4() }, uHeightRect: { value: new THREE.Vector4(0, 0, 1, 1) }, uHasFields: { value: 0 }, uHasHeight: { value: 0 },
        uWaveA: { value: swell.a }, uWaveB: { value: swell.b }, uState: { value: state }, uSurf: { value: 0.16 }, uWhitecap: { value: 0 }, uClarity: { value: 0.62 },
        uRipA: { value: ripA.rt.texture }, uRipB: { value: ripB.rt.texture }, uRipSize: { value: new THREE.Vector2(23, 6.1) }, uRipple: { value: 0.12 }, uWindDir: { value: windDir },
        uDeep: { value: lin(0x15474f) }, uMid: { value: lin(0x2b7f85) }, uShallow: { value: lin(0x66c4b6) },
        uLampPos: { value: lamps.pos }, uLampCol: { value: lamps.col },
        uOrigin: { value: origins }, uCell0: { value: cell0 }, uFarExtent: { value: 38000 }, uDrape: { value: 1 },
      };
      const geo = makeClipmap();
      mesh = new THREE.Mesh(geo, makeSeaMaterial(ctx, U)); mesh.name = 'sea'; mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.renderOrder = 5;
      ctx.scene.add(mesh);
      uw = new Underwater(); ctx.scene.add(uw.group);
      ctx.bus.on('service:provided', (ev) => { if (ev.name === 'sky') { (mesh.material as THREE.Material).dispose(); mesh.material = makeSeaMaterial(ctx, U); inlandMat = null; buildInland(ctx); } });

      ctx.busy.track((async () => {
        if (await fields.load()) {
          U.uNearSdf.value = fields.near!.sdfTex; U.uNearAux.value = fields.near!.auxTex; U.uFarSdf.value = fields.far!.sdfTex; U.uFarAux.value = fields.far!.auxTex;
          U.uNearRect.value.copy(rectOf(fields.near!.def)); U.uFarRect.value.copy(rectOf(fields.far!.def)); U.uHasFields.value = 1; sight.reset();
        }
        await inland.load(); buildInland(ctx);
      })().catch((er) => console.error('[sea] load', er)), 'sea');
      ctx.busy.track(loadGround(ctx).catch((er) => console.error('[sea] ground', er)), 'sea-ground');
      ctx.bus.on('terrain:ready', () => { buildInland(ctx); sight.reset(); });
      ctx.provide<SeaApi>('sea', api);
    },
    update(dt, ctx) {
      const sky = ctx.use<any>('sky'), w = ctx.gfx.uniforms.uWind.value, wl = Math.hypot(w.x, w.y);
      // sea breeze: glassy at dawn, best chop mid-afternoon, easing in the evening
      const h = ctx.time.hours, day = 0.45 + 0.75 * Math.exp(-(((h - 15.5) / 4.6) ** 2));
      const wind = sky?.weather?.wind ?? 4;
      const target = pinned ?? Math.max(0.02, Math.min(1, wind < 7 ? (wind / 4) * 0.33 * day : 0.45 + (wind - 7) / 14));
      state = stateNow < 0 ? target : state + (target - state) * Math.min(1, dt * 0.25);
      if (wl > 1e-3) { windDir.x += (w.x / wl - windDir.x) * Math.min(1, dt * 0.2 + (stateNow < 0 ? 1 : 0)); windDir.y += (w.y / wl - windDir.y) * Math.min(1, dt * 0.2 + (stateNow < 0 ? 1 : 0)); windDir.normalize(); }
      const wd = (Math.atan2(windDir.x, -windDir.y) * 180) / Math.PI;
      if (Math.abs(state - stateNow) > 0.002 || Math.abs(wd - windDirNow) > 1) { swell.set(state, wd); stateNow = state; windDirNow = wd; }
      U.uState.value = state; U.uTimeS.value = ctx.elapsed;
      U.uSurf.value = 0.07 + 0.26 * Math.min(1, state * 1.25); U.uWhitecap.value = Math.max(0, (state - 0.3) * 1.3);
      U.uRipple.value = 0.055 + 0.2 * Math.sqrt(state);

      const c = ctx.camera.position;
      const q = ctx.settings.quality === 'low' ? 2 : ctx.settings.quality === 'medium' ? 1 : 0;
      cell0 = 0.5 * 2 ** Math.max(q, Math.floor(Math.log2(Math.max(1, Math.abs(c.y) / 14))) + q); U.uCell0.value = cell0;
      for (let l = 0; l < LEVELS; l++) { const s = cell0 * 2 ** l * 2; origins[l].set(Math.floor(c.x / s) * s, Math.floor(c.z / s) * s); }

      // draw only what can be seen: nothing inland, just the coarse outer rings when the nearest visible water is far away
      let from = 0;
      if (fields.far && ctx.terrain.ready) {
        sight.update(c); const near = sight.nearestInView(ctx.camera as THREE.PerspectiveCamera) * 0.8; inView = near < Infinity;
        if (inView) while (from < LEVELS - 1 && 16 * cell0 * 2 ** (from + 1) * 1.6 < near) from++;
      } else inView = true;
      mesh.visible = inView; if (from !== fromLevel) { fromLevel = from; mesh.geometry.setDrawRange(LEVEL_START[from], Infinity); }
      inland.cull(c, ctx.terrain.ready ? ctx.terrain.heightAt(c.x, c.z) : 0);

      const was = under; const lv = c.y < 3 ? api.levelAt(c.x, c.z) : null;
      under = lv !== null && c.y < lv - 0.02; if (was !== under) ctx.bus.emit('sea:underwater', { under });
      uw.update(ctx.camera, under ? lv! - c.y + 0.01 : 0, ctx.gfx.uniforms.uSunColor.value, ctx.gfx.uniforms.uAmbientColor.value, ctx.gfx.uniforms.uSunDir.value.y);
    },
    lateUpdate(_dt, ctx) { if (!inView && !inland.mesh?.visible) return; ripA.render(ctx.renderer, ctx.elapsed); ripB.render(ctx.renderer, ctx.elapsed); },
    dispose() { mesh?.geometry.dispose(); ripA?.dispose(); ripB?.dispose(); },
  };
}
