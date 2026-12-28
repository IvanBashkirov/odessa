// One loaded yard: world-space items, spots, paving, collision. No drawing here.
import { ShapeUtils, Vector2 } from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { YARD_KINDS, type YardRec } from './format';
import { ITEMS, ITEM_NAMES } from './items';
import { X } from './kit';
import { L, REP } from '@/systems/props/geo';
import type { Gallery, Yard, YardMouth, YardSpot, YardSpotKind, YardStair } from './api';

const D = Math.PI / 180;
export interface Item { it: number; x: number; y: number; z: number; yaw: number; sx: number; sy: number; tint: number; seed: number; far: number; id: number; lod: number; sid: number }
export interface Ground { pos: Float32Array; nor: Float32Array; col: Float32Array; uv: Float32Array; mat: Uint8Array; idx: number[] }
const GL = [X.slabs, L.brick, X.cobble, L.concrete, X.asphalt, X.earth, X.grass];
function ringDist(r: ArrayLike<number>, x: number, z: number) { let b = 1e9; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[j], az = r[j + 1], dx = r[i] - ax, dz = r[i + 1] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); b = Math.min(b, Math.hypot(x - ax - dx * t, z - az - dz * t)); } return b; }
export function inside(r: ArrayLike<number>, x: number, z: number) { let c = false; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) if (r[i + 1] > z !== r[j + 1] > z && x < ((r[j] - r[i]) * (z - r[i + 1])) / (r[j + 1] - r[i + 1]) + r[i]) c = !c; return c; }

export class YardRt implements Yard {
  id: string; kind: Yard['kind']; ring: Float32Array; area = 0; center: [number, number, number]; address: Yard['address']; mouths: YardMouth[]; galleries: Gallery[] = []; stairs: YardStair[] = []; lines: Yard['lines'] = [];
  refs: number[]; bb: [number, number, number, number]; eaves: number; items: Item[]; visible = false; ground: Ground | null = null; colliding = false; dist = 1e9; offs: (() => void)[] = [];
  constructor(readonly ctx: GameContext, readonly rec: YardRec, readonly ox: number, readonly oz: number, items: string[]) {
    const T = ctx.terrain, w = (v: number) => v / 100; this.id = rec.i; this.kind = YARD_KINDS[rec.k]; this.ring = new Float32Array(rec.p.length); let a = 0; const bb: [number, number, number, number] = [1e9, 1e9, -1e9, -1e9];
    for (let i = 0; i < rec.p.length; i += 2) { const x = (this.ring[i] = ox + w(rec.p[i])), z = (this.ring[i + 1] = oz + w(rec.p[i + 1])); bb[0] = Math.min(bb[0], x); bb[1] = Math.min(bb[1], z); bb[2] = Math.max(bb[2], x); bb[3] = Math.max(bb[3], z); }
    for (let i = 0, j = rec.p.length - 2; i < rec.p.length; j = i, i += 2) a += (this.ring[j] - ox) * (this.ring[i + 1] - oz) - (this.ring[i] - ox) * (this.ring[j + 1] - oz); this.area = Math.abs(a) / 2; this.bb = bb;
    const cx = ox + w(rec.c[0]), cz = oz + w(rec.c[1]); this.center = [cx, T.heightAt(cx, cz), cz]; this.eaves = this.center[1] + rec.h / 10; this.address = rec.a ? { street: rec.a[0], number: rec.a[1] } : null;
    this.refs = rec.r.map((r) => T.heightAt(ox + w(r[0]), oz + w(r[1])) + w(r[2]));
    this.mouths = rec.m.map((m) => ({ x: ox + w(m[0]), z: oz + w(m[1]), out: (((180 - m[2] / 10) % 360) + 360) % 360, width: w(m[3]), kind: m[4] ? 'gap' : 'arch', tunnel: w(m[5]) }));
    const map = items.map((n) => ITEM_NAMES.indexOf(n as any));
    this.items = []; for (const o of rec.o) { const it = map[o[0]]; if (it < 0) continue; const x = ox + w(o[1]), z = oz + w(o[2]); this.items.push({ it, x, z, y: this.Y(x, z, o[3], o[9]), yaw: (o[4] / 10) * D, sx: o[5] / 100, sy: o[6] / 100, tint: o[7], seed: o[8] / 255, far: ITEMS[ITEM_NAMES[it]].far, id: -1, lod: -1, sid: -1 }); }
    for (const g of rec.G ?? []) { const y = this.refs[g[0]] + w(g[1]), nx = g[8] / 1000, nz = g[9] / 1000, d = w(g[10]); this.galleries.push({ a: [ox + w(g[4]) + (nx * d) / 2, y, oz + w(g[5]) + (nz * d) / 2], b: [ox + w(g[6]) + (nx * d) / 2, y, oz + w(g[7]) + (nz * d) / 2], depth: d, storey: g[2], nx, nz, own: !!g[3] }); }
    for (const s of rec.S ?? []) this.stairs.push({ top: [ox + w(s[2]), this.refs[s[0]] + w(s[1]), oz + w(s[3])], foot: [ox + w(s[4]), this.refs[s[0]] + w(s[7]), oz + w(s[5])], width: w(s[6]) });
    for (const l of rec.L ?? []) this.lines.push({ a: [ox + w(l[0]), this.refs[l[6]] + w(l[2]), oz + w(l[1])], b: [ox + w(l[3]), this.refs[l[7]] + w(l[5]), oz + w(l[4])] });
  }
  Y(x: number, z: number, y: number, ref: number) { return (ref < 0 ? this.ctx.terrain.heightAt(x, z) : this.refs[ref]) + y / 100; }
  private cache = new Map<string, YardSpot[]>();
  spots(k: YardSpotKind): YardSpot[] { let s = this.cache.get(k); if (!s) { s = (this.rec.s[k] ?? []).map((a) => { const x = this.ox + a[0] / 100, z = this.oz + a[1] / 100; const y = this.Y(x, z, a[2], a[3]), ctx = this.ctx; return { x, z, y, heading: a[4], radius: k === 'ride' ? (a[5] ?? 200) / 100 : undefined, get occupied() { return !!ctx.use<any>('people')?.near?.(x, z, 0.5)?.some((p: any) => Math.abs(p.y - y) < 1.3); } }; }); this.cache.set(k, s); } return s; }
  distTo(x: number, z: number) { return inside(this.ring, x, z) ? 0 : ringDist(this.ring, x, z); }

