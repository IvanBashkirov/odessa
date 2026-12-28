// 2.5D collision world: uniform spatial hash of extruded shapes + walkable surface patches + dynamic circles.
import * as THREE from 'three';
import type { DynamicBody, MoveResult, RayHit, StaticShape, SurfacePatch, TerrainApi } from '@/core/api';
import type { CollisionApiEx, PolyWithHoles, RayOpts, Support } from './api';

export const CELL = 16;
const DCELL = 8;
const key = (cx: number, cz: number) => (cx + 32768) * 65536 + (cz + 32768);

export interface Stat {
  s: StaticShape; kind: 0 | 1 | 2; // poly, circle, segment
  minX: number; minZ: number; maxX: number; maxZ: number; y0: number; y1: number;
  /** poly: outer ring then holes. segment: its 4 corners (for rays and tops) */
  rings: Float64Array[]; stamp: number; keys: number[];
}
export interface Surf {
  p: SurfacePatch; ring: Float64Array; th: number;
  minX: number; minZ: number; maxX: number; maxZ: number; stamp: number; keys: number[];
}
interface Cell { st: Stat[]; su: Surf[] }

function inRing(x: number, z: number, r: Float64Array): boolean {
  let inside = false;
  for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    const zi = r[i + 1], zj = r[j + 1];
    if (zi > z !== zj > z && x < ((r[j] - r[i]) * (z - zi)) / (zj - zi) + r[i]) inside = !inside;
  }
  return inside;
}
/** inside the outer ring and outside every hole = odd crossings over all rings */
function inRings(x: number, z: number, rs: Float64Array[]): boolean {
  let c = false;
  for (let i = 0; i < rs.length; i++) if (inRing(x, z, rs[i])) c = !c;
  return c;
}

// nearest point on rings; results in module scope to avoid garbage
let nD2 = 0, nX = 0, nZ = 0, nEx = 0, nEz = 0;
function nearest(x: number, z: number, rs: Float64Array[]) {
  nD2 = Infinity;
  for (let k = 0; k < rs.length; k++) {
    const r = rs[k];
    for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
      const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, l2 = dx * dx + dz * dz;
      if (l2 < 1e-12) continue;
      let t = ((x - ax) * dx + (z - az) * dz) / l2;
      t = t < 0 ? 0 : t > 1 ? 1 : t;
      const qx = ax + dx * t, qz = az + dz * t, d2 = (qx - x) * (qx - x) + (qz - z) * (qz - z);
      if (d2 < nD2) { nD2 = d2; nX = qx; nZ = qz; nEx = dx; nEz = dz; }
    }
  }
}

function toRing(r: ArrayLike<number>): Float64Array {
  let n = r.length & ~1;
  // tolerate a repeated closing point
  if (n >= 8 && Math.abs(r[0] - r[n - 2]) < 1e-6 && Math.abs(r[1] - r[n - 1]) < 1e-6) n -= 2;
  const o = new Float64Array(n);
  for (let i = 0; i < n; i++) o[i] = r[i];
  return o;
}

/** does the ring touch the axis-aligned square? (cell refinement for big polygons) */
function ringTouches(rs: Float64Array[], x0: number, z0: number, s: number): boolean {
  if (inRings(x0 + s / 2, z0 + s / 2, rs)) return true;
  for (const r of rs) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
    // clip the edge against the square (Liang–Barsky)
    let t0 = 0, t1 = 1;
    const dx = r[i] - r[j], dz = r[i + 1] - r[j + 1];
    const clip = (p: number, q: number) => { if (p === 0) return q >= 0; const t = q / p; if (p < 0) { if (t > t1) return false; if (t > t0) t0 = t; } else { if (t < t0) return false; if (t < t1) t1 = t; } return true; };
    if (clip(-dx, r[j] - x0) && clip(dx, x0 + s - r[j]) && clip(-dz, r[j + 1] - z0) && clip(dz, z0 + s - r[j + 1])) return true;
  }
  return false;
}

