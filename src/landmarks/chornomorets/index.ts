// Стадіон «Чорноморець» (2011): a white bowl let into the slope of Shevchenko park, blue and black seats, translucent canopy.
// Outer ring and the well of the pitch are OSM r6530889 (rounded rectangles, height 31), pitch w352967267, sectors as mapped (four on a short side, six on a long one,
// one round each corner). World-aligned frame round the middle of the pitch, y = 0 the grass, 42.6 m above the sea: level with the park behind the south stand.
import * as THREE from 'three';
import type { GameContext, StaticShape, SurfacePatch } from '@/core/api';
import { Frame, Mason, type LandmarkModule, type V2, type V3 } from '@/systems/landmarks/kit';
import { rngFor } from '@/shared/rng';
import { House, assemble, nextFrame, slice, step } from '../hist_lib/lib';

const CX = 1107.2, CZ = 849.4, GY = 42.6, BASE = -7;
const WHITE = 0xf2f1ec, STEEL = 0xe4e8ea, CONC = 0xb9b8b2, BLUE = 0x1f55b5, BLACK = 0x23262c, GLASS = 0x31465a;
interface RR { x: number; z: number; a: number; b: number; r: number }
const IN: RR = { x: 0, z: 0, a: 44.4, b: 63.6, r: 10 }, OUT: RR = { x: 0.7, z: 4.5, a: 83.9, b: 101.3, r: 50 };
/** breakpoints round the bowl: side 0 south, 1 west, 2 north, 3 east; q along a side (0..1) or a corner (0..1) */
interface Seg { p0: [number, number, boolean]; p1: [number, number, boolean]; aisle: boolean; gate?: boolean; sector: number; side: number; corner: boolean }
const at = (R: RR, side: number, q: number, corner: boolean): V2 => {
  const horiz = side % 2 === 0, L = (horiz ? R.a : R.b) - R.r, D = horiz ? R.b : R.a, dir = (a: number): V2 => [Math.sin(a), Math.cos(a)], a0 = (-side * Math.PI) / 2, n = dir(a0), t: V2 = [-n[1], n[0]];
  if (!corner) { const s = -L + 2 * L * q; return [R.x + n[0] * D + t[0] * s, R.z + n[1] * D + t[1] * s]; }
  const a = a0 - (q * Math.PI) / 2, d = dir(a), c: V2 = [n[0] * (D - R.r) + t[0] * L, n[1] * (D - R.r) + t[1] * L]; return [R.x + c[0] + d[0] * R.r, R.z + c[1] + d[1] * R.r];
};
const P = (p: [number, number, boolean], t: number): V2 => { const i = at(IN, ...p), o = at(OUT, ...p); return [i[0] + (o[0] - i[0]) * t, i[1] + (o[1] - i[1]) * t]; };
const SEGS: Seg[] = (() => {
  const s: Seg[] = []; let sector = 0; const add = (side: number, corner: boolean, qs: number[], aisle: boolean, gate = false) => { for (let i = 0; i < qs.length - 1; i++) s.push({ p0: [side, qs[i], corner], p1: [side, qs[i + 1], corner], aisle, gate, sector, side, corner }); };
  for (let side = 0; side < 4; side++) {
    const L = side % 2 ? 107 : 68.8, n = side % 2 ? 6 : 4, a = 1.15 / L, g = side === 0 ? 2.7 / L : 0;
    for (let k = 0; k < n; k++) { const q0 = k / n, q1 = (k + 1) / n, mid = g && k === n / 2; add(side, false, [q0 + (mid ? g : 0), q0 + (mid ? g : 0) + a], true); add(side, false, [q0 + (mid ? g : 0) + a, q1 - (g && k === n / 2 - 1 ? g : 0)], false); if (g && k === n / 2 - 1) add(side, false, [q1 - g, q1 + g], false, true); sector++; }
    add(side, true, [0, 0.05], true); add(side, true, Array.from({ length: 8 }, (_, i) => 0.05 + (0.95 * i) / 7), false); sector++;
  }
  return s;
})();
/** two tiers: t is the way from the pitch to the outer wall */
const LOW = { t0: 0.035, t1: 0.41, y0: 1.0, y1: 7.6, rows: 18 }, UP = { t0: 0.46, t1: 0.9, y0: 10.9, y1: 21.3, rows: 21 };
/** outer ring, finer than the stands so that the corners read as curves */
const COARSE = SEGS.filter((s, i) => !s.aisle && !(s.corner && i % 2)).flatMap((s) => at(OUT, ...s.p0));
const OUTER = SEGS.flatMap((s) => (s.corner && !s.aisle ? [0, 1 / 3, 2 / 3].flatMap((k) => at(OUT, s.p0[0], s.p0[1] + (s.p1[1] - s.p0[1]) * k, true)) : at(OUT, ...s.p0))), CAN = { t0: 0.36, y0: 26.1, t1: 1.05, y1: 23.6 };

