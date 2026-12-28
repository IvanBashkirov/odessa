// infra — the vertical and overhead layer: lamps, poles, wires, signals, signs, boards, pylons, masts.
// Tiles (public/data/infra, see format.ts) stream around ctx.focus. Drawing uses global instance pools (one mesh per model
// and LOD) that are refilled from the loaded tiles whenever the focus has moved a few metres; wires are GPU-evaluated ribbons.
import * as THREE from 'three';
import type { GameContext, System, StaticShape } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import { decodeTile, LAMP_INFO, LAMP_ROLE, T, type LampRole, TILE, W, W_RADIUS, type TileData } from './format';
import { buildModel, HV_POINTS } from './models';
import { faceMaterial, solidMaterial, wireMaterial } from './material';
import { buildAtlas, type Atlas } from './atlas';
import { ART_NAME, ART_TU } from './art';
import { Signals } from './signals';
import type { InfraApi, PoleInfo } from './api';
import type { Lamp, LightsApi } from '@/systems/atmosphere/api';

const NEAR = 44, SHADOW = 60, LOAD_R = 1750;
/** draw distance (m) of the mid model per type; default 520 */
const RANGE: Record<number, number> = { [T.INSULATOR]: 95, [T.HOOK]: 110, [T.FROG]: 90, [T.CAMERA]: 75, [T.LAMP_ARM]: 560, [T.LAMP_ENTRANCE]: 190, [T.LAMP_WALL]: 190, [T.SIGN_POST]: 230, [T.NAME_POST]: 230, [T.SIG_PED]: 240, [T.SIG_HEAD]: 420, [T.SIG_POST]: 340, [T.SIG_ARM]: 420, [T.BRACKET]: 360, [T.BIGBOARD]: 1300, [T.CITYLIGHT]: 380, [T.TUMBA]: 420, [T.RAIL_BEAM]: 900, [T.RAIL_MAST]: 650, [T.RAIL_CANT]: 380, [T.LAMP_STEEL]: 640, [T.OHL_STEEL_LAMP]: 600 };
const NEAR_OF: Record<number, number> = { [T.INSULATOR]: 28, [T.HOOK]: 35, [T.CAMERA]: 30, [T.BIGBOARD]: 90, [T.RAIL_BEAM]: 80, [T.RAIL_MAST]: 60, [T.RAIL_CANT]: 45, [T.MAST_LATTICE]: 320, [T.MAST_MONO]: 260, [T.CHIMNEY]: 420, [T.WATER_TOWER]: 380, [T.WATCHTOWER]: 150, [T.HV110_1]: 330, [T.HV110_2]: 330, [T.HV330]: 380, [T.TUMBA]: 60, [T.BRACKET]: 40, [T.SIGN_POST]: 40 };
/** too small to cast (< 0.3 m) or hidden by their own post */
const NO_SHADOW = new Set<number>([T.INSULATOR, T.CAMERA, T.FROG, T.HOOK, T.LAMP_ENTRANCE, T.SIG_HEAD, T.BRACKET]);
const FAR_TALL = 6500;
/** wire draw range per kind and colour (linear) */
const W_RANGE = [540, 430, 560, 105, 400, 175, 280, 400, 3800, 230];
const W_COL: [number, number, number][] = [[0.052, 0.034, 0.024], [0.02, 0.02, 0.021], [0.036, 0.03, 0.026], [0.024, 0.023, 0.023], [0.1, 0.1, 0.105], [0.03, 0.03, 0.032], [0.02, 0.02, 0.022], [0.022, 0.021, 0.021], [0.16, 0.165, 0.17], [0.06, 0.06, 0.06]];
const POLE_R: Record<number, number> = { [T.SIGN_POST]: 0.05, [T.NAME_POST]: 0.07, [T.LAMP_PARK]: 0.1, [T.BIGBOARD]: 0.8, [T.TUMBA]: 0.72, [T.RAIL_MAST]: 0.3, [T.SIG_PED]: 0.08, [T.SIG_POST]: 0.09, [T.ORNATE1]: 0.24, [T.ORNATE3]: 0.24, [T.ORNATE5]: 0.24, [T.POLE_TRAFO]: 0.2 };
/** tram and trolleybus overhead does run through landmark squares */
const THROUGH = new Set<number>([T.INSULATOR, T.FROG]);
const NO_COLL = new Set<number>([T.INSULATOR, T.HOOK, T.FROG, T.CAMERA, T.LAMP_ENTRANCE, T.LAMP_WALL, T.LAMP_ARM, T.SIG_HEAD, T.SIG_ARM, T.BRACKET, T.BRACKET2, T.RAIL_BEAM, T.RAIL_CANT, T.CITYLIGHT]);

interface Tile { key: string; cx: number; cz: number; data: TileData; iy: Float32Array; wy: Float32Array | null; fy: Float32Array; skip: Uint8Array; wskip: Uint8Array; ready: boolean; dead: boolean }
interface Tall { towers: number[][]; spans: number[]; tall: { id: string; x: number; z: number; type: number; h: number; s: number }[] }

