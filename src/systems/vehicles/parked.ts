// The parked cars of the city: tiles → batched instances, collision, and the swap to a live car when somebody gets in.
import * as THREE from 'three';
import type { GameContext, StaticShape } from '@/core/api';
import { fetchBin, fetchJson } from '@/core/net';
import type { ParkedInfo, Perch } from './api';
import type { Fleet, VehicleDraw } from './fleet';
import { applyLook, lookOf } from './vehicle';
import { rand01 } from '@/shared/rng';

const CH = 256;
export interface ParkedCar { x: number; y: number; z: number; h: number; type: string; flags: number; seed: number; draw: VehicleDraw | null; lod: number; cast: boolean; seated: number; taken: boolean; gone: boolean; tile: Tile }
interface Tile { key: string; cx: number; cz: number; cars: ParkedCar[]; solid: boolean; group: string }
interface Clear { cleared(layer: string, x: number, z: number): boolean }
/** road, pavement and bare ground above the terrain, as the roads system draws them */
const LIFT = [0, 0.044, 0.184, -0.006]; // 6 mm less: a loaded tyre is a little flat
const _g = new Float64Array(8); const FEET = [0.7, -0.7, 0.7, -0.7].map((x, i) => ({ x, y: 0, z: i < 2 ? -1.2 : 1.2, r: 0 })); // a covered car hides its wheels
 const _pm = new THREE.Matrix4(); const _e = new THREE.Euler(0, 0, 0, 'YXZ'), _q = new THREE.Quaternion(), _one = new THREE.Vector3(1, 1, 1), _p = new THREE.Vector3();

export class Parked {
  private index: { types: string[]; lifts?: number; tiles: Record<string, number> } | null = null; private tiles = new Map<string, Tile | null>(); private scanT = 0; private cursor = 0; private all: ParkedCar[] = [];
  counts = [0, 0, 0];
  constructor(private ctx: GameContext, private fleet: Fleet) {}
  async load() { this.index = await fetchJson('data/vehicles/parked/index.json'); if (this.index) await this.scan(); }
  get radius() { return 300 * this.ctx.settings.viewScale; }
  clear() { for (const k of [...this.tiles.keys()]) this.drop(k); }

