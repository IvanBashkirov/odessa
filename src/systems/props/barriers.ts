// Walls, fences, railings and gates: geometry for one polyline that has already been cut at panel joints.
import type { G, RGB } from './geo';
import { L, hex, mixc } from './geo';
import { B } from './catalog';
import { mulberry32, type Rng } from '../../shared/rng';

/** p = joints [x,z,…] in chunk-local metres, y = ground height at each joint. g0/g1: first/last segment is a ghost (drawn by the neighbour chunk). */
export interface BarrierRec { k: number; h: number; s: number; p: ArrayLike<number>; y: ArrayLike<number>; g0?: boolean; g1?: boolean; /** the run stops in the open here: close it with an end pier */ e1?: boolean }
export interface GateRec { k: number; x: number; z: number; /** yaw: local +X runs along the opening */ rot: number; w: number; h: number; s: number; open: number; y: number; ya: number; yb: number; num?: string; note?: string }

const pick = <T,>(a: T[], r: number) => a[Math.min(a.length - 1, Math.floor(r * a.length))];
const SHEET = ['#5B3D2C', '#3F5F46', '#6B3330', '#868C90', '#44648A', '#7A6A54', '#35503F', '#4E3A30'];
const OILPAINT = ['#4B7457', '#4F7FA8', '#6F4A33', '#5E8A63', '#7FA6B8', '#3F5F46', '#8A5A3A'];
const STONE = ['#E2D5B4', '#D8C9A3', '#CDBB93', '#DCCDA9', '#CFC2A4'];
const PLASTER = ['#E6CF8E', '#EFE4C8', '#D9B26A', '#F0EADB', '#B9C9A3', '#D9A08B', '#A9BBC9', '#E3D9C2'];
const dim = (c: string | RGB, k: number): RGB => { const a = typeof c === 'string' ? hex(c) : c; return [a[0] * k, a[1] * k, a[2] * k]; };

/** sloped box along local X: bottoms b0,b1 / tops t0,t1 at x0,x1, z from za to zb; m0,m1 = mitre slopes dx/dz */
function sbox(g: G, x0: number, x1: number, b0: number, t0: number, b1: number, t1: number, za: number, zb: number, m0: number, m1: number, o: { ends?: number; sb?: number; st?: number; uo?: number; noTop?: boolean; noBack?: boolean; noFront?: boolean } = {}) {
  const xa0 = x0 + m0 * za, xb0 = x0 + m0 * zb, xa1 = x1 + m1 * za, xb1 = x1 + m1 * zb, sb = o.sb ?? 0.66, st = o.st ?? 1, u = o.uo ?? 0;
  const sh: [number, number, number, number] = [sb, sb, st, st];
  // v is measured from the top so courses follow the coping
  if (!o.noFront) g.quad([xb0, b0, zb], [xb1, b1, zb], [xb1, t1, zb], [xb0, t0, zb], { sh, uv: [u + xb0, b0 - t0, u + xb1, b1 - t1, u + xb1, 0, u + xb0, 0] });
  if (!o.noBack) g.quad([xa1, b1, za], [xa0, b0, za], [xa0, t0, za], [xa1, t1, za], { sh, uv: [u + xa1, b1 - t1, u + xa0, b0 - t0, u + xa0, 0, u + xa1, 0] });
  if (!o.noTop) g.quad([xb0, t0, zb], [xb1, t1, zb], [xa1, t1, za], [xa0, t0, za], { uv: [u + xb0, zb, u + xb1, zb, u + xa1, za, u + xa0, za] });
  const e = o.ends ?? 0;
  if (e & 1) g.quad([xa0, b0, za], [xb0, b0, zb], [xb0, t0, zb], [xa0, t0, za], { sh, uv: [za, b0 - t0, zb, b0 - t0, zb, 0, za, 0] });
  if (e & 2) g.quad([xb1, b1, zb], [xa1, b1, za], [xa1, t1, za], [xb1, t1, zb], { sh, uv: [zb, b1 - t1, za, b1 - t1, za, 0, zb, 0] });
}
/** upright post, base sunk */
function post(g: G, x: number, y: number, z: number, w: number, h: number, d = w) { g.quad([x - w / 2, y - 0.3, z + d / 2], [x + w / 2, y - 0.3, z + d / 2], [x + w / 2, y + h, z + d / 2], [x - w / 2, y + h, z + d / 2], { sh: [0.6, 0.6, 1, 1] }); g.quad([x + w / 2, y - 0.3, z - d / 2], [x - w / 2, y - 0.3, z - d / 2], [x - w / 2, y + h, z - d / 2], [x + w / 2, y + h, z - d / 2], { sh: [0.6, 0.6, 1, 1] }); g.quad([x + w / 2, y - 0.3, z + d / 2], [x + w / 2, y - 0.3, z - d / 2], [x + w / 2, y + h, z - d / 2], [x + w / 2, y + h, z + d / 2], { sh: [0.6, 0.6, 1, 1] }); g.quad([x - w / 2, y - 0.3, z - d / 2], [x - w / 2, y - 0.3, z + d / 2], [x - w / 2, y + h, z + d / 2], [x - w / 2, y + h, z - d / 2], { sh: [0.6, 0.6, 1, 1] }); g.quad([x - w / 2, y + h, z + d / 2], [x + w / 2, y + h, z + d / 2], [x + w / 2, y + h, z - d / 2], [x - w / 2, y + h, z - d / 2]); }

/** ПО-2 face: lattice of raised diamonds. side = ±1 (faces ±Z) */
function diamonds(g: G, x0: number, x1: number, y0: number, y1: number, z: number, side: number) {
  const nx = Math.max(1, Math.round((x1 - x0) / 0.47)), ny = Math.max(1, Math.round((y1 - y0) / 0.47)), dx = (x1 - x0) / nx, dy = (y1 - y0) / ny, k = 0.07 * side;
  // baked sky light: facets that look up are paler, those that look down hold dirt and shade, so the relief reads without sun
  const T = (a: [number, number, number], b: [number, number, number], c: [number, number, number], sh = 1) => (side > 0 ? g.triangle(a, b, c, sh) : g.triangle(a, c, b, sh));
  for (let j = 0; j < ny; j++) for (let i = 0; i < nx; i++) {
    const a = x0 + i * dx, b = a + dx, c = y0 + j * dy, d = c + dy, mx = (a + b) / 2, my = (c + d) / 2;
    const S: [number, number, number] = [mx, c, z], E: [number, number, number] = [b, my, z], N: [number, number, number] = [mx, d, z], W: [number, number, number] = [a, my, z], P: [number, number, number] = [mx, my, z + k];
    T(S, E, P, 0.84); T(E, N, P, 1.05); T(N, W, P, 1.02); T(W, S, P, 0.8);
    const q = (ix: number, iy: number) => (ix === 0 || ix === nx || iy === 0 || iy === ny ? z : z + k);
    T([a, c, q(i, j)], S, W, 1.04); T([b, c, q(i + 1, j)], E, S, 1); T([b, d, q(i + 1, j + 1)], N, E, 0.85); T([a, d, q(i, j + 1)], W, N, 0.81);
  }
}

