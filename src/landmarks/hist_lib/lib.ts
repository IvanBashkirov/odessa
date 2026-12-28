// Shared builder of the historic houses: walls with any arch shape, bands, tracery, cornices, and one code path for full and far versions.
import * as THREE from 'three';
import earcut from 'earcut';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { Mason, loadCarved, Frame, PROFILES, CURTAINS, alongPath, column, disposeTree, stats, type LandmarkInstance, type Order, type V2, type V3 } from '@/systems/landmarks/kit';
import type { Rng } from '@/shared/rng';
import { ringArea } from '@/shared/geom';
import { registerLamps, plaque, type LampDef } from '../primorsky_lib/parts';
import { setupMasonry } from './masonry';

export type ArchKind = 'rect' | 'round' | 'seg' | 'point' | 'ogee' | 'circle';
/** Opening: centre x, bottom y, width, total height including the arch. */
export interface Op {
  x: number; y: number; w: number; h: number; k?: ArchKind; rise?: number;
  /** what fills it */
  f?: 'sash' | 'door' | 'glazed' | 'tracery' | 'lead' | 'open' | 'blind';
  cols?: number; rows?: number; lights?: number;
  /** surround: width, projection */
  t?: number; tp?: number; tc?: number; tc2?: number; sill?: boolean; key?: boolean; head?: 'cornice' | 'pediment';
  frame?: number; lit?: number;
}
export interface Edge { i: number; a: V2; b: V2; L: number; x: number; z: number; ry: number; nx: number; nz: number }

/** ring turned so that Mason's outward side is outside */
export function outward(r: number[]): number[] { if (ringArea(r) > 0) return r.slice(); const o: number[] = []; for (let i = r.length - 2; i >= 0; i -= 2) o.push(r[i], r[i + 1]); return o; }
/** edges of an outward ring; b.at({x,z,ry}) puts local +z outside, +x to the right of someone looking at the wall */
export function edges(ring: number[]): Edge[] {
  const n = ring.length / 2, o: Edge[] = [];
  for (let i = 0; i < n; i++) { const j = (i + 1) % n, a: V2 = [ring[i * 2], ring[i * 2 + 1]], b: V2 = [ring[j * 2], ring[j * 2 + 1]], dx = b[0] - a[0], dz = b[1] - a[1], L = Math.hypot(dx, dz) || 1e-6; o.push({ i, a, b, L, x: (a[0] + b[0]) / 2, z: (a[1] + b[1]) / 2, nx: dz / L, nz: -dx / L, ry: Math.atan2(dz, -dx) }); }
  return o;
}
/** mitred inset of an outward ring */
export function shrink(r: number[], d: number): number[] {
  const es = edges(r), n = es.length, o: number[] = [];
  for (let i = 0; i < n; i++) { const p = es[(i + n - 1) % n], q = es[i], k = 1 + p.nx * q.nx + p.nz * q.nz, x = k < 0.15 ? q.nx : (p.nx + q.nx) / k, z = k < 0.15 ? q.nz : (p.nz + q.nz) / k; o.push(q.a[0] - x * d, q.a[1] - z * d); }
  return o;
}
export const rectRing = (x0: number, z0: number, x1: number, z1: number) => outward([x0, z0, x1, z0, x1, z1, x0, z1]);
/** longest main-thread slice so far, ms (shown by the screenshot helper) */
export const slice = (ms: number, what = '') => { const g = globalThis as any; if (ms > 8) (g.__histSlices ??= []).push(`${what} ${ms.toFixed(0)}`); };
export const nextFrame = () => new Promise<void>((r) => setTimeout(r, 0));

const ARC = 14;
export const springOf = (o: Op) => o.y + o.h - riseOf(o);
const riseOf = (o: Op) => { const k = o.k ?? 'rect'; return k === 'round' ? o.w / 2 : k === 'seg' ? o.rise ?? o.w * 0.18 : k === 'point' ? o.rise ?? o.w * 0.8 : k === 'ogee' ? o.rise ?? o.w : 0; };
/** Counter-clockwise outline from the bottom left corner, grown by g. */
export function outline(o: Op, g = 0, n = ARC): V2[] {
  const hw = o.w / 2, k = o.k ?? 'rect', out: V2[] = [];
  if (k === 'circle') { const R = hw + g; for (let i = 0; i < 24; i++) { const a = -Math.PI / 2 + ((i + 0.5) / 24) * Math.PI * 2; out.push([o.x + Math.cos(a) * R, o.y + o.h / 2 + Math.sin(a) * R]); } return out; }
  out.push([o.x - hw - g, o.y - g], [o.x + hw + g, o.y - g]);
  if (k === 'rect') { out.push([o.x + hw + g, o.y + o.h + g], [o.x - hw - g, o.y + o.h + g]); return out; }
  const rise = riseOf(o), sp = o.y + o.h - rise;
  if (k === 'round' || k === 'seg') {
    const R = (hw * hw + rise * rise) / (2 * rise), cy = sp + rise - R, a0 = Math.asin(Math.min(1, hw / R)), W = hw + g, a1 = Math.asin(Math.min(1, W / (R + g)));
    void a0; for (let i = 0; i <= n; i++) { const a = a1 - (2 * a1 * i) / n; out.push([o.x + Math.sin(a) * (R + g), cy + Math.cos(a) * (R + g)]); }
    return out;
  }
  const half: V2[] = [], m = n / 2;
  if (k === 'point') { const R = (hw * hw + rise * rise) / (2 * hw), cx = hw - R, top = Math.acos(Math.min(1, -cx / (R + g))); for (let i = 0; i <= m; i++) { const a = (top * i) / m; half.push([cx + Math.cos(a) * (R + g), Math.sin(a) * (R + g)]); } }
  else for (let i = 0; i <= m; i++) { const t = i / m, s = Math.min(1, t * t * (2.6 - 1.6 * t)); half.push([(hw + g) * (1 - s), (rise + g * 1.8) * (0.86 * t + 0.14 * t * t * t)]); }
  for (const [x, y] of half) out.push([o.x + x, sp + y]);
  for (let i = m - 1; i >= 0; i--) out.push([o.x - half[i][0], sp + half[i][1]]);
  return out;
}
const spanAt = (ol: V2[], v: number, ax: 0 | 1): [number, number] | null => { let lo = 1e9, hi = -1e9; for (let i = 0; i < ol.length; i++) { const p = ol[i], q = ol[(i + 1) % ol.length]; if ((p[ax] - v) * (q[ax] - v) > 0 || p[ax] === q[ax]) continue; const t = (v - p[ax]) / (q[ax] - p[ax]), w = p[1 - ax] + (q[1 - ax] - p[1 - ax]) * t; lo = Math.min(lo, w); hi = Math.max(hi, w); } return hi > lo + 0.02 ? [lo, hi] : null; };

