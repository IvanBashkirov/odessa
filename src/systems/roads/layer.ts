// Streams road tiles: near (full geometry), mid (one flat mesh), far (2 km ribbons).
import * as THREE from 'three';
import type { GameContext, SurfacePatch } from '@/core/api';
import { fetchBin } from '@/core/net';
import { ChunkStreamer, type ChunkHandle } from '@/core/streamer';
import { WorkerPool } from '@/core/workers';
import { CHUNK, WORLD_BOUNDS, geoToWorld } from '@/shared/coords';
import { MATS, MARK } from './format';
import { Feed, weight } from './feed';
import type { Fill, Geo, Job, Out } from './mesh';

const DECAL: Record<number, string> = {
  [MARK.line]: 'lane_dash', [MARK.zebra]: 'zebra_stripe', [MARK.zebraY]: 'zebra_stripe_b', [MARK.stop]: 'stop_line', [MARK.arrowS]: 'arrow_straight', [MARK.arrowL]: 'arrow_left', [MARK.arrowR]: 'arrow_right',
  [MARK.arrowSL]: 'arrow_straight_left', [MARK.arrowSR]: 'arrow_straight_right', [MARK.zigzag]: 'stop_zigzag', [MARK.manhole]: 'manhole_odesa', [MARK.manhole2]: 'manhole_vodokanal', [MARK.manhole3]: 'manhole_zvyazok', [MARK.manholeOld]: 'manhole_old',
  [MARK.drain]: 'drain_grate', [MARK.oil]: 'oil_stain_1', [MARK.crack]: 'crack_1', [MARK.puddle]: 'puddle_1',
};
const FAR = 2048, MID = 512;
/** near tiles show kerb profiles, rails, sleepers and every texture only this close (m) */
const DETAIL = 60;

/** a mesh whose index is recompacted on the CPU: parts can be hidden, thinned or cut by a circle */
interface Part { key: string; idx: Uint32Array; cuts: number[]; off: number }
class Thin {
  mesh: THREE.Mesh; private parts: Part[]; private sig = '';
  constructor(mesh: THREE.Mesh, parts: Part[]) { this.mesh = mesh; this.parts = parts; }
  /** draw size tier `tier`, without the `hidden` parts and without triangles inside the circle [x, z, r] (mesh space) */
  set(tier: number, hidden: Set<string>, hole: [number, number, number] | null, sig: string): boolean {
    if (sig === this.sig) return false; this.sig = sig;
    const g = this.mesh.geometry, A = g.index!.array as Uint16Array | Uint32Array, P = g.attributes.position.array; let n = 0; const r2 = hole ? hole[2] * hole[2] : 0;
    for (const p of this.parts) { if (hidden.has(p.key)) continue; const e = p.cuts[Math.min(tier, p.cuts.length - 1)];
      for (let i = 0; i < e; i += 3) { const a = p.idx[i] + p.off, b = p.idx[i + 1] + p.off, c = p.idx[i + 2] + p.off;
        if (hole && (P[a * 3] - hole[0]) ** 2 + (P[a * 3 + 2] - hole[1]) ** 2 < r2 && (P[b * 3] - hole[0]) ** 2 + (P[b * 3 + 2] - hole[1]) ** 2 < r2 && (P[c * 3] - hole[0]) ** 2 + (P[c * 3 + 2] - hole[1]) ** 2 < r2) continue;
        A[n++] = a; A[n++] = b; A[n++] = c; } }
    g.setDrawRange(0, n); g.index!.clearUpdateRanges(); g.index!.addUpdateRange(0, n); g.index!.needsUpdate = true; this.mesh.visible = n > 0; return true;
  }
}

export function toGeometry(g: Geo): THREE.BufferGeometry {
  const b = new THREE.BufferGeometry();
  b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3));
  b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 3, true));
  if (g.uv.length) b.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  b.setAttribute('color', new THREE.BufferAttribute(g.col, 3, true));
  b.setIndex(new THREE.BufferAttribute(g.pos.length / 3 > 65535 ? g.idx : new Uint16Array(g.idx), 1));
  b.computeBoundingSphere();
  return b;
}

