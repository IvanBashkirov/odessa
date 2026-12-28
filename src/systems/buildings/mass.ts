// Silhouettes of buildings that are not houses: domes, bell towers, minarets, the stadium bowl, stands, station gables.
// Written once as triangles and drawn by every LOD (near, mid, far, shadow) with its own number of segments.
import type { Bldg, Wall } from './bldg';
import { hex, LY, mixc, type Mat, type RGB, type V3 } from './kit/buf';
import { flatCap, type RoofSink } from './kit/roof';
import type { Style } from './style';
import { rand01 } from '@/shared/rng';

const M = (l: keyof typeof LY, c: RGB, w = 0.1, g = 0): Mat => ({ l: LY[l], c, w, g });
const GOLD = M('metal_painted', hex('#D9A93E'), 0, 0.9), DARK = M('metal_painted', hex('#33383B'), 0.1, 0.2), CROSS = M('metal_painted', hex('#5B5D5E'), 0.2, 0.4);
const quad = (k: RoofSink, a: V3, b: V3, c: V3, d: V3, m: Mat) => { const u = Math.hypot(b[0] - a[0], b[1] - a[1], b[2] - a[2]), v = Math.hypot(d[0] - a[0], d[1] - a[1], d[2] - a[2]); k.tri(a, b, c, m, [0, 0, u, 0, u, v]); k.tri(a, c, d, m, [0, 0, u, v, 0, v]); };
/** surface of revolution; profile = [radius, y] from bottom to top */
export function lathe(k: RoofSink, x: number, z: number, pr: [number, number][], n: number, m: Mat, a0 = 0) {
  for (let i = 0; i < n; i++) { const p = a0 + (i / n) * Math.PI * 2, q = a0 + ((i + 1) / n) * Math.PI * 2, cp = Math.cos(p), sp = Math.sin(p), cq = Math.cos(q), sq = Math.sin(q);
    for (let j = 0; j + 1 < pr.length; j++) { const [r0, y0] = pr[j], [r1, y1] = pr[j + 1]; const u0 = p * Math.max(r0, r1), u1 = q * Math.max(r0, r1); const A: V3 = [x + cq * r0, y0, z + sq * r0], B: V3 = [x + cp * r0, y0, z + sp * r0], C: V3 = [x + cp * r1, y1, z + sp * r1], D: V3 = [x + cq * r1, y1, z + sq * r1]; if (r0 > 1e-3) k.tri(A, B, C, m, [-u1, y0, -u0, y0, -u0, y1]); if (r1 > 1e-3) k.tri(A, C, D, m, [-u1, y0, -u0, y1, -u1, y1]); } }
}
/** box with its x axis along (dx, dz) */
export function prism(k: RoofSink, x: number, z: number, w: number, d: number, dx: number, dz: number, y0: number, y1: number, m: Mat, top: Mat | null = m) {
  const c = (a: number, e: number): [number, number] => [x + dx * a * w / 2 - dz * e * d / 2, z + dz * a * w / 2 + dx * e * d / 2]; const q = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)];
  for (let i = 0; i < 4; i++) { const a = q[i], b = q[(i + 1) % 4]; quad(k, [b[0], y0, b[1]], [a[0], y0, a[1]], [a[0], y1, a[1]], [b[0], y1, b[1]], m); }
  if (top) quad(k, [q[3][0], y1, q[3][1]], [q[2][0], y1, q[2][1]], [q[1][0], y1, q[1][1]], [q[0][0], y1, q[0][1]], top);
}
function spire(k: RoofSink, x: number, z: number, w: number, dx: number, dz: number, y0: number, h: number, m: Mat) { const c = (a: number, e: number): V3 => [x + dx * a * w / 2 - dz * e * w / 2, y0, z + dz * a * w / 2 + dx * e * w / 2]; const q = [c(-1, -1), c(1, -1), c(1, 1), c(-1, 1)], t: V3 = [x, y0 + h, z]; for (let i = 0; i < 4; i++) k.tri(q[(i + 1) % 4], q[i], t, m, [0, 0, w, 0, w / 2, h]); }
function cross(k: RoofSink, x: number, z: number, y: number, h: number, dx: number, dz: number, m: Mat, ortho: boolean) { const t = Math.max(0.05, h * 0.06); prism(k, x, z, t, t, dx, dz, y, y + h, m); prism(k, x, z, h * 0.5, t, dx, dz, y + h * 0.62, y + h * 0.62 + t, m); if (ortho) { prism(k, x, z, h * 0.26, t, dx, dz, y + h * 0.82, y + h * 0.82 + t, m); prism(k, x, z, h * 0.3, t, dx, dz, y + h * 0.3, y + h * 0.3 + t, m); } }