class Pool {
  mesh: THREE.InstancedMesh | null = null; n = 0; cap = 0; st!: THREE.InstancedBufferAttribute; ids: number[] = [];
  constructor(private geo: THREE.BufferGeometry, private mat: THREE.Material, private group: THREE.Group, private shadow: boolean, private tag: string) {}
  begin() { this.n = 0; this.ids.length = 0; }
  private grow() {
    const cap = Math.max(32, this.cap * 2), old = this.mesh; const st = new THREE.InstancedBufferAttribute(new Float32Array(cap * 2), 2); if (this.st) st.array.set(this.st.array); st.setUsage(THREE.DynamicDrawUsage);
    const g = this.geo.clone(); g.setAttribute('aSt', st); const m = new THREE.InstancedMesh(g, this.mat, cap); m.instanceMatrix.setUsage(THREE.DynamicDrawUsage); if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); old.removeFromParent(); old.geometry.dispose(); old.dispose(); }
    m.frustumCulled = false; m.castShadow = this.shadow; m.receiveShadow = true; m.name = 'infra:' + this.tag; m.matrixAutoUpdate = false; this.group.add(m); this.mesh = m; this.cap = cap; this.st = st;
  }
  add(x: number, y: number, z: number, hdg: number, sx: number, sy: number, sz: number, a: number, b: number, lx = 0, lz = 0, id = -1) {
    if (this.n >= this.cap) this.grow(); const e = this.mesh!.instanceMatrix.array as Float32Array, o = this.n * 16, t = -hdg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t);
    e[o] = c * sx; e[o + 1] = 0; e[o + 2] = -s * sx; e[o + 3] = 0; e[o + 4] = lx * sy; e[o + 5] = sy; e[o + 6] = lz * sy; e[o + 7] = 0; e[o + 8] = s * sz; e[o + 9] = 0; e[o + 10] = c * sz; e[o + 11] = 0; e[o + 12] = x; e[o + 13] = y; e[o + 14] = z; e[o + 15] = 1;
    this.st.array[this.n * 2] = a; this.st.array[this.n * 2 + 1] = b; if (id >= 0) this.ids.push(id); this.n++;
  }
  end() { const m = this.mesh; if (!m) return; m.count = this.n; m.visible = this.n > 0; if (!this.n) return; m.instanceMatrix.clearUpdateRanges(); m.instanceMatrix.addUpdateRange(0, this.n * 16); m.instanceMatrix.needsUpdate = true; this.st.clearUpdateRanges(); this.st.addUpdateRange(0, this.n * 2); this.st.needsUpdate = true; }
}
class WirePool {
  mesh: THREE.Mesh; g = new THREE.InstancedBufferGeometry(); a!: Float32Array; b!: Float32Array; c!: Float32Array; n = 0; cap = 0; at: THREE.InstancedBufferAttribute[] = [];
  constructor(seg: number, mat: THREE.Material, group: THREE.Group, name: string) {
    const p: number[] = [], ix: number[] = []; for (let i = 0; i <= seg; i++) p.push(i / seg, 1, 0, i / seg, -1, 0); for (let i = 0; i < seg; i++) ix.push(i * 2, i * 2 + 1, i * 2 + 2, i * 2 + 1, i * 2 + 3, i * 2 + 2);
    this.g.setAttribute('position', new THREE.Float32BufferAttribute(p, 3)); this.g.setAttribute('normal', new THREE.Float32BufferAttribute(p.map((_, i) => (i % 3 === 1 ? 1 : 0)), 3)); this.g.setIndex(ix); this.alloc(1024);
    this.mesh = new THREE.Mesh(this.g, mat); this.mesh.frustumCulled = false; this.mesh.renderOrder = 5; this.mesh.name = 'infra:' + name; this.mesh.receiveShadow = false; this.mesh.matrixAutoUpdate = false; group.add(this.mesh);
  }
  private alloc(cap: number) { const n = [new Float32Array(cap * 4), new Float32Array(cap * 4), new Float32Array(cap * 4)]; if (this.a) { n[0].set(this.a); n[1].set(this.b); n[2].set(this.c); this.g.dispose(); } [this.a, this.b, this.c] = n; this.at = n.map((q) => { const t = new THREE.InstancedBufferAttribute(q, 4); t.setUsage(THREE.DynamicDrawUsage); return t; }); this.g.setAttribute('iA', this.at[0]); this.g.setAttribute('iB', this.at[1]); this.g.setAttribute('iC', this.at[2]); this.cap = cap; }
  add(ax: number, ay: number, az: number, sag: number, bx: number, by: number, bz: number, r: number, col: [number, number, number], range: number) { if (this.n >= this.cap) this.alloc(this.cap * 2); const o = this.n++ * 4; this.a[o] = ax; this.a[o + 1] = ay; this.a[o + 2] = az; this.a[o + 3] = sag; this.b[o] = bx; this.b[o + 1] = by; this.b[o + 2] = bz; this.b[o + 3] = r; this.c[o] = col[0]; this.c[o + 1] = col[1]; this.c[o + 2] = col[2]; this.c[o + 3] = range; }
  end() { this.g.instanceCount = this.n; this.mesh.visible = this.n > 0; for (const t of this.at) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } }
}
class FacePool {
  mesh: THREE.InstancedMesh | null = null; uv!: THREE.InstancedBufferAttribute; lit!: THREE.InstancedBufferAttribute; n = 0; cap = 0;
  constructor(private geo: THREE.BufferGeometry, private mat: THREE.Material, private group: THREE.Group, private tag: string) {}
  private grow() { const cap = Math.max(64, this.cap * 2), old = this.mesh, g = this.geo.clone(); const uv = new THREE.InstancedBufferAttribute(new Float32Array(cap * 4), 4), lit = new THREE.InstancedBufferAttribute(new Float32Array(cap), 1); if (old) { uv.array.set(this.uv.array); lit.array.set(this.lit.array); } g.setAttribute('aUV', uv); g.setAttribute('aLit', lit); const m = new THREE.InstancedMesh(g, this.mat, cap); if (old) { m.instanceMatrix.array.set(old.instanceMatrix.array); old.removeFromParent(); old.geometry.dispose(); old.dispose(); } m.frustumCulled = false; m.receiveShadow = true; m.name = 'infra:' + this.tag; m.matrixAutoUpdate = false; this.group.add(m); this.mesh = m; this.uv = uv; this.lit = lit; this.cap = cap; }
  add(x: number, y: number, z: number, hdg: number, w: number, h: number, r: [number, number, number, number], lit: number) { if (this.n >= this.cap) this.grow(); const e = this.mesh!.instanceMatrix.array as Float32Array, o = this.n * 16, t = -hdg * Math.PI / 180, c = Math.cos(t), s = Math.sin(t); e.set([c * w, 0, -s * w, 0, 0, h, 0, 0, s * w, 0, c * w, 0, x, y, z, 1], o); this.uv.array.set(r, this.n * 4); this.lit.array[this.n] = lit; this.n++; }
  end() { const m = this.mesh; if (!m) return; m.count = this.n; m.visible = this.n > 0; m.instanceMatrix.needsUpdate = true; this.uv.needsUpdate = true; this.lit.needsUpdate = true; }
}