export function buildBarrier(g: G, rec: BarrierRec, lod: number) {
  const P = rec.p, Y = rec.y, n = P.length / 2, H = rec.h, k = rec.k;
  if (n < 2) return;
  const r0 = mulberry32(rec.s), tone = r0(), tone2 = r0(), tone3 = r0(), tone4 = r0();
  g.aoH = 0;
  const first = rec.g0 ? 1 : 0, last = n - 1 - (rec.g1 ? 1 : 0);
  let dist = 0;
  for (let i = 0; i < n - 1; i++) {
    const ax = P[i * 2], az = P[i * 2 + 1], bx = P[i * 2 + 2], bz = P[i * 2 + 3], dx = bx - ax, dz = bz - az, len = Math.hypot(dx, dz);
    if (len < 0.02) continue;
    if (i < first || i >= last) { dist += len; continue; }
    const ux = dx / len, uz = dz / len;
    let m0 = 0, m1 = 0, turn0 = 1, turn1 = 1;
    if (i > 0) { const px = ax - P[i * 2 - 2], pz = az - P[i * 2 - 1], pl = Math.hypot(px, pz) || 1; const nx = -pz / pl, nz = px / pl; turn0 = (px * ux + pz * uz) / pl; m0 = (nx * ux + nz * uz) / Math.max(0.2, 1 + nx * -uz + nz * ux); m0 = Math.max(-1.6, Math.min(1.6, m0)); }
    if (i < n - 2) { const qx = P[i * 2 + 4] - bx, qz = P[i * 2 + 5] - bz, ql = Math.hypot(qx, qz) || 1; const nx = -qz / ql, nz = qx / ql; turn1 = (qx * ux + qz * uz) / ql; m1 = (nx * ux + nz * uz) / Math.max(0.2, 1 + nx * -uz + nz * ux); m1 = Math.max(-1.6, Math.min(1.6, m1)); }
    const R = mulberry32((rec.s ^ Math.imul(i + 1 + Math.round(dist), 0x9e3779b1)) >>> 0);
    const y0 = Y[i], y1 = Y[i + 1], ends = (i === 0 ? 1 : 0) | (i === n - 2 ? 2 : 0);
    g.push().move(ax, 0, az).rotY(Math.atan2(-dz, dx));
    seg(g, k, H, len, y0, y1, m0, m1, ends, lod, R, { tone, tone2, tone3, tone4, s: rec.s, i, turn0, turn1, dist });
    if (rec.e1 && i === n - 2) endPier(g, k, H, len, y1, lod, { tone, tone2, tone3, tone4 });
    if (!lod && H > 1.5 && (k <= B.limestone || k === B.brick || k === B.plaster || k === B.slab)) papers(g, k, H, len, y0, y1, mulberry32((rec.s ^ Math.imul(Math.round((ax + az) * 50) + i, 0x5bd1e995)) >>> 0));
    g.pop(); dist += len;
  }
}