// ───────────────────────── churches
export interface Dome { x: number; z: number; y: number; r: number }
export interface ChurchLayout { domes: Dome[]; tower: { x: number; z: number; r: number; y0: number; y1: number; dx: number; dz: number } | null; cap: Mat }
const westWall = (b: Bldg): Wall | null => b.walls.filter((w) => w.ring === 0 && w.f.len > 3).sort((p, q) => p.f.nx - q.f.nx)[0] ?? null;
/** where the drums and the bell tower stand: sized from the footprint */
export function churchLayout(b: Bldg): ChurchLayout {
  const h = rand01(b.seed, 81); const cap = M('metal_painted', h < 0.4 ? hex('#D9A93E') : h < 0.72 ? hex('#3F6F9A') : hex('#4F7F62'), 0.05, 0.7); const L: ChurchLayout = { domes: [], tower: null, cap };
  if (b.yMin != null || b.area < 14) return L; const f = westWall(b)?.f; const dx = f?.rx ?? 1, dz = f?.rz ?? 0; const y = b.top + b.roofH * 0.55; const bell = b.rec.g === 3;
  if (bell) { const r = Math.max(1.6, Math.min(3.4, Math.sqrt(b.area) * 0.24)); L.tower = { x: b.cx, z: b.cz, r, y0: b.top - 0.5, y1: b.top + r * 2.9, dx, dz }; return L; }
  const R = Math.max(0.8, Math.min(5.5, Math.sqrt(b.area) * 0.17)); L.domes.push({ x: b.cx, z: b.cz, y, r: R });
  if (b.area > 330) for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { const o = R * 1.75; L.domes.push({ x: b.cx + dx * i * o - dz * j * o, z: b.cz + dz * i * o + dx * j * o, y: y - R * 0.35, r: R * 0.42 }); }
  if (b.area > 130 && f) { const r = R * 0.62; L.tower = { x: f.X(f.len / 2, -r * 1.35), z: f.Z(f.len / 2, -r * 1.35), r, y0: b.top - 0.5, y1: b.top + r * 3.2, dx, dz }; }
  return L;
}
export const ONION: [number, number][] = [[1.0, 0], [1.12, 0.22], [1.14, 0.45], [1.02, 0.75], [0.78, 1.05], [0.46, 1.32], [0.2, 1.55], [0.08, 1.8], [0.05, 2.0]];
const ONION_LO: [number, number][] = [[1.0, 0], [1.14, 0.4], [0.8, 1.02], [0.2, 1.55], [0.04, 2.0]];
function domeMass(k: RoofSink, d: Dome, n: number, wall: Mat, cap: Mat) { const h = d.r * 1.5, pr = n > 8 ? ONION : ONION_LO; lathe(k, d.x, d.z, [[d.r, d.y - d.r * 0.5], [d.r, d.y + h]], n, wall); lathe(k, d.x, d.z, pr.map(([r, y]) => [r * d.r, d.y + h + y * d.r]), n, cap); cross(k, d.x, d.z, d.y + h + d.r * 2, d.r * 0.95, 0, 1, GOLD, true); }
function churchMass(b: Bldg, s: Style, k: RoofSink, n: number) { const L = churchLayout(b), wall = M('stucco_white', s.wall); for (const d of L.domes) domeMass(k, d, n, wall, L.cap); const t = L.tower; if (!t) return; prism(k, t.x, t.z, t.r * 2, t.r * 2, t.dx, t.dz, t.y0, t.y1, wall);
  for (const [a, e] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) prism(k, t.x + (t.dx * a - t.dz * e) * t.r, t.z + (t.dz * a + t.dx * e) * t.r, t.r * (a ? 0.1 : 0.84), t.r * (a ? 0.84 : 0.1), t.dx, t.dz, t.y1 - t.r * 2.2, t.y1 - t.r * 0.6, DARK); domeMass(k, { x: t.x, z: t.z, y: t.y1, r: t.r * 0.72 }, n, wall, L.cap); }