export interface WallOpts { mat?: string; c?: number; depth?: number; outer?: V2[]; reveal?: number }
/** Mason with a level of detail: at lod 1 openings become a dark pane on a plain wall and ornament disappears. */
export class House {
  /** wood of the doors; 'paint' saves an object */
  doorMat = 'hist_beam'; trim = 0xf3eee2; trimMat = 'stone'; frame = 0xe6e0d0;
  /** one lamp colour for every lit window (public buildings); homes get a mix of curtains */
  glow?: number;
  constructor(public b: Mason, public lod: 0 | 1, public rng: Rng) {}

  private t0 = 0;
  /** Give the frame back when this slice has run long enough. Call only between shapes, never inside `b.at`. */
  private n = 0;
  /** restart the clock after other work was awaited, or the next rest() counts that wait as one long slice */
  fresh() { this.t0 = performance.now(); }
  async rest() { this.n++; const t = performance.now(); if (!this.t0) { this.t0 = t; return; } if (t - this.t0 < 3) return; if (t - this.t0 > 8) slice(t - this.t0, 'draw#' + this.n + ' ' + (/landmarks\/([^/]+)\/(?!lib)/.exec((new Error().stack ?? '').split('\n').filter((l) => !l.includes('lib.ts')).join(' '))?.[1] ?? '')); await nextFrame(); this.t0 = performance.now(); }