export async function bowl(H: House) {
  const { b, lod } = H; H.trim = WHITE;
  const q = (s: Seg, ta: number, ya: number, tb: number, yb: number) => { const A = P(s.p0, ta), B = P(s.p1, ta), C = P(s.p1, tb), D = P(s.p0, tb); b.quad([A[0], ya, A[1]], [B[0], ya, B[1]], [C[0], yb, C[1]], [D[0], yb, D[1]]); };
  for (const T of [LOW, UP]) { const up = T === UP; for (const s of SEGS) {
    await H.rest(); if (s.gate && !up) continue; const n = lod ? 1 : T.rows, dt = (T.t1 - T.t0) / n, dy = (T.y1 - T.y0) / n;
    // blue sectors, black ones between them, and a black crown on the upper tier
    const dark = (s.sector + (up ? 1 : 0)) % 4 === 3;
    if (lod) { b.mat('hist_seats', dark ? BLACK : BLUE); q(s, T.t0, T.y0, T.t1, T.y1); continue; }
    for (let i = 0; i < n; i++) {
      const t = T.t0 + dt * i, y = T.y0 + dy * i; b.mat('concrete', s.aisle ? 0xd2d0c8 : CONC); q(s, t, y, t + dt, y); q(s, t + dt, y, t + dt, y + dy);
      if (s.aisle) { q(s, t + dt * 0.5, y, t + dt * 0.5, y + dy * 0.5); q(s, t + dt * 0.5, y + dy * 0.5, t + dt, y + dy * 0.5); continue; }
      if (s.gate && i < 3) continue; b.mat('hist_seats', dark || (up && i > n - 4) ? BLACK : BLUE); q(s, t + dt * 0.4, y + 0.4, t + dt * 0.78, y + 0.36); q(s, t + dt * 0.78, y + 0.36, t + dt * 0.92, y + 0.78);
    }
  } }
  for (const s of SEGS) {
    await H.rest(); if (!s.gate) { if (!s.aisle || lod) { b.mat('concrete', WHITE); q(s, 0.02, -0.2, 0.02, 1.75); q(s, 0.02, 1.75, LOW.t0, 1.75); if (!lod) { b.color(CONC); q(s, LOW.t0, 1.75, LOW.t0, 1.0); } } else { b.mat('concrete', 0xd2d0c8); for (let i = 0; i < 3; i++) { q(s, -0.02 + i * 0.018, i * 0.33, -0.02 + i * 0.018, (i + 1) * 0.33); q(s, -0.02 + i * 0.018, (i + 1) * 0.33, -0.002 + i * 0.018, (i + 1) * 0.33); } } }
    // boxes between the tiers
    b.mat('glass', 0); q(s, LOW.t1 + 0.012, LOW.y1 + 0.5, LOW.t1 + 0.012, 10.1); b.mat('concrete', WHITE); q(s, LOW.t1, LOW.y1, LOW.t1 + 0.012, LOW.y1 + 0.5); q(s, 0.4, 10.1, 0.4, 11.75); q(s, 0.4, 11.75, UP.t0, 11.75); if (!lod) { b.color(0x8e9092); const C = P(s.p0, 0.4), D = P(s.p1, 0.4), E = P(s.p1, UP.t0), F = P(s.p0, UP.t0); b.quad([F[0], 10.1, F[1]], [E[0], 10.1, E[1]], [D[0], 10.1, D[1]], [C[0], 10.1, C[1]]); }
    // back of the upper tier
    b.mat('concrete', WHITE); q(s, UP.t1, UP.y1, UP.t1, UP.y1 + 1.2); q(s, UP.t1, UP.y1 + 1.2, 1.0, UP.y1 + 1.2);
  }
  // ── outside: white shell leaning out over a recessed glazed ground floor, open strips between the fins. The south gate stays open.
  const gi = SEGS.findIndex((s) => s.gate), g0 = at(OUT, ...SEGS[gi].p0), ring = lod ? COARSE : OUTER, n = ring.length / 2, go = Array.from({ length: n }, (_, i) => i).find((i) => Math.hypot(ring[i * 2] - g0[0], ring[i * 2 + 1] - g0[1]) < 0.01)!, open: number[] = []; for (let k = 1; k <= n; k++) { const i = (go + k) % n; open.push(ring[i * 2], ring[i * 2 + 1]); }
  // the ring runs so that Mason.sweep puts mouldings outside; `path` is everything but the gate
  const path = open;
  const sw = (pr: V2[]) => b.sweep(pr, path, 0), g = [ring[go * 2], ring[go * 2 + 1], ring[((go + 1) % n) * 2], ring[((go + 1) % n) * 2 + 1]], swG = (pr: V2[]) => b.sweep(pr, g, 0);
  b.mat('concrete', 0x9c9b96); sw([[0.1, BASE], [0.1, 2.6]]); b.mat('hist_panel', WHITE); sw([[0.1, 2.6], [0.5, 2.6], [0.5, 3.0], [-0.9, 3.0]]);
  b.mat('glass').color(0xffdf9e, 0.45); sw([[-0.9, 3.0], [-0.9, 7.2]]);
  for (const f of [sw, swG]) { await H.rest(); b.mat('hist_panel', WHITE); f([[-0.9, 7.2], [1.0, 7.2], [1.45, 11.2], [0.3, 11.2]]); b.mat('glass').color(0xffdf9e, 0.45); f([[0.3, 11.2], [0.5, 14.4]]); b.mat('hist_panel', WHITE); f([[0.5, 14.4], [1.85, 14.4], [2.3, 18.6], [2.35, 21.6], [1.9, 22.5], [0, 22.5]]); if (!lod) { b.mat('hist_panel', BLUE); f([[2.36, 19.2], [2.41, 20.4]]); } }
  // gate frame and passage
  { const s = SEGS[gi], w = (p: [number, number, boolean], flip: boolean, t0: number, t1: number, y0: number, y1: number) => { const A = P(p, t0), B = P(p, t1); flip ? b.quad([A[0], y0, A[1]], [B[0], y0, B[1]], [B[0], y1, B[1]], [A[0], y1, A[1]]) : b.quad([B[0], y0, B[1]], [A[0], y0, A[1]], [A[0], y1, A[1]], [B[0], y1, B[1]]); };
    b.mat('concrete', 0xdad9d3); for (const [p, f] of [[s.p0, true], [s.p1, false]] as const) { w(p, f, 0.02, 0.41, -0.4, 7.6); w(p, f, 0.41, 1.02, -0.4, 7.6); }
    const m = Math.ceil(12); b.mat('tiles', 0xb5b2aa); for (let i = 0; i < m; i++) { const a = i / m, c = (i + 1) / m; q(s, a * 1.03, ramp(a * 1.03), c * 1.03, ramp(c * 1.03)); } b.mat('concrete', 0x9a9b9a); const C = P(s.p0, 0.41), D = P(s.p1, 0.41), E = P(s.p1, 1.02), F = P(s.p0, 1.02); b.quad([F[0], 7.2, F[1]], [E[0], 7.2, E[1]], [D[0], 7.2, D[1]], [C[0], 7.2, C[1]]); }
  // portal: white frame standing before the shell, blue inside
  { const x = (g[0] + g[2]) / 2, z = g[1], w = Math.abs(g[2] - g[0]) / 2; b.at({ x, z }, () => { b.mat('hist_panel', 0xf8f7f3); for (const s of [-1, 1]) b.box(s * (w + 0.1), -1, -0.2, s * (w + 1.3), 9.4, 2.9, 'b'); b.box(-w - 1.3, 7.6, -0.2, w + 1.3, 9.4, 2.9, ''); b.color(BLUE); b.box(-w - 0.1, 7.3, 0, w + 0.1, 7.6, 2.8, ''); }); }
  // fins
  if (!lod) { b.mat('hist_panel', 0xf8f7f3); const m = path.length / 2; for (let i = 0; i < m - 1; i++) { const ax = path[i * 2], az = path[i * 2 + 1], dx = path[i * 2 + 2] - ax, dz = path[i * 2 + 3] - az, L = Math.hypot(dx, dz); if (L < 2 || (i % 2 && L < 4.2)) continue; await H.rest(); const k = Math.max(1, Math.round(L / 4)); for (let j = 0; j < k; j++) { const t = (j + 0.5) / k; b.at({ x: ax + dx * t, z: az + dz * t, ry: Math.atan2(dz, -dx) }, () => { for (const [y0, y1, o0, o1] of [[2.6, 7.3, 0.5, 1.0], [11.1, 14.5, 1.45, 1.85]]) { for (const s of [-1, 1]) { const c: V3[] = [[s * 0.14, y0, -0.9], [s * 0.14, y0, o0], [s * 0.14, y1, o1], [s * 0.14, y1, -0.9]]; if (s > 0) c.reverse(); b.quad(c[3], c[2], c[1], c[0]); } b.quad([-0.14, y0, o0], [0.14, y0, o0], [0.14, y1, o1], [-0.14, y1, o1]); } }); } } }
  // canopy steel: radial trusses, ring beams, posts behind the last row
  if (!lod) { b.mat('paint', STEEL); const C = (p: [number, number, boolean], t: number, y: number): V3 => { const v = P(p, t); return [v[0], y, v[1]]; }, yb = (t: number) => CAN.y1 + ((CAN.y0 - CAN.y1) * (CAN.t1 - t)) / (CAN.t1 - CAN.t0);
    for (let i = 0; i < SEGS.length; i++) { const s = SEGS[i]; await H.rest(); const A = P(s.p0, CAN.t0), B = P(s.p1, CAN.t0); b.bar([A[0], yb(CAN.t0) - 0.15, A[1]], [B[0], yb(CAN.t0) - 0.15, B[1]], 0.3, 0.4); const D = P(s.p0, 0.7), E = P(s.p1, 0.7); b.bar([D[0], yb(0.7) - 0.12, D[1]], [E[0], yb(0.7) - 0.12, E[1]], 0.16);
      if (s.aisle || s.corner || s.gate) { const p = s.p0; if (s.corner && i % 2) continue; b.bar(C(p, CAN.t0, yb(CAN.t0) - 0.3), C(p, 1.0, yb(1.0) - 0.35), 0.2, 0.24); b.bar(C(p, CAN.t0 + 0.04, yb(CAN.t0) - 0.5), C(p, 0.93, yb(0.93) - 2.0), 0.14); for (let k = 0; k < 7; k++) { const a = CAN.t0 + 0.04 + (0.53 * k) / 7, c = CAN.t0 + 0.04 + (0.53 * (k + 0.5)) / 7, e = CAN.t0 + 0.04 + (0.53 * (k + 1)) / 7, low = (t: number) => yb(CAN.t0) - 0.5 + ((yb(0.93) - 2 - (yb(CAN.t0) - 0.5)) * (t - CAN.t0 - 0.04)) / (0.93 - CAN.t0 - 0.04); b.bar(C(p, a, low(a)), C(p, c, yb(c) - 0.1), 0.07); b.bar(C(p, c, yb(c) - 0.1), C(p, e, low(e)), 0.07); } b.bar(C(p, 0.93, 22.4), C(p, 0.93, yb(0.93)), 0.26); } }
    b.mat('glass').color(0xfff3d8, 1); for (const s of SEGS) if (!s.corner && !s.aisle && s.side % 2) for (let k = 0; k < 5; k++) { const p: [number, number, boolean] = [s.side, s.p0[1] + ((s.p1[1] - s.p0[1]) * (k + 0.5)) / 5, false], v = P(p, CAN.t0 + 0.01), d = s.side === 1 ? 1 : -1; b.at({ x: v[0], y: yb(CAN.t0) - 0.65, z: v[1], ry: (d * Math.PI) / 2 }, () => b.box(-0.65, -0.3, 0, 0.65, 0.3, 0.22)); } }
  // ── the pitch
  b.mat('hist_turf', 0x8fbf5c); const px = 34, pz = 52.5, bands = lod ? 1 : 14; b.quad([-IN.a - 0.5, -0.03, IN.b + 0.5], [IN.a + 0.5, -0.03, IN.b + 0.5], [IN.a + 0.5, -0.03, -IN.b - 0.5], [-IN.a - 0.5, -0.03, -IN.b - 0.5]); if (lod) return;
  await H.rest(); for (let i = 0; i < bands; i += 2) { const z0 = -pz + (i * 2 * pz) / bands, z1 = z0 + (2 * pz) / bands; b.color(0x79ab4a); b.quad([-px, 0.005, z1], [px, 0.005, z1], [px, 0.005, z0], [-px, 0.005, z0]); }
  b.mat('paint', 0xf4f4ee); const ln = (x0: number, z0: number, x1: number, z1: number) => { const w = 0.07; b.quad([Math.min(x0, x1) - w, 0.03, Math.max(z0, z1) + w], [Math.max(x0, x1) + w, 0.03, Math.max(z0, z1) + w], [Math.max(x0, x1) + w, 0.03, Math.min(z0, z1) - w], [Math.min(x0, x1) - w, 0.03, Math.min(z0, z1) - w]); }, arc = (cz: number, r: number, a0: number, a1: number, k: number) => { for (let i = 0; i < k; i++) { const a = a0 + ((a1 - a0) * i) / k, c = a0 + ((a1 - a0) * (i + 1)) / k, S = (t: number, q2: number): V3 => [Math.sin(t) * q2, 0.03, cz + Math.cos(t) * q2]; b.quad(S(a, r + 0.07), S(c, r + 0.07), S(c, r - 0.07), S(a, r - 0.07)); } };
  ln(-px, pz, px, pz); ln(-px, -pz, px, -pz); ln(-px, -pz, -px, pz); ln(px, -pz, px, pz); ln(-px, 0, px, 0); arc(0, 9.15, 0, Math.PI * 2, 40);
  for (const s of [-1, 1]) { await H.rest(); ln(-20.16, s * (pz - 16.5), 20.16, s * (pz - 16.5)); for (const x of [-20.16, 20.16]) ln(x, s * (pz - 16.5), x, s * pz); ln(-9.16, s * (pz - 5.5), 9.16, s * (pz - 5.5)); for (const x of [-9.16, 9.16]) ln(x, s * (pz - 5.5), x, s * pz); const h = Math.acos(5.5 / 9.15), m = s > 0 ? Math.PI : 0; arc(s * (pz - 11), 9.15, m - h, m + h, 12);
    const z = s * pz, B = z + s * 2; for (const x of [-3.66, 3.66]) { b.bar([x, 0, z], [x, 2.44, z], 0.12); b.bar([x, 2.44, z], [x, 2.44, z + s * 0.9], 0.05); b.bar([x, 2.44, z + s * 0.9], [x, 0, B], 0.05); } b.bar([-3.72, 2.44, z], [3.72, 2.44, z], 0.12); for (let i = 0; i <= 18; i++) { const x = -3.66 + (7.32 * i) / 18; b.bar([x, 2.4, z + s * 0.9], [x, 0, B], 0.015); } for (let j = 0; j < 6; j++) { const t = j / 6; b.bar([-3.66, 2.4 * (1 - t), z + s * (0.9 + 1.1 * t)], [3.66, 2.4 * (1 - t), z + s * (0.9 + 1.1 * t)], 0.015); }
    for (const x of [-px, px]) { b.color(0xf4f4ee); b.bar([x, 0, z], [x, 1.5, z], 0.04); b.color(BLUE); b.quad([x, 1.2, z], [x + 0.4, 1.35, z], [x, 1.5, z], [x, 1.5, z]); b.quad([x, 1.5, z], [x, 1.5, z], [x + 0.4, 1.35, z], [x, 1.2, z]); b.color(0xf4f4ee); } }
  // benches under little glass roofs, western touchline
  for (const z of [-13, 13]) { b.mat('hist_seats', BLUE); b.box(-41.6, 0.4, z - 4, -41.0, 0.5, z + 4); b.box(-41.7, 0.5, z - 4, -41.6, 1.2, z + 4); b.mat('paint', STEEL); for (const s of [-4.2, 0, 4.2]) { b.bar([-42, 0, z + s], [-42, 2.1, z + s], 0.07); b.bar([-42, 2.1, z + s], [-40.3, 2.25, z + s], 0.07); } b.box(-42.05, 0.1, z - 4.2, -42, 2.1, z + 4.2, ''); b.box(-42, 2.12, z - 4.2, -40.3, 2.2, z + 4.2, ''); }
}
/** floor of the south passage: down from the park to the grass */
const ramp = (t: number) => Math.max(0, Math.min(1.95, 0.02 + (t - 0.06) * 2.08));