function prayerMass(b: Bldg, s: Style, k: RoofSink) { if (b.yMin != null) return; const f = westWall(b)?.f; if (!f) return; const y = b.top + b.roofH; if (b.rec.g === 1 && b.area > 90) { const r = Math.max(1.4, Math.min(2.8, Math.sqrt(b.area) * 0.11)), x = f.X(f.len / 2, -r), z = f.Z(f.len / 2, -r), t = b.top + Math.max(4, r * 3.4); prism(k, x, z, r * 2, r * 2, f.rx, f.rz, b.top - 1, t, M(s.wallTex, s.wall)); spire(k, x, z, r * 2.3, f.rx, f.rz, t, r * 4.4, M('roof_tin', s.roof)); cross(k, x, z, t + r * 4.3, 1.5, f.rx, f.rz, CROSS, false); } else if (b.rec.g !== 2) { const x = f.X(f.len / 2, -0.4), z = f.Z(f.len / 2, -0.4); cross(k, x, z, b.roof === 'gabled' ? y - 0.3 : b.top, 1.6, f.rx, f.rz, CROSS, false); } }
function mosqueMass(b: Bldg, s: Style, k: RoofSink, n: number) { const wall = M('stucco_white', s.wall), cap = M('metal_painted', hex('#5E8F7C'), 0.05, 0.6); const R = Math.max(2, Math.min(7, Math.sqrt(b.area) * 0.2)), y = b.top; lathe(k, b.cx, b.cz, [[R, y - 0.5], [R, y + R * 0.5]], n, wall); lathe(k, b.cx, b.cz, Array.from({ length: 6 }, (_, i) => { const a = (i / 5) * Math.PI / 2; return [Math.cos(a) * R * 1.03, y + R * 0.5 + Math.sin(a) * R * 1.05] as [number, number]; }), n, cap); lathe(k, b.cx, b.cz, [[0.08, y + R * 1.5], [0.08, y + R * 1.5 + 1.6]], 4, GOLD);
  const w = b.walls.filter((q) => q.ring === 0 && q.f.len > 4).sort((p, q) => q.f.len - p.f.len)[0]; if (!w) return; const x = w.f.X(1.6, -1.6), z = w.f.Z(1.6, -1.6), h = b.H + R * 2.4; lathe(k, x, z, [[1.25, b.base - 1], [1.1, b.base + h * 0.72], [1.75, b.base + h * 0.75], [1.75, b.base + h * 0.79], [0.85, b.base + h * 0.79], [0.8, b.base + h * 0.92]], n, wall); lathe(k, x, z, [[1.05, b.base + h * 0.92], [0.04, b.base + h * 1.1]], n, cap); }