  /** the floor of the yard draped on the terrain: a base clipped to the outline, then soft-edged strips for the worn ways */
  buildGround(): Ground | null {
    const g = this.rec.g; if (!g) return null; const S = 1.6, [x0, z0, x1, z1] = this.bb, pos: number[] = [], nor: number[] = [], col: number[] = [], uv: number[] = [], mat: number[] = [], idx: number[] = [], T = this.ctx.terrain, R = this.ring, c = this.center, wet = (g.d ?? []).map((d) => [this.ox + d[0] / 100, this.oz + d[1] / 100, d[2] / 100]), open = new Set(g.e ?? []);
    // stones follow the longest wall
    let ang = 0, best = 0; for (let i = 0, j = R.length - 2; i < R.length; j = i, i += 2) { const l = Math.hypot(R[i] - R[j], R[i + 1] - R[j + 1]); if (l > best) { best = l; ang = Math.atan2(R[i + 1] - R[j + 1], R[i] - R[j]); } } const ca = Math.cos(ang), sa = Math.sin(ang);
    const put = (x: number, z: number, lift: number, layer: number, strip: number, edge: number, cover: number, w0: number) => { const i = pos.length / 3, rep = REP[layer] || 2; pos.push(x, T.heightAt(x, z) + lift, z); const e = 0.8, hx = T.heightAt(x - e, z) - T.heightAt(x + e, z), hz = T.heightAt(x, z - e) - T.heightAt(x, z + e), l = Math.hypot(hx, 2 * e, hz); nor.push(hx / l, (2 * e) / l, hz / l); let w = w0; for (const d of wet) w = Math.max(w, 1 - Math.hypot(x - d[0], z - d[1]) / (d[2] + 0.8)); col.push(Math.min(1, edge / 2), cover, Math.max(0, w)); const u = x - c[0], v = z - c[2]; uv.push((u * ca + v * sa) / rep, (v * ca - u * sa) / rep); mat.push(layer, strip, 0, 0); return i; };
    const up = (a: number, b: number, d: number) => { if ((pos[b * 3 + 2] - pos[a * 3 + 2]) * (pos[d * 3] - pos[a * 3]) - (pos[b * 3] - pos[a * 3]) * (pos[d * 3 + 2] - pos[a * 3 + 2]) > 0) idx.push(a, b, d); else idx.push(a, d, b); };
    const base = GL[g.b] ?? X.earth;
    if (g.k) { const [nu, nz, bits] = g.k, at = (i: number) => (parseInt(bits[i >> 2], 16) >> (i & 3)) & 1, V = new Int32Array(nu * nz).fill(-1), ax = R[0], az = R[1]; const vert = (a: number, b: number) => { const i = b * nu + a; if (V[i] < 0) { const u = a / (nu - 1), v = b / (nz - 1); V[i] = put(ax + (R[2] - ax) * u + (R[6] - ax) * v, az + (R[3] - az) * u + (R[7] - az) * v, 0.04, base, 0, 2, at(i), 0); } return V[i]; };
      for (let b = 0; b < nz - 1; b++) for (let a = 0; a < nu - 1; a++) { const i = b * nu + a; if (at(i) + at(i + 1) + at(i + nu) + at(i + nu + 1) < 1) continue; const p = vert(a, b), q = vert(a + 1, b), r = vert(a + 1, b + 1), s = vert(a, b + 1); up(p, q, r); up(p, r, s); }
    } else {
      const ids = new Map<string, number>(), segD = (k: number, x: number, z: number) => { const n = R.length, ax = R[k], az = R[k + 1], dx = R[(k + 2) % n] - ax, dz = R[(k + 3) % n] - az, t = Math.max(0, Math.min(1, ((x - ax) * dx + (z - az) * dz) / (dx * dx + dz * dz || 1))); return Math.hypot(x - ax - dx * t, z - az - dz * t); };
      const vert = (x: number, z: number) => { const k = Math.round(x * 50) + '_' + Math.round(z * 50); let i = ids.get(k); if (i !== undefined) return i; let wall = 9, gap = 9; for (let e = 0; e < R.length; e += 2) { const d = segD(e, x, z); if (open.has(e / 2)) gap = Math.min(gap, d); else wall = Math.min(wall, d); } if (this.mouths.some((m) => m.kind === 'arch' && Math.hypot(m.x - x, m.z - z) < m.width / 2 + 1.2)) wall = 2; i = put(x, z, 0.045, base, 0, wall, Math.min(1, gap / 2.4), 0); ids.set(k, i); return i; };
      const clip = (p: number[][], ax: 0 | 1, v: number, s: number) => { const o: number[][] = []; for (let i = 0; i < p.length; i++) { const a = p[i], b = p[(i + 1) % p.length], da = (a[ax] - v) * s, db = (b[ax] - v) * s; if (da >= 0) o.push(a); if (da >= 0 !== db >= 0) { const t = da / (da - db); o.push([a[0] + (b[0] - a[0]) * t, a[1] + (b[1] - a[1]) * t]); } } return o; };
      const ring: number[][] = []; for (let i = 0; i < R.length; i += 2) ring.push([R[i], R[i + 1]]);
      for (let z = Math.floor(z0 / S) * S; z < z1; z += S) { const row = clip(clip(ring, 1, z, 1), 1, z + S, -1); if (row.length < 3) continue; for (let x = Math.floor(x0 / S) * S; x < x1; x += S) { const p = clip(clip(row, 0, x, 1), 0, x + S, -1); if (p.length < 3) continue; const q = p.filter((a, i) => { const b = p[(i + 1) % p.length]; return Math.hypot(a[0] - b[0], a[1] - b[1]) > 0.02; }); if (q.length < 3) continue; const v2 = q.map((a) => new Vector2(a[0], a[1])); if (Math.abs(ShapeUtils.area(v2)) < 0.01) continue; if (ShapeUtils.area(v2) < 0) { v2.reverse(); q.reverse(); } for (const t of ShapeUtils.triangulateShape(v2, [])) up(vert(q[t[0]][0], q[t[0]][1]), vert(q[t[2]][0], q[t[2]][1]), vert(q[t[1]][0], q[t[1]][1])); } }
    }
    for (const p of g.p ?? []) {
      const hw = p[0] / 100, layer = GL[p[1]] ?? X.earth, w = p[2] / 100, ends = p[3]; let P: [number, number][] = []; for (let i = 4; i < p.length; i += 2) P.push([this.ox + p[i] / 100, this.oz + p[i + 1] / 100]); if (P.length < 2) continue;
      for (let k = 0; k < 2 && P.length > 2; k++) { const o: [number, number][] = [P[0]]; for (let i = 0; i < P.length - 1; i++) { const a = P[i], b = P[i + 1]; if (i) o.push([a[0] * 0.75 + b[0] * 0.25, a[1] * 0.75 + b[1] * 0.25]); if (i < P.length - 2) o.push([a[0] * 0.25 + b[0] * 0.75, a[1] * 0.25 + b[1] * 0.75]); } o.push(P[P.length - 1]); P = o; }
      { const o: [number, number][] = [P[0]]; for (let i = 1; i < P.length; i++) { const a = P[i - 1], b = P[i], n = Math.ceil(Math.hypot(b[0] - a[0], b[1] - a[1]) / 1.3); for (let k = 1; k <= n; k++) o.push([a[0] + ((b[0] - a[0]) * k) / n, a[1] + ((b[1] - a[1]) * k) / n]); } P = o; }
      let pr: number[] | null = null; for (let i = 0; i < P.length; i++) { const a = P[Math.max(0, i - 1)], b = P[Math.min(P.length - 1, i + 1)], l = Math.hypot(b[0] - a[0], b[1] - a[1]) || 1, nx = -(b[1] - a[1]) / l, nz = (b[0] - a[0]) / l, f = (i === 0 && ends & 1) || (i === P.length - 1 && ends & 2) ? 0 : 1; const v = [-1, 0, 1].map((s) => put(P[i][0] + nx * hw * s, P[i][1] + nz * hw * s, 0.055, layer, 255, s ? 0 : hw, f, w)); if (pr) for (const k of [0, 1]) { up(pr[k], pr[k + 1], v[k + 1]); up(pr[k], v[k + 1], v[k]); } pr = v; }
    }
    // a NaN here is drawn as a white glare by the bloom: tiles of another format version must never cause one
    for (const l of [pos, nor, col, uv]) for (let i = 0; i < l.length; i++) if (!Number.isFinite(l[i])) l[i] = 0;
    return { pos: new Float32Array(pos), nor: new Float32Array(nor), col: new Float32Array(col), uv: new Float32Array(uv), mat: new Uint8Array(mat), idx };
  }