export class CollisionWorld implements CollisionApiEx {
  readonly cells = new Map<number, Cell>();
  private groups = new Map<string, { st: Stat[]; su: Surf[] }>();
  private dyn = new Set<DynamicBody>();
  private dgrid = new Map<number, DynamicBody[]>();
  private dpool: DynamicBody[][] = [];
  private maxDynR = 1;
  private stamp = 1;
  private nSt = 0; private nSu = 0;
  private near: Stat[] = []; private nearSu: Surf[] = []; private nearDy: DynamicBody[] = [];

  /** lift = height of the road / sidewalk surface over the bare terrain */
  constructor(private terrain: () => TerrainApi, private lift: (x: number, z: number) => number = () => 0) {}

  // ───────────────────────────────────────────── registration
  private group(g: string) { let e = this.groups.get(g); if (!e) this.groups.set(g, (e = { st: [], su: [] })); return e; }
  private insert(item: Stat | Surf, rings: Float64Array[] | null, list: 'st' | 'su') {
    const x0 = Math.floor(item.minX / CELL), x1 = Math.floor(item.maxX / CELL), z0 = Math.floor(item.minZ / CELL), z1 = Math.floor(item.maxZ / CELL);
    const refine = rings && (x1 - x0 + 1) * (z1 - z0 + 1) > 6;
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      if (refine && !ringTouches(rings!, cx * CELL, cz * CELL, CELL)) continue;
      const k = key(cx, cz);
      let c = this.cells.get(k);
      if (!c) this.cells.set(k, (c = { st: [], su: [] }));
      (c[list] as (Stat | Surf)[]).push(item);
      item.keys.push(k);
    }
  }

  addStatic(group: string, shapes: StaticShape[]) {
    const g = this.group(group);
    for (const s of shapes) {
      let st: Stat;
      const base = { s, y0: s.y0, y1: s.y1, stamp: 0, keys: [] as number[] };
      if (s.kind === 'circle') {
        if (!(s.r > 0)) continue;
        st = { ...base, kind: 1, minX: s.x - s.r, maxX: s.x + s.r, minZ: s.z - s.r, maxZ: s.z + s.r, rings: [] };
      } else {
        let rings: Float64Array[];
        if (s.kind === 'segment') {
          const dx = s.bx - s.ax, dz = s.bz - s.az, l = Math.hypot(dx, dz) || 1, h = s.thickness / 2, nx = (-dz / l) * h, nz = (dx / l) * h;
          rings = [Float64Array.of(s.ax + nx, s.az + nz, s.bx + nx, s.bz + nz, s.bx - nx, s.bz - nz, s.ax - nx, s.az - nz)];
        } else {
          rings = [toRing(s.ring), ...((s as PolyWithHoles).holes ?? []).map(toRing)];
          if (rings[0].length < 6) continue;
        }
        st = { ...base, kind: s.kind === 'segment' ? 2 : 0, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, rings };
        bounds(st, rings[0]);
        if (st.kind === 2) { const h = (s as any).thickness / 2; st.minX -= h; st.minZ -= h; st.maxX += h; st.maxZ += h; }
      }
      if (!(Number.isFinite(st.minX + st.maxX + st.minZ + st.maxZ + st.y0 + st.y1))) continue; // never let a NaN poison the hash
      g.st.push(st); this.nSt++;
      this.insert(st, st.kind === 0 ? st.rings : null, 'st');
    }
  }

  addSurfaces(group: string, patches: SurfacePatch[]) {
    const g = this.group(group);
    for (const p of patches) {
      const ring = toRing(p.ring);
      if (ring.length < 6) continue;
      const su: Surf = { p, ring, th: p.thickness ?? 0.5, minX: Infinity, maxX: -Infinity, minZ: Infinity, maxZ: -Infinity, stamp: 0, keys: [] };
      bounds(su, ring);
      if (!Number.isFinite(su.minX + su.maxX + su.minZ + su.maxZ)) continue;
      g.su.push(su); this.nSu++;
      this.insert(su, [ring], 'su');
    }
  }

  removeGroup(group: string) {
    const g = this.groups.get(group);
    if (!g) return;
    this.groups.delete(group);
    const dead = new Set<Stat | Surf>([...g.st, ...g.su]);
    const touched = new Set<number>();
    for (const e of dead) for (const k of e.keys) touched.add(k);
    for (const k of touched) {
      const c = this.cells.get(k);
      if (!c) continue;
      c.st = c.st.filter((e) => !dead.has(e)); c.su = c.su.filter((e) => !dead.has(e));
      if (!c.st.length && !c.su.length) this.cells.delete(k);
    }
    this.nSt -= g.st.length; this.nSu -= g.su.length;
  }

  addDynamic(b: DynamicBody) { this.dyn.add(b); this.dput(b); }
  removeDynamic(b: DynamicBody) {
    if (!this.dyn.delete(b)) return;
    for (const l of this.dgrid.values()) { const i = l.indexOf(b); if (i >= 0) l.splice(i, 1); }
  }
  private dput(b: DynamicBody) {
    if (!Number.isFinite(b.x + b.z)) return;
    if (b.r > this.maxDynR) this.maxDynR = b.r;
    const k = key(Math.floor(b.x / DCELL), Math.floor(b.z / DCELL));
    let l = this.dgrid.get(k);
    if (!l) this.dgrid.set(k, (l = this.dpool.pop() ?? []));
    l.push(b);
  }
  /** Re-hash the moving bodies. Once per frame. */
  tick() {
    for (const l of this.dgrid.values()) { l.length = 0; this.dpool.push(l); }
    this.dgrid.clear(); this.maxDynR = 1;
    for (const b of this.dyn) this.dput(b);
  }

  // ───────────────────────────────────────────── gathering
  private gather(minX: number, minZ: number, maxX: number, maxZ: number, y0: number, y1: number) {
    const st = this.near, su = this.nearSu, id = ++this.stamp;
    st.length = su.length = 0;
    const x0 = Math.floor(minX / CELL), x1 = Math.floor(maxX / CELL), z0 = Math.floor(minZ / CELL), z1 = Math.floor(maxZ / CELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const c = this.cells.get(key(cx, cz));
      if (!c) continue;
      for (const s of c.st) {
        if (s.stamp === id) continue;
        s.stamp = id;
        if (s.maxX < minX || s.minX > maxX || s.maxZ < minZ || s.minZ > maxZ || s.y1 <= y0 || s.y0 >= y1) continue;
        st.push(s);
      }
      for (const s of c.su) {
        if (s.stamp === id) continue;
        s.stamp = id;
        if (s.maxX < minX || s.minX > maxX || s.maxZ < minZ || s.minZ > maxZ) continue;
        su.push(s);
      }
    }
  }
  private gatherDyn(minX: number, minZ: number, maxX: number, maxZ: number, y0: number, y1: number, self?: DynamicBody, solidOnly = true) {
    const out = this.nearDy; out.length = 0;
    const m = this.maxDynR + 1.5; // bodies may have moved since the last re-hash
    const x0 = Math.floor((minX - m) / DCELL), x1 = Math.floor((maxX + m) / DCELL), z0 = Math.floor((minZ - m) / DCELL), z1 = Math.floor((maxZ + m) / DCELL);
    for (let cx = x0; cx <= x1; cx++) for (let cz = z0; cz <= z1; cz++) {
      const l = this.dgrid.get(key(cx, cz));
      if (l) for (const b of l) {
        if (b === self || (solidOnly && !b.solid) || (self?.ref !== undefined && b.ref === self.ref)) continue;
        if (b.y1 <= y0 || b.y0 >= y1 || b.x + b.r < minX || b.x - b.r > maxX || b.z + b.r < minZ || b.z - b.r > maxZ) continue;
        out.push(b);
      }
    }
  }

  // ───────────────────────────────────────────── floors
  private su1: Support = { y: 0, kind: 'terrain' };
  private floor(x: number, z: number, yRef: number, stepUp: number, tops: boolean): Support {
    const o = this.su1, lim = yRef + stepUp, ty = this.terrain().heightAt(x, z) + this.lift(x, z);
    let best = ty <= lim ? ty : -Infinity;
    o.kind = 'terrain'; o.tag = undefined;
    const c = this.cells.get(key(Math.floor(x / CELL), Math.floor(z / CELL)));
    if (c) {
      for (const s of c.su) {
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ || !inRing(x, z, s.ring)) continue;
        const h = s.p.heightAt(x, z);
        if (h <= lim && h > best) { best = h; o.kind = 'surface'; o.tag = s.p.tag; }
      }
      if (tops) for (const s of c.st) {
        if (s.y1 > lim || s.y1 <= best || x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ) continue;
        if (s.kind === 1) { const q = s.s as any; if (q.r < 0.25 || (x - q.x) ** 2 + (z - q.z) ** 2 > q.r * q.r) continue; } else if (!inRings(x, z, s.rings)) continue;
        best = s.y1; o.kind = 'static'; o.tag = s.s.tag;
      }
    }
    o.y = best === -Infinity ? ty : best;
    return o;
  }
  groundAt(x: number, z: number, yRef = Infinity, stepUp = 0.4): number { return this.floor(x, z, yRef, stepUp, false).y; }
  supportAt(x: number, z: number, yRef = Infinity, stepUp = 0.4): Support { return this.floor(x, z, yRef, stepUp, true); }

  // ───────────────────────────────────────────── movement
  // deepest contact at (x,z); module-level outputs
  private cD = 0; private cNx = 0; private cNz = 0; private cS: Stat | null = null; private cB: DynamicBody | null = null; private cSu: Surf | null = null;
  private skip = new Set<unknown>();

  private statDepth(s: Stat, x: number, z: number, r: number): number {
    if (x < s.minX - r || x > s.maxX + r || z < s.minZ - r || z > s.maxZ + r) return 0;
    if (s.kind === 1) {
      const q = s.s as Extract<StaticShape, { kind: 'circle' }>;
      const dx = x - q.x, dz = z - q.z, d = Math.hypot(dx, dz), pen = r + q.r - d;
      if (pen <= 0) return 0;
      if (d > 1e-6) { this.tNx = dx / d; this.tNz = dz / d; } else { this.tNx = 1; this.tNz = 0; }
      return pen;
    }
    if (s.kind === 2) { // capsule: round ends make fence corners smooth
      const q = s.s as Extract<StaticShape, { kind: 'segment' }>;
      const dx = q.bx - q.ax, dz = q.bz - q.az, l2 = dx * dx + dz * dz;
      let t = l2 > 0 ? ((x - q.ax) * dx + (z - q.az) * dz) / l2 : 0; t = t < 0 ? 0 : t > 1 ? 1 : t;
      const ex = x - q.ax - dx * t, ez = z - q.az - dz * t, d = Math.hypot(ex, ez), pen = r + q.thickness / 2 - d;
      if (pen <= 0) return 0;
      if (d > 1e-6) { this.tNx = ex / d; this.tNz = ez / d; } else { const l = Math.sqrt(l2) || 1; this.tNx = -dz / l; this.tNz = dx / l; }
      return pen;
    }
    const inside = inRings(x, z, s.rings);
    nearest(x, z, s.rings);
    const d = Math.sqrt(nD2);
    if (!inside && d >= r) return 0;
    if (d > 1e-6) { const k = (inside ? -1 : 1) / d; this.tNx = (x - nX) * k; this.tNz = (z - nZ) * k; } else { // exactly on the wall: use the edge normal, pick the outward side
      const l = Math.hypot(nEx, nEz) || 1; this.tNx = -nEz / l; this.tNz = nEx / l;
      if (inRings(x + this.tNx * 0.01, z + this.tNz * 0.01, s.rings)) { this.tNx = -this.tNx; this.tNz = -this.tNz; }
    }
    return inside ? r + d : r - d;
  }
  private tNx = 0; private tNz = 0;

  /** a floor slab acts as an obstacle where its body is between y0 and y1 */
  private surfDepth(s: Surf, x: number, z: number, r: number, y0: number, y1: number): number {
    if (x < s.minX - r || x > s.maxX + r || z < s.minZ - r || z > s.maxZ + r) return 0;
    const inside = inRing(x, z, s.ring);
    if (inside) {
      const h = s.p.heightAt(x, z);
      if (h <= y0 || h - s.th >= y1) return 0;
      // blocked from within (ramp lowering onto our head, or we came in under the lip): push down the height gradient
      // a riser inside one patch (a gallery floor that drops to a stair): a wall right here, not a reason to leave the patch
      const w = 0.15, rx = s.p.heightAt(x + w, z) - s.p.heightAt(x - w, z), rz = s.p.heightAt(x, z + w) - s.p.heightAt(x, z - w), rg = Math.hypot(rx, rz);
      if (rg > 0.35 && s.p.heightAt(x - (rx / rg) * w * 1.4, z - (rz / rg) * w * 1.4) <= y0) { this.tNx = -rx / rg; this.tNz = -rz / rg; return 0.02; }
      const e = 0.1, gx = s.p.heightAt(x + e, z) - s.p.heightAt(x - e, z), gz = s.p.heightAt(x, z + e) - s.p.heightAt(x, z - e), g = Math.hypot(gx, gz);
      nearest(x, z, [s.ring]);
      const d = Math.sqrt(nD2);
      if (d < r * 2 || g < 1e-4) { if (d < 1e-6) return 0; this.tNx = (nX - x) / d; this.tNz = (nZ - z) / d; return d + r; }
      const over = h > (y0 + y1) / 2 && h - s.th > y0 ? 1 : -1; // slab at head height → go where it is higher
      this.tNx = (over * gx) / g; this.tNz = (over * gz) / g;
      return 0.02;
    }
    nearest(x, z, [s.ring]);
    const d = Math.sqrt(nD2);
    if (d >= r || d < 1e-6) return 0;
    const ex = nX + ((nX - x) / d) * 0.02, ez = nZ + ((nZ - z) / d) * 0.02, h = s.p.heightAt(ex, ez);
    if (!(h > y0 && h - s.th < y1)) return 0;
    this.tNx = (x - nX) / d; this.tNz = (z - nZ) / d;
    return r - d;
  }

  private deepest(x: number, z: number, r: number, y0: number, y1: number): boolean {
    this.cD = 1e-5; this.cS = null; this.cB = null; this.cSu = null;
    let hit = false;
    for (const s of this.near) {
      if (this.skip.size && this.skip.has(s)) continue;
      const d = this.statDepth(s, x, z, r);
      if (d > this.cD) { this.cD = d; this.cNx = this.tNx; this.cNz = this.tNz; this.cS = s; hit = true; }
    }
    for (const s of this.nearSu) {
      if (this.skip.size && this.skip.has(s)) continue;
      const d = this.surfDepth(s, x, z, r, y0, y1);
      if (d > this.cD) { this.cD = d; this.cNx = this.tNx; this.cNz = this.tNz; this.cS = null; this.cSu = s; hit = true; }
    }
    for (const b of this.nearDy) {
      if (this.skip.size && this.skip.has(b)) continue;
      const dx = x - b.x, dz = z - b.z, d = Math.hypot(dx, dz), pen = r + b.r - d;
      if (pen > this.cD) {
        this.cD = pen; this.cS = null; this.cSu = null; this.cB = b; hit = true;
        if (d > 1e-6) { this.cNx = dx / d; this.cNz = dz / d; } else { this.cNx = 1; this.cNz = 0; }
      }
    }
    return hit;
  }

  moveCircle(fx: number, fz: number, tx: number, tz: number, r: number, y0: number, y1: number, self?: DynamicBody): MoveResult {
    const res: MoveResult = { x: tx, z: tz, hit: false, nx: 0, nz: 0 };
    const dx = tx - fx, dz = tz - fz, len = Math.hypot(dx, dz);
    if (!Number.isFinite(len)) { res.x = fx; res.z = fz; return res; }
    const m = r + 0.05;
    const x0 = Math.min(fx, tx) - m, z0 = Math.min(fz, tz) - m, x1 = Math.max(fx, tx) + m, z1 = Math.max(fz, tz) + m;
    this.gather(x0, z0, x1, z1, y0, y1);
    this.gatherDyn(x0, z0, x1, z1, y0, y1, self);
    if (!this.near.length && !this.nearSu.length && !this.nearDy.length) return res;
    // things we already stand deep inside of are ignored for this move, so nobody is ever trapped or flung out
    this.skip.clear();
    const deep = r + 0.12;
    for (const s of this.near) if (this.statDepth(s, fx, fz, r) > deep) this.skip.add(s);
    for (const s of this.nearSu) if (this.surfDepth(s, fx, fz, r, y0, y1) > deep) this.skip.add(s);

    const step = Math.max(0.02, r * 0.45);
    const n = Math.min(512, Math.max(1, Math.ceil(len / step)));
    const sx = dx / n, sz = dz / n;
    let x = fx, z = fz, best = 0;
    for (let i = 0; i < n; i++) {
      const px = x, pz = z;
      x += sx; z += sz;
      let it = 0;
      for (; it < 6 && this.deepest(x, z, r, y0, y1); it++) {
        x += this.cNx * (this.cD + 1e-4); z += this.cNz * (this.cD + 1e-4);
        if (this.cD > best || !res.hit) {
          best = this.cD; res.hit = true; res.nx = this.cNx; res.nz = this.cNz;
          const c = this.cS as Stat | null, b = this.cB as DynamicBody | null, u = this.cSu as Surf | null;
          res.tag = c ? c.s.tag : b ? b.tag : u?.p.tag; res.ref = c ? c.s.ref : b?.ref;
        }
      }
      // wedged (acute corner, gap narrower than us): stay where we were. Also refuse absurd ejections.
      const jump = Math.hypot(x - px, z - pz);
      if ((it === 6 && this.deepest(x, z, r - 0.02, y0, y1)) || jump > step * 2 + 0.6) { x = px; z = pz; break; }
    }
    if (res.hit) { res.x = x; res.z = z; }
    return res;
  }

  isClear(x: number, z: number, r: number, y0: number, y1: number, self?: DynamicBody): boolean {
    this.gather(x - r, z - r, x + r, z + r, y0, y1);
    this.gatherDyn(x - r, z - r, x + r, z + r, y0, y1, self);
    this.skip.clear();
    return !this.deepest(x, z, r, y0, y1);
  }

  findClear(x: number, z: number, r: number, maxR: number): { x: number; z: number } | null {
    for (let d = 0; d <= maxR; d += d < 6 ? 0.75 : 2) {
      const n = d === 0 ? 1 : Math.max(8, Math.ceil((2 * Math.PI * d) / 1.2));
      for (let i = 0; i < n; i++) {
        const a = (i / n) * 2 * Math.PI, px = x + Math.cos(a) * d, pz = z + Math.sin(a) * d;
        const y = this.groundAt(px, pz);
        if (this.isClear(px, pz, r, y + 0.4, y + 1.7)) return { x: px, z: pz };
      }
    }
    return null;
  }

  // ───────────────────────────────────────────── rays
  raycast(origin: THREE.Vector3, dir: THREE.Vector3, maxDist: number): RayHit | null { return this.raycastEx(origin, dir, maxDist); }

  raycastEx(o: THREE.Vector3, dir: THREE.Vector3, maxDist: number, opts?: RayOpts): RayHit | null {
    const dl = Math.hypot(dir.x, dir.y, dir.z);
    if (!(dl > 0) || !(maxDist > 0)) return null;
    const dx = dir.x / dl, dy = dir.y / dl, dz = dir.z / dl;
    let best = maxDist, bn: [number, number, number] | null = null, tag: string | undefined, ref: unknown;
    const take = (t: number, nx: number, ny: number, nz: number, tg?: string, rf?: unknown) => { if (t < best) { best = t; bn = [nx, ny, nz]; tag = tg; ref = rf; } };

    const doSt = opts?.statics !== false, doSu = opts?.surfaces !== false, skip = opts?.skip;
    const id = ++this.stamp;

    const testStat = (s: Stat) => {
      if (skip?.(s.s)) return;
      const sh = s.s;
      if (s.kind === 1) {
        const q = sh as Extract<StaticShape, { kind: 'circle' }>, ex = o.x - q.x, ez = o.z - q.z;
        const a = dx * dx + dz * dz, b = ex * dx + ez * dz, c = ex * ex + ez * ez - q.r * q.r;
        if (a > 1e-12) {
          const disc = b * b - a * c;
          if (disc < 0) return;
          const t = (-b - Math.sqrt(disc)) / a, y = o.y + dy * t;
          if (t >= 0 && t < best && y >= s.y0 && y <= s.y1) take(t, (ex + dx * t) / q.r, 0, (ez + dz * t) / q.r, sh.tag, sh.ref);
        }
        if (dy < 0) { const t = (s.y1 - o.y) / dy; if (t >= 0 && t < best && (ex + dx * t) ** 2 + (ez + dz * t) ** 2 <= q.r * q.r) take(t, 0, 1, 0, sh.tag, sh.ref); }
        return;
      }
      for (const r of s.rings) for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) {
        const ax = r[j], az = r[j + 1], ux = r[i] - ax, uz = r[i + 1] - az, den = dx * uz - dz * ux;
        if (Math.abs(den) < 1e-12) continue;
        const wx = ax - o.x, wz = az - o.z, t = (wx * uz - wz * ux) / den, k = (wx * dz - wz * dx) / den;
        if (t < 0 || t >= best || k < 0 || k > 1) continue;
        const y = o.y + dy * t;
        if (y < s.y0 || y > s.y1) continue;
        // entering only: a ray that starts inside a shape sees out of it
        if (inRings(o.x + dx * (t - 1e-3), o.z + dz * (t - 1e-3), s.rings)) continue;
        const l = Math.hypot(ux, uz) || 1; let nx = -uz / l, nz = ux / l;
        if (nx * dx + nz * dz > 0) { nx = -nx; nz = -nz; }
        take(t, nx, 0, nz, sh.tag, sh.ref);
      }
      if (dy !== 0) {
        const t = ((dy < 0 ? s.y1 : s.y0) - o.y) / dy;
        if (t >= 0 && t < best && inRings(o.x + dx * t, o.z + dz * t, s.rings)) take(t, 0, dy < 0 ? 1 : -1, 0, sh.tag, sh.ref);
      }
    };

    const testSurf = (s: Surf, t0: number, t1: number) => {
      // signed side of the slab along the ray: >0 above, <0 below, 0 = inside / not over it
      const side = (t: number) => {
        const x = o.x + dx * t, z = o.z + dz * t;
        if (x < s.minX || x > s.maxX || z < s.minZ || z > s.maxZ || !inRing(x, z, s.ring)) return 2;
        const h = s.p.heightAt(x, z), y = o.y + dy * t;
        return y >= h ? 1 : y <= h - s.th ? -1 : 0;
      };
      t1 = Math.min(t1, best);
      const span = t1 - t0, n = Math.max(1, Math.ceil(span / 0.35));
      let a = t0, sa = side(t0);
      for (let i = 1; i <= n; i++) {
        const b = t0 + (span * i) / n, sb = side(b);
        if (sa !== 0 && sb !== 2 && (sb === 0 || (sa !== 2 && sb !== sa))) {
          let lo = a, hi = b;
          for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2, sm = side(m); if (sm === sa) lo = m; else hi = m; }
          if (sa === 2) take(hi, -dx, 0, -dz, s.p.tag);
          else {
            const x = o.x + dx * hi, z = o.z + dz * hi, e = 0.1;
            const gx = (s.p.heightAt(x + e, z) - s.p.heightAt(x - e, z)) / (2 * e), gz = (s.p.heightAt(x, z + e) - s.p.heightAt(x, z - e)) / (2 * e);
            const l = Math.hypot(gx, 1, gz) * sa;
            take(hi, -gx / l, 1 / l, -gz / l, s.p.tag);
          }
          return;
        }
        a = b; sa = sb;
      }
    };

    if (doSt || doSu) {
      // walk the grid cells along the ray
      let cx = Math.floor(o.x / CELL), cz = Math.floor(o.z / CELL), t = 0;
      const stx = dx > 0 ? 1 : -1, stz = dz > 0 ? 1 : -1;
      const tdx = dx !== 0 ? Math.abs(CELL / dx) : Infinity, tdz = dz !== 0 ? Math.abs(CELL / dz) : Infinity;
      let tmx = dx !== 0 ? ((cx + (dx > 0 ? 1 : 0)) * CELL - o.x) / dx : Infinity, tmz = dz !== 0 ? ((cz + (dz > 0 ? 1 : 0)) * CELL - o.z) / dz : Infinity;
      while (t < best) {
        const out = Math.min(tmx, tmz, maxDist);
        const c = this.cells.get(key(cx, cz));
        if (c) {
          if (doSt) for (const s of c.st) if (s.stamp !== id) { s.stamp = id; testStat(s); }
          if (doSu) for (const s of c.su) testSurf(s, t, out); // per cell segment, so no dedupe
        }
        if (out >= maxDist) break;
        t = out;
        if (tmx < tmz) { cx += stx; tmx += tdx; } else { cz += stz; tmz += tdz; }
      }
    }
    if (opts?.dynamics) {
      this.gatherDyn(Math.min(o.x, o.x + dx * best), Math.min(o.z, o.z + dz * best), Math.max(o.x, o.x + dx * best), Math.max(o.z, o.z + dz * best), Math.min(o.y, o.y + dy * best), Math.max(o.y, o.y + dy * best) + 1e-3);
      for (const b of this.nearDy) {
        if (skip?.(b)) continue;
        const ex = o.x - b.x, ez = o.z - b.z, A = dx * dx + dz * dz, B = ex * dx + ez * dz, C = ex * ex + ez * ez - b.r * b.r, disc = B * B - A * C;
        if (A < 1e-12 || disc < 0) continue;
        const t = (-B - Math.sqrt(disc)) / A, y = o.y + dy * t;
        if (t >= 0 && t < best && y >= b.y0 && y <= b.y1) take(t, (ex + dx * t) / b.r, 0, (ez + dz * t) / b.r, b.tag, b.ref);
      }
    }
    if (opts?.terrain !== false) {
      const T = this.terrain();
      const gap = (t: number) => o.y + dy * t - T.heightAt(o.x + dx * t, o.z + dz * t);
      let t = 0, g = gap(0), armed = g > 0; // starting underground (tunnel): wait until we are out
      while (t < best) {
        const st = Math.min(best - t, armed ? Math.max(0.3, Math.min(12, g * 0.6)) : 1);
        const t2 = t + st, g2 = gap(t2);
        if (armed && g2 < 0) {
          let lo = t, hi = t2;
          for (let k = 0; k < 14; k++) { const m = (lo + hi) / 2; if (gap(m) < 0) hi = m; else lo = m; }
          if (hi < best) { const n = T.normalAt(o.x + dx * hi, o.z + dz * hi, new THREE.Vector3()); take(hi, n.x, n.y, n.z, 'terrain'); }
          break;
        }
        if (g2 > 0) armed = true;
        t = t2; g = g2;
        if (st <= 0) break;
      }
    }
    if (!bn) return null;
    const N = bn as [number, number, number];
    return { point: new THREE.Vector3(o.x + dx * best, o.y + dy * best, o.z + dz * best), normal: new THREE.Vector3(N[0], N[1], N[2]), distance: best, tag, ref };
  }

  // ───────────────────────────────────────────── queries
  query(x: number, z: number, r: number, visit: (s: StaticShape | DynamicBody) => void) {
    this.gather(x - r, z - r, x + r, z + r, -Infinity, Infinity);
    const hits: (StaticShape | DynamicBody)[] = []; // collected first: visitors may call back into the world
    for (const s of this.near) if (this.statDepth(s, x, z, r) > 0) hits.push(s.s);
    this.gatherDyn(x - r, z - r, x + r, z + r, -Infinity, Infinity, undefined, false);
    for (const b of this.nearDy) if ((b.x - x) ** 2 + (b.z - z) ** 2 <= (r + b.r) ** 2) hits.push(b);
    for (const h of hits) visit(h);
  }
  /** internal: everything near a point (debug overlay) */
  dump(x: number, z: number, r: number) {
    this.gather(x - r, z - r, x + r, z + r, -Infinity, Infinity);
    this.gatherDyn(x - r, z - r, x + r, z + r, -Infinity, Infinity, undefined, false);
    return { st: [...this.near], su: [...this.nearSu], dy: [...this.nearDy] };
  }
  stats() { return { statics: this.nSt, surfaces: this.nSu, dynamics: this.dyn.size, groups: this.groups.size, cells: this.cells.size }; }
}

function bounds(o: { minX: number; minZ: number; maxX: number; maxZ: number }, r: Float64Array) {
  for (let i = 0; i < r.length; i += 2) {
    if (!Number.isFinite(r[i] + r[i + 1])) { o.minX = NaN; return; }
    if (r[i] < o.minX) o.minX = r[i]; if (r[i] > o.maxX) o.maxX = r[i];
    if (r[i + 1] < o.minZ) o.minZ = r[i + 1]; if (r[i + 1] > o.maxZ) o.maxZ = r[i + 1];
  }
}