// ───────────────────────── stadium
/** outer and inner edge of the stands, n rays around the middle */
function bowl(b: Bldg, n: number) {
  const inner = b.holes.slice().sort((p, q) => q.length - p.length)[0]; let x0 = Infinity, x1 = -Infinity, z0 = Infinity, z1 = -Infinity; const ref = inner ?? b.outer; for (let i = 0; i < ref.length; i += 2) { x0 = Math.min(x0, ref[i]); x1 = Math.max(x1, ref[i]); z0 = Math.min(z0, ref[i + 1]); z1 = Math.max(z1, ref[i + 1]); } const cx = (x0 + x1) / 2, cz = (z0 + z1) / 2;
  const ray = (r: number[], dx: number, dz: number) => { let d = 0; for (let i = 0, j = r.length - 2; i < r.length; j = i, i += 2) { const ax = r[j] - cx, az = r[j + 1] - cz, ex = r[i] - r[j], ez = r[i + 1] - r[j + 1], den = dx * ez - dz * ex; if (Math.abs(den) < 1e-9) continue; const u = (ax * ez - az * ex) / den, v = (ax * dz - az * dx) / den; if (u > d && v >= -1e-6 && v <= 1 + 1e-6) d = u; } return d; };
  const O: number[] = [], I: number[] = [], A: number[] = []; for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, dx = Math.cos(a), dz = Math.sin(a); const o = ray(b.outer, dx, dz) || 40; const q = inner ? ray(inner, dx, dz) : 0; A.push(a); O.push(o); I.push(q > 5 && q < o - 6 ? q : o * 0.6); }
  return { cx, cz, O, I, A, n };
}
const SEAT = [hex('#2E5490'), hex('#2B3038'), hex('#3B66A6'), hex('#2E5490'), hex('#E4E6E8')];
export function stadiumMass(b: Bldg, s: Style, k: RoofSink, lod: 0 | 1 | 2) {
  const n = [96, 48, 24][lod], B = bowl(b, n), y0 = b.base, H = b.H, wall = M('concrete', s.wall, 0.25), white = M('stucco_white', hex('#EFEDE7'), 0.1), dark = DARK, conc = M('concrete', hex('#B9B5AB'), 0.4), roofM = M('metal_painted', hex('#ECEBE6'), 0.1, 0.2);
  const pt = (i: number, t: number, y: number): V3 => { const j = i % n, r = B.I[j] + (B.O[j] - B.I[j]) * t; return [B.cx + Math.cos(B.A[j]) * r, y, B.cz + Math.sin(B.A[j]) * r]; };
  /** ring strip between (t0, y0) and (t1, y1); faces outwards when going up, upwards when going in, flip for the other side */
  const strip = (i: number, t0: number, ya: number, t1: number, yb: number, m: Mat, flip = false) => { const a = pt(i + 1, t0, ya), c = pt(i, t0, ya), d = pt(i, t1, yb), e = pt(i + 1, t1, yb); if (flip) quad(k, c, a, e, d, m); else quad(k, a, c, d, e, m); };
  const tiers: [number, number, number, number, number][] = [[0.0, 1.5, 0.44, H * 0.3, 16], [0.5, H * 0.38, 0.92, H * 0.74, 20]];
  for (let i = 0; i < n; i++) {
    const seat = SEAT[Math.floor((i / n) * 24) % SEAT.length]; const sm = M('metal_painted', seat, 0.1, 0.1); const aisle = lod === 0 && i % 4 === 0;
    strip(i, 0, b.gMin - 0.6, 0, y0 + 1.5, conc, true);
    for (const [t0, ya, t1, yb, rows] of tiers) { const m = aisle ? conc : sm; if (lod) strip(i, t0, y0 + ya, t1, y0 + yb, m, true); else for (let q = 0; q < rows; q++) { const u0 = t0 + ((t1 - t0) * q) / rows, u1 = t0 + ((t1 - t0) * (q + 1)) / rows, v0 = y0 + ya + ((yb - ya) * q) / rows, v1 = y0 + ya + ((yb - ya) * (q + 1)) / rows; strip(i, u0, v0, u1, v0, conc, true); strip(i, u1, v0, u1, v1, m, true); } }
    strip(i, 0.44, y0 + H * 0.3, 0.5, y0 + H * 0.3, conc, true); strip(i, 0.5, y0 + H * 0.3, 0.5, y0 + H * 0.38, dark, true);
    strip(i, 0.92, y0 + H * 0.74, 1, y0 + H * 0.74, conc, true);
    // outside: solid base, open concourse in shadow, white upper wall
    strip(i, 1, b.gMin - 0.8, 1, y0 + H * 0.16, wall); strip(i, 1, y0 + H * 0.16, 0.985, y0 + H * 0.26, dark); strip(i, 1, y0 + H * 0.26, 1, y0 + H * 0.52, white); strip(i, 0.985, y0 + H * 0.52, 0.985, y0 + H * 0.6, dark); strip(i, 1, y0 + H * 0.6, 1, y0 + H * 0.78, white); strip(i, 1, y0 + H * 0.78, 0.985, y0 + H * 0.78, white);
    // canopy ring
    strip(i, 1.03, y0 + H * 0.9, 1.03, y0 + H * 0.94, roofM); strip(i, 1.03, y0 + H * 0.94, 0.3, y0 + H, roofM); strip(i, 1.03, y0 + H * 0.9, 0.3, y0 + H - 0.6, M('metal_painted', hex('#C9CCCB'), 0.2), true); strip(i, 0.3, y0 + H - 0.6, 0.3, y0 + H, roofM, true);
    // white ribs carry the canopy
    if (i % 2 === 0 || lod === 2) { const j = i % n, rx = Math.cos(B.A[j]), rz = Math.sin(B.A[j]), R0 = B.O[j]; const w = lod === 2 ? 1.6 : 0.7, d = 1.7, x = B.cx + rx * (R0 + 0.35), z = B.cz + rz * (R0 + 0.35); prism(k, x, z, d, w, rx, rz, b.gMin - 0.8, y0 + H * 0.91, white); }
    if (lod === 0 && i % 6 === 0) { const p = pt(i, 0.31, 0); prism(k, p[0], p[2], 0.5, 5, Math.cos(B.A[i]), Math.sin(B.A[i]), y0 + H - 1.5, y0 + H - 0.7, M('metal_painted', hex('#F4F2EA'), 0, 0.6)); }
  }
  // the pitch: striped lawn, white lines
  let g = -Infinity; b.walls.forEach((w) => { if (w.ring) g = Math.max(g, w.g0); }); if (!isFinite(g)) g = b.gMax; const y = g + 0.14; let ax = 1, az = 0, bestL = 0; const half = n >> 1; for (let i = 0; i < half; i++) { const l = B.I[i] + B.I[(i + half) % n]; if (l > bestL) { bestL = l; ax = Math.cos(B.A[i]); az = Math.sin(B.A[i]); } } { /* the diagonal of an oval pitch is not its axis: take the direction of the longest straight edge */ const r = b.holes[0] ?? b.outer; let l0 = 0; for (let i = 0; i < r.length; i += 2) { const j = (i + 2) % r.length, dx = r[j] - r[i], dz = r[j + 1] - r[i + 1], l = Math.hypot(dx, dz); if (l > l0) { l0 = l; ax = dx / l; az = dz / l; } } }
  for (let i = 0; i < n; i++) { const a = pt(i + 1, 0.01, y - 0.05), c = pt(i, 0.01, y - 0.05); k.tri(a, c, [B.cx, y - 0.05, B.cz], M('plaster', hex('#6E8F4E'), 0.3), [0, 0, 4, 0, 2, 20]); }
  let hu = 52.5, hv = 34; for (let i = 0; i < n; i++) { const c = Math.abs(Math.cos(B.A[i]) * ax + Math.sin(B.A[i]) * az), q = Math.abs(-Math.cos(B.A[i]) * az + Math.sin(B.A[i]) * ax); if (c > 0.985) hu = Math.min(hu, B.I[i] - 4); if (q > 0.985) hv = Math.min(hv, B.I[i] - 3); } hu = Math.max(20, hu); hv = Math.max(12, hv);
  const Q = (u: number, v: number, yy: number): V3 => [B.cx + ax * u - az * v, yy, B.cz + az * u + ax * v]; const rect = (u0: number, u1: number, v0: number, v1: number, yy: number, m: Mat) => quad(k, Q(u0, v1, yy), Q(u1, v1, yy), Q(u1, v0, yy), Q(u0, v0, yy), m);
  const st = lod === 2 ? 1 : 14; for (let i = 0; i < st; i++) rect(-hu + (2 * hu * i) / st, -hu + (2 * hu * (i + 1)) / st, -hv, hv, y, M('plaster', i & 1 ? hex('#5C8A41') : hex('#6A9A4B'), 0.1));
  if (!lod) { const ln = M('stucco_white', hex('#F4F2EA'), 0), t = 0.08, yl = y + 0.03; const box = (a: number, e: number, c: number, d: number) => { rect(a, e, c - t, c + t, yl, ln); rect(a, e, d - t, d + t, yl, ln); rect(a - t, a + t, c, d, yl, ln); rect(e - t, e + t, c, d, yl, ln); }; box(-hu, hu, -hv, hv); rect(-t, t, -hv, hv, yl, ln); for (const q of [-1, 1]) { box(Math.min(q * hu, q * (hu - 16.5)), Math.max(q * hu, q * (hu - 16.5)), -20.1, 20.1); box(Math.min(q * hu, q * (hu - 5.5)), Math.max(q * hu, q * (hu - 5.5)), -9.2, 9.2); for (const v of [-3.66, 3.66]) { const p = Q(q * hu, v, 0); prism(k, p[0], p[2], 0.12, 0.12, ax, az, y, y + 2.44, ln); } const p = Q(q * hu, 0, 0); prism(k, p[0], p[2], 0.12, 7.4, ax, az, y + 2.38, y + 2.5, ln); }
    for (let i = 0; i < 32; i++) { const a = (i / 32) * Math.PI * 2, e = ((i + 1) / 32) * Math.PI * 2, r = 9.15; quad(k, Q(Math.cos(a) * (r + t), Math.sin(a) * (r + t), yl), Q(Math.cos(a) * (r - t), Math.sin(a) * (r - t), yl), Q(Math.cos(e) * (r - t), Math.sin(e) * (r - t), yl), Q(Math.cos(e) * (r + t), Math.sin(e) * (r + t), yl), ln); } }
}

