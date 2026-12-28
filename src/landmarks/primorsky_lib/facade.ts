// Classicist street buildings from a footprint: bays, pilasters, rusticated ground floor, entablature, hipped tin roof.
import { Frame, type Mason, type V2, type Opening, column, entablature, windowFill, rustication, PROFILES, placement } from '@/systems/landmarks/kit';
import { ringArea } from '@/shared/geom';
import type { Rng } from '@/shared/rng';
import * as THREE from 'three';

export interface FacadeStyle {
  wall: number; trim: number; plinth?: number;
  /** storey heights from the ground */
  floors: number[];
  bay: number;
  rustic?: boolean;
  /** giant-order pilasters over floors[from..to] */
  order?: { kind: 'ionic' | 'corinthian' | 'tuscan'; from: number; w: number };
  cornice: number;
  dentils?: boolean;
  /** window size per floor: [w, h, sill height, kind] */
  win: { w: number; h: number; sill: number; arch?: boolean; head?: 'none' | 'cornice' | 'pediment'; keystone?: boolean }[];
  roof?: { h: number; inset: number; color: number };
  attic?: number;
  frame?: number;
  /** ground-floor doors at these edge indices (middle bay) */
}
/** skip = wall built elsewhere, courses continue; open = nothing here except the entablature (a portico) */
export type EdgeKind = 'front' | 'plain' | 'blind' | 'skip' | 'open';