export default function create(): System {
  const buf2 = new THREE.Vector2(); let floods: { id: string; p: number[][] }[] | null = null;
  let ctx: GameContext; const group = new THREE.Group(); group.name = 'infra'; const origin = new THREE.Vector3(NaN, 0, 0);
  const tiles = new Map<string, Tile | 'loading' | null>(); let have: Set<string> | null = null, hv: Tall | null = null, hvY: Float32Array | null = null, tallY: Float32Array | null = null; const tallSkip = new Set<number>();
  let solid: THREE.Material, wireM: THREE.Material, faceM: THREE.Material | null = null, atlas: Atlas | null = null; const U = { uPx: { value: 0.001 }, uRange: { value: 1 } };
  const pools = new Map<number, Pool>(); let wFlat: WirePool, wNear: WirePool, wFar: WirePool, facePool: FacePool | null = null, wrapPool: FacePool | null = null;
  const names = new Map<THREE.Material, { mesh: THREE.Mesh; p: number[]; n: number[]; uv: number[]; ix: number[] }>();
  let dirty = true, lastX = 1e9, lastZ = 1e9, sigT = 0, resT = 0, resI = 0, tallLamps = false; let signals: Signals; const flick: { x: number; y: number; z: number; ph: number }[] = []; let dyn: any[] = [];
  const stats = { tiles: 0, instances: 0, wires: 0, faces: 0, refreshMs: 0 };
  const queue: { t: Tile; it: Generator<void> }[] = [];

  const lodOf = (type: number, d: number, vs: number) => (d >= (NEAR_OF[type] ?? NEAR) * vs ? 1 : d < SHADOW ? 0 : 2);
  const ground = (x: number, z: number) => { const y = ctx.has('collision') ? ctx.collision.groundAt(x, z) : ctx.terrain.heightAt(x, z); const r = ctx.use<any>('roads'); if (r?.groundHeight) { const q = r.groundHeight(x, z); if (Number.isFinite(q) && q > y) return q; } return Number.isFinite(y) ? y : 0; };
  /** lod 0 near + casts (≤ SHADOW), 1 mid, 2 near without shadow (tall things keep detail far beyond the shadow range) */
  const pool = (type: number, lod: number) => { const k = type * 3 + lod; let p = pools.get(k); if (!p) { const g = buildModel(type, lod === 1 ? 1 : 0); if (!g) return null; pools.set(k, (p = new Pool(g, solid, group, lod === 0 && !NO_SHADOW.has(type), type + '.' + lod))); } return p; };

  /** ground heights, lamps, collision for one tile – sliced over frames */
  function* prepare(t: Tile): Generator<void> {
    const d = t.data, lm = ctx.use<any>('landmarks'); const cleared = (x: number, z: number) => !!lm?.cleared && (lm.cleared('infra', x, z) || lm.cleared('props', x, z));
    const iy = new Float32Array(d.inst.length), skip = new Uint8Array(d.inst.length); const lamps: (Lamp & { role: LampRole; led: boolean })[] = [], shapes: StaticShape[] = [];
    for (let i = 0; i < d.inst.length; i++) {
      const a = d.inst[i]; iy[i] = a.b ?? ground(a.x, a.z); if (!THROUGH.has(a.type) && cleared(a.x, a.z)) { skip[i] = 1; continue; }
      const L = LAMP_INFO[a.type]; if (L) { const ph = (a.seed % 1000) / 1000; const h = a.hdg * Math.PI / 180; if (ph <= 0.985) for (const s of L.two ? [1, -1] : [1]) { const v = lampTint(a.type, a.v), hh = a.p || L.h || a.y, cob = L.kind === 'cobra'; lamps.push({ role: LAMP_ROLE[a.type], led: v === 1, x: a.x + Math.sin(h) * L.arm * s, y: iy[i] + a.y + (a.p || L.h) - 0.12, z: a.z - Math.cos(h) * L.arm * s, color: v === 1 ? 0xeaf0ff : v === 2 ? 0xffcb90 : 0xff9c36, range: cob ? Math.max(17, 4 + hh * 2.5) : L.r * 1.85, intensity: cob ? 1.35 * (1 + hh * hh / 16) /* the same pool under every mast height */ : L.kind === 'globe' ? 0.75 : 0.5, kind: L.kind === 'globe' ? 'bulb' : 'street' }); } }
      if (!NO_COLL.has(a.type)) { const h = a.type === T.TUMBA ? 3.6 : a.type === T.SIGN_POST ? 3 : 8; shapes.push({ kind: 'circle', x: a.x, z: a.z, r: POLE_R[a.type] ?? 0.16, y0: iy[i] - 0.5, y1: iy[i] + h, tag: 'pole' }); if (a.type === T.POLE_TRAFO) { shapes.pop(); const h1 = a.hdg * Math.PI / 180; for (const s of [-1.05, 1.05]) shapes.push({ kind: 'circle', x: a.x + Math.cos(h1) * s, z: a.z + Math.sin(h1) * s, r: 0.2, y0: iy[i] - 0.5, y1: iy[i] + 8, tag: 'pole' }); } }
      else if (a.type === T.CITYLIGHT) { const h = a.hdg * Math.PI / 180, cx = Math.cos(h) * 0.68, cz = Math.sin(h) * 0.68; shapes.push({ kind: 'segment', ax: a.x - cx, az: a.z - cz, bx: a.x + cx, bz: a.z + cz, thickness: 0.2, y0: iy[i], y1: iy[i] + 2.7, tag: 'pole' }); }
      if (i % 48 === 47) yield;
    }
    const fy = new Float32Array(d.faces.length); for (let i = 0; i < d.faces.length; i++) { const f = d.faces[i]; fy[i] = cleared(f.x, f.z) ? NaN : f.b ?? ground(f.x, f.z); if (i % 64 === 63) yield; }
    if (t.dead) return; t.iy = iy; t.skip = skip; t.fy = fy; const key = 'infra:' + t.key; if (t.ready) ctx.collision.removeGroup(key); /* a tile laid again after its ground moved */ ctx.collision.addStatic(key, shapes); ctx.use<LightsApi>('lights')?.addGroup(key, lamps); t.ready = true; dirty = true;
    const wy = new Float32Array(d.wires.length * 2), ws = new Uint8Array(d.wires.length);
    for (let i = 0; i < d.wires.length; i++) { const w = d.wires[i]; wy[i * 2] = (w.ya ?? ground(w.ax, w.az)) + w.ah; wy[i * 2 + 1] = (w.yb ?? ground(w.bx, w.bz)) + w.bh; if (w.kind !== W.CONTACT && w.kind !== W.SPAN && w.kind !== W.DROPPER) if (cleared(w.ax, w.az) || cleared(w.bx, w.bz)) ws[i] = 1; if (i % 64 === 63) yield; }
    if (t.dead) return; t.wy = wy; t.wskip = ws; dirty = true;
  }
  const lampTint = (type: number, v: number) => (type === T.ORNATE1 || type === T.ORNATE3 || type === T.ORNATE5 ? 2 : type === T.LAMP_PARK ? (v ? 1 : 2) : type === T.LAMP_ENTRANCE ? 2 : v);
  const push = (t: Tile, front = false) => { ctx.busy.begin(); const it = prepare(t); if (front) queue.unshift({ t, it }); else queue.push({ t, it }); };
  function stream() {
    if (!have) return; const f = ctx.focus, R = LOAD_R * Math.min(1.2, ctx.settings.viewScale);
    for (let cz = Math.floor((f.z - R) / TILE); cz <= Math.floor((f.z + R) / TILE); cz++) for (let cx = Math.floor((f.x - R) / TILE); cx <= Math.floor((f.x + R) / TILE); cx++) {
      const key = cx + '_' + cz; if (tiles.has(key) || !have.has(key)) continue; const d = Math.hypot(Math.max(cx * TILE - f.x, 0, f.x - (cx + 1) * TILE), Math.max(cz * TILE - f.z, 0, f.z - (cz + 1) * TILE)); if (d > R) continue;
      tiles.set(key, 'loading'); ctx.busy.track(fetchBin(`data/infra/tiles/${key}.bin`).then((b) => { if (tiles.get(key) !== 'loading') return; const data = b && decodeTile(cx, cz, b); if (!data) { tiles.set(key, null); return; } const t: Tile = { key, cx, cz, data, iy: new Float32Array(0), wy: null, fy: new Float32Array(0), skip: new Uint8Array(0), wskip: new Uint8Array(0), ready: false, dead: false }; tiles.set(key, t); push(t); }).catch((e) => { tiles.set(key, null); console.warn('[infra] tile', key, e); }));
    }
    for (const [key, t] of tiles) { const [cx, cz] = key.split('_').map(Number); const d = Math.hypot(Math.max(cx * TILE - f.x, 0, f.x - (cx + 1) * TILE), Math.max(cz * TILE - f.z, 0, f.z - (cz + 1) * TILE)); if (d > R + 260) { if (t && t !== 'loading') { t.dead = true; ctx.collision.removeGroup('infra:' + key); ctx.use<LightsApi>('lights')?.removeGroup('infra:' + key); } tiles.delete(key); dirty = true; } }
  }

  function refresh() {
    const t0 = performance.now(), f = ctx.focus, vs = ctx.settings.viewScale; origin.set(Math.round(f.x / 64) * 64, 0, Math.round(f.z / 64) * 64); group.position.copy(origin); group.updateMatrixWorld(true); for (const c of group.children) c.matrixWorld.copy(group.matrixWorld);
    const ox = origin.x, oz = origin.z, fx = f.x, fz = f.z; for (const p of pools.values()) p.begin(); wFlat.n = wNear.n = wFar.n = 0; if (facePool) facePool.n = 0; if (wrapPool) wrapPool.n = 0; for (const n of names.values()) n.p.length = n.n.length = n.uv.length = n.ix.length = 0; flick.length = 0;
    let nt = 0; const texts = ctx.use<any>('textures'); U.uRange.value = vs;
    for (const t of tiles.values()) {
      if (!t || t === 'loading' || !t.ready) continue; nt++; const x0 = t.cx * TILE, z0 = t.cz * TILE; const td = Math.hypot(Math.max(x0 - fx, 0, fx - x0 - TILE), Math.max(z0 - fz, 0, fz - z0 - TILE)); if (td > 1300 * vs) continue; const I = t.data.inst;
      for (let i = 0; i < I.length; i++) {
        const a = I[i], dx = a.x - fx, dz = a.z - fz, d2 = dx * dx + dz * dz, R = (RANGE[a.type] ?? 520) * vs; if (d2 > R * R || t.skip[i]) continue; const p = pool(a.type, lodOf(a.type, Math.sqrt(d2), vs)); if (!p) continue;
        let sy = a.p && LAMP_INFO[a.type]?.h ? a.p / LAMP_INFO[a.type].h : 1, sz = 1, A = 0, B = 0, lx = 0, lz = 0, id = -1; const y = t.iy[i] + a.y;
        switch (a.type) { case T.SIGN_POST: sy = a.p / 2.9; break; case T.SIG_POST: sy = a.p; break; case T.BRACKET: case T.SIG_ARM: case T.RAIL_BEAM: case T.RAIL_CANT: sz = a.p; break; case T.SIG_HEAD: id = a.e; A = signals.headBits(a.e, true); break; case T.SIG_PED: id = a.e; A = signals.pedBits(a.e); break; case T.WOOD: case T.WOOD_LAMP: lx = ((a.seed & 255) / 255 - 0.5) * 0.026; lz = ((a.seed >> 8) / 255 - 0.5) * 0.026; break; case T.TUMBA: if (wrapPool && atlas) wrapPool.add(a.x - ox, y, a.z - oz, a.hdg, 1, 1, atlas.rect(ART_TU + a.v), 0); break; }
        if (LAMP_INFO[a.type]) { A = (a.seed % 1000) / 1000; B = lampTint(a.type, a.v); if (A > 0.968 && A <= 0.985 && d2 < 14400) { const L = LAMP_INFO[a.type], h = a.hdg * Math.PI / 180; flick.push({ x: a.x + Math.sin(h) * L.arm, y: y + (a.p || L.h) - 0.1, z: a.z - Math.cos(h) * L.arm, ph: A }); } }
        else if (a.type === T.BIGBOARD) { A = 0.3; B = 1; }
        p.add(a.x - ox, y, a.z - oz, a.hdg, 1, sy, sz, A, B, lx, lz, id);
      }
      if (t.wy && td < 560 * vs) { const wv = t.data.wires; for (let i = 0; i < wv.length; i++) { const w = wv[i], mx = (w.ax + w.bx) / 2 - fx, mz = (w.az + w.bz) / 2 - fz, d2 = mx * mx + mz * mz, R = W_RANGE[w.kind] * vs; if (d2 > R * R || t.wskip[i]) continue; const P = w.sag < 0.09 ? wFlat : d2 < 4900 * vs ? wNear : wFar; P.add(w.ax - ox, t.wy[i * 2], w.az - oz, w.sag, w.bx - ox, t.wy[i * 2 + 1], w.bz - oz, W_RADIUS[w.kind], W_COL[w.kind], W_RANGE[w.kind]); } }
      if (atlas && facePool) for (let i = 0; i < t.data.faces.length; i++) { const a = t.data.faces[i], dx = a.x - fx, dz = a.z - fz, d2 = dx * dx + dz * dz; const big = a.w >= 5, R = (big ? 1300 : a.flags & 4 ? 380 : a.flags & 8 ? 45 : 240) * vs; if (d2 > R * R || Number.isNaN(t.fy[i])) continue; const h = a.hdg * Math.PI / 180, off = big && a.h > 2 ? 0.115 : a.flags & 4 ? 0.095 : a.flags & 8 ? 0.006 : a.art >= ART_NAME ? 0.045 : a.art >= 160 ? 0.012 : 0.05; const x = a.x + Math.sin(h) * off, z = a.z - Math.cos(h) * off, y = t.fy[i] + a.y;
        if (a.art >= ART_NAME) { if (d2 < 150 * 150 && texts?.text) namePlate(texts, t.data.texts[a.text], x - ox, y, z - oz, h, a.w, a.h); continue; }
        facePool.add(x - ox, y, z - oz, a.hdg, a.w, a.h, atlas.rect(a.art), a.flags & 4 ? 1.25 : a.flags & 2 ? 0.5 : 0.02); }
    }
    if (hv && hvY && tallY) { const HR = 3800 * vs, TR = FAR_TALL * vs;
      for (let i = 0; i < hv.towers.length; i++) { const [x, z, ty, hd] = hv.towers[i], d = Math.hypot(x - fx, z - fz); if (d > TR * 0.72) continue; pool(ty, lodOf(ty, d, vs))!.add(x - ox, hvY[i], z - oz, hd, 1, 1, 1, 0, 0); }
      for (let i = 0; i < hv.spans.length; i += 2) { const a = hv.spans[i], b = hv.spans[i + 1], A = hv.towers[a], B = hv.towers[b]; if (Math.hypot((A[0] + B[0]) / 2 - fx, (A[1] + B[1]) / 2 - fz) > HR) continue; const pa = HV_POINTS[A[2]], pb = HV_POINTS[B[2]], ha = A[3] * Math.PI / 180, hb = B[3] * Math.PI / 180; const L = Math.hypot(B[0] - A[0], B[1] - A[1]); const flip = Math.cos(ha - hb) < 0 ? -1 : 1; const m = Math.min(pa.length, pb.length) - 1; for (let k = 0; k <= m; k++) { const g = k === m; const [h1, o1] = g ? pa[pa.length - 1] : pa[k], [h2, o2] = g ? pb[pb.length - 1] : pb[k]; wNear.add(A[0] + Math.cos(ha) * o1 - ox, hvY[a] + h1, A[1] + Math.sin(ha) * o1 - oz, L * L * (g ? 0.00006 : 0.00009) + 0.2, B[0] + Math.cos(hb) * o2 * flip - ox, hvY[b] + h2, B[1] + Math.sin(hb) * o2 * flip - oz, g ? 0.008 : W_RADIUS[W.HV], W_COL[W.HV], W_RANGE[W.HV]); } }
      hv.tall.forEach((q, i) => { if (tallSkip.has(i)) return; const d = Math.hypot(q.x - fx, q.z - fz); if (d > TR) return; const ref = q.type === T.WATER_TOWER ? 25.4 : q.type === T.WATCHTOWER ? 7 : 40, s = q.h / ref, w = q.type === T.CHIMNEY ? Math.pow(s, 0.6) : q.type === T.WATCHTOWER ? 1 : Math.pow(s, 0.7); pool(q.type, lodOf(q.type, d, vs))!.add(q.x - ox, tallY![i], q.z - oz, q.s * 360, w, s, w, 0, 0); });
    }
    let ni = 0; for (const p of pools.values()) { p.end(); ni += p.n; } wFlat.end(); wNear.end(); wFar.end(); facePool?.end(); wrapPool?.end(); for (const n of names.values()) flushNames(n);
    for (const c of group.children) c.matrixWorld.copy(group.matrixWorld);
    stats.tiles = nt; stats.instances = ni; stats.wires = wFlat.n + wNear.n + wFar.n; stats.faces = facePool?.n ?? 0; stats.refreshMs = performance.now() - t0; lastX = fx; lastZ = fz; dirty = false;
  }
  function namePlate(tex: any, t: [string, string] | undefined, x: number, y: number, z: number, h: number, w: number, hh: number) {
    if (!t) return; const s = tex.text(t[0] + '\n' + t[1], 'street_plate'); const mat = tex.signMaterial(s); let n = names.get(mat); if (!n) { const mesh = new THREE.Mesh(new THREE.BufferGeometry(), mat); mesh.frustumCulled = false; mesh.matrixAutoUpdate = false; mesh.name = 'infra:names'; group.add(mesh); names.set(mat, (n = { mesh, p: [], n: [], uv: [], ix: [] })); }
    // keep the atlas aspect: the plate is as wide as its text needs
    const W2 = Math.min(2.6, hh * s.aspect) / 2, H2 = hh / 2, fx = Math.sin(h), fz = -Math.cos(h), rx = -fz, rz = fx, b = n.p.length / 3; void w; // viewer in front sees +right = (-r)
    for (const [a, c, u, v] of [[1, -1, s.u0, s.v0], [-1, -1, s.u1, s.v0], [-1, 1, s.u1, s.v1], [1, 1, s.u0, s.v1]]) { n.p.push(x + rx * a * W2, y + c * H2, z + rz * a * W2); n.n.push(fx, 0, fz); n.uv.push(u, v); } n.ix.push(b, b + 1, b + 2, b, b + 2, b + 3);
  }
  function flushNames(n: { mesh: THREE.Mesh; p: number[]; n: number[]; uv: number[]; ix: number[] }) { n.mesh.visible = n.p.length > 0; if (!n.p.length) return; const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(n.p, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(n.n, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(n.uv, 2)); g.setAttribute('color', new THREE.Float32BufferAttribute(new Float32Array(n.p.length).fill(1), 3)); g.setIndex(n.ix); n.mesh.geometry.dispose(); n.mesh.geometry = g; }
  function seatTall() { if (!hv) return; hvY = Float32Array.from(hv.towers, (t) => ctx.terrain.heightAt(t[0], t[1])); tallY = Float32Array.from(hv.tall, (t) => ctx.terrain.heightAt(t.x, t.z)); const lm = ctx.use<any>('landmarks'); tallSkip.clear(); hv.tall.forEach((q, i) => { if (lm?.suppressed?.has(q.id) || lm?.cleared?.('infra', q.x, q.z)) tallSkip.add(i); }); tallLamps = false; dirty = true; }
  function airLamps() { const l = ctx.use<LightsApi>('lights'); if (!l || !hv || !tallY) return; tallLamps = true; l.addGroup('infra:air', hv.tall.filter((q, i) => !tallSkip.has(i) && q.type !== T.WATCHTOWER && q.type !== T.WATER_TOWER).flatMap((q) => { const y = tallY![hv!.tall.indexOf(q)]; return [{ x: q.x, y: y + q.h + 0.4, z: q.z, color: 0xff2a1a, range: 6, intensity: 1, kind: 'glow' as const, size: 3.2 }]; })); }
  /** facade wash of landmarks without their own (floods.json): lights only, no visible lamp */
  function floodLamps() { const l = ctx.use<LightsApi>('lights'); if (!l || !floods) return; l.addGroup('infra:flood', floods.flatMap((f) => f.p.map(([x, z, y, range, k]) => ({ x, y: ctx.terrain.heightAt(x, z) + y, z, color: 0xffc98a, range, intensity: k, kind: 'sign' as const, size: 0.01 })))); }
  const reseat = () => { floodLamps(); for (const t of tiles.values()) if (t && t !== 'loading' && t.ready) push(t); seatTall(); };

  return {
    name: 'infra', order: 150,
    init(c) {
      ctx = c; solid = solidMaterial(ctx); wireM = wireMaterial(ctx, U); group.matrixAutoUpdate = true; ctx.scene.add(group); wFlat = new WirePool(1, wireM, group, 'wire1'); wNear = new WirePool(12, wireM, group, 'wire12'); wFar = new WirePool(4, wireM, group, 'wire4');
      signals = new Signals(ctx); ctx.busy.track(signals.load().then(() => { ctx.provide('signals', signals); signals.connect(); dirty = true; }).catch((e) => console.warn('[infra] signals', e)));
      const api: InfraApi = { stats, polesNear(x, z, r) { const o: PoleInfo[] = []; for (const t of tiles.values()) { if (!t || t === 'loading' || !t.ready || x + r < t.cx * TILE || x - r > (t.cx + 1) * TILE || z + r < t.cz * TILE || z - r > (t.cz + 1) * TILE) continue; t.data.inst.forEach((a, i) => { if (!t.skip[i] && !NO_COLL.has(a.type) && Math.hypot(a.x - x, a.z - z) <= r) o.push({ x: a.x, z: a.z, y: t.iy[i], type: a.type, lamp: !!LAMP_INFO[a.type], heading: a.hdg }); }); } return o; } };
      ctx.provide('infra', api);
      const go = async () => { await Promise.race([ctx.terrain.ready ? null : ctx.when('terrain'), new Promise((r) => setTimeout(r, 2500))]); const [ix, h] = await Promise.all([fetchJson<{ tiles: string[] }>('data/infra/index.json'), fetchJson<Tall>('data/infra/hv.json')]); have = new Set(ix?.tiles ?? []); void fetchJson<typeof floods>('data/infra/floods.json').then((f) => { floods = f; floodLamps(); }).catch(() => {}); hv = h; seatTall(); };
      ctx.busy.track(go().catch((e) => console.warn('[infra] data', e)));
      ctx.busy.track(buildAtlas(Math.min(8, ctx.renderer.capabilities.getMaxAnisotropy())).then((a) => { atlas = a; faceM = faceMaterial(ctx, a.texture); const q = new THREE.PlaneGeometry(1, 1); q.rotateY(Math.PI); facePool = new FacePool(q, faceM, group, 'faces'); const cy = new THREE.CylinderGeometry(0.612, 0.612, 2.05, 28, 1, true); cy.translate(0, 1.56, 0); wrapPool = new FacePool(cy, faceM, group, 'tumba'); dirty = true; }).catch((e) => console.warn('[infra] atlas', e)));
      ctx.bus.on('terrain:ready', reseat); ctx.bus.on('service:provided', (e) => { if (e.name === 'roads') { signals.connect(); reseat(); } if (e.name === 'collision' || e.name === 'lights' || e.name === 'landmarks') reseat(); if (e.name === 'textures') dirty = true; }); ctx.bus.on('settings:changed', () => { dirty = true; });
    },
    update(dt) {
      const cam = ctx.camera, px = ctx.renderer.getDrawingBufferSize(buf2); U.uPx.value = 2 * Math.tan(cam.fov * Math.PI / 360) / Math.max(1, px.y);
      stream(); const t0 = performance.now(), budget = ctx.debug.shot ? 14 : 2.2; while (queue.length && performance.now() - t0 < budget) { const q = queue[0]; let done = q.t.dead; if (!done) { try { done = !!q.it.next().done; } catch (e) { console.error('[infra] tile', q.t.key, e); done = true; } } if (done) { queue.shift(); ctx.busy.end(); } }
      if (!tallLamps && hv) airLamps();
      const mv = Math.hypot(ctx.focus.x - lastX, ctx.focus.z - lastZ); if (dirty || mv > 9) refresh();
      // bridge decks and kerbs arrive late: re-seat one nearby tile now and then
      resT += dt; if (resT > 4 && !queue.length) { resT = 0; const near = [...tiles.values()].filter((t): t is Tile => !!t && t !== 'loading' && t.ready && Math.hypot((t.cx + 0.5) * TILE - ctx.focus.x, (t.cz + 0.5) * TILE - ctx.focus.z) < 720); if (near.length) { const t = near[resI++ % near.length]; let moved = false; for (let i = 0; i < t.data.inst.length; i += 7) { const a = t.data.inst[i]; if (a.b === undefined && Math.abs(ground(a.x, a.z) - t.iy[i]) > 0.04) { moved = true; break; } } if (moved) { queue.push({ t, it: prepare(t) }); ctx.busy.begin(); } } }
      sigT += dt; if (sigT > 0.15) { sigT = 0; const blink = Math.floor(ctx.elapsed * 2.4) % 2 === 0; for (const [ty, ped] of [[T.SIG_HEAD, false], [T.SIG_PED, true]] as const) for (const l of [0, 1, 2]) { const p = pools.get(ty * 3 + l); if (!p?.n) continue; let ch = false; const a = p.st.array as Float32Array; for (let i = 0; i < p.n; i++) { const v = ped ? signals.pedBits(p.ids[i]) : signals.headBits(p.ids[i], blink); if (a[i * 2] !== v) { a[i * 2] = v; ch = true; } } if (ch) { p.st.clearUpdateRanges(); p.st.addUpdateRange(0, p.n * 2); p.st.needsUpdate = true; } } }
      // flickering lamps get a real moving light so the pavement blinks with them
      const L = ctx.use<LightsApi>('lights'); if (L && ctx.gfx.uniforms.uNight.value > 0.4) { while (dyn.length < 3) dyn.push(L.dynamic({ color: new THREE.Color(0xff9c36), range: 20, cone: 0, intensity: 0 })); dyn.forEach((d, i) => { const q = flick[i]; if (!q) { d.intensity = 0; return; } d.position.set(q.x, q.y, q.z); const h = (a: number) => { const s = Math.sin(a * 127.1 + q.ph * 311.7) * 43758.5453; return s - Math.floor(s); }; d.intensity = h(Math.floor(ctx.elapsed * 11)) > 0.45 && h(Math.floor(ctx.elapsed * 1.7) + 0.5) > 0.3 ? 0.8 : 0; }); } else for (const d of dyn) d.intensity = 0;
    },
    dispose() { group.removeFromParent(); for (const d of dyn) d.remove(); dyn = []; },
  };
}