/** an open stand: raked rows facing the pitch, a back wall, a cantilevered roof over the bigger ones, light masts at the ends */
export function standMass(b: Bldg, _s: Style, k: RoofSink, lod: 0 | 1 | 2) {
  const w = b.walls[b.rec.g ?? -1] ?? b.walls.slice().sort((p, q) => q.f.len - p.f.len)[0]; const f = w.f; let u0 = Infinity, u1 = -Infinity, D = 0; for (let i = 0; i < b.outer.length; i += 2) { const dx = b.outer[i] - f.ox, dz = b.outer[i + 1] - f.oz, u = dx * f.rx + dz * f.rz, d = -(dx * f.nx + dz * f.nz); u0 = Math.min(u0, u); u1 = Math.max(u1, u); D = Math.max(D, d); }
  const W = u1 - u0, um = (u0 + u1) / 2, y0 = b.gMin - 0.5, H = Math.min(b.H, Math.max(3, D * 0.62)), rows = lod ? 1 : Math.max(3, Math.min(16, Math.round(D / 0.85))); const conc = M('concrete', hex('#C4BFB2'), 0.6), seat = [M('metal_painted', hex('#3B66A6'), 0.2, 0.1), M('metal_painted', hex('#D9B24A'), 0.2, 0.1)][b.seed & 1];
  const box = (a: number, e: number, d0: number, d1: number, ya: number, yb: number, m: Mat, top: Mat = m) => prism(k, f.X((a + e) / 2, -(d0 + d1) / 2), f.Z((a + e) / 2, -(d0 + d1) / 2), e - a, d1 - d0, f.rx, f.rz, ya, yb, m, top);
  if (lod) { const steps = 4; for (let i = 0; i < steps; i++) box(u0, u1, (D * i) / steps, (D * (i + 1)) / steps, y0, b.base + 0.8 + ((H - 0.8) * (i + 1)) / steps, conc, seat); }
  else for (let i = 0; i < rows; i++) { const d0 = (D * i) / rows, d1 = (D * (i + 1)) / rows, y = b.base + 0.8 + ((H - 0.8) * i) / rows; box(u0, u1, d0, d1, y0, y, conc); const n = Math.max(1, Math.round(W / 14)); for (let q = 0; q < n; q++) box(u0 + (W * q) / n + 0.6, u0 + (W * (q + 1)) / n - 0.6, d0 + (d1 - d0) * 0.45, d1 - 0.02, y, y + 0.42, seat); }
  box(u0, u1, D - 0.25, D, y0, b.base + H + 1.1, conc);
  if (D > 7) { const n = Math.max(2, Math.round(W / 8)), yr = b.base + H + 3.2; for (let i = 0; i <= n; i++) { const u = u0 + 0.3 + ((W - 0.6) * i) / n; box(u - 0.15, u + 0.15, D - 0.7, D - 0.3, b.base + H, yr, DARK); } box(u0, u1, D * 0.15, D + 0.2, yr, yr + 0.25, M('corrugated_metal', hex('#D6D8D6'), 0.3)); }
  for (const u of [u0 - 2, u1 + 2]) { const x = f.X(u, -D * 0.6), z = f.Z(u, -D * 0.6); lathe(k, x, z, [[0.32, y0], [0.16, b.base + 21]], lod ? 4 : 8, M('metal_painted', hex('#A9ADB0'), 0.3)); prism(k, x, z, 3.2, 0.35, f.rx, f.rz, b.base + 20, b.base + 22.2, M('metal_painted', hex('#E8E6DE'), 0, 0.6)); }
  void um;
}
/** raised gable with a clock over the middle of the main front */
function stationMass(b: Bldg, s: Style, k: RoofSink, n: number) { if (b.yMin != null || b.area < 120) return; const w = b.walls.filter((q) => q.ring === 0 && q.f.len > 8).sort((p, q) => (q.cls === 'S' ? 2 : 1) * q.f.len - (p.cls === 'S' ? 2 : 1) * p.f.len)[0]; if (!w) return; const f = w.f, hw = Math.min(5, f.len * 0.2), m = f.len / 2, wall = M(s.wallTex, s.wall); const x = f.X(m, -0.9), z = f.Z(m, -0.9); prism(k, x, z, hw * 2, 2.2, f.rx, f.rz, b.top - 1, b.top + 2.2, wall, M('stucco_white', s.trim)); const y = b.top + 2.2, P = (u: number, d: number, yy: number): V3 => [f.X(m + u, d), yy, f.Z(m + u, d)]; k.tri(P(-hw, 0.2, y), P(hw, 0.2, y), P(0, 0.2, y + 1.5), wall, [0, 0, hw * 2, 0, hw, 1.5]); k.tri(P(hw, -2, y), P(-hw, -2, y), P(0, -2, y + 1.5), wall, [0, 0, hw * 2, 0, hw, 1.5]); const t = M('roof_tin', s.roof); quad(k, P(-hw - 0.2, 0.35, y - 0.05), P(0, 0.35, y + 1.6), P(0, -2.1, y + 1.6), P(-hw - 0.2, -2.1, y - 0.05), t); quad(k, P(0, 0.35, y + 1.6), P(hw + 0.2, 0.35, y - 0.05), P(hw + 0.2, -2.1, y - 0.05), P(0, -2.1, y + 1.6), t);
  const disc = (r: number, d: number, mm: Mat) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, e = ((i + 1) / n) * Math.PI * 2; k.tri(P(0, d, b.top + 1), P(Math.cos(a) * r, d, b.top + 1 + Math.sin(a) * r), P(Math.cos(e) * r, d, b.top + 1 + Math.sin(e) * r), mm, [0, 0, 1, 0, 1, 1]); } }; disc(0.95, 0.23, DARK); disc(0.82, 0.26, M('stucco_white', hex('#F6F3EA'), 0)); }