  /** Wall panel (local plane, facing +z) with openings, their reveals, joinery and surrounds. `outer` = any outline instead of the rectangle. */
  wall(x0: number, x1: number, y0: number, y1: number, z: number, ops: Op[] = [], o: WallOpts = {}) {
    const { b } = this, outer = o.outer ?? [[x0, y0], [x1, y0], [x1, y1], [x0, y1]], depth = o.depth ?? 0.3;
    const set = () => { if (o.mat) b.mat(o.mat); if (o.c !== undefined) b.color(o.c); };
    set();
    const cut = this.lod ? ops.filter((q) => q.f === 'open') : ops, outs = cut.map((q) => outline(q)), fl = outer.flat(), holes: number[] = [];
    for (const q of outs) { holes.push(fl.length / 2); for (const p of q) fl.push(p[0], p[1]); }
    const t = earcut(fl, holes), base = b.vert(fl[0], fl[1], z, 0, 0, 1);
    for (let i = 2; i < fl.length; i += 2) b.vert(fl[i], fl[i + 1], z, 0, 0, 1);
    for (let i = 0; i < t.length; i += 3) { const [p, q, r] = [t[i], t[i + 1], t[i + 2]], ar = (fl[q * 2] - fl[p * 2]) * (fl[r * 2 + 1] - fl[p * 2 + 1]) - (fl[r * 2] - fl[p * 2]) * (fl[q * 2 + 1] - fl[p * 2 + 1]); if (ar > 0) b.tri(base + p, base + q, base + r); else b.tri(base + p, base + r, base + q); }
    cut.forEach((q, k) => { const ol = outs[k]; for (let i = 0; i < ol.length; i++) { const p = ol[i], r = ol[(i + 1) % ol.length]; b.quad([p[0], p[1], z], [r[0], r[1], z], [r[0], r[1], z - depth], [p[0], p[1], z - depth], [0.94, 0.94, 0.62, 0.62]); } });
    for (const q of ops) this.fill(q, z, depth);
    set();
  }
  /** flat ring following an opening's outline from grow g0 to g1; colours alternate stone by stone when c2 is given */
  band(o: Op, g0: number, g1: number, zf: number, zb: number, c: number, c2?: number, mat = this.trimMat) {
    if (this.lod) return;
    const { b } = this, A = outline(o, g0), G = outline(o, g1), n = A.length, full = o.k === 'circle'; b.mat(mat, c);
    for (let i = full ? 0 : 1; i < n; i++) {
      const j = (i + 1) % n, y = (v: number) => (full ? v : Math.max(v, o.y)), a: V2 = [A[i][0], y(A[i][1])], d: V2 = [G[i][0], y(G[i][1])], e: V2 = [G[j][0], y(G[j][1])], f: V2 = [A[j][0], y(A[j][1])];
      if (c2 !== undefined) b.color(i % 2 ? c : c2);
      b.quad([a[0], a[1], zf], [d[0], d[1], zf], [e[0], e[1], zf], [f[0], f[1], zf]);
      b.quad([d[0], d[1], zf], [d[0], d[1], zb], [e[0], e[1], zb], [e[0], e[1], zf], 0.9);
      b.quad([f[0], f[1], zf], [f[0], f[1], zb], [a[0], a[1], zb], [a[0], a[1], zf], 0.7);
    }
  }
  private pane(ol: V2[], z: number) { const { b } = this; let x = 0, y = 0; for (const p of ol) { x += p[0]; y += p[1]; } x /= ol.length; y /= ol.length; const c = b.vert(x, y, z, 0, 0, 1); for (const p of ol) b.vert(p[0], p[1], z, 0, 0, 1); for (let i = 0; i < ol.length; i++) b.tri(c, c + 1 + i, c + 1 + ((i + 1) % ol.length)); }
  fill(o: Op, z: number, depth: number) {
    const { b, rng, lod } = this, f = o.f ?? 'sash', ol = outline(o, 0, lod ? 4 : ARC), zg = lod ? z + 0.04 : z - depth + 0.03, on = rng() < (o.lit ?? 0.5), cu = CURTAINS[Math.floor(rng() * CURTAINS.length)], cc = this.glow ?? cu, k = 0.5 + rng() * 0.4;
    if (f === 'open') { this.surround(o, z); return; }
    if (f === 'blind') { b.mat(this.trimMat, o.frame ?? 0xcfc4ae); this.pane(ol, zg); this.surround(o, z); return; }
    if (f === 'door') { b.mat(this.doorMat, o.frame ?? 0x5a3a26); this.pane(ol, zg); if (!lod) this.leaves(o, zg); this.surround(o, z); return; }
    b.mat('glass').color(on ? cc : 0, on ? k : 0); this.pane(ol, zg);
    if (!lod) {
      const fr = o.frame ?? this.frame; b.mat('paint', fr);
      const V = (x: number, w: number, d: number, y0 = -1e9, y1 = 1e9) => { const s = spanAt(ol, x, 0); if (s) b.box(x - w / 2, Math.max(s[0], y0), zg, x + w / 2, Math.min(s[1], y1), zg + d, 'bt'); };
      const U = (y: number, w: number, d: number) => { const s = spanAt(ol, y, 1); if (s) b.box(s[0], y - w / 2, zg, s[1], y + w / 2, zg + d, 'we'); };
      if (f === 'tracery') this.tracery(o, zg);
      else if (f === 'lead') { b.mat('paint', 0x33383a); const n = Math.max(2, Math.round(o.w / 0.42)), m = Math.max(2, Math.round(o.h / 0.55)); for (let i = 1; i < n; i++) V(o.x - o.w / 2 + (o.w * i) / n, 0.03, 0.03); for (let j = 1; j < m; j++) U(o.y + (o.h * j) / m, 0.03, 0.03); }
      else {
        const cols = o.cols ?? 2, rows = o.rows ?? 2; this.ringFrame(o, zg);
        b.mat('paint', fr);
        for (let i = 1; i < cols; i++) V(o.x - o.w / 2 + (o.w * i) / cols, 0.07, 0.055);
        if (rows === 2) U(o.k && o.k !== 'rect' ? springOf(o) : o.y + o.h * 0.68, 0.075, 0.055); else for (let j = 1; j < rows; j++) U(o.y + (o.h * j) / rows, 0.055, 0.05);
      }
    }
    this.surround(o, z);
  }
  private ringFrame(o: Op, zg: number) { const { b } = this, A = outline(o), I = outline(o, -0.07), n = A.length; for (let i = 0; i < n; i++) { const j = (i + 1) % n; b.quad([I[i][0], I[i][1], zg + 0.06], [A[i][0], A[i][1], zg + 0.06], [A[j][0], A[j][1], zg + 0.06], [I[j][0], I[j][1], zg + 0.06]); b.quad([I[j][0], I[j][1], zg + 0.06], [I[j][0], I[j][1], zg], [I[i][0], I[i][1], zg], [I[i][0], I[i][1], zg + 0.06], 0.75); } }
  private leaves(o: Op, zg: number) {
    const { b } = this, top = springOf(o), H = top - o.y;
    for (const s of [-1, 1]) for (let k = 0; k < 3; k++) { const h = (H - 0.45) * [0.26, 0.4, 0.34][k], y = o.y + 0.16 + (H - 0.45) * [0, 0.26, 0.66][k]; b.block(o.x + s * o.w * 0.25, y, zg + 0.03, o.w * 0.36, h - 0.1, 0.08, 0.025); }
    b.box(o.x - 0.045, o.y, zg, o.x + 0.045, top, zg + 0.1); if (o.k && o.k !== 'rect') { b.box(o.x - o.w / 2, top - 0.06, zg, o.x + o.w / 2, top + 0.06, zg + 0.1); for (let i = 1; i < 4; i++) { const a = (i / 4) * Math.PI, r = o.w * 0.46; b.bar([o.x, top, zg + 0.04], [o.x + Math.cos(a) * r, top + Math.sin(a) * r, zg + 0.04], 0.05); } }
    b.mat('paint', 0xb08a48); for (const s of [-1, 1]) b.ellipsoid(o.x + s * 0.11, o.y + 1.05, zg + 0.12, 0.03, 0.09, 0.04, 8, 5);
  }
  /** stone tracery: `lights` lancets under an oculus */
  private tracery(o: Op, zg: number) {
    const { b } = this, n = o.lights ?? 2, sp = springOf(o), lw = o.w / n, k = o.k === 'round' || o.k === 'circle' ? 'round' : (o.k ?? 'point'), c = o.frame ?? this.trim, zf = zg + 0.2;
    if (o.k === 'circle') { // rose window
      const R = o.w / 2, cy = o.y + o.h / 2, N = o.lights ?? 8; this.band(o, -0.1, 0, zf, zg, c);
      const hub: Op = { x: o.x, y: cy - R * 0.24, w: R * 0.48, h: R * 0.48, k: 'circle' }; this.band(hub, -0.02, 0.09, zf, zg, c);
      for (let i = 0; i < N; i++) { const a = (i / N) * Math.PI * 2, r1 = R * 0.7, a2 = a + Math.PI / N; b.mat(this.trimMat, c); b.bar([o.x + Math.cos(a) * R * 0.27, cy + Math.sin(a) * R * 0.27, zf - 0.08], [o.x + Math.cos(a) * r1, cy + Math.sin(a) * r1, zf - 0.08], 0.09, 0.14); const rr = r1 * Math.sin(Math.PI / N) * 0.98; this.band({ x: o.x + Math.cos(a2) * r1 * 0.98, y: cy + Math.sin(a2) * r1 * 0.98 - rr, w: rr * 2, h: rr * 2, k: 'circle' }, -0.07, 0.02, zf - 0.02, zg, c); }
      return;
    }
    const lift = Math.max(0, riseOf(o) - lw * 0.75) * 0.35;
    for (let i = 0; i < n; i++) { const w = lw - 0.02, r = k === 'round' ? w / 2 : w * 0.85, q: Op = { x: o.x - o.w / 2 + lw * (i + 0.5), y: o.y, w, h: sp - o.y + r * 0.55 + lift * (n > 2 && i > 0 && i < n - 1 ? 1.6 : 0), k: k as ArchKind, rise: r }; this.band(q, -0.11, 0.01, zf, zg, c); }
    this.band(o, -0.1, 0, zf, zg, c);
    const top = o.y + o.h, y0 = sp + lw * 0.5 + (n > 2 ? lw * 0.2 : 0), d = Math.min(lw * 0.85, (top - y0) * 0.74); if (d > 0.35) this.band({ x: o.x, y: y0 + (top - y0 - d) * 0.35, w: d, h: d, k: 'circle' }, -0.09, 0.02, zf, zg, c);
    b.mat('paint', 0x33383a); const ol = outline(o), m = Math.round((sp - o.y) / 0.8); for (let j = 1; j < m; j++) { const y = o.y + ((sp - o.y) * j) / m, s = spanAt(ol, y, 1); if (s) b.box(s[0], y - 0.02, zg, s[1], y + 0.02, zg + 0.03, 'we'); }
  }
  private surround(o: Op, z: number) {
    if (this.lod) return; const { b } = this, t = o.t ?? 0, p = o.tp ?? 0.06, c = o.tc ?? this.trim;
    if (t > 0) this.band(o, 0, t, z + p, z - 0.02, c, o.tc2);
    b.mat(this.trimMat, c);
    if (o.sill !== false && o.f !== 'door' && o.f !== 'open' && o.k !== 'circle') b.box(o.x - o.w / 2 - t - 0.06, o.y - 0.12, z - 0.06, o.x + o.w / 2 + t + 0.06, o.y, z + p + 0.1, '');
    const top = o.y + o.h;
    if (o.key) b.at({ x: o.x, y: top - 0.04, z }, () => { const h = t + 0.16; b.quad([-0.11, 0, p + 0.07], [0.11, 0, p + 0.07], [0.17, h, p + 0.1], [-0.17, h, p + 0.1]); b.quad([0.11, 0, p + 0.07], [0.11, 0, 0], [0.17, h, 0], [0.17, h, p + 0.1]); b.quad([-0.11, 0, 0], [-0.11, 0, p + 0.07], [-0.17, h, p + 0.1], [-0.17, h, 0]); b.quad([-0.17, h, p + 0.1], [0.17, h, p + 0.1], [0.17, h, 0], [-0.17, h, 0]); });
    if (o.head) { const w = o.w / 2 + t + 0.14, y = top + t + 0.16; b.sweep(PROFILES.cornice(0.24, 0.24), [o.x + w, z, o.x - w, z], y); for (const s of [-1, 1]) b.box(o.x + s * (w - 0.16) - 0.07, y - 0.38, z, o.x + s * (w - 0.16) + 0.07, y, z + 0.15);
      if (o.head === 'pediment') { const h = w * 0.42; b.quad([o.x - w, y + 0.25, z + 0.1], [o.x + w, y + 0.25, z + 0.1], [o.x, y + 0.25 + h, z + 0.1], [o.x, y + 0.25 + h, z + 0.1], 0.85); for (const s of [-1, 1]) b.bar([o.x + s * (w + 0.12), y + 0.27, z + 0.12], [o.x, y + 0.32 + h, z + 0.12], 0.13, 0.24); } }
  }
  /** Storeys × bays of one front of length L: ops(floor, bay centre, bay index, floor base) gives the openings, skin(floor) the paint. */
  front(L: number, floors: number[], base: number, bays: number, ops: (f: number, x: number, i: number, y: number) => Op[], skin: (f: number) => WallOpts, x0 = -L / 2, x1 = L / 2) {
    let y = 0; const H = floors.reduce((a, c) => a + c, 0), w = (x1 - x0) / Math.max(1, bays);
    floors.forEach((h, f) => { const o: Op[] = []; for (let i = 0; i < bays; i++) o.push(...ops(f, x0 + w * (i + 0.5), i, y));
      this.b.shade((_x, Y) => (0.72 + 0.28 * Math.sqrt(Math.min(1, Math.max(0, Y / 2.6)))) * (0.8 + 0.2 * Math.min(1, Math.max(0, (H - Y) / 0.9))), () => this.wall(-L / 2, L / 2, f ? y : base, y + h, 0, o, { depth: 0.3, ...skin(f) })); y += h; });
  }
  /** low tin roof behind a cornice: hipped edge and a flat middle */
  tinRoof(ring: number[], y: number, out: number, inset: number, rise: number, c: number) { const { b } = this; b.mat('tin', c); b.sweep([[out, 0], [-inset, rise]], ring, y, { closed: true }); b.cap([shrink(ring, inset)], y + rise - 0.02); }
  chimney(x: number, z: number, y: number, h = 1.6) { const { b } = this; b.mat('ashlar', 0xd8c7a0); b.box(x - 0.35, y - 1, z - 0.5, x + 0.35, y + h, z + 0.5); b.mat('stone', 0xb9b2a4); b.box(x - 0.43, y + h, z - 0.58, x + 0.43, y + h + 0.14, z + 0.58, ''); }
  /** Wall standing on columns: arches spring at y0, soffits go back by depth; `back` also builds the inner face. */
  arcade(x0: number, x1: number, y0: number, y1: number, z: number, arches: Op[], o: { mat?: string; c?: number; depth: number; t?: number; tc2?: number; back?: boolean; innerY1?: number }) {
    const { b } = this, contour = (as: Op[]): V2[] => { const p: V2[] = [[x0, y0]]; for (const a of as.slice().sort((u, v) => u.x - v.x)) p.push(...outline({ ...a, y: y0 - 1, h: a.h + 1 }, 0, this.lod ? 6 : ARC).slice(2).reverse()); p.push([x1, y0]); return p; };
    const c = contour(arches), set = () => { b.mat(o.mat ?? 'plaster', o.c); };
    this.wall(0, 0, 0, 0, z, [], { mat: o.mat, c: o.c, outer: [...c, [x1, y1], [x0, y1]] });
    set(); for (let i = 0; i < c.length - 1; i++) { const p = c[i], q = c[i + 1]; b.quad([p[0], p[1], z - o.depth], [q[0], q[1], z - o.depth], [q[0], q[1], z], [p[0], p[1], z], 0.72); }
    if (o.t) for (const a of arches) this.band({ ...a, y: y0, h: a.h }, 0, o.t, z + 0.07, z - 0.02, this.trim, o.tc2);
    if (o.back) { const m = c.map(([x, y]) => [x0 + x1 - x, y] as V2).reverse(), top = o.innerY1 ?? y1; b.at({ x: x0 + x1, z: z - o.depth, ry: Math.PI }, () => this.wall(0, 0, 0, 0, 0, [], { mat: o.mat, c: o.c, outer: [...m, [x1, top], [x0, top]] })); }
  }
  /** crowning cornice along a path (outward as in Mason.sweep) */
  cornice(path: number[], y: number, h: number, p: number, o: { closed?: boolean; dentils?: number; brackets?: number; c?: number; mat?: string } = {}) {
    const { b } = this; b.mat(o.mat ?? this.trimMat, o.c ?? this.trim);
    if (this.lod) { b.sweep([[0, 0], [p, h * 0.6], [p, h], [0, h]], path, y, { closed: o.closed }); return; }
    b.sweep(PROFILES.cornice(h, p), path, y, { closed: o.closed });
    if (o.dentils) { const w = o.dentils; alongPath(path, w * 1.9, !!o.closed, false, (x, z, ry) => b.at({ x, y, z, ry }, () => b.box(-w / 2, h * 0.12, 0, w / 2, h * 0.36, p * 0.55, 't'))); }
    if (o.brackets) alongPath(path, o.brackets, !!o.closed, false, (x, z, ry) => b.at({ x, y, z, ry }, () => { b.box(-0.11, -h * 0.55, 0, 0.11, h * 0.36, p * 0.42, 't'); b.box(-0.13, h * 0.05, 0, 0.13, h * 0.36, p * 0.76, 't'); }));
  }
  string(path: number[], y: number, h: number, p: number, c = this.trim, closed = false) { if (this.lod) return; this.b.mat(this.trimMat, c); this.b.sweep(PROFILES.string(h, p), path, y, { closed }); }
  /** Lombard band: a row of little round arches hanging under a cornice */
  lombard(path: number[], y: number, o: { gap?: number; h?: number; p?: number; closed?: boolean; c?: number; point?: boolean } = {}) {
    if (this.lod) return; const { b } = this, g = o.gap ?? 0.72, h = o.h ?? 0.62, p = o.p ?? 0.16; b.mat(this.trimMat, o.c ?? this.trim);
    const n = path.length / 2; for (let i = 0; i < (o.closed ? n : n - 1); i++) {
      const j = (i + 1) % n, ax = path[i * 2], az = path[i * 2 + 1], dx = path[j * 2] - ax, dz = path[j * 2 + 1] - az, L = Math.hypot(dx, dz), m = Math.max(1, Math.round(L / g)), w = L / m, r = w * 0.36, ry = Math.atan2(dz, -dx);
      for (let q = 0; q < m; q++) { const t = (q + 0.5) / m; b.at({ x: ax + dx * t, y, z: az + dz * t, ry }, () => { const S = 6, arc: V2[] = Array.from({ length: S + 1 }, (_, k) => { const a = Math.PI - (Math.PI * k) / S; return [Math.cos(a) * r, 0.1 + Math.sin(a) * r * (o.point ? 1.35 : 1)]; });
        for (let k = 0; k < S; k++) { const [x0, y0] = arc[k], [x1, y1] = arc[k + 1]; b.quad([x0, y0, p], [x1, y1, p], [x1, h, p], [x0, h, p]); b.quad([x0, y0, 0], [x1, y1, 0], [x1, y1, p], [x0, y0, p], 0.6); }
        for (const s of [-1, 1]) { const x0 = s < 0 ? -w / 2 : r, x1 = s < 0 ? -r : w / 2; b.quad([x0, 0, p], [x1, 0, p], [x1, h, p], [x0, h, p]); b.quad([x0, 0, 0], [x1, 0, 0], [x1, 0, p], [x0, 0, p], 0.6); } }); }
    }
  }
  /** little arches climbing a gable of half width g from y0 to y1 at its middle */
  lombardGable(g: number, y0: number, y1: number, p = 0.18) { const { b } = this, n = 6, w = g / (n + 0.5); b.mat(this.trimMat, this.trim); for (const s of [-1, 1]) for (let i = 0; i < n; i++) { const x = s * (g - w * (i + 1)), y = y0 + ((y1 - y0) * (i + 1)) / (n + 0.5) - 0.75; b.box(x - 0.09, y, 0, x + 0.09, y + 0.75, p, 't'); } }
  col(order: Order, x: number, y: number, z: number, H: number, D: number, o: { segs?: number; flutes?: number; c?: number; mat?: string; pilaster?: boolean; depth?: number } = {}) {
    const { b } = this; b.mat(o.mat ?? this.trimMat, o.c ?? this.trim);
    b.at({ x, y, z }, () => { if (!this.lod) column(b, order, { H, D, segs: o.segs ?? 14, flutes: o.flutes, pilaster: o.pilaster, depth: o.depth }); else if (o.pilaster) b.box(-D / 2, 0, 0, D / 2, H, o.depth ?? D * 0.2, 'bt'); else b.lathe([[D * 0.6, 0], [D * 0.45, H - D], [D * 0.65, H]], 6); });
  }
  /** slender Venetian colonnette; twist = turns over its height */
  colonnette(x: number, y: number, z: number, H: number, D: number, o: { twist?: number; c?: number; mat?: string } = {}) {
    const { b, lod } = this, r = D / 2, ch = Math.min(0.75, H * 0.16), bh = r * 1.3; b.mat(o.mat ?? 'marble', o.c ?? 0xf0ebe0);
    b.at({ x, y, z }, () => {
      if (lod) { b.box(-r, 0, -r, r, H, r, 'bt'); return; }
      b.box(-r * 1.4, 0, -r * 1.4, r * 1.4, bh * 0.45, r * 1.4); b.lathe([[r * 1.35, bh * 0.45], [r * 1.35, bh * 0.7], [r * 1.05, bh]], 12);
      if (o.twist) { const N = Math.max(10, Math.round(H * 5)), S = 12; b.grid(Array.from({ length: N + 1 }, (_, j) => Array.from({ length: S }, (_, i) => { const t = j / N, a = (i / S) * Math.PI * 2, q = r * (0.92 + 0.13 * Math.cos(4 * (a - t * o.twist! * Math.PI * 2))); return [Math.sin(a) * q, bh + (H - ch - bh) * t, Math.cos(a) * q] as V3; })), { closed: true }); }
      else b.lathe([[r, bh], [r * 0.9, H - ch]], 12);
      b.lathe([[r * 1.12, H - ch], [r * 1.12, H - ch + 0.05], [r * 0.95, H - ch + 0.08], [r * 1.05, H - ch * 0.6], [r * 1.65, H - ch * 0.28], [r * 1.6, H - ch * 0.22]], 12);
      for (let i = 0; i < 8; i++) { const a = (i / 8) * Math.PI * 2; b.ellipsoid(Math.sin(a) * r * 1.42, H - ch * 0.42, Math.cos(a) * r * 1.42, r * 0.34, ch * 0.22, r * 0.34, 6, 4); }
      b.box(-r * 1.8, H - ch * 0.24, -r * 1.8, r * 1.8, H, r * 1.8, '');
    });
  }
  /** faceted turned form (spires, polygonal turrets): profile [radius to the flat, y] */
  facet(p: V2[], n: number, x = 0, z = 0, phase = 0) { const { b } = this, k = 1 / Math.cos(Math.PI / n); for (let j = 0; j < p.length - 1; j++) for (let i = 0; i < n; i++) { const a = phase + ((i - 0.5) / n) * Math.PI * 2, c = a + (Math.PI * 2) / n, P = (r: number, y: number, t: number): V3 => [x + Math.sin(t) * r * k, y, z + Math.cos(t) * r * k]; b.quad(P(p[j][0], p[j][1], a), P(p[j][0], p[j][1], c), P(p[j + 1][0], p[j + 1][1], c), P(p[j + 1][0], p[j + 1][1], a)); } }
  /** battlements along a path: parapet, merlons, weathered caps */
  battlements(path: number[], y: number, o: { closed?: boolean; h?: number; w?: number; c?: number; mat?: string; t?: number } = {}) {
    const { b, lod } = this, h = o.h ?? 0.75, w = o.w ?? 0.75, t = o.t ?? 0.35, mat = o.mat ?? 'hist_ashlar', c = o.c ?? this.trim; b.mat(mat, c); b.sweep([[0.08, 0], [0.08, 0.6], [-t, 0.6], [-t, 0]], path, y, { closed: o.closed }); if (lod) return;
    alongPath(path, w * 1.8, !!o.closed, false, (x, z, ry) => b.at({ x, y: y + 0.6, z, ry }, () => { b.mat(mat, c); b.box(-w / 2, 0, -t, w / 2, h, 0.08); b.mat('stone', this.trim); b.quad([-w / 2 - 0.05, h, 0.14], [w / 2 + 0.05, h, 0.14], [w / 2 + 0.05, h + 0.2, -t / 2], [-w / 2 - 0.05, h + 0.2, -t / 2]); b.quad([w / 2 + 0.05, h, -t - 0.06], [-w / 2 - 0.05, h, -t - 0.06], [-w / 2 - 0.05, h + 0.2, -t / 2], [w / 2 + 0.05, h + 0.2, -t / 2]); }));
  }
  /** iron balcony: slab, brackets, bellied bars */
  balcony(x: number, y: number, z: number, w: number, d = 0.95, h = 1.02) {
    const { b, lod } = this; b.mat('stone', this.trim); b.box(x - w / 2, y - 0.16, z, x + w / 2, y, z + d, ''); if (lod) return;
    for (const s of [-1, 1]) b.at({ x: x + s * (w / 2 - 0.3), y: y - 0.16, z }, () => { b.box(-0.09, -0.62, 0, 0.09, 0, 0.16); b.quad([-0.09, -0.62, 0.16], [0.09, -0.62, 0.16], [0.09, 0, d * 0.85], [-0.09, 0, d * 0.85]); b.quad([0.09, -0.62, 0.16], [0.09, 0, 0], [0.09, 0, d * 0.85], [0.09, 0, d * 0.85], 0.8); b.quad([-0.09, 0, 0], [-0.09, -0.62, 0.16], [-0.09, 0, d * 0.85], [-0.09, 0, d * 0.85], 0.8); });
    b.mat('paint', 0x23302c); const run = (a: V3, c: V3) => { const L = Math.hypot(c[0] - a[0], c[2] - a[2]), n = Math.round(L / 0.13); b.bar([a[0], y + h, a[2]], [c[0], y + h, c[2]], 0.05); b.bar([a[0], y + 0.08, a[2]], [c[0], y + 0.08, c[2]], 0.03); b.bar([a[0], y + h - 0.16, a[2]], [c[0], y + h - 0.16, c[2]], 0.022); for (let i = 0; i <= n; i++) { const t = i / n, X = a[0] + (c[0] - a[0]) * t, Z = a[2] + (c[2] - a[2]) * t; b.bar([X, y + 0.02, Z], [X, y + h, Z], 0.018); } };
    const e = z + d - 0.06, l = x - w / 2 + 0.05, r = x + w / 2 - 0.05; run([l, 0, z], [l, 0, e]); run([l, 0, e], [r, 0, e]); run([r, 0, e], [r, 0, z]);
  }
  gutter(x: number, z: number, y0: number, y1: number) { if (this.lod) return; const { b } = this; b.mat('tin', 0x9a9d99); b.tube([[x, y1, z + 0.35], [x, y1 - 0.5, z + 0.1], [x, y0 + 0.35, z + 0.1], [x, y0 + 0.15, z + 0.28]], 0.062, 7); }
}