export class RoadLayer {
  private ctx: GameContext; private pool = new WorkerPool<Job, Out>(() => new Worker(new URL('./roads.worker.ts', import.meta.url), { type: 'module' }), 4);
  private near: ChunkStreamer; private flat: ChunkStreamer; private far: ChunkStreamer;
  private rasters = new Map<string, Uint8Array>();
  private mats: (THREE.Material | null)[] = []; kerbMat!: THREE.Material; paintMat!: THREE.Material; private decalMat!: THREE.Material; steelMat!: THREE.Material; stoneMat!: THREE.Material; private flatMat!: THREE.Material; private farMat!: THREE.Material; liteMat!: THREE.Material; private sleeperMat!: THREE.Material;
  private sleeperGeo = new THREE.BoxGeometry(2.6, 0.18, 0.24); private rep: number[] = []; mean: number[] = []; private decals: Record<number, number[]> = {};
  private hidden = new Set<string>();

  readonly feed: Feed;
  constructor(ctx: GameContext) {
    this.ctx = ctx; this.feed = new Feed(ctx); this.materials(); this.samples(); const c = this.feed.ctx;
    this.near = new ChunkStreamer(c, { name: 'roads-near', chunkSize: CHUNK, lods: [230], maxConcurrent: 3, load: (x, z, _l, s) => this.loadNear(x, z, s) });
    this.flat = new ChunkStreamer(c, { name: 'roads-mid', chunkSize: MID, lods: [1500], maxConcurrent: 3, load: (x, z, _l, s) => this.loadMid(x, z, s) });
    this.far = new ChunkStreamer(c, { name: 'roads-far', chunkSize: FAR, lods: [11000], maxConcurrent: 2, load: (x, z, _l, s) => this.loadFar(x, z, s) });
    this.feed.pending = () => this.near.pending + this.flat.pending + this.far.pending;
  }
  mat(name: string): THREE.Material { return this.mats[Math.max(0, (MATS as readonly string[]).indexOf(name))]!; }
  private fixes: { id: number; o: number[]; m: number[] }[] = [];
  setFix(f: { id: number; o: number[]; m: number[] }[]) { this.fixes = f; }
  private fills: Record<string, Fill> = {};
  setFill(f: Record<string, Fill>) { this.fills = f; }
  setIndex(near: string[], far: string[]) { this.haveNear = new Set(near); this.haveFar = new Set(far); }
  private haveNear: Set<string> | null = null; private haveFar: Set<string> | null = null;
  /** far ribbons are cut away where the mid tiles stand */
  private uCut = { value: new THREE.Vector3() };
  update() { const f = this.ctx.focus; this.uCut.value.set(f.x, f.z, 1420 * this.ctx.settings.viewScale); this.feed.update(); this.near.update(); this.flat.update(); this.far.update(); this.lod(); if (this.sample && this.ctx.busy.count === 0 && ++this.settled > 60) { this.sample.removeFromParent(); for (const o of this.sample.children) (o as THREE.Mesh).geometry.dispose(); this.sample = null; } }
  /** one hidden triangle per material while the title is up, so that post's warm-up compiles every road shader before the first drive */
  private sample: THREE.Group | null = null; private settled = 0;
  private samples() {
    const g = (this.sample = new THREE.Group()); g.name = 'roads:shaders'; g.visible = false;
    const tri = (uv: boolean): Geo => ({ pos: new Float32Array(9), nor: new Int8Array(9), uv: new Float32Array(uv ? 6 : 0), col: new Uint8Array(9), idx: new Uint32Array([0, 1, 2]) });
    for (const m of [...this.mats, this.kerbMat, this.stoneMat, this.steelMat, this.paintMat, this.decalMat, this.flatMat, this.farMat, this.liteMat]) if (m) { const o = new THREE.Mesh(toGeometry(tri(m !== this.flatMat && m !== this.farMat && m !== this.liteMat)), m); o.receiveShadow = m !== this.farMat; o.castShadow = m === this.stoneMat; g.add(o); }
    const s = new THREE.InstancedMesh(this.sleeperGeo.clone(), this.sleeperMat, 1); s.setColorAt(0, new THREE.Color(1, 1, 1)); s.receiveShadow = true; g.add(s); this.ctx.scene.add(g);
  }
  private thinM = new Map<string, Thin>(); private thinF = new Map<string, Thin>(); private nears = new Map<string, { full: THREE.Object3D[]; lite: THREE.Object3D[]; on: boolean | null }>();
  private lx = 1e9; private lz = 1e9; private lh = 0; private stale = true; private none = new Set<string>();
  /** level of detail; only when the player has moved, at most one far index rebuilt per frame */
  private lod() {
    const f = this.ctx.focus, a = this.feed.focus, cam = this.ctx.camera.position, high = cam.y - this.ctx.terrain.heightAt(cam.x, cam.z) > 60 ? 1 : 0;
    if (!this.stale && Math.hypot(f.x - this.lx, f.z - this.lz) < 6 && high === this.lh) return;
    this.lx = f.x; this.lz = f.z; this.lh = high; this.stale = false;
    const dist = (k: string, s: number, p = f) => { const i = k.indexOf('_'), x = +k.slice(0, i) * s, z = +k.slice(i + 1) * s; return Math.hypot(Math.max(x - p.x, 0, p.x - x - s), Math.max(z - p.z, 0, p.z - z - s)); }; let thinned = 0;
    for (const [k, n] of this.nears) { const on = Math.min(dist(k, CHUNK), dist(k, CHUNK, a)) < DETAIL + (n.on ? 15 : 0); if (on === n.on) continue; n.on = on; for (const o of n.full) o.visible = on; for (const o of n.lite) o.visible = !on; }
    for (const [k, t] of this.thinM) { const d = dist(k, MID), tier = d < (high ? 700 : 450) ? 0 : d < (high ? 1300 : 900) ? 1 : 2; let h = ''; const i = k.indexOf('_'), x = +k.slice(0, i) * 2, z = +k.slice(i + 1) * 2; for (const q of [x + '_' + z, x + 1 + '_' + z, x + '_' + (z + 1), x + 1 + '_' + (z + 1)]) h += this.hidden.has(q) ? 1 : 0; if (thinned >= 1 && !this.feed.fast) { this.stale = true; continue; } if (t.set(tier, this.hidden, null, tier + h)) thinned++; }
    const R = this.uCut.value.z, reach = high ? 1e9 : 7000; let built = false;
    for (const [k, t] of this.thinF) {
      const d = dist(k, FAR), i = k.indexOf('_'), x = +k.slice(0, i) * FAR, z = +k.slice(i + 1) * FAR;
      if (d > reach) { t.mesh.visible = false; t.set(3, this.none, null, 'off'); t.mesh.visible = false; continue; }
      const tier = d < (high ? 3000 : 1500) ? 1 : d < (high ? 6000 : 3500) ? 2 : 3, cut = d < R; const sig = tier + (cut ? ':' + Math.round(f.x / 48) + ',' + Math.round(f.z / 48) : '');
      if (built || (thinned && !this.feed.fast)) { this.stale = true; continue; } built = t.set(tier, this.none, cut ? [Math.round(f.x / 48) * 48 - x, Math.round(f.z / 48) * 48 - z, R - 40] : null, sig);
    }
  }
  reset() { this.near.reset(); this.flat.reset(); this.far.reset(); }