/** Emit into a mason whose space is WORLD xz with y relative to `y0` (0 = pavement). ring: world, any orientation. */
export function classicBuilding(b: Mason, ring0: number[], s: FacadeStyle, edge: (i: number, len: number, a: V2, c: V2) => EdgeKind, rng: Rng, o: { base?: number; doors?: number[]; lod?: 0 | 1 } = {}) {
  const ring = ringArea(ring0) > 0 ? ring0.slice() : (() => { const r: number[] = []; for (let i = ring0.length - 2; i >= 0; i -= 2) r.push(ring0[i], ring0[i + 1]); return r; })();
  const n = ring.length / 2, H = s.floors.reduce((a, c) => a + c, 0), base = o.base ?? -1.5, plinth = 0.55;
  const spans: { i: number; k: EdgeKind }[] = [];
  for (let i = 0; i < n; i++) {
    const a: V2 = [ring[i * 2], ring[i * 2 + 1]], c: V2 = [ring[((i + 1) % n) * 2], ring[((i + 1) % n) * 2 + 1]], L = Math.hypot(c[0] - a[0], c[1] - a[1]);
    if (L < 0.05) continue;
    const k = edge(i, L, a, c); spans.push({ i, k });
    if (k === 'skip' || k === 'open') continue;
    // outward normal of a positive ring = (dz,-dx)
    const nx = (c[1] - a[1]) / L, nz = -(c[0] - a[0]) / L, ry = Math.atan2(nx, nz);
    b.at({ x: (a[0] + c[0]) / 2, z: (a[1] + c[1]) / 2, ry }, () => {
      const h = L / 2;
      const front = k === 'front';
      if (k === 'blind' || o.lod) {
        b.mat('plaster').color(s.wall); b.grounded(0, 2.5, 0.7, () => b.wall(-h, h, base, H, 0));
        if (k === 'blind') return;
      }
      const m = L < 2.2 ? 0 : Math.max(1, Math.round(L / s.bay)), w = m ? L / m : 0;
      let y = 0;
      s.floors.forEach((fh, f) => {
        const q = s.win[Math.min(f, s.win.length - 1)], ops: Opening[] = [], doors: boolean[] = [];
        for (let j = 0; j < m; j++) {
          const door = f === 0 && !!o.doors?.includes(i) && j === Math.floor(m / 2), ww = Math.min(q.w, w - 0.9);
          if (ww < 0.5) continue;
          ops.push(door ? { x: -h + w * (j + 0.5), y: y + 0.12, w: Math.min(1.9, w - 0.6), h: Math.min(3.1, fh - 0.5), arch: q.arch } : { x: -h + w * (j + 0.5), y: y + q.sill, w: ww, h: q.h, arch: q.arch }); doors.push(door);
        }
        if (o.lod) {
          for (const p of ops) { b.mat('glass').color(rng() < 0.5 ? 0xffc46b : 0, 0.7); b.quad([p.x - p.w / 2, p.y, 0.03], [p.x + p.w / 2, p.y, 0.03], [p.x + p.w / 2, p.y + p.h, 0.03], [p.x - p.w / 2, p.y + p.h, 0.03]); }
          y += fh; return;
        }
        b.mat('plaster').color(s.wall, 0.985 + rng() * 0.03);
        b.shade((_x, Y) => { const t = Math.min(1, Math.max(0, (Y - 0) / 2.4)), u = Math.min(1, Math.max(0, (H - Y) / 0.9)); return (0.7 + 0.3 * Math.sqrt(t)) * (0.78 + 0.22 * u); }, () => {
          b.wall(-h, h, f === 0 ? base : y, y + fh, 0, ops, front ? 0.32 : 0.2);
          if (front && s.rustic && f === 0) rustication(b, -h, h, plinth, fh - 0.3, 0, ops, { course: 0.45, out: 0.06, block: 0 });
        });
        ops.forEach((p, j) => windowFill(b, p, 0, { depth: front ? 0.28 : 0.18, trim: s.trim, frame: doors[j] ? 0x5b3a26 : s.frame ?? 0xe6e0d0, surround: front && !(s.rustic && f === 0) ? 0.17 : 0, sill: !doors[j], head: front ? q.head ?? 'none' : 'none', keystone: front && q.keystone, rows: 2, lit: 0.55, rng, door: doors[j] }));
        y += fh;
      });
      if (front && s.order && L > 1.4 && !o.lod) {
        const y0 = s.floors.slice(0, s.order.from).reduce((a, c2) => a + c2, 0) + 0.32, hh = H - y0;
        b.mat('stone').color(s.trim);
        for (let j = 0; j <= Math.max(1, m); j++) {
          const x = m ? -h + w * j : j ? h : -h, e = s.order.w / 2 + 0.05;
          b.at({ x: Math.min(h - e, Math.max(-h + e, x)), y: y0 }, () => column(b, s.order!.kind, { H: hh, D: s.order!.w, pilaster: true, depth: 0.16 }));
        }
      }
    });
  }
  // plinth, string courses, entablature follow the ring
  const full = o.lod ? 1 : 0;
  // courses stop at open edges
  const runs: { path: number[]; closed: boolean }[] = [], oi = spans.findIndex((q) => q.k === 'open');
  if (oi < 0) runs.push({ path: ring, closed: true });
  else { let cur: number[] = []; for (let q = 1; q <= spans.length; q++) { const e = spans[(oi + q) % spans.length], i = e.i, j = (i + 1) % n; if (e.k === 'open') { if (cur.length) runs.push({ path: cur, closed: false }); cur = []; continue; } if (!cur.length) cur.push(ring[i * 2], ring[i * 2 + 1]); cur.push(ring[j * 2], ring[j * 2 + 1]); } if (cur.length) runs.push({ path: cur, closed: false }); }
  b.mat('granite').color(s.plinth ?? 0x8d8a82); if (!full) for (const q of runs) b.sweep([[0.09, base], [0.09, plinth - 0.06], [0.03, plinth], [0, plinth]], q.path, 0, { closed: q.closed });
  b.mat('stone').color(s.trim);
  if (!full) for (const q of runs) b.sweep(PROFILES.string(0.32, 0.2), q.path, s.floors[0], { closed: q.closed });
  const top = entablature(b, ring, H, { h: s.cornice, proj: s.cornice * 0.6, closed: true, dentils: !!s.dentils && !full }) + H;
  let yr = top;
  if (s.attic) { b.mat('plaster').color(s.wall); b.sweep([[-0.35, 0], [-0.35, s.attic]], ring, top, { closed: true }); b.mat('stone').color(s.trim); b.sweep([[-0.35, 0], [-0.27, 0], [-0.27, 0.16], [-0.8, 0.18]], ring, top + s.attic, { closed: true }); }
  const rf = s.roof ?? { h: 2, inset: 5, color: 0x8c9196 };
  b.mat('tin').color(rf.color);
  if (s.attic) { yr = top + s.attic * 0.4; }
  const off = s.attic ? -0.6 : s.cornice * 0.55;
  b.sweep([[off, 0], [-rf.inset, rf.h]], ring, yr - (s.attic ? 0 : 0.02), { closed: true });
  b.cap([insetRing(ring, rf.inset)], yr + rf.h - 0.02, 1);
  return { ring, height: yr + rf.h, eaves: top };
}
/** mitred offset of a positive ring toward the inside (no self-intersection handling: keep d below the half width) */
export function insetRing(r: number[], d: number): number[] {
  const n = r.length / 2, o: number[] = [];
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n, q = (i + 1) % n;
    const a = [r[i * 2] - r[p * 2], r[i * 2 + 1] - r[p * 2 + 1]], c = [r[q * 2] - r[i * 2], r[q * 2 + 1] - r[i * 2 + 1]], la = Math.hypot(a[0], a[1]) || 1, lc = Math.hypot(c[0], c[1]) || 1;
    const na = [a[1] / la, -a[0] / la], nc = [c[1] / lc, -c[0] / lc], k = 1 + na[0] * nc[0] + na[1] * nc[1];
    const m = k < 0.15 ? nc : [(na[0] + nc[0]) / k, (na[1] + nc[1]) / k];
    o.push(r[i * 2] - m[0] * d, r[i * 2 + 1] - m[1] * d);
  }
  return o;
}
void Frame; void placement; void THREE;