/** stepped attic with a round window over the main front */
function synagogueMass(b: Bldg, s: Style, k: RoofSink, n: number) { if (b.yMin != null) return; const w = b.walls.filter((q) => q.ring === 0 && q.f.len > 6).sort((p, q) => (q.cls === 'S' ? 3 : 1) * q.f.len - (p.cls === 'S' ? 3 : 1) * p.f.len)[0]; if (!w) return; const f = w.f, m = f.len / 2, wall = M(s.wallTex, s.wall), tr = M('stucco_white', s.trim); const hw = Math.min(6.5, f.len * 0.26); for (const [q, y0, y1] of [[1, -0.6, 1.5], [0.7, 1.5, 2.9], [0.36, 2.9, 4]] as const) { prism(k, f.X(m, -0.45), f.Z(m, -0.45), hw * 2 * q, 1.1, f.rx, f.rz, b.top + y0, b.top + y1, wall, tr); prism(k, f.X(m, -0.45), f.Z(m, -0.45), hw * 2 * q + 0.25, 1.35, f.rx, f.rz, b.top + y1 - 0.16, b.top + y1 + 0.04, tr); }
  const P = (u: number, d: number, yy: number): V3 => [f.X(m + u, d), yy, f.Z(m + u, d)]; const disc = (r: number, d: number, mm: Mat) => { for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, e = ((i + 1) / n) * Math.PI * 2; k.tri(P(0, d, b.top + 1.25), P(Math.cos(a) * r, d, b.top + 1.25 + Math.sin(a) * r), P(Math.cos(e) * r, d, b.top + 1.25 + Math.sin(e) * r), mm, [0, 0, 1, 0, 1, 1]); } }; disc(1.05, 0.13, tr); disc(0.82, 0.16, DARK); const g = M('stucco_white', s.trim, 0); for (let i = 0; i < 2; i++) for (let j = 0; j < 3; j++) { const a = Math.PI / 2 + i * Math.PI + (j * Math.PI * 2) / 3, e = a + (Math.PI * 2) / 3, r = 0.74, t = 0.05, nx = Math.cos((a + e) / 2) * t, ny = Math.sin((a + e) / 2) * t; const A = [Math.cos(a) * r, Math.sin(a) * r], E = [Math.cos(e) * r, Math.sin(e) * r]; quad(k, P(A[0] - nx, 0.18, b.top + 1.25 + A[1] - ny), P(A[0] + nx, 0.18, b.top + 1.25 + A[1] + ny), P(E[0] + nx, 0.18, b.top + 1.25 + E[1] + ny), P(E[0] - nx, 0.18, b.top + 1.25 + E[1] - ny), g); } }

/** families whose whole body is drawn here (no walls, no roof from the common code) */
export const WHOLE = new Set(['stadium', 'grandstand']);
/** what stands on top of (or instead of) the plain volume. lod 0 near, 1 mid, 2 far / shadow. The near church draws its own finer domes */
export function massOf(b: Bldg, s: Style, k: RoofSink, lod: 0 | 1 | 2) {
  const n = [20, 12, 8][lod];
  switch (b.fam) {
    case 'stadium': stadiumMass(b, s, k, lod); break; case 'grandstand': standMass(b, s, k, lod); break;
    case 'church': if (lod) churchMass(b, s, k, n); break; case 'prayer_house': prayerMass(b, s, k); break; case 'mosque': mosqueMass(b, s, k, n); break;
    case 'train_station': stationMass(b, s, k, n * 2); break; case 'synagogue': synagogueMass(b, s, k, n * 2); break;
  }
}
void flatCap; void mixc;