  /** class raster, −1 when the tile is not loaded */
  raster = (x: number, z: number): number => {
    const cx = Math.floor(x / CHUNK), cz = Math.floor(z / CHUNK); const r = this.rasters.get(cx + '_' + cz); if (!r) return -1;
    return r[Math.floor(z - cz * CHUNK) * CHUNK + Math.floor(x - cx * CHUNK)];
  };

  private materials() {
    const ctx = this.ctx, T = ctx.use<any>('textures'); const K = 255 / 200;
    const off = (n: number) => ({ polygonOffset: true, polygonOffsetFactor: -n, polygonOffsetUnits: -n });
    const mk = (name: string, p: THREE.MeshStandardMaterialParameters, o?: any): THREE.Material => {
      let m: THREE.Material;
      const col = new THREE.Color(K, K, K).multiply(new THREE.Color((p.color as any) ?? 0xffffff));
      if (T?.material) m = T.material(name, { vertexColors: true, ...p, color: col }, o);
      else { const s = ctx.gfx.tex(name); m = new THREE.MeshStandardMaterial({ map: s.map, normalMap: s.normalMap ?? null, roughnessMap: s.roughnessMap ?? null, vertexColors: true, ...p, color: col }); }
      if (name === 'sett_fan') { // the arcs are drawn by shearing the courses; at full height they read as waves of pillows, so take two thirds out
        const prev = m.onBeforeCompile, key = m.customProgramCacheKey.bind(m);
        m.onBeforeCompile = (s, r) => { prev.call(m, s, r); s.fragmentShader = s.fragmentShader.replace('#include <uv_pars_fragment>', '#include <uv_pars_fragment>\nvec2 fanUv(vec2 u){ float s=fract(u.x*2.)-.5; return u-vec2(0.,.20*(.25-s*s)); }\n#define vMapUv fanUv(vMapUv)\n#define vNormalMapUv fanUv(vNormalMapUv)\n#define vRoughnessMapUv fanUv(vRoughnessMapUv)'); };
        m.customProgramCacheKey = () => key() + '|fan';
      }
      m.name = 'roads:' + name; return ctx.gfx.prepMaterial(m);
    };
    MATS.forEach((name, i) => {
      // worn stone: soft joints and a broad, low sheen, under lamps and low sun alike
      const stone = /^sett|lava/.test(name) ? { normalScale: new THREE.Vector2(0.42, 0.42), roughness: 1.35 } : {};
      this.mats[i] = mk(name, { ...off(1), ...stone }, { detile: /asphalt|dirt|grass|gravel/.test(name), macro: 1 });
      this.rep[i] = (T?.get?.(name) ?? ctx.gfx.tex(name)).repeatMeters; const c: THREE.Color = T?.mean?.(name) ?? new THREE.Color(0.2, 0.2, 0.2); this.mean.push(c.r, c.g, c.b);
    });
    for (const n of ['kerb_granite', 'concrete']) { const c: THREE.Color = T?.mean?.(n) ?? new THREE.Color(0.3, 0.3, 0.3); this.mean.push(c.r, c.g, c.b); }
    this.kerbMat = mk('kerb_granite', off(1)); this.stoneMat = mk('concrete', off(1));
    this.steelMat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(0.62 * K, 0.62 * K, 0.63 * K), roughness: 0.34, metalness: 0.55, name: 'roads:steel', ...off(2) }));
    this.paintMat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, color: new THREE.Color(K, K, K * 0.92), roughness: 0.8, name: 'roads:paint', ...off(3) }));
    this.sleeperMat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xffffff, roughness: 0.95, name: 'roads:sleeper' }));
    const flat = (n: number, name: string) => { const m = new THREE.MeshLambertMaterial({ vertexColors: true, name, ...off(n) }); m.onBeforeCompile = (s) => { s.vertexShader = s.vertexShader.replace('#include <color_vertex>', '#include <color_vertex>\nvColor.rgb*=vColor.rgb;').replace('#include <begin_vertex>', `#include <begin_vertex>\n{ vec4 w0=modelMatrix*vec4(position,1.); float dd=distance(w0.xyz,cameraPosition); transformed.y+=${name === 'roads:far' ? 'dd*.0011' : name === 'roads:lite' ? '0.' : 'dd*.0004'};${name === 'roads:far' ? ' vRw=w0.xz;' : ''} }`); if (name === 'roads:far') { s.uniforms.uCut = this.uCut; s.vertexShader = s.vertexShader.replace('#include <common>', '#include <common>\nvarying vec2 vRw;'); s.fragmentShader = s.fragmentShader.replace('#include <common>', '#include <common>\nvarying vec2 vRw; uniform vec3 uCut;').replace('#include <color_fragment>', '#include <color_fragment>\nif (distance(vRw,uCut.xy)<uCut.z) discard;'); } }; m.customProgramCacheKey = () => name; return ctx.gfx.prepMaterial(m); };
    this.flatMat = flat(1, 'roads:mid'); this.farMat = flat(1, 'roads:far'); this.liteMat = flat(1, 'roads:lite');
    if (T?.decal) { let tex: any = null; for (const [k, n] of Object.entries(DECAL)) { const d = T.decal(n); tex ??= d.texture; if (d.texture === tex) this.decals[+k] = [d.u0, d.v0, d.u1, d.v1]; }
      const m = new THREE.MeshStandardMaterial({ map: tex, vertexColors: true, color: new THREE.Color(K, K, K), transparent: true, depthWrite: false, roughness: 0.8, name: 'roads:decals', ...off(3) }); this.decalMat = ctx.gfx.prepMaterial(m); }
    else this.decalMat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, ...off(3) }));
  }

  private job(kind: Job['kind'], buf: ArrayBuffer, cx: number, cz: number, size: number): Job {
    const cell = kind === 'far' ? 32 : 8, n = size / cell + 3, x0 = cx * size, z0 = cz * size; const h = new Float32Array(n * n), T = this.ctx.terrain;
    for (let r = 0, i = 0; r < n; r++) for (let c = 0; c < n; c++) h[i++] = T.heightAt(x0 + (c - 1) * cell, z0 + (r - 1) * cell);
    const lm = this.ctx.use<any>('landmarks'); const clear: number[][] = [], suppressed: number[] = [];
    if (lm) {
      for (const L of lm.list ?? []) for (const k of ['roads', '*']) for (const ring of L.manifest?.clear?.[k] ?? []) { const r: number[] = []; let a = 1e9, b = 1e9, c = -1e9, d = -1e9; for (const [la, lo] of ring) { const p = geoToWorld(la, lo); r.push(p.x, p.z); a = Math.min(a, p.x); c = Math.max(c, p.x); b = Math.min(b, p.z); d = Math.max(d, p.z); } if (c > x0 - 5 && a < x0 + size + 5 && d > z0 - 5 && b < z0 + size + 5) clear.push(r); }
      if (kind === 'near') for (const s of lm.suppressed ?? []) if (s[0] === 'w') suppressed.push(+s.slice(1));
    }
    return { kind, buf, x0, z0, size, h, n, cell, rep: this.rep, mean: this.mean, decals: this.decals, clear, suppressed, fill: kind === 'near' ? this.fills[cx + '_' + cz] : undefined,
      fix: kind === 'near' ? this.fixes.filter((f) => f.o.some((_, i) => !(i & 1) && f.o[i] > x0 - 2 && f.o[i] < x0 + size + 2 && f.o[i + 1] > z0 - 2 && f.o[i + 1] < z0 + size + 2)).map((f) => ({ id: f.id, o: f.o.map((v, i) => v - (i & 1 ? z0 : x0)), m: f.m.map((v, i) => v - (i & 1 ? z0 : x0)) })) : undefined };
  }
  private run(j: Job, signal: AbortSignal) { return this.pool.run(j, [j.buf, j.h.buffer as ArrayBuffer], signal); }

  private async loadFar(cx: number, cz: number, signal: AbortSignal): Promise<ChunkHandle | null> {
    const k = cx + '_' + cz; if (this.haveFar && !this.haveFar.has(k)) return null;
    const buf = await this.packed('fp', cx, cz); if (!buf || signal.aborted) return null;
    const o = await this.run(this.job('far', buf, cx, cz, FAR), signal), q = o.groups[0]; if (!q) return null;
    return this.thin(this.thinF, k, 'roads-far:', q.geo, [{ key: k, idx: q.geo.idx.slice(), cuts: q.cuts!, off: 0 }], this.farMat, cx * FAR, cz * FAR, signal);
  }
  /** four mid tiles in one mesh */
  private async loadMid(cx: number, cz: number, signal: AbortSignal): Promise<ChunkHandle | null> {
    const sub = await Promise.all([[0, 0], [1, 0], [0, 1], [1, 1]].map(async ([i, j]) => {
      const x = cx * 2 + i, z = cz * 2 + j, key = x + '_' + z; if (this.haveNear && !this.haveNear.has(key)) return null;
      const buf = await this.packed('mp', x, z); if (!buf || signal.aborted) return null;
      return { key, dx: i * CHUNK, dz: j * CHUNK, o: await this.run(this.job('mid', buf, x, z, CHUNK), signal) };
    }));
    if (signal.aborted) return null;
    const src: { g: Geo; key: string; cuts: number[]; dx: number; dz: number }[] = [];
    for (const s of sub) if (s) { for (const q of s.o.groups) src.push({ g: q.geo, key: s.key, cuts: q.cuts!, dx: s.dx, dz: s.dz }); if (s.o.steel) src.push({ g: s.o.steel, key: s.key, cuts: [s.o.steel.idx.length, 0], dx: s.dx, dz: s.dz }); }
    if (!src.length) return null;
    let nv = 0, ni = 0; for (const s of src) { nv += s.g.pos.length / 3; ni += s.g.idx.length; }
    const X = (cx + 0.5) * MID, Z = (cz + 0.5) * MID, m: Geo = { pos: new Float32Array(nv * 3), nor: new Int8Array(nv * 3), uv: new Float32Array(0), col: new Uint8Array(nv * 3), idx: new Uint32Array(ni) }; const parts: Part[] = []; let v = 0, i0 = 0;
    for (const s of src) if (!(await this.feed.step(X, Z, () => { const P = s.g.pos; for (let i = 0; i < P.length; i += 3) { m.pos[v * 3 + i] = P[i] + s.dx; m.pos[v * 3 + i + 1] = P[i + 1]; m.pos[v * 3 + i + 2] = P[i + 2] + s.dz; } m.nor.set(s.g.nor, v * 3); m.col.set(s.g.col, v * 3); for (let i = 0; i < s.g.idx.length; i++) m.idx[i0 + i] = s.g.idx[i] + v; i0 += s.g.idx.length; parts.push({ key: s.key, idx: s.g.idx, cuts: s.cuts, off: v }); v += P.length / 3; }, signal))) return null;
    return this.thin(this.thinM, cx + '_' + cz, 'roads-mid:', m, parts, this.flatMat, cx * MID, cz * MID, signal);
  }
  private async thin(map: Map<string, Thin>, k: string, pre: string, geo: Geo, parts: Part[], mat: THREE.Material, x: number, z: number, signal: AbortSignal): Promise<ChunkHandle | null> {
    const s = map === this.thinM ? MID : FAR; let made: THREE.Mesh | null = null;
    await this.feed.mesh(x + s / 2, z + s / 2, weight(geo), geo.idx.length / 3, () => { const b = toGeometry(geo), m = (made = new THREE.Mesh(b, mat)); m.name = pre + k; m.receiveShadow = map === this.thinM; m.position.set(x, 0, z); m.matrixAutoUpdate = false; m.updateMatrix(); m.updateMatrixWorld(true); this.ctx.scene.add(m); return m; }, signal);
    const m = made as THREE.Mesh | null; if (!m) return null; const b = m.geometry; if (signal.aborted) { m.removeFromParent(); b.dispose(); return null; }
    const t = new Thin(m, parts); map.set(k, t); this.stale = true;
    return { object: m, dispose: () => { b.dispose(); if (map.get(k) === t) map.delete(k); } };
  }
  private packs = new Map<string, Promise<ArrayBuffer | null>>();
  /** mid tiles are fetched in 1 km packs, far tiles in 8 km packs */
  private async packed(dir: string, cx: number, cz: number): Promise<ArrayBuffer | null> {
    const k = dir + '/' + Math.floor(cx / 4) + '_' + Math.floor(cz / 4); let p = this.packs.get(k);
    if (!p) { p = fetchBin(`data/roads/${k}.bin`).catch(() => { this.packs.delete(k); return null; }); this.packs.set(k, p); if (this.packs.size > 60) this.packs.delete(this.packs.keys().next().value!); }
    const b = await p; if (!b) return null; const n = new Int32Array(b, 0, 1)[0], h = new Int32Array(b, 4, n * 4);
    for (let i = 0; i < n; i++) if (h[i * 4] === cx && h[i * 4 + 1] === cz) return b.slice(h[i * 4 + 2], h[i * 4 + 2] + h[i * 4 + 3]);
    return null;
  }
  private hideMid(k: string, h: boolean) { if (h) this.hidden.add(k); else this.hidden.delete(k); this.stale = true; }

  private async loadNear(cx: number, cz: number, signal: AbortSignal): Promise<ChunkHandle | null> {
    if (this.haveNear && !this.haveNear.has(cx + '_' + cz)) return null;
    const buf = await fetchBin(`data/roads/n/${cx}_${cz}.bin`, signal); if (!buf) return null;
    let o: Out;
    try { o = await this.run(this.job('near', buf, cx, cz, CHUNK), signal); } catch (e) { // file replaced while it was being served: fetch it once more
      if (signal.aborted) return null; await new Promise((r) => setTimeout(r, 600)); const b2 = await fetchBin(`data/roads/n/${cx}_${cz}.bin`, signal); if (!b2) return null; o = await this.run(this.job('near', b2, cx, cz, CHUNK), signal); }
    if (signal.aborted) return null;
    const g = new THREE.Group(), key = cx + '_' + cz; const disp: { dispose(): void }[] = [], always: THREE.Object3D[] = [];
    const lod = { full: [] as THREE.Object3D[], lite: [] as THREE.Object3D[], on: null };
    const X = (cx + 0.5) * CHUNK, Z = (cz + 0.5) * CHUNK, jobs: Promise<unknown>[] = []; g.position.set(cx * CHUNK, 0, cz * CHUNK); g.matrixAutoUpdate = false; g.updateMatrix(); g.updateMatrixWorld(true); g.name = 'roads:' + key; this.ctx.scene.add(g);
    /** sent to the GPU a few per frame; shown together when all are there. `list` = shown by distance only */
    const add = (geo: Geo | undefined, mat: THREE.Material, order = 0, list = always) => { if (!geo) return; jobs.push(this.feed.mesh(X, Z, weight(geo), geo.idx.length / 3, () => { const b = toGeometry(geo); disp.push(b); const m = new THREE.Mesh(b, mat); m.receiveShadow = true; m.castShadow = false; m.renderOrder = order; m.matrixAutoUpdate = false; g.add(m); m.updateMatrixWorld(true); list.push(m); return m; }, signal)); };
    for (const q of o.groups) add(q.geo, this.mats[q.mat]!, 0, q.minor ? lod.full : always);
    add(o.marks, this.decalMat, 2); add(o.kerb, this.kerbMat, 0, lod.full); add(o.steel, this.steelMat, 0, lod.full); add(o.stone, this.stoneMat, 0, lod.full); add(o.lite, this.liteMat, 0, lod.lite);
    if (o.sleepers) jobs.push(this.feed.mesh(X, Z, (o.sleepers.length / 5) * 76, (o.sleepers.length / 5) * 12, () => {
      const n = o.sleepers!.length / 5, im = new THREE.InstancedMesh(this.sleeperGeo, this.sleeperMat, n), m = new THREE.Matrix4(), c = new THREE.Color();
      for (let i = 0; i < n; i++) { const s = o.sleepers!, k = i * 5; m.makeRotationY(s[k + 3]); m.setPosition(s[k], s[k + 1], s[k + 2]); im.setMatrixAt(i, m); const v = 0.8 + 0.3 * ((i * 0.618) % 1); if (s[k + 4] === 1) c.setRGB(0.30 * v, 0.285 * v, 0.26 * v); else c.setRGB(0.115 * v, 0.085 * v, 0.06 * v); im.setColorAt(i, c); }
      im.receiveShadow = true; im.computeBoundingSphere(); im.matrixAutoUpdate = false; disp.push(im); g.add(im); im.updateMatrixWorld(true); lod.full.push(im); return im;
    }, signal));
    if (o.raster) this.rasters.set(key, o.raster); // the ground is known before it is drawn
    const drop = () => { g.removeFromParent(); for (const d of disp) d.dispose(); };
    try { await Promise.all(jobs); } catch (e) { drop(); throw e; }
    if (signal.aborted) { drop(); if (!this.nears.has(key)) this.rasters.delete(key); return null; }
    const grp = 'roads:' + key; const patches: SurfacePatch[] = [];
    for (const s of o.steps ?? []) patches.push({ ring: s.ring, thickness: 0.6, tag: 'steps', heightAt: stairHeight(s.line, s.ys) });
    for (const p of o.plats ?? []) patches.push({ ring: p.ring, thickness: 1.5, tag: 'platform', heightAt: () => p.h });
    if (patches.length) this.ctx.collision.addSurfaces(grp, patches);
    for (const m of always) m.visible = true;
    this.nears.set(key, lod); this.hideMid(key, true);
    return { object: g, dispose: () => { this.hideMid(key, false); if (this.nears.get(key) === lod) this.nears.delete(key); for (const d of disp) d.dispose(); this.rasters.delete(key); this.ctx.collision.removeGroup(grp); } };
  }
  static coversWorld() { return WORLD_BOUNDS; }
}
function stairHeight(line: number[], ys: number[]) {
  return (x: number, z: number) => { let b = 1e18, y = ys[0]; for (let i = 0; i + 3 < line.length; i += 2) { const dx = line[i + 2] - line[i], dz = line[i + 3] - line[i + 1], l2 = dx * dx + dz * dz || 1; const t = Math.max(0, Math.min(1, ((x - line[i]) * dx + (z - line[i + 1]) * dz) / l2)); const d = (line[i] + dx * t - x) ** 2 + (line[i + 1] + dz * t - z) ** 2; if (d < b) { b = d; y = ys[i / 2]; } } return y; };
}