const smooth = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };
/** both faces of a rendered bay with run-off streaks under the coping and damp rising from the ground */
function stained(g: G, H: number, len: number, at: (x: number) => number, t: number, m0: number, m1: number, uo: number, R: Rng) {
  const n = Math.max(2, Math.round(len / 0.34)), hs = [-0.35, 0.3, 0.3 + (H - 0.3) * (0.22 + R() * 0.2), H * (0.62 + R() * 0.14), H];
  for (const s of [1, -1]) { const wet = R(), S = Array.from({ length: n + 1 }, () => { const u = R(), k = u < 0.22 + wet * 0.2 ? 0.16 + R() * 0.16 : R() * 0.05; return [0.7, 0.86 - R() * 0.14 * wet, 0.97 + R() * 0.04, 1.01 - k * 0.45, 0.98 - k]; });
    const X = (i: number) => (i === 0 ? m0 * s * t : i === n ? len + m1 * s * t : (i * len) / n);
    for (let i = 0; i < n; i++) for (let k = 0; k < 4; k++) { const a = X(i), b = X(i + 1), ya = at((i * len) / n), yb = at(((i + 1) * len) / n), A: [number, number, number] = [a, ya + hs[k], s * t], B2: [number, number, number] = [b, yb + hs[k], s * t], C2: [number, number, number] = [b, yb + hs[k + 1], s * t], D: [number, number, number] = [a, ya + hs[k + 1], s * t]; const v0 = hs[k] - H, v1 = hs[k + 1] - H;
      if (s > 0) g.quad(A, B2, C2, D, { sh: [S[i][k], S[i + 1][k], S[i + 1][k + 1], S[i][k + 1]], uv: [uo + a, v0, uo + b, v0, uo + b, v1, uo + a, v1] }); else g.quad(B2, A, D, C2, { sh: [S[i + 1][k], S[i][k], S[i][k + 1], S[i + 1][k + 1]], uv: [uo + b + 1.3, v0, uo + a + 1.3, v0, uo + a + 1.3, v1, uo + b + 1.3, v1] }); } }
}
/** irregular star-shaped patch on a wall face, clipped to the bay */
function patch(g: G, s: number, z: number, cx: number, cy: number, rx: number, ry: number, k: number, prof: number[], box: [number, number, number, number], at: (x: number) => number, uo: number, sh: (y: number) => number) {
  const n = prof.length, cl = (x: number, y: number): [number, number] => [Math.max(box[0], Math.min(box[1], x)), Math.max(box[2], Math.min(box[3], y))], c0 = cl(cx, cy), P = prof.map((q, i) => { const a = (i / n) * Math.PI * 2; return cl(cx + Math.cos(a) * rx * q * k, cy + Math.sin(a) * ry * q * k); });
  const V = (p: [number, number], q: number) => g.v(p[0], at(p[0]) + p[1], s * z, 0, 0, s, uo + p[0], p[1], q), o = V(c0, sh(0)), I = P.map((p, i) => V(p, sh(Math.sin((i / n) * Math.PI * 2)))); for (let i = 0; i < n; i++) { const j = (i + 1) % n; if (s > 0) g.tri(o, I[i], I[j]); else g.tri(o, I[j], I[i]); }
}
/** what forty summers do to a rendered wall: every bay differs. The masonry of one wall is the same throughout. */
function decay(g: G, H: number, len: number, at: (x: number) => number, t: number, col: RGB, c: C, R: Rng, x0: number, lod: number) {
  if (len < 0.8) return; const lvl = Math.pow(c.tone4, 0.8), brick = c.tone3 > 0.72, stone = dim(brick ? '#B0705A' : pick(STONE, c.tone3), 0.86), box: [number, number, number, number] = [x0, len - 0.24, 0.33, H - 0.02];
  for (const s of [1, -1]) {
    const u = R(), sound = u < 0.42 - lvl * 0.3, n = sound ? 0 : 1 + Math.floor(R() * (0.6 + lvl * 3.4)); let band = R() < 0.09;
    for (let q = 0; q < n; q++) {
      const e = R(), big = Math.pow(R(), 1.8); let cx = R() * len, cy: number, rx: number, ry: number;
      if (e < 0.4) { cy = H - 0.02 - R() * 0.12; rx = 0.16 + big * 1.15; ry = 0.1 + big * 0.42; } else if (e < 0.72) { cy = 0.34 + R() * 0.12; rx = 0.2 + big * 1.3; ry = 0.08 + big * 0.42; } else { cy = 0.6 + R() * (H - 1); rx = 0.07 + big * 0.5; ry = 0.06 + big * 0.4; }
      const f1 = R() * 6.28, f2 = R() * 6.28, m = rx > 0.4 ? 15 : 10, prof = Array.from({ length: m }, (_, i) => 0.78 + 0.2 * Math.sin((i / m) * 6.283 * 2 + f1) + 0.12 * Math.sin((i / m) * 6.283 * 5 + f2) + (R() - 0.5) * 0.24), bare = R() < 0.82; cx = Math.max(box[0], Math.min(box[1], cx));
      if (lod) { if (rx < 0.45) continue; g.mat(brick ? L.brick : L.limestone, stone, 0.95); patch(g, s, t + 0.02, cx, cy, rx, ry, 1, prof, box, at, c.dist, () => 0.95); continue; }
      const rim = 1 + 0.045 / Math.max(rx, ry); g.mat(L.concrete, dim(col, bare ? 0.8 : 0.9), 0.95); patch(g, s, t + 0.004, cx, cy, rx, ry, rim, prof, box, at, c.dist, (y) => 1.04 - y * 0.08);
      if (bare) { g.mat(brick ? L.brick : L.limestone, stone, 0.95); patch(g, s, t + 0.008, cx, cy, rx, ry, 1, prof, [box[0], box[1], box[2], box[3]], at, c.dist, (y) => 0.94 - smooth(0.3, 1, y) * 0.3); }
      else if (R() < 0.5) { g.mat(L.plaster, dim('#CFC8B6', 0.95)); patch(g, s, t + 0.008, cx, cy, rx, ry, 0.9, prof, box, at, c.dist, () => 1); } // patched with raw mortar
    }
    if (band && !lod) { const w = 0.9 + R() * (len - 1.2), a = Math.max(box[0], R() * (len - w)), b = Math.min(box[1], a + w), lo = 0.36, hi = 0.95 + R() * 0.5; g.mat(L.paint, mixc(['#D9D4C6', '#C9CDB9', '#C6CDD2', '#DBC9AE'][Math.floor(R() * 4)], '#E6E0D0', 0.4), 0.85); if (b - a > 0.4) { const z = s * (t + 0.011), q: [number, number, number][] = [[a, at(a) + lo, z], [b, at(b) + lo, z], [b, at(b) + hi, z], [a, at(a) + hi + 0.04, z]]; if (s > 0) g.quad(q[0], q[1], q[2], q[3]); else g.quad(q[1], q[0], q[3], q[2]); } } // somebody's drawing, painted over
  }
}
/** notices, rarely a drawing: decals of the textures service */
function papers(g: G, k: number, H: number, len: number, y0: number, y1: number, R: Rng) {
  if (len < 1.6) return; const t = k === B.po2 ? 0.14 : k === B.limestone ? 0.2 : k === B.slab ? 0.045 : 0.16;
  for (const s of [1, -1]) { const u = R(), y = (x: number) => y0 + ((y1 - y0) * x) / len, rot = s > 0 ? 0 : Math.PI;
    if (u < 0.05 && k !== B.slab) { const x = len * (0.35 + R() * 0.3), w = Math.min(2.2, len - 0.7); g.text([x, y(x) + Math.min(H - 0.6, 0.95), s * t], w, w / 2.4, 'x', 'decal:graffiti_' + (1 + Math.floor(R() * 6)), rot); }
    else if (u < 0.15 && k !== B.po2) { const x = 0.5 + R() * (len - 1.2), n = 1 + Math.floor(R() * 4); for (let i = 0; i < n; i++) { const a = Math.min(len - 0.2, x + i * 0.24 + R() * 0.05); g.text([a, y(a) + 1.35 + R() * 0.25, s * t], 0.21, 0.29, 'x', 'decal:paper_ad_' + (1 + Math.floor(R() * 6)), rot); } } }
}
/** a run that stops in the open gets a proper end */
function endPier(g: G, k: number, H: number, x: number, y: number, lod: number, c: { tone: number; tone2: number; tone3: number; tone4: number }) {
  const cap = (w: number, h: number) => { g.push().move(x, y + h, 0).rotY(Math.PI / 4); g.lathe([[w * 0.86, 0], [0, 0.2]], 4); g.pop(); };
  switch (k) {
    case B.plaster: { g.mat(L.plaster, dim(pick(PLASTER, c.tone), 0.96)); post(g, x, y, 0, 0.42, H + 0.12); g.mat(L.paint, c.tone2 > 0.5 ? '#8E4B3A' : '#9AA0A2', 0.7); cap(0.42, H + 0.12); break; }
    case B.limestone: case B.retaining: { const col = pick(STONE, c.tone); g.mat(L.limestone, dim(col, 1.02)); post(g, x, y, 0, 0.5, H + 0.14); g.mat(L.limestone, dim(mixc(col, '#A59A80', 0.4), 1)); g.box(x, y + H + 0.14, 0, 0.62, 0.08, 0.62, { ch: lod ? 0 : 0.02 }); break; }
    case B.brick: { const col = c.tone > 0.6 ? '#DCD6C8' : pick(['#B0705A', '#A8654F', '#B98068'], c.tone2); g.mat(L.brick, dim(col, 0.97)); post(g, x, y, 0, 0.38, H + 0.12); g.mat(L.concrete, '#BDB7A8'); g.box(x, y + H + 0.12, 0, 0.48, 0.07, 0.48); break; }
    case B.iron: { g.mat(L.limestone, dim('#DCD0B0', 1)); post(g, x, y, 0, 0.46, H + 0.12); g.mat(L.concrete, '#D8CDB2'); g.box(x, y + H + 0.12, 0, 0.6, 0.09, 0.6); break; }
    case B.po2: g.mat(L.concrete, '#B9B3A5'); post(g, x, y, 0, 0.2, H + 0.05); break;
    case B.slab: g.mat(L.concrete, dim(pick(['#C9C3B5', '#D9CFB4', '#C9A98A', '#BDB7A8'], c.tone), 1.03)); post(g, x, y, 0, 0.15, H + 0.06); break;
    case B.corrugated: if (c.tone4 > 0.72) { g.mat(L.brick, '#B0705A'); post(g, x, y, 0, 0.38, H + 0.15); g.mat(L.concrete, '#BDB7A8'); g.box(x, y + H + 0.15, 0, 0.46, 0.06, 0.46); } else { g.mat(L.paint, dim(pick(SHEET, c.tone), 0.72)); post(g, x, y, 0, 0.08, H + 0.05); } break;
    case B.wood: g.mat(L.wood, '#7A6248'); post(g, x, y, 0, 0.11, H + 0.04); break;
    case B.picket: g.mat(L.wood, '#7A8A6A'); post(g, x, y, 0, 0.07, H + 0.03); break;
    case B.concrete_low: case B.guard: case B.pipe: break;
    case B.korobka: g.mat(L.paint, '#6E7376'); post(g, x, y, 0, 0.07, H); break;
    default: g.mat(L.paint, '#6E7376', 0.6); post(g, x, y, 0, 0.065, H + 0.06); // steel post
  }
}
interface C { tone: number; tone2: number; tone3: number; tone4: number; s: number; i: number; turn0: number; turn1: number; dist: number }
function seg(g: G, k: number, H: number, len: number, y0: number, y1: number, m0: number, m1: number, ends: number, lod: number, R: Rng, c: C) {
  const at = (x: number) => y0 + ((y1 - y0) * x) / len, j = 0.94 + R() * 0.1, corner = c.turn0 < 0.95 || (ends & 1) !== 0;
  if (lod >= 2) { // silhouette only
    const col = k === B.po2 || k === B.slab ? '#C2BCAE' : k === B.limestone || k === B.retaining ? pick(STONE, c.tone) : k === B.corrugated ? pick(SHEET, c.tone) : k === B.brick ? '#A9705A' : k === B.plaster ? pick(PLASTER, c.tone) : k === B.slate ? '#A5A39A' : k === B.wood ? '#8A6F50' : null;
    if (!col) return; g.mat(L.plain, dim(col, 0.9 * j), 0.95); const t = k === B.corrugated ? 0.03 : 0.14; sbox(g, 0, len, y0 - 0.4, y0 + H, y1 - 0.4, y1 + H, -t, t, m0, m1, { ends }); return;
  }
  switch (k) {
    case B.po2: {
      const base = Math.max(y0, y1) - Math.min(0.25, Math.abs(y1 - y0) * 0.5), lo = Math.min(y0, y1), top = base + H, t = 0.06, gp = 0.004;
      const col = dim(mixc('#C9C3B5', '#ABA598', c.tone * 0.6 + R() * 0.4), 1); g.mat(L.concrete, col, 0.92);
      if (lod) { g.st({ l: L.po2, c: col, r: 0.92 }); const uv = (b: number) => [0, 0, 4 * Math.max(0.25, Math.round(len) / 4), 0, 4 * Math.max(0.25, Math.round(len) / 4), b, 0, b]; g.quad([0, lo - 0.3, t], [len, lo - 0.3, t], [len, top, t], [0, top, t], { uv: uv(2), sh: [0.7, 0.7, 1, 1] }); g.quad([len, lo - 0.3, -t], [0, lo - 0.3, -t], [0, top, -t], [len, top, -t], { uv: uv(2), sh: [0.7, 0.7, 1, 1] }); g.mat(L.concrete, col); g.quad([0, top, t], [len, top, t], [len, top, -t], [0, top, -t]); return; }
      const x0 = gp, x1 = len - gp, fx = Math.min(0.13, len * 0.2), yb = base + 0.16, yt = top - 0.12;
      for (const s of [1, -1]) {
        const z = s * t, Q = (xa: number, ya: number, xb: number, ybb: number, s0: number, s1: number) => (s > 0 ? g.quad([xa, ya, z], [xb, ya, z], [xb, ybb, z], [xa, ybb, z], { sh: [s0, s0, s1, s1] }) : g.quad([xb, ya, z], [xa, ya, z], [xa, ybb, z], [xb, ybb, z], { sh: [s0, s0, s1, s1] }));
        Q(x0, lo - 0.3, x1, yb, 0.55, 0.86); Q(x0, yt, x1, top, 1, 1.02); Q(x0, yb, x0 + fx, yt, 0.86, 1); Q(x1 - fx, yb, x1, yt, 0.86, 1);
        diamonds(g, x0 + fx, x1 - fx, yb, yt, z, s);
      }
      g.quad([x0, top, t], [x1, top, t], [x1, top, -t], [x0, top, -t]); g.quad([x1, lo - 0.3, t], [x1, lo - 0.3, -t], [x1, top, -t], [x1, top, t]); g.quad([x0, lo - 0.3, -t], [x0, lo - 0.3, t], [x0, top, t], [x0, top, -t]);
      g.mat(L.concrete, dim(col, 0.45)); g.quad([-0.05, y0 - 0.2, 0], [0.05, y0 - 0.2, 0], [0.05, Math.min(top, y0 + H), 0], [-0.05, Math.min(top, y0 + H), 0], { two: true }); // mortar in the joint
      // footing "стакан" at the joint
      g.mat(L.concrete, dim('#A9A394', 1)); const fy = y0; for (const s of [1, -1]) { g.quad([-0.24, fy - 0.2, s * 0.3], [0.24, fy - 0.2, s * 0.3], [0.17, fy + 0.28, s * 0.1], [-0.17, fy + 0.28, s * 0.1], { two: true, sh: [0.6, 0.6, 1, 1] }); } for (const s of [1, -1]) g.quad([s * 0.24, fy - 0.2, s * 0.3], [s * 0.24, fy - 0.2, -s * 0.3], [s * 0.17, fy + 0.28, -s * 0.1], [s * 0.17, fy + 0.28, s * 0.1], { sh: [0.6, 0.6, 1, 1] }); g.quad([-0.17, fy + 0.28, 0.1], [0.17, fy + 0.28, 0.1], [0.17, fy + 0.28, -0.1], [-0.17, fy + 0.28, -0.1]);
      break;
    }
    case B.limestone: case B.retaining: {
      const t = k === B.retaining ? 0.24 : 0.15 + c.tone3 * 0.03, col = pick(STONE, c.tone), a = (lod ? 0 : (R() - 0.5) * 0.05);
      const hh0 = H, hh1 = H; const pl = !lod && c.tone2 > 0.35 && R() < 0.3; // smeared with mortar / lime wash
      g.mat(pl ? L.plaster : L.limestone, dim(pl ? '#E4DAC2' : col, j), 0.95);
      const n = lod ? 1 : 2; for (let s = 0; s < n; s++) { const a0 = (len * s) / n, a1 = (len * (s + 1)) / n; sbox(g, a0, a1, at(a0) - 0.35, at(a0) + hh0, at(a1) - 0.35, at(a1) + hh1, -t, t, s ? 0 : m0, s === n - 1 ? m1 : 0, { ends: (s === 0 ? ends & 1 : 0) | (s === n - 1 ? ends & 2 : 0), uo: c.dist, noTop: true }); }
      // coping stones
      g.mat(L.limestone, dim(mixc(col, '#A59A80', 0.35), j), 0.95); const ov = 0.05; const m = lod ? 1 : Math.max(1, Math.round(len / 0.75));
      for (let s = 0; s < m; s++) { const x0 = (len * s) / m, x1 = (len * (s + 1)) / m - (lod ? 0 : 0.012), q = lod ? 0 : (R() - 0.5) * 0.03, miss = !lod && c.tone4 > 0.5 && R() < 0.07; if (miss) { g.quad([x0, at(x0) + H, t], [x1, at(x1) + H, t], [x1, at(x1) + H, -t], [x0, at(x0) + H, -t]); continue; } sbox(g, x0, x1, at(x0) + H - 0.01 + a * 0, at(x0) + H + 0.1 + q, at(x1) + H - 0.01, at(x1) + H + 0.1 + q, -t - ov, t + ov, s ? 0 : m0, s === m - 1 ? m1 : 0, { ends: lod ? ends : 3, sb: 0.8 }); }
      if (!lod && k === B.limestone && (corner || c.i % 3 === 0)) { g.mat(L.limestone, dim(col, 1.02)); post(g, 0, y0, 0, t * 2 + 0.16, H + 0.14); g.mat(L.limestone, dim(mixc(col, '#A59A80', 0.4), 1)); g.box(0, y0 + H + 0.14, 0, t * 2 + 0.28, 0.08, t * 2 + 0.28, { ch: 0.02 }); }
      break;
    }
    case B.plaster: {
      const t = 0.14, col = pick(PLASTER, c.tone); const own = R(), bay = R() < 0.14 ? mixc(col, pick(PLASTER, R()), 0.35) : hex(col), pr = !lod && (corner || c.i % 2 === 0); g.mat(L.plaster, dim(bay, 0.92 + own * 0.12), 0.92); if (lod) sbox(g, 0, len, y0 - 0.35, y0 + H, y1 - 0.35, y1 + H, -t, t, m0, m1, { ends, uo: c.dist, noTop: true, sb: 0.72 }); else stained(g, H, len, at, t, m0, m1, c.dist, R); if (!lod && ends) sbox(g, 0, len, y0 - 0.35, y0 + H, y1 - 0.35, y1 + H, -t, t, m0, m1, { ends, noTop: true, noFront: true, noBack: true, sb: 0.72 });
      decay(g, H, len, at, t, dim(bay, 1), c, R, pr ? 0.24 : 0.03, lod);
      g.mat(L.concrete, dim('#8F8A7E', 1)); sbox(g, 0, len, y0 - 0.35, y0 + 0.32, y1 - 0.35, y1 + 0.32, -t - 0.025, t + 0.025, m0, m1, { ends, sb: 0.62, st: 0.95 });
      const tile = c.tone2 > 0.5; g.mat(L.paint, tile ? '#8E4B3A' : '#9AA0A2', 0.7); const tp = 0.11; for (const s of [1, -1]) { const a: [number, number, number] = [s > 0 ? 0 + m0 * (t + 0.08) : len - m1 * (t + 0.08), (s > 0 ? y0 : y1) + H - 0.02, s * (t + 0.08)], b: [number, number, number] = [s > 0 ? len + m1 * (t + 0.08) : 0 - m0 * (t + 0.08), (s > 0 ? y1 : y0) + H - 0.02, s * (t + 0.08)]; g.quad(a, b, [s > 0 ? len : 0, (s > 0 ? y1 : y0) + H + tp, 0], [s > 0 ? 0 : len, (s > 0 ? y0 : y1) + H + tp, 0]); }
      if (!lod && (corner || c.i % 2 === 0)) { g.mat(L.plaster, dim(col, 0.96)); post(g, 0, y0, 0, 0.42, H + 0.12); g.mat(L.paint, tile ? '#8E4B3A' : '#9AA0A2', 0.7); g.push().move(0, y0 + H + 0.12, 0).rotY(Math.PI / 4); g.lathe([[0.36, 0], [0, 0.2]], 4); g.pop(); }
      break;
    }
    case B.brick: {
      const t = 0.125, silicate = c.tone > 0.6, col = silicate ? '#DCD6C8' : pick(['#B0705A', '#A8654F', '#B98068'], c.tone2); g.mat(L.brick, dim(col, j), 0.92); sbox(g, 0, len, y0 - 0.3, y0 + H, y1 - 0.3, y1 + H, -t, t, m0, m1, { ends, uo: c.dist, noTop: true });
      g.mat(L.concrete, dim('#BDB7A8', 1)); sbox(g, 0, len, y0 + H, y0 + H + 0.06, y1 + H, y1 + H + 0.06, -t - 0.05, t + 0.05, m0, m1, { ends: 3, sb: 0.85 });
      if (!lod) { g.mat(L.brick, dim(col, 0.97)); post(g, 0, y0, 0, 0.38, H + 0.12); g.mat(L.concrete, '#BDB7A8'); g.box(0, y0 + H + 0.12, 0, 0.48, 0.07, 0.48, { ch: 0.02 }); }
      break;
    }
    case B.corrugated: {
      const col = pick(SHEET, c.tone), plinth = c.tone2 > 0.55 ? 0.35 : 0, t = 0.014, step = Math.abs(y1 - y0) > 0.18; const ya = step ? Math.max(y0, y1) - 0.05 : y0, yb = step ? ya : y1;
      if (plinth) { g.mat(c.tone3 > 0.5 ? L.limestone : L.concrete, dim('#CFC4A8', j)); sbox(g, 0, len, y0 - 0.3, ya + plinth, y1 - 0.3, yb + plinth, -0.13, 0.13, m0, m1, { ends }); }
      const b = plinth ? plinth : 0.05, up = R() * 0.02; g.mat(L.corrugated, dim(col, j), 0.62); g.quad([0, (step ? Math.min(y0, y1) : ya) + (step ? 0 : b), t], [len, (step ? Math.min(y0, y1) : yb) + (step ? 0 : b), t], [len, yb + H + up, t], [0, ya + H + up, t], { sh: [0.72, 0.72, 1, 1], uv: [c.dist, 0, c.dist + len, 0, c.dist + len, H, c.dist, H] }); g.quad([len, (step ? Math.min(y0, y1) : yb) + (step ? 0 : b), -t], [0, (step ? Math.min(y0, y1) : ya) + (step ? 0 : b), -t], [0, ya + H + up, -t], [len, yb + H + up, -t], { sh: [0.6, 0.6, 0.86, 0.86], uv: [c.dist + len, 0, c.dist, 0, c.dist, H, c.dist + len, H] });
      if (!lod) { g.mat(L.paint, dim(col, 0.72), 0.6); if (c.tone4 > 0.72) { g.mat(L.brick, dim('#B0705A', 1)); post(g, 0, y0, 0, 0.38, H + 0.15); g.mat(L.paint, dim(col, 0.9)); g.push().move(0, y0 + H + 0.15, 0).rotY(Math.PI / 4); g.lathe([[0.31, 0], [0, 0.13]], 4); g.pop(); } else post(g, 0, y0, -0.045, 0.06, H + 0.05); g.mat(L.paint, dim(col, 0.72), 0.6); for (const h of [0.45, H - 0.3]) g.bar([0, ya + h, -0.045], [len, yb + h, -0.045], 0.02, 4); g.mat(L.paint, dim(col, 1.1), 0.5); sbox(g, 0, len, ya + H + up - 0.01, ya + H + up + 0.03, yb + H + up - 0.01, yb + H + up + 0.03, -0.03, 0.03, 0, 0, { ends: 3, sb: 0.9 }); }
      break;
    }
    case B.slate: {
      g.mat(L.slate, dim('#B5B3AA', j), 0.96); const t = 0.02; g.quad([0, y0 - 0.02, t], [len, y1 - 0.02, t], [len, y1 + H, t], [0, y0 + H, t], { sh: [0.68, 0.68, 1, 1], uv: [c.dist, 0, c.dist + len, 0, c.dist + len, H, c.dist, H] }); g.quad([len, y1 - 0.02, -t], [0, y0 - 0.02, -t], [0, y0 + H, -t], [len, y1 + H, -t], { sh: [0.62, 0.62, 0.92, 0.92], uv: [c.dist + len, 0, c.dist, 0, c.dist, H, c.dist + len, H] });
      if (!lod) { g.mat(L.rust, '#8A6A58'); post(g, 0, y0, -0.07, 0.07, H + 0.08); g.mat(L.wood, '#8F7A5E'); g.bar([0, y0 + H - 0.25, -0.05], [len, y1 + H - 0.25, -0.05], 0.03, 4); g.bar([0, y0 + 0.4, -0.05], [len, y1 + 0.4, -0.05], 0.03, 4); }
      break;
    }
    case B.wood: {
      const col = pick(['#8A6F50', '#5E8A63', '#6F4A33', '#A08A68'], c.tone); if (lod) { g.mat(L.wood, dim(col, j)); sbox(g, 0, len, y0, y0 + H, y1, y1 + H, -0.02, 0.02, 0, 0, { ends: 3 }); break; }
      const m = Math.max(1, Math.round(len / 0.13)); for (let s = 0; s < m; s++) { const x = ((s + 0.5) * len) / m, w = (len / m) * 0.94, y = at(x), h = H + (R() - 0.5) * 0.07, q = 0.88 + R() * 0.2; g.mat(L.wood, dim(col, q)); for (const d of [1, -1]) g.quad([x - (d * w) / 2, y + 0.03, d * 0.012], [x + (d * w) / 2, y + 0.03, d * 0.012], [x + (d * w) / 2, y + h, d * 0.012], [x - (d * w) / 2, y + h, d * 0.012], { swap: true, sh: [0.72, 0.72, 1, 1] }); } g.mat(L.wood, dim(col, 0.8)); post(g, 0, y0, -0.06, 0.09, H - 0.05); for (const h of [0.35, H - 0.3]) g.bar([0, y0 + h, -0.03], [len, y1 + h, -0.03], 0.025, 4); break;
    }
    case B.slab: { // «єврозабор»: cast posts with stacked relief panels, balustrade on top
      const col = pick(['#C9C3B5', '#D9CFB4', '#C9A98A', '#BDB7A8'], c.tone), base = (y0 + y1) / 2, ph = 0.5, m = Math.max(2, Math.round(H / ph)); const lo = Math.min(y0, y1);
      if (lod) { g.mat(L.limestone, dim(col, j)); sbox(g, 0, len, y0 - 0.2, y0 + H, y1 - 0.2, y1 + H, -0.05, 0.05, 0, 0, { ends: 3 }); break; }
      for (let s = 0; s < m; s++) { const b = s ? base + s * ph : lo - 0.2, top = base + (s + 1) * ph - 0.012, deco = s === m - 1 && c.tone2 > 0.4; g.mat(c.tone3 > 0.5 ? L.limestone : L.brick, dim(col, j), 0.92); if (!deco) sbox(g, 0.05, len - 0.05, b, top, b, top, -0.025, 0.025, 0, 0, { sb: s ? 0.92 : 0.66, uo: s * 0.7 }); else { g.mat(L.concrete, dim(col, 1.02)); sbox(g, 0.05, len - 0.05, b, b + 0.09, b, b + 0.09, -0.03, 0.03, 0, 0); const q = Math.max(2, Math.round(len / 0.24)); for (let a = 0; a < q; a++) { const x = 0.05 + ((a + 0.5) * (len - 0.1)) / q; g.push().move(x, b + 0.09, 0); g.lathe([[0.025, 0], [0.05, 0.1], [0.03, 0.2], [0.03, 0.29]], 6, { smooth: true }); g.pop(); } const N = 6; for (let a = 0; a < N; a++) { const f = (t: number) => b + 0.38 + Math.sin(t * Math.PI) * 0.12; sbox(g, 0.05 + ((len - 0.1) * a) / N, 0.05 + ((len - 0.1) * (a + 1)) / N, b + 0.36, f(a / N) + 0.02, b + 0.36, f((a + 1) / N) + 0.02, -0.03, 0.03, 0, 0); } } }
      g.mat(L.concrete, dim(col, 1.03)); post(g, 0, base, 0, 0.14, H + 0.06, 0.13); break;
    }
    case B.iron: {
      const pl = Math.min(0.5, H * 0.24), col = c.tone > 0.75 ? '#2F4F3E' : c.tone < 0.12 ? '#6E7376' : '#23282A'; g.mat(L.limestone, dim('#D3C6A4', j)); sbox(g, 0, len, y0 - 0.35, y0 + pl - 0.08, y1 - 0.35, y1 + pl - 0.08, -0.16, 0.16, m0, m1, { ends, uo: c.dist, noTop: true }); g.mat(L.concrete, dim('#D8CDB2', j)); sbox(g, 0, len, y0 + pl - 0.08, y0 + pl, y1 + pl - 0.08, y1 + pl, -0.21, 0.21, m0, m1, { ends, sb: 0.86 });
      if (lod) { g.st({ l: L.pickets, c: col, r: 0.6, to: 'cut' }); g.quad([0, y0 + pl, 0], [len, y1 + pl, 0], [len, y1 + H, 0], [0, y0 + H, 0], { two: true, uv: [0, 0, len, 0, len, 1, 0, 1] }); break; }
      const pill = c.tone2 > 0.6 && c.i % 3 === 0; if (pill || (corner && c.tone2 > 0.35)) { g.mat(L.limestone, dim('#DCD0B0', 1)); post(g, 0, y0, 0, 0.46, H + 0.12); g.mat(L.concrete, '#D8CDB2'); g.box(0, y0 + H + 0.12, 0, 0.6, 0.09, 0.6, { ch: 0.025 }); g.ball(0, y0 + H + 0.33, 0, 0.15, 0.15, 0.15, 10, 7); } else { g.mat(L.paint, col, 0.5, 0.3); post(g, 0, y0 + pl, 0, 0.055, H - pl + 0.06); g.ball(0, y0 + H + 0.09, 0, 0.04, 0.05, 0.04, 6, 4); }
      g.mat(L.paint, col, 0.5, 0.3); const m = Math.max(1, Math.round(len / 0.13)), style = Math.floor(c.tone3 * 3); const top = H - 0.14; for (const h of [pl + 0.1, top - 0.14]) g.bar([0, y0 + h, 0], [len, y1 + h, 0], 0.013, 4); if (style === 1) g.bar([0, y0 + top - 0.32, 0], [len, y1 + top - 0.32, 0], 0.011, 4);
      for (let s = 1; s < m; s++) { const x = (s * len) / m, y = at(x), hh = style === 2 ? top + Math.sin((x / len) * Math.PI) * 0.1 : s % 2 && style === 0 ? top - 0.05 : top; g.bar([x, y + pl + 0.02, 0], [x, y + hh, 0], 0.0085, 4); g.bar([x, y + hh, 0], [x, y + hh + 0.1, 0], 0.02, 4, 0.001); if (style === 1 && s % 2) { const pts: [number, number, number][] = []; for (let a = 0; a <= 8; a++) pts.push([x + (len / m) * 0.5 + Math.cos((a / 8) * 6.283) * 0.052, y + top - 0.23 + Math.sin((a / 8) * 6.283) * 0.06, 0]); g.tube(pts, 0.006, 3); } }
      break;
    }
    case B.chain: case B.mesh3d: {
      const m3 = k === B.mesh3d, col = m3 ? '#3F6B4F' : c.tone > 0.5 ? '#4B7457' : '#7E8488'; if (lod) { g.mat(L.paint, col); g.bar([0, y0, 0], [0, y0 + H, 0], 0.03, 3); }
      g.st({ l: m3 ? L.pickets : L.chain, c: m3 ? '#4B7457' : '#A9AEAA', r: 0.6, to: 'cut' }); g.quad([0, y0 + 0.04, 0], [len, y1 + 0.04, 0], [len, y1 + H, 0], [0, y0 + H, 0], { two: true, uv: m3 ? [0, 0, len * 2.4, 0, len * 2.4, 3, 0, 3] : [0, 0, len, 0, len, H, 0, H] });
      if (!lod) { g.mat(L.paint, col, 0.6); g.bar([0, y0 - 0.2, 0], [0, y0 + H + 0.05, 0], 0.03, 6, 0.03, true); if (!m3) { g.bar([0, y0 + H, 0], [len, y1 + H, 0], c.tone2 > 0.5 ? 0.02 : 0.004, 4); g.bar([0, y0 + 0.06, 0], [len, y1 + 0.06, 0], 0.004, 3); } }
      break;
    }
    case B.pipe: {
      const pal = [['#4B7457', '#D8B040'], ['#4F7FA8', '#E8C437'], ['#5E8A63', '#5E8A63'], ['#B9BDBB', '#A8443A']][Math.floor(c.tone * 4)]; g.mat(L.paint, pal[c.i % 2], 0.6); g.bar([0, y0 - 0.1, 0], [0, y0 + H, 0], 0.024, 5, 0.024, true); if (ends & 2) g.bar([len, y1 - 0.1, 0], [len, y1 + H, 0], 0.024, 5); g.mat(L.paint, pal[0], 0.6); g.bar([0, y0 + H - 0.02, 0], [len, y1 + H - 0.02, 0], 0.022, 5); if (H > 0.42 || c.tone2 > 0.4) g.bar([0, y0 + H * 0.5, 0], [len, y1 + H * 0.5, 0], 0.016, 4); if (c.tone3 > 0.6 && !lod) { g.mat(L.paint, pal[1], 0.6); for (let a = 1; a < 4; a++) g.bar([(len * (a - 0.5)) / 3, y0 + H * 0.5, 0], [(len * (a - 0.5)) / 3, y0 + H - 0.02, 0], 0.01, 4); }
      break;
    }
    case B.picket: {
      const pal = [['#5E8A63', '#5E8A63'], ['#7FAFC9', '#F0EBDD'], ['#D8B040', '#4F7FA8'], ['#F0EBDD', '#F0EBDD'], ['#8A5A3A', '#8A5A3A'], ['#6F97B0', '#A8443A']][Math.floor(c.tone * 6)]; if (lod) { g.st({ l: L.pickets, c: pal[0], to: 'cut' }); g.quad([0, y0, 0], [len, y1, 0], [len, y1 + H, 0], [0, y0 + H, 0], { two: true, uv: [0, 0, len, 0, len, 1, 0, 1] }); break; }
      const m = Math.max(1, Math.round(len / 0.125)); for (let s = 0; s < m; s++) { const x = ((s + 0.5) * len) / m, y = at(x), h = H + (R() - 0.5) * 0.04, w = 0.036, z = 0.018; if (R() < 0.02) continue; g.mat(L.wood, dim(pal[s % 2], 0.9 + R() * 0.14), 0.8); for (const d of [1, -1]) { g.quad([x - d * w, y + 0.04, d * z], [x + d * w, y + 0.04, d * z], [x + d * w, y + h - 0.05, d * z], [x - d * w, y + h - 0.05, d * z], { swap: true, sh: [0.7, 0.7, 1, 1] }); g.triangle([x - d * w, y + h - 0.05, d * z], [x + d * w, y + h - 0.05, d * z], [x, y + h, d * z]); } g.quad([x + w, y + 0.04, z], [x + w, y + 0.04, -z], [x + w, y + h - 0.05, -z], [x + w, y + h - 0.05, z]); g.quad([x - w, y + 0.04, -z], [x - w, y + 0.04, z], [x - w, y + h - 0.05, z], [x - w, y + h - 0.05, -z]); }
      g.mat(L.wood, dim(pal[0], 0.85)); for (const h of [0.2, H - 0.2]) g.bar([0, y0 + h, 0], [len, y1 + h, 0], 0.016, 4); break;
    }
    case B.korobka: { // yard hockey / football box: painted boards with a net above
      const bands = [['#4F7FA8', '#E8C437', '#4F7FA8'], ['#5E8A63', '#F0EBDD', '#5E8A63'], ['#A8443A', '#F0EBDD', '#4F7FA8']][Math.floor(c.tone * 3)], hb = 1.1; for (let s = 0; s < 3; s++) { g.mat(L.wood, dim(bands[(s + (c.i % 2)) % 3], 0.9 + R() * 0.12), 0.75); sbox(g, 0.01, len - 0.01, y0 + 0.05 + (s * hb) / 3, y0 + ((s + 1) * hb) / 3 + 0.04, y1 + 0.05 + (s * hb) / 3, y1 + ((s + 1) * hb) / 3 + 0.04, -0.025, 0.025, 0, 0, { sb: s ? 0.96 : 0.7, noTop: s < 2 }); } g.mat(L.paint, '#6E7376'); if (!lod) { g.bar([0, y0 - 0.1, 0.05], [0, y0 + H, 0.05], 0.03, 5); g.bar([0, y0 + H, 0.05], [len, y1 + H, 0.05], 0.018, 4); } if (H > 1.5) { g.st({ l: L.chain, c: '#A9AEAA', to: 'cut' }); g.quad([0, y0 + hb, 0.03], [len, y1 + hb, 0.03], [len, y1 + H, 0.03], [0, y0 + H, 0.03], { two: true, uv: [0, 0, len, 0, len, H - hb, 0, H - hb] }); } break;
    }
    case B.concrete_low: { g.mat(L.concrete, dim('#C6C0B2', j)); sbox(g, 0, len, y0 - 0.3, y0 + H - 0.07, y1 - 0.3, y1 + H - 0.07, -0.13, 0.13, m0, m1, { ends, noTop: true }); g.mat(L.concrete, dim('#D3CDBE', j)); sbox(g, 0, len, y0 + H - 0.07, y0 + H, y1 + H - 0.07, y1 + H, -0.18, 0.18, m0, m1, { ends, sb: 0.88 }); break; }
    case B.guard: { g.mat(L.rust, '#A9AFB2', 0.5, 0.4); const p: [number, number][] = [[0.45, 0.04], [0.52, 0.0], [0.58, 0.04], [0.64, 0.0], [0.7, 0.04]]; for (let a = 0; a < 4; a++) g.quad([0, y0 + p[a][0], p[a][1]], [len, y1 + p[a][0], p[a][1]], [len, y1 + p[a + 1][0], p[a + 1][1]], [0, y0 + p[a + 1][0], p[a + 1][1]], { two: true }); g.mat(L.rust, '#8C9196'); post(g, 0, y0, -0.08, 0.1, 0.72); break; }
    case B.chainlow: { g.mat(L.paint, '#23282A', 0.5, 0.3); g.bar([0, y0 - 0.1, 0], [0, y0 + H, 0], 0.035, 7); g.ball(0, y0 + H + 0.03, 0, 0.055, 0.055, 0.055, 8, 5); const N = lod ? 3 : 8; for (let a = 0; a < N; a++) { const f = (t: number): [number, number, number] => [t * len, at(t * len) + H - 0.05 - Math.sin(t * Math.PI) * 0.2, 0]; g.bar(f(a / N), f((a + 1) / N), 0.014, 4); } break; }
  }
}