/** club name for the shell and the scoreboard under the north roof */
function lettering(): THREE.CanvasTexture {
  const c = document.createElement('canvas'); c.width = 2048; c.height = 512; const g = c.getContext('2d')!; g.fillStyle = '#1b4fae'; g.fillRect(0, 0, 2048, 256); g.fillStyle = '#ffffff'; g.textAlign = 'center'; g.textBaseline = 'middle'; g.font = '700 178px "Oswald", "PT Sans Narrow", Arial, sans-serif'; g.fillText('ЧОРНОМОРЕЦЬ', 1024, 138);
  g.fillStyle = '#0b0d12'; g.fillRect(0, 256, 2048, 256); g.fillStyle = '#ffd257'; g.font = '700 92px "PT Sans Narrow", Arial, sans-serif'; g.fillText('ЧОРНОМОРЕЦЬ   2 : 1   ГОСТІ', 1024, 340); g.fillStyle = '#9fc3ff'; g.font = '700 64px "PT Sans Narrow", Arial, sans-serif'; g.fillText('ОДЕСА — ЦЕ МИ!', 1024, 446);
  const t = new THREE.CanvasTexture(c); t.colorSpace = THREE.SRGBColorSpace; t.anisotropy = 8; return t;
}
const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const f = new Frame(CX, GY, CZ, 180), full = new Mason('concrete', WHITE), low = new Mason('concrete', WHITE), rng = rngFor('chornomorets'); await bowl(new House(full, 0, rng)); await nextFrame(); await bowl(new House(low, 1, rng));
    // canopy skin: one translucent sheet, seen from both sides
    await nextFrame(); const skin = () => { const pos: number[] = [], nor: number[] = [], ix: number[] = []; SEGS.forEach((s) => { const k = pos.length / 3; for (const [p, t, y] of [[s.p0, CAN.t0, CAN.y0], [s.p1, CAN.t0, CAN.y0], [s.p1, CAN.t1, CAN.y1], [s.p0, CAN.t1, CAN.y1]] as const) { const v = P(p, t); pos.push(v[0], y, v[1]); nor.push(0, 1, 0); } ix.push(k, k + 1, k + 2, k, k + 2, k + 3); }); const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); g.setIndex(ix); return g; };
    const film = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ color: 0xeef4f6, roughness: 0.35, transparent: true, opacity: 0.62, side: THREE.DoubleSide, depthWrite: false })), roof = new THREE.Mesh(skin(), film); roof.name = 'chornomorets:canopy';
    roof.applyMatrix4(f.matrix); roof.userData.shadow = 'none'; const roofLow = roof.clone();
    const tex = await step('lettering', lettering), mat = ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ map: tex, roughness: 0.6, emissive: 0xffffff, emissiveMap: tex, emissiveIntensity: 0.25 })), sp: number[] = [], su: number[] = [], sn: number[] = [], si: number[] = [];
    const board = (x: number, y: number, z: number, w: number, h: number, ry: number, v0: number) => { const k = sp.length / 3, c = Math.cos(ry), s = Math.sin(ry); for (const [i, j] of [[-1, -1], [1, -1], [1, 1], [-1, 1]]) { sp.push(x + (i * w * c) / 2, y + (j * h) / 2, z - (i * w * s) / 2); sn.push(s, 0, c); su.push((i + 1) / 2, v0 + (j + 1) / 4); } si.push(k, k + 1, k + 2, k, k + 2, k + 3); };
    board(OUT.x, 17.4, OUT.z + OUT.b + 2.55, 24, 3, 0, 0.5); board(OUT.x - OUT.a - 2.55, 17.4, OUT.z, 28, 3.5, -Math.PI / 2, 0.5); board(OUT.x + OUT.a + 2.55, 17.4, OUT.z, 28, 3.5, Math.PI / 2, 0.5); { const v = P([2, 0.5, false], 0.42); board(v[0], 22.6, v[1], 17, 4.25, 0, 0); }
    const bg = new THREE.BufferGeometry(); bg.setAttribute('position', new THREE.Float32BufferAttribute(sp, 3)); bg.setAttribute('normal', new THREE.Float32BufferAttribute(sn, 3)); bg.setAttribute('uv', new THREE.Float32BufferAttribute(su, 2)); bg.setIndex(si); const boards = new THREE.Mesh(bg, mat); boards.name = 'chornomorets:boards'; boards.applyMatrix4(f.matrix); boards.userData.shadow = 'none';
    // shadow: shell, tiers, roof
    await nextFrame(); const tp = performance.now(), p = new Mason('concrete'), pq = (s: Seg, ta: number, ya: number, tb: number, yb: number) => { const A = P(s.p0, ta), B = P(s.p1, ta), C = P(s.p1, tb), D = P(s.p0, tb); p.quad([A[0], ya, A[1]], [B[0], ya, B[1]], [C[0], yb, C[1]], [D[0], yb, D[1]]); };
    for (const s of SEGS) { if (!s.gate) pq(s, LOW.t0, 0.8, LOW.t1, LOW.y1 - 0.3); pq(s, 0.42, 10, UP.t1, UP.y1 - 0.4); pq(s, CAN.t0, CAN.y0 - 0.2, 1, CAN.y1 - 0.2); pq(s, 1, s.gate ? 7.3 : BASE, 1, 22); }
    // walls: the shell, the pitch parapet (open at the aisles) and the passage
    const statics: StaticShape[] = [], surfaces: SurfacePatch[] = [f.surface([-IN.a - 1, -IN.b - 1, IN.a + 1, -IN.b - 1, IN.a + 1, IN.b + 1, -IN.a - 1, IN.b + 1], 0, 0.4, 'grass')];
    for (const s of SEGS) {
      const A = P(s.p0, 1), B = P(s.p1, 1), a = P(s.p0, 0.02), c = P(s.p1, 0.02); if (s.gate) { for (const q of [s.p0, s.p1]) { const u = P(q, 0.03), v = P(q, 1.02); statics.push(f.segment(u[0], u[1], v[0], v[1], 0.3, -1, 7)); } const r = [P(s.p0, -0.01), P(s.p1, -0.01), P(s.p1, 1.06), P(s.p0, 1.06)].flat(); surfaces.push(f.surface(r, (_x, z) => ramp((z - IN.b) / (OUT.z + OUT.b - IN.b)), 0.5, 'tiles')); continue; }
      statics.push(f.segment(A[0], A[1], B[0], B[1], 0.8, BASE, 22)); if (!s.aisle) statics.push(f.segment(a[0], a[1], c[0], c[1], 0.25, -0.5, 1.85));
      const i0 = P(s.p0, 0), i1 = P(s.p1, 0), o0 = P(s.p0, 1), o1 = P(s.p1, 1), mx = (i0[0] + i1[0]) / 2, mz = (i0[1] + i1[1]) / 2, dx = (o0[0] + o1[0]) / 2 - mx, dz = (o0[1] + o1[1]) / 2 - mz, D = dx * dx + dz * dz, T = LOW, st = (T.t1 - T.t0) / T.rows;
      surfaces.push(f.surface([P(s.p0, -0.02), P(s.p1, -0.02), P(s.p1, T.t1), P(s.p0, T.t1)].flat(), (x, z) => { const t = ((x - mx) * dx + (z - mz) * dz) / D; return t < T.t0 ? Math.max(0, Math.min(3, Math.floor((t + 0.02) / 0.018) + 1)) * 0.33 : T.y0 + Math.min(T.rows - 1, Math.floor((t - T.t0) / st)) * ((T.y1 - T.y0) / T.rows); }, 0.6, 'concrete'));
      const e = P(s.p0, T.t1), h = P(s.p1, T.t1); statics.push(f.segment(e[0], e[1], h[0], h[1], 0.3, 5, 11));
    }
    slice(performance.now() - tp, 'stadium collision');
    const L = (x: number, y: number, z: number, i: number, r: number, kind = 'bulb') => ({ x, y, z, color: 0xf4f2ff, range: r, intensity: i, kind });
    const R = await assemble(ctx, { id: 'chornomorets', f, full, low, proxy: p, extra: [roof, boards], statics, surfaces, lamps: [L(-30, 22, -28, 1.4, 60), L(30, 22, -28, 1.4, 60), L(-30, 22, 28, 1.4, 60), L(30, 22, 28, 1.4, 60), L(-1.2, 6.9, 107.6, 1, 14, 'bulb'), L(2.6, 6.9, 107.6, 1, 14, 'bulb')],
      signs: [{ t: 'Стадіон «Чорноморець»\nВхід', style: 'plaque', x: OUT.x, y: 8.5, z: OUT.z + OUT.b + 2.93, h: 0.95 }], done: () => { tex.dispose(); mat.dispose(); film.dispose(); } });
    R.low?.add(roofLow); return R;
  },
};
export default mod;