  private async scan() {
    const f = this.ctx.focus, R = this.radius, jobs: Promise<void>[] = []; if (!this.index) return; const dist = (cx: number, cz: number) => Math.hypot(Math.max(cx * CH - f.x, 0, f.x - (cx + 1) * CH), Math.max(cz * CH - f.z, 0, f.z - (cz + 1) * CH));
    for (let cx = Math.floor((f.x - R) / CH); cx <= Math.floor((f.x + R) / CH); cx++) for (let cz = Math.floor((f.z - R) / CH); cz <= Math.floor((f.z + R) / CH); cz++) { const k = cx + '_' + cz; if (!this.index.tiles[k] || this.tiles.has(k) || dist(cx, cz) > R) continue; this.tiles.set(k, null); jobs.push(this.loadTile(k, cx, cz)); }
    for (const [k, t] of this.tiles) if (t && dist(t.cx, t.cz) > R + 90) this.drop(k);
    if (jobs.length) await Promise.all(jobs);
  }
  private async loadTile(k: string, cx: number, cz: number) {
    const b = await fetchBin(`data/vehicles/parked/${k}.bin`); if (!b || !this.tiles.has(k)) return; const v = new DataView(b), n = Math.floor(b.byteLength / 12); const lm = this.ctx.use<Clear>('landmarks');
    const t: Tile = { key: k, cx, cz, cars: [], solid: false, group: 'parked:' + k };
    for (let i = 0; i < n; i++) {
      const o = i * 12, flags = v.getUint8(o + 7); const type = this.index!.types[v.getUint8(o + 6)]; if (!this.fleet.models.has(type)) continue;
      const x = (cx + v.getUint16(o, true) / 65536) * CH, z = (cz + v.getUint16(o + 2, true) / 65536) * CH; if ((flags & 3) !== 3 && lm?.cleared?.('vehicles', x, z)) continue;
      t.cars.push({ x, y: 0, z, h: (v.getUint16(o + 4, true) / 65536) * Math.PI * 2, type, flags, seed: v.getUint32(o + 8, true), draw: null, lod: -1, cast: false, seated: 0, taken: false, gone: false, tile: t });
    }
    this.tiles.set(k, t); this.rebuildList();
  }
  private drop(k: string) { const t = this.tiles.get(k); this.tiles.delete(k); if (!t) return; for (const c of t.cars) { c.draw?.clear(); c.draw = null; c.gone = true; } if (t.solid) this.ctx.collision.removeGroup(t.group); this.rebuildList(); }
  private rebuildList() { const keep = this.keep; this.all = []; for (const t of this.tiles.values()) if (t) for (const c of t.cars) if (c.flags >> 4 < keep) this.all.push(c); this.cursor = 0; }
  /** cars whose rank is at or above this are left out (settings.density, which may change while playing) */
  private keep = 16;
  private thin() {
    const k = this.ctx.settings.density * 16; if (k === this.keep) return; this.keep = k;
    for (const t of this.tiles.values()) if (t) { for (const c of t.cars) if (c.flags >> 4 >= k && c.draw) { c.draw.clear(); c.draw = null; c.lod = -1; c.seated = 0; } if (t.solid) { this.ctx.collision.removeGroup(t.group); t.solid = false; } } // collision comes back with the next update
    this.rebuildList();
  }
  /** height of the final surface under a tyre: the highest point across its tread (road, kerb, apron, pavement) */
  private tread(c: ParkedCar, lx: number, lz: number, s: number, k: number, wheel: number): number {
    const C = this.ctx.collision, T = this.ctx.terrain, on = this.index?.lifts && wheel < 4 ? (c.seed >>> (wheel * 2)) & 3 : 0;
    if (on) return T.heightAt(c.x + lx * k - lz * s, c.z + lx * s + lz * k) + LIFT[on]; // known exactly from the road polygons
    let best = -1e9;
    for (let i = -1; i < 2; i++) { const a = lx + i * 0.06, x = c.x + a * k - lz * s, z = c.z + a * s + lz * k, h = C.groundAt(x, z, T.heightAt(x, z) + 0.3, 0.05); if (h > best) best = h; }
    return best;
  }
  /** stands the car on its wheels: body = best plane through the contact points, every wheel = its own height (suspension travel). True when it moved. */
  private pose(c: ParkedCar): boolean {
    const M = this.fleet.models.get(c.type)!.meta.wheels, W = M.length ? M : FEET, s = Math.sin(c.h), k = Math.cos(c.h), n = Math.min(W.length, 8); const d = c.draw!;
    let mx = 0, mz = 0, my = 0; for (let i = 0; i < n; i++) { const w = W[i]; _g[i] = this.tread(c, w.x, w.z, s, k, i) - (w.y - w.r); mx += w.x / n; mz += w.z / n; my += _g[i] / n; }
    let sxx = 1e-6, szz = 1e-6, sxy = 0, szy = 0; for (let i = 0; i < n; i++) { const a = W[i].x - mx, b = W[i].z - mz, g = _g[i] - my; sxx += a * a; szz += b * b; sxy += a * g; szy += b * g; }
    const kx = n > 2 ? sxy / sxx : 0, kz = szy / szz, aband = !!(c.flags & 4); const pitch = -Math.atan(kz), roll = Math.atan(kx) + (aband ? (rand01(c.seed, 4) - 0.5) * 0.05 : 0), y = my - kx * mx - kz * mz - (aband ? 0.055 : 0);
    let move = Math.abs(y - c.y) > 0.004 || !c.seated; for (let i = 0; i < n; i++) { const w = W[i], q = Math.max(-0.1, Math.min(0.12, _g[i] - (y + Math.tan(roll) * w.x + kz * w.z))); if (Math.abs(q - d.susp[i]) > 0.004) move = true; d.susp[i] = q; }
    if (!move) return false; c.y = y; _e.set(pitch, -c.h, roll); _q.setFromEuler(_e); d.matrix.compose(_p.set(c.x, y, c.z), _q, _one); return true;
  }
  /** roads, aprons and courtyards arrive after the cars: keep checking the near ones, a few per frame */
  private reseat() {
    const n = this.all.length; let left = 3; for (let i = 0; i < 160 && left > 0; i++) { const c = this.all[this.rs++ % n]; if (c.lod < 0 || c.lod > 1 || c.taken || !c.draw || !c.seated) continue; left--; if (this.pose(c)) c.draw.update(); }
  }
  private rs = 0;
  private look(c: ParkedCar) { const o: any = {}; if (c.flags & 4) o.dirt = 0.95; if (/^(lanos|saloon|hybrid|citycar)$/.test(c.type) && ((c.flags & 3) === 3 || rand01(c.seed, 5) < 0.045)) { o.taxi = true; o.color = c.type === 'lanos' ? '#e0b02c' : '#e8e7e2'; } const l = lookOf(c.type, c.seed, o); l.rust = !!(c.flags & 4); return l; }
  private place(c: ParkedCar, d: number) {
    const vs = this.ctx.settings.viewScale; if (c.taken) return; const h = c.lod === 0 ? 1.12 : 1; const R = this.radius; let l = d < 11 * vs * h ? 0 : d < 40 * vs * (c.lod === 1 || c.lod === 0 ? 1.08 : 1) ? 1 : d < R ? 2 : -1; if (l === 2 && c.draw && c.lod < 0 && d > R * 0.97) l = -1; const cast = l >= 0 && d < 60;
    if (l === c.lod && cast === c.cast && !(l >= 0 && c.seated < 2 && d < 130)) return;
    if (l < 0) { c.draw?.clear(); c.draw = null; c.lod = -1; return; }
    if (!c.draw) { c.draw = this.fleet.draw(c.type); applyLook(c.draw, this.look(c)); c.seated = 0; }
    if (c.seated === 0 || (c.seated < 2 && d < 130) || (l < 2 && c.lod >= 2)) { if (l < 2 && (c.flags & 3) !== 3 && this.ctx.use<Clear>('landmarks')?.cleared?.('vehicles', c.x, c.z)) { this.vanish(c); return; } this.pose(c); c.seated = d < 130 ? 2 : 1; if (l === c.lod) c.draw.update(); }
    c.lod = l; c.cast = cast; c.draw.setLod(l, cast);
  }
  private vanish(c: ParkedCar) { c.taken = true; c.draw?.clear(); c.draw = null; c.lod = -1; this.solidify(c.tile, true); }
  private solidify(t: Tile, again = false) {
    if (t.solid && !again) return; if (t.solid) this.ctx.collision.removeGroup(t.group); t.solid = true; const S: StaticShape[] = [];
    for (const c of t.cars) { if (c.taken || c.flags >> 4 >= this.keep) continue; const m = this.fleet.models.get(c.type)!.meta, a = m.length / 2 - 0.04, b = m.width / 2 - 0.02, s = Math.sin(c.h), k = Math.cos(c.h); const y = c.seated ? c.y : this.ctx.terrain.heightAt(c.x, c.z); const ring: number[] = []; for (const [u, w] of [[1, -.8], [1, .8], [.8, 1], [-.85, 1], [-1, .85], [-1, -.85], [-.85, -1], [.8, -1]]) ring.push(c.x + s * a * u + k * b * w, c.z - k * a * u + s * b * w); S.push({ kind: 'poly', ring, y0: y - 0.3, y1: y + m.height * 0.97, tag: 'parked-car', ref: c }); }
    this.ctx.collision.addStatic(t.group, S);
  }
  update(dt: number) {
    if (!this.index) return; this.thin(); const f = this.ctx.focus; this.scanT -= dt; if (this.scanT <= 0) { this.scanT = 0.5; void this.scan().catch((e) => console.error('[vehicles] parked', e)); }
    const n = this.all.length; if (!n) return; const step = Math.min(n, Math.max(260, Math.ceil(n / 5))); let budget = 90; const e = this.ctx.camera.position; let i = 0;
    for (; i < step && budget > 0; i++) { const c = this.all[(this.cursor + i) % n]; const was = c.lod, sw = c.seated; this.place(c, Math.hypot(c.x - e.x, (c.seated ? c.y + 1 : f.y) - e.y, c.z - e.z)); if (was !== c.lod || sw !== c.seated) budget--; }
    this.reseat();
    this.cursor = (this.cursor + i) % n; this.settled = budget > 0 && i >= step ? this.settled + i : 0;
    if (this.ctx.terrain.ready) for (const t of this.tiles.values()) if (t && Math.hypot((t.cx + 0.5) * CH - f.x, (t.cz + 0.5) * CH - f.z) < 330) { if (!t.solid && t.cars.every((c) => c.seated === 2 || c.taken || c.flags >> 4 >= this.keep || Math.hypot(c.x - f.x, c.z - f.z) > 130)) this.solidify(t); } else if (t?.solid) { this.ctx.collision.removeGroup(t.group); t.solid = false; }
  }
  /** cars checked since the last change */
  private settled = 0; get idle() { return !!this.index && this.settled > this.all.length * 1.5; }
  near(x: number, z: number, r: number, visit: (c: ParkedCar) => void) { for (const c of this.all) if (!c.taken && Math.abs(c.x - x) < r && Math.abs(c.z - z) < r && Math.hypot(c.x - x, c.z - z) < r) visit(c); }
  info(c: ParkedCar, o: Partial<ParkedInfo>): ParkedInfo { const m = this.fleet.models.get(c.type)!.meta; return Object.assign(o, { x: c.x, y: c.y, z: c.z, heading: (c.h * 180) / Math.PI, type: c.type, length: m.length, width: m.width, height: m.height, abandoned: !!(c.flags & 4), bonnet: this.perch(c, m.bonnet, this.pb), roof: this.perch(c, m.roof, this.pr) }) as ParkedInfo; }
  private pb: Perch = { x: 0, y: 0, z: 0, nx: 0, ny: 1, nz: 0 }; private pr: Perch = { ...this.pb };
  /** meta record [z, y, slope] → world, through the pose the car is drawn with */
  private perch(c: ParkedCar, r: number[] | undefined, o: Perch): Perch | null {
    if (!r) return null; const M = c.draw && c.seated ? c.draw.matrix : _pm.makeRotationY(-c.h).setPosition(c.x, c.y || this.ctx.terrain.heightAt(c.x, c.z), c.z); _p.set(0, r[1], r[0]).applyMatrix4(M); o.x = _p.x; o.y = _p.y; o.z = _p.z; _p.set(0, 1, -r[2]).transformDirection(M); o.nx = _p.x; o.ny = _p.y; o.nz = _p.z; return o;
  }
  take(c: ParkedCar) { const l = this.look(c); this.vanish(c); return l; }
  restore(c: ParkedCar) { if (c.gone) return; c.taken = false; c.seated = 0; this.solidify(c.tile, true); }
  stats() { const k = [0, 0, 0]; for (const c of this.all) if (c.lod >= 0) k[c.lod]++; return { parked: this.all.length, lod0: k[0], lod1: k[1], lod2: k[2] }; }
}