  /** height of a stair of this yard at (x, z), or NaN: where two galleries meet a stair may cut through the neighbour's floor, and there the stair wins */
  private flight(x: number, z: number) { for (const s of this.stairs) { const dx = s.foot[0] - s.top[0], dz = s.foot[2] - s.top[2], l = Math.hypot(dx, dz) || 1, u = ((x - s.top[0]) * dx + (z - s.top[2]) * dz) / l, v = ((x - s.top[0]) * dz - (z - s.top[2]) * dx) / l; if (u > -1 && u < l + 0.1 && Math.abs(v) < s.width / 2 + 0.12) return s.top[1] - (s.top[1] - s.foot[1]) * Math.max(0, Math.min(1, u / l)); } return NaN; }

  collision(): { statics: StaticShape[]; surfaces: SurfacePatch[] } {
    const st: StaticShape[] = [], su: SurfacePatch[] = []; const seats = this.spots('seat');
    for (const o of this.items) { const d = ITEMS[ITEM_NAMES[o.it]]; if (!d.col) continue; const [hw, hd, h, oz = 0] = d.col, c = Math.cos(o.yaw), s = Math.sin(o.yaw), cx = o.x + s * oz, cz = o.z + c * oz, y0 = o.y - 0.3, y1 = o.y + h; if (hw < 0.2 && hd < 0.2) { st.push({ kind: 'circle', x: cx, z: cz, r: hw, y0, y1, tag: d.tag }); continue; } const ring: number[] = []; for (const [a, b] of [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]]) ring.push(cx + a * c * o.sx + b * s, cz - a * s * o.sx + b * c); if (d.tag === 'bench') {
        // the player's own «присесть» reads tag and ref live: a free place on this bench, or no bench at all while neighbours fill it
        const mine = [...seats, ...this.spots('bench')].filter((q) => Math.hypot(q.x - o.x, q.z - o.z) < 0.75), free = () => mine.find((q) => !q.occupied) ?? mine[0], hd = (((180 - o.yaw / D) % 360) + 360) % 360;
        st.push({ kind: 'poly', ring, y0, y1, get tag() { return mine.length && mine.every((q) => q.occupied) ? 'yard' : 'bench'; }, ref: { seatY: o.y + 0.46, get heading() { return free()?.heading ?? hd; }, get x() { return free()?.x; }, get z() { return free()?.z; } } }); continue; }
      st.push({ kind: 'poly', ring, y0, y1, tag: d.tag }); }
    for (const g of this.galleries) {
      const h = g.depth / 2, dx = g.b[0] - g.a[0], dz = g.b[2] - g.a[2], l = Math.hypot(dx, dz) || 1, y = g.a[1], q = (p: number[], s: number): [number, number] => [p[0] + g.nx * h * s, p[2] + g.nz * h * s]; su.push({ ring: [...q(g.a, -1), ...q(g.b, -1), ...q(g.b, 1), ...q(g.a, 1)], heightAt: (x, z) => { const f = this.flight(x, z); return f < y && f > y - 2.4 ? f : y; }, thickness: 0.18, tag: 'wood' });
      // railing, open where a stair arrives
      let cuts: [number, number][] = []; for (const s of this.stairs) { if (Math.abs(s.top[1] - y) > 0.4) continue; const u = ((s.top[0] - g.a[0]) * dx + (s.top[2] - g.a[2]) * dz) / l, n = (s.top[0] - g.a[0]) * g.nx + (s.top[2] - g.a[2]) * g.nz; if (u < -1.5 || u > l + 1.5 || Math.abs(n - h) > 1.6) continue; const f = ((s.foot[0] - s.top[0]) * dx + (s.foot[2] - s.top[2]) * dz) > 0 ? -1 : 1; cuts.push(g.own ? [Math.min(u, u + f), Math.max(u, u + f)] : [u - 1.1, u + 1.1]); }
      let a = 0; const E = (u: number): [number, number] => [g.a[0] + (dx * u) / l + g.nx * (h - 0.06), g.a[2] + (dz * u) / l + g.nz * (h - 0.06)]; const seg = (u: number, v: number) => { if (v - u < 0.15) return; const rail = (a: number, b: number) => { if (b - a < 0.15) return; const p = E(a), r = E(b); st.push({ kind: 'segment', ax: p[0], az: p[1], bx: r[0], bz: r[1], thickness: 0.08, y0: y + 0.05, y1: y + 0.98, tag: 'fence' }); }; let s0 = u; for (let t = u; t < v; t += 0.2) { const [x, z] = E(t), f = this.flight(x, z); if (f > y - 2.6 && f < y + 0.9) { rail(s0, t - 0.3); s0 = t + 0.5; } } rail(s0, v); }; for (const [u, v] of cuts.sort((m, n) => m[0] - n[0])) { seg(a, Math.min(l, u)); a = Math.max(a, v); } seg(a, l);
      if (g.own) for (const p of [g.a, g.b]) { const i = q(p, -1), o = q(p, 1), f = this.flight((i[0] + o[0]) / 2, (i[1] + o[1]) / 2); if (f > y - 2.6 && f < y + 0.9) continue; st.push({ kind: 'segment', ax: i[0], az: i[1], bx: o[0], bz: o[1], thickness: 0.06, y0: y + 0.05, y1: y + 0.98, tag: 'fence' }); }
    }
    for (const s of this.stairs) { const dx = s.foot[0] - s.top[0], dz = s.foot[2] - s.top[2], l = Math.hypot(dx, dz) || 1, ux = dx / l, uz = dz / l, h = s.width / 2 + 0.05, back = 1.0, y1 = s.top[1], y0 = s.foot[1], tx = s.top[0], tz = s.top[2]; const P = (u: number, v: number): [number, number] => [tx + ux * u - uz * v, tz + uz * u + ux * v]; su.push({ ring: [...P(-back, -h), ...P(l + 0.1, -h), ...P(l + 0.1, h), ...P(-back, h)], heightAt: (x, z) => { const u = (x - tx) * ux + (z - tz) * uz; return y1 - (y1 - y0) * Math.max(0, Math.min(1, u / l)); }, thickness: 0.25, tag: 'wood' }); }
    return { statics: st, surfaces: su };
  }
}