export interface Built { id: string; f: Frame; full: Mason; low: Mason; proxy: Mason; lamps?: LampDef[]; statics: StaticShape[]; surfaces?: SurfacePatch[]; signs?: { t: string; style: string; x: number; y: number; z: number; h: number; ry?: number; w?: number }[]; extra?: THREE.Object3D[]; done?: () => void }
/** Mason.build one material at a time, a pause after each */
interface Bk { p: number[]; n: number[]; uv: number[]; c: number[]; i: number[] }
const PIECE = 5000 * 3;
/** a long bucket in pieces (vertices are written in order, so each piece needs only its own run of them); the loader welds them again */
function* pieces(b: Bk): Generator<Bk> {
  if (b.i.length <= PIECE * 1.3) { yield b; return; }
  for (let a = 0; a < b.i.length; a += PIECE) {
    const e = Math.min(b.i.length, a + PIECE); let lo = 1e9, hi = -1; for (let k = a; k < e; k++) { const v = b.i[k]; if (v < lo) lo = v; if (v > hi) hi = v; }
    const ix = new Array<number>(e - a); for (let k = a; k < e; k++) ix[k - a] = b.i[k] - lo; hi++;
    yield { p: b.p.slice(lo * 3, hi * 3), n: b.n.slice(lo * 3, hi * 3), uv: b.uv.slice(lo * 2, hi * 2), c: b.c.slice(lo * 3, hi * 3), i: ix };
  }
}
/** one timed piece of work with a pause before it */
export async function step<T>(what: string, fn: () => T): Promise<T> { await nextFrame(); const t = performance.now(), r = fn(); slice(performance.now() - t, what); return r; }
async function buildSliced(m: Mason, ctx: GameContext, o: { frame: Frame; name: string }): Promise<THREE.Group> {
  const all = [...(m as unknown as { buckets: Map<string, Bk> }).buckets], g = new THREE.Group(), proto = Object.getPrototypeOf(all[0]?.[1] ?? {}); g.name = o.name;
  for (const [name, bucket] of all) for (const part of pieces(bucket)) await step(o.name + ':' + name, () => {
    const one = new Mason(name), kids = ((one as unknown as { buckets: Map<string, unknown> }).buckets = new Map([[name, Object.assign(Object.create(proto), part)]]), one.build(ctx, { name: o.name }).children.slice()); if (kids.length) g.add(...kids);
  });
  g.matrix.copy(o.frame.matrix); g.matrix.decompose(g.position, g.quaternion, g.scale); return g;
}
const carved = new Map<string, Promise<void>>();
/** ready-made figures (assets-src/landmarks2/pack.ts); without the file they are carved live */
export const figures = () => { const u = '/assets/models/landmarks2/sculpt.bin.gz'; let p = carved.get(u); if (!p) carved.set(u, (p = loadCarved(u))); return p; };
/** lamps are given in frame coordinates */
export async function assemble(ctx: GameContext, k: Built): Promise<LandmarkInstance> {
  setupMasonry(ctx);
  const object = new THREE.Group(), low = new THREE.Group(); object.name = 'landmarks:' + k.id; low.name = 'landmarks:' + k.id + '-low';
  const vis = await buildSliced(k.full, ctx, { frame: k.f, name: k.id }); vis.userData.shadow = 'none'; object.add(vis);
  const px = await buildSliced(k.proxy, ctx, { frame: k.f, name: k.id + '-shadow' }); px.userData.shadow = 'proxy'; object.add(px);
  low.add(await buildSliced(k.low, ctx, { frame: k.f, name: k.id + '-low' }));
  for (const s of k.signs ?? []) await step(k.id + ':sign', () => plaque(ctx, object, k.f, s.t, s.x, s.y, s.z, s.h, s.ry ?? 0, s.w, s.style));
  for (const e of k.extra ?? []) object.add(e);
  (globalThis as any).__histStats = { ...(globalThis as any).__histStats, [k.id]: { full: stats(vis).tris, low: stats(low).tris, proxy: stats(px).tris } };
  const undo = registerLamps(ctx, 'landmark:' + k.id, (k.lamps ?? []).map((l) => { const p = k.f.toWorld(l.x, l.z); return { ...l, x: p.x, y: k.f.y + l.y, z: p.z }; }));
  return { object, low, collision: { statics: k.statics, surfaces: k.surfaces ?? [] }, dispose() { undo(); k.done?.(); disposeTree(object); disposeTree(low); } };
}
/** highest pavement along points (frame-less world coordinates) */
export const ground = (ctx: GameContext, pts: V2[]) => Math.max(...pts.map(([x, z]) => ctx.terrain.heightAt(x, z)));

/** Paving that follows the ground in front of a house (frame-local rectangle), a little lower than the roads' footpaths. */
export function apron(ctx: GameContext, b: Mason, f: Frame, x0: number, z0: number, x1: number, z1: number, c = 0xb6aa98, mat = 'tiles', lift = 0.055): SurfacePatch {
  const nx = Math.ceil((x1 - x0) / 2), nz = Math.ceil((z1 - z0) / 2), Y = (x: number, z: number) => { const p = f.toWorld(x, z); return ctx.terrain.heightAt(p.x, p.z) - f.y + lift; };
  b.mat(mat, c); for (let i = 0; i < nx; i++) for (let j = 0; j < nz; j++) { const a = x0 + ((x1 - x0) * i) / nx, d = x0 + ((x1 - x0) * (i + 1)) / nx, e = z0 + ((z1 - z0) * j) / nz, g = z0 + ((z1 - z0) * (j + 1)) / nz; b.quad([a, Y(a, g), g], [d, Y(d, g), g], [d, Y(d, e), e], [a, Y(a, e), e]); }
  return f.surface([x0, z0, x1, z0, x1, z1, x0, z1], Y, 0.4, 'tiles');
}