// ───────────────────────────────────────────────── gates
export const GATE_H = 2.0;
export function buildGate(g: G, q: GateRec, lod: number) {
  const R = mulberry32(q.s), t1 = R(), t2 = R(), t3 = R(), w = q.w, H = q.h; g.aoH = 0;
  const lo = Math.min(q.ya, q.yb), y = q.y + 0.07;
  g.push().move(q.x, 0, q.z).rotY(q.rot);
  const col = q.k <= 1 || q.k === 4 || q.k === 7 ? pick(OILPAINT.concat(SHEET), t1) : q.k === 8 ? pick(['#4B7457', '#4F7FA8', '#7FA6B8', '#8C9196'], t1) : pick(['#23282A', '#23282A', '#2F4F3E', '#4F3A2C'], t1);
  // posts
  const posts = (xs: number[]) => { for (const x of xs) { const py = x < 0 ? q.ya : q.yb; if (q.k === 3) continue; if (q.k <= 1 && t2 > 0.55) { const br = t3 > 0.5; g.mat(br ? L.brick : L.limestone, br ? '#B0705A' : pick(STONE, t3)); post(g, x, py, 0, 0.4, H + 0.25); g.mat(L.concrete, '#BDB7A8'); g.box(x, py + H + 0.25, 0, 0.52, 0.08, 0.52, { ch: 0.02 }); } else { g.mat(L.paint, dim(col, 0.75), 0.6); post(g, x, py, 0, 0.1, H + 0.12); g.box(x, py + H + 0.12, 0, 0.13, 0.03, 0.13); } } };
  const twin = q.k === 0 || q.k === 1 || q.k === 2 || q.k === 3 || q.k === 6 || q.k === 8;
  const wk = q.k === 1 ? 0.95 : 0, x0 = -w / 2, x1 = w / 2 - wk;
  posts(wk ? [x0, x1, w / 2] : [x0, x1]);
  const leaf = (hx: number, lw: number, dir: number, ang: number, kind: number, wicket = false) => { // hinge at hx, extends dir*lw
    g.push().move(hx, y, 0).rotY(-dir * ang * (dir > 0 ? 1 : 1)); const a = dir > 0 ? 0.03 : -lw + 0.01, b = dir > 0 ? lw - 0.01 : -0.03, cx = (a + b) / 2, W = b - a;
    if (kind === 0) { // welded sheet with frame and ornament
      g.mat(wicket || t2 < 0.7 ? L.paint : L.corrugated, dim(col, 0.98), 0.6); g.box(cx, 0.03, 0, W, H - 0.05, 0.012, { shBot: 0.75 }); if (!lod) {
        g.mat(L.paint, dim(col, 0.8), 0.6); for (const s of [1, -1]) { const z = s * 0.02; for (const h of [0.04, H * 0.5, H - 0.06]) g.box(cx, h, z, W, 0.045, 0.025, { no: s > 0 ? 'z' : 'Z' }); g.box(a + 0.02, 0.03, z, 0.045, H - 0.05, 0.025); g.box(b - 0.02, 0.03, z, 0.045, H - 0.05, 0.025); }
        const orn = Math.floor(t3 * 4); g.mat(L.paint, orn === 3 ? '#C9CCC8' : dim(col, 1.25), 0.55); const z = 0.025, my = H * 0.76, rr = Math.min(W * 0.33, H * 0.17);
        for (const s of [1, -1]) { if (orn === 0) { const p: [number, number, number][] = [[cx - rr, my, s * z], [cx, my + rr, s * z], [cx + rr, my, s * z], [cx, my - rr, s * z]]; g.tube(p, 0.01, 4, true); g.tube(p.map((v) => [cx + (v[0] - cx) * 0.5, my + (v[1] - my) * 0.5, v[2]]), 0.01, 4, true); } else if (orn === 1) { for (let k = 0; k < 6; k++) { const an = (k / 5) * (Math.PI / 2); const ox = dir > 0 ? b : a; g.bar([ox, H * 0.55, s * z], [ox - dir * Math.cos(an) * W * 0.85, H * 0.55 + Math.sin(an) * H * 0.38, s * z], 0.009, 4); } } else if (orn === 2) { for (let k = 0; k < 3; k++) { const p: [number, number, number][] = []; for (let m = 0; m <= 10; m++) p.push([cx + (k - 1) * W * 0.27 + Math.cos(m * 0.628) * W * 0.11, my + Math.sin(m * 0.628) * W * 0.11, s * z]); g.tube(p, 0.008, 4); } } }
        // spikes on top
        if (t1 > 0.4 && !wicket) { g.mat(L.paint, dim(col, 0.8), 0.6); const m = Math.round(W / 0.14); for (let k = 0; k < m; k++) g.bar([a + ((k + 0.5) * W) / m, H - 0.02, 0], [a + ((k + 0.5) * W) / m, H + 0.12, 0], 0.012, 4, 0.002); }
        g.mat(L.paint, '#3A3D40', 0.4, 0.5); g.box(dir > 0 ? b - 0.09 : a + 0.09, 1.0, 0.03, 0.05, 0.12, 0.03); g.box(dir > 0 ? b - 0.09 : a + 0.09, 1.0, -0.03, 0.05, 0.12, 0.03);
      }
    } else if (kind === 2) { // wrought iron
      if (lod) { g.st({ l: L.pickets, c: col, to: 'cut' }); g.quad([a, 0, 0], [b, 0, 0], [b, H, 0], [a, H, 0], { two: true, uv: [0, 0, W, 0, W, 1, 0, 1] }); } else {
        g.mat(L.paint, col, 0.5, 0.3); const m = Math.max(2, Math.round(W / 0.12)), topAt = (x: number) => { const t = dir > 0 ? (x - a) / W : (b - x) / W; return H * (q.k === 3 ? 0.74 + 0.26 * Math.sqrt(Math.max(0, 1 - (1 - t) * (1 - t))) : 0.9 + 0.12 * t * t); };
        g.box(a + 0.02, 0, 0, 0.045, topAt(a), 0.045); g.box(b - 0.02, 0, 0, 0.045, topAt(b), 0.045); for (const h of [0.03, 0.5, H * 0.62]) g.box(cx, h, 0, W, 0.035, 0.03); for (let k = 1; k < m; k++) { const x = a + (k * W) / m; g.bar([x, 0.03, 0], [x, topAt(x), 0], 0.009, 4); if (q.k !== 3) g.bar([x, topAt(x), 0], [x, topAt(x) + 0.1, 0], 0.018, 4, 0.002); } for (let k = 0; k < 10; k++) { const xa = a + (k * W) / 10, xb = a + ((k + 1) * W) / 10; g.bar([xa, topAt(xa) - 0.02, 0], [xb, topAt(xb) - 0.02, 0], 0.014, 4); }
        for (const s of [-1, 1]) { const p: [number, number, number][] = []; for (let m2 = 0; m2 <= 14; m2++) { const an = m2 * 0.55, rr = 0.15 * (1 - m2 / 18); p.push([cx + s * (W * 0.22) + s * Math.cos(an) * rr, H * 0.42 + Math.sin(an) * rr, 0]); } g.tube(p, 0.009, 4); } g.mat(L.paint, dim(col, 1.1), 0.55); g.box(cx, 0.05, 0, W * 0.98, 0.44, 0.008); }
    } else { // pipe frame with mesh / bars
      g.mat(L.paint, col, 0.6); for (const x of [a, b]) g.bar([x, 0, 0], [x, H, 0], 0.024, 5); for (const h of [0.05, H]) g.bar([a, h, 0], [b, h, 0], 0.024, 5); if (kind === 8 && !lod) { for (let k = 0; k < 5; k++) { const an = ((k + 0.5) / 5) * (Math.PI / 2), ox = dir > 0 ? b : a; g.bar([ox, 0.05, 0], [Math.max(a, Math.min(b, ox - dir * Math.cos(an) * W * 1.1)), Math.min(H, 0.05 + Math.sin(an) * H * 1.05), 0], 0.013, 4); } } else g.bar([a, 0.05, 0], [b, H, 0], 0.014, 4); g.st({ l: L.chain, c: '#A9AEAA', to: 'cut' }); g.quad([a, 0.05, 0], [b, 0.05, 0], [b, H, 0], [a, H, 0], { two: true });
    }
    g.pop();
  };
  const kind = q.k <= 1 || q.k === 4 || q.k === 7 ? 0 : q.k === 2 || q.k === 3 || q.k === 5 ? 2 : q.k;
  const A = q.open * 1.45;
  if (twin) { const lw = (x1 - x0) / 2; leaf(x0, lw, 1, A, kind); leaf(x1, lw, -1, q.open > 0.5 ? A * 0.92 : 0, kind); if (wk) leaf(w / 2, wk, -1, 0.5 * (t3 > 0.7 ? 1 : 0), 0, true); }
  else if (q.k === 7) { const ox = q.open > 0.5 ? w * 0.92 : 0; g.push().move(ox, y, -0.12); g.mat(L.corrugated, dim(col, 1), 0.6); g.box(0, 0.06, 0, w + 0.2, H - 0.1, 0.03, { shBot: 0.78 }); g.mat(L.paint, dim(col, 0.75)); for (const h of [0.02, H - 0.05]) g.box(0, h, 0, w + 0.24, 0.07, 0.06); g.pop(); }
  else leaf(x0, w, 1, q.open * 1.2, kind, true);
  if (!lod && q.num && q.k !== 3) { g.push().move(wk ? w / 2 - wk / 2 : x0 + w * 0.25, y, 0); if (q.open < 0.2) g.text([0, H * 0.82, 0.045], 0.3, 0.2, q.num, 'house_number'); g.pop(); }
  if (!lod && q.note && q.open < 0.2) g.text([wk ? w / 2 - wk / 2 : x0 + w * 0.3, y + H * 0.58, 0.045], 0.46, 0.2, q.note, 'label');
  void lo; g.pop();
}
