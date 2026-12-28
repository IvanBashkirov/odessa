// Відрада: the 1971 cable car. Two ropes over the trees, 65 small painted cabins that never stop, and the yellow-stone embankment below.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import type { InteractApi, Mountable, PlayerApi } from '@/systems/player/api';
import type { LandmarkModule } from '@/systems/landmarks/api';
import { Site, offset, resample, type P2 } from '@/systems/beach/site';
import { Geo, coarse, PAT, hex, mixc, type RGB } from '@/systems/beach/geo';
import { toGeometry, kitMaterial } from '@/systems/beach/material';
import { Crowd } from '@/systems/beach/batch';
import { pack } from '@/systems/beach/kit';
import { sign, lantern } from '@/systems/beach/props';
import { uvOf } from '@/systems/beach/atlas';
import { rand01 } from '@/shared/rng';

const A: P2 = [1193, 2693], B: P2 = [1616, 2746], LEN = Math.hypot(B[0] - A[0], B[1] - A[1]);
const U: P2 = [(B[0] - A[0]) / LEN, (B[1] - A[1]) / LEN], V: P2 = [-U[1], U[0]]; // V points south (right hand when looking to the sea)
const G = 2.25, YA = 51.55, YB = 9.9, HANG = 3.12, SPEED = 1.18, CABINS = 65, YAW = Math.atan2(U[0], U[1]);
/** along the line, rope height */
const PYLONS: [number, number][] = [[1310, 57.2], [1331, 57.3], [1405, 51.2], [1503, 37.4], [1565, 27.4]];
const COLORS: [RGB, RGB, string, string][] = [[hex('#D9A92C'), hex('#F3EAD2'), 'decal:sun', 'decal:fish'], [hex('#C2392E'), hex('#F3EAD2'), 'decal:crab', 'decal:daisy'], [hex('#2C6FA8'), hex('#F0EBDD'), 'decal:boat', 'decal:gull'], [hex('#3F8A57'), hex('#F3EAD2'), 'decal:daisy', 'decal:cat'], [hex('#D9702E'), hex('#F3EAD2'), 'decal:cat', 'decal:sun'], [hex('#4FA3AE'), hex('#F3EAD2'), 'decal:anchor', 'decal:crab']];

const at = (d: number, o = 0): P2 => [A[0] + U[0] * d + V[0] * o, A[1] + U[1] * d + V[1] * o];
function profile(): (d: number) => number {
  const S: P2[] = [[0, YA + HANG + 0.32], ...PYLONS.map(([x, y]) => [(x - A[0]) / U[0], y] as P2), [LEN, YB + HANG + 0.32]];
  S.splice(1, 0, [9, S[0][1]]); S.splice(S.length - 1, 0, [LEN - 9, S[S.length - 1][1]]);
  const raw = (d: number) => { let i = 0; while (i < S.length - 2 && d > S[i + 1][0]) i++; const [a, ya] = S[i], [b, yb] = S[i + 1], t = Math.min(1, Math.max(0, (d - a) / (b - a))); return ya + (yb - ya) * t - 4 * (b - a) * 0.013 * t * (1 - t); };
  const n = Math.ceil(LEN) + 1, T = new Float32Array(n); for (let i = 0; i < n; i++) { let s = 0; for (let k = -3; k <= 3; k++) s += raw(Math.min(LEN, Math.max(0, i + k * 0.5))); T[i] = s / 7; }
  return (d) => { const q = Math.min(n - 1.001, Math.max(0, d)), i = q | 0; return T[i] + (T[i + 1] - T[i]) * (q - i); };
}

const superR = (w: number, d: number, n = 28): number[] => { const o: number[] = []; for (let i = 0; i < n; i++) { const a = i / n * Math.PI * 2, c = Math.cos(a), s = Math.sin(a), k = 0.42; o.push(Math.sign(c) * Math.pow(Math.abs(c), k) * w / 2, Math.sign(s) * Math.pow(Math.abs(s), k) * d / 2); } return o; };
/** loft of rounded rectangles; inside = facing in */
function loft(g: Geo, rows: [number, number, number][], inside = false, n = 28) {
  const base = g.n; rows.forEach(([y, w, d], j) => { const r = superR(w, d, n), q = rows[Math.min(rows.length - 1, j + 1)], p = rows[Math.max(0, j - 1)], sl = -(q[1] - p[1]) / 2 / Math.max(0.01, q[0] - p[0]); for (let i = 0; i <= n; i++) { const k = i % n, a = i / n * Math.PI * 2, nx = Math.sign(Math.cos(a)) * Math.pow(Math.abs(Math.cos(a)), 1.4), nz = Math.sign(Math.sin(a)) * Math.pow(Math.abs(Math.sin(a)), 1.4), s = inside ? -1 : 1; g.v(r[k * 2], y, r[k * 2 + 1], nx * s, sl * s, nz * s, inside ? 0.8 : 1); } });
  for (let j = 0; j < rows.length - 1; j++) for (let i = 0; i < n; i++) { const a = base + j * (n + 1) + i, b = a + 1, c = a + n + 1, d = c + 1; if (inside) { g.tri(a, b, c); g.tri(b, d, c); } else { g.tri(a, c, b); g.tri(b, c, d); } }
}
/** origin = the grip on the rope, +Z = direction of travel, floor at -HANG */
function cabin(v: number): Geo {
  const g = new Geo(), [c, t, d1, d2] = COLORS[v], f = -HANG, W = 1.28, D = 1.16; const st = hex('#5b6468');
  g.brush(st, { gloss: 0.35, pat: PAT.metal }); g.box(0, -0.12, 0, 0.1, 0.24, 0.5); g.tube([[0, 0, 0], [0, -0.35, 0], [0, -0.9, 0]], 0.036, 7); g.box(0, -0.98, 0, 0.16, 0.12, 0.16); for (const q of [-1, 1]) g.bar(0, -0.5, 0, q * 0.36, -0.93, 0, 0.018, 5);
  g.brush(c, { gloss: 0.5 }); loft(g, [[-1.12, W + 0.1, D + 0.12], [-1.06, W + 0.12, D + 0.14], [-0.98, W * 0.9, D * 0.88], [-0.93, W * 0.45, D * 0.45], [-0.91, 0.02, 0.02]]); // rounded roof
  g.brush(t, { gloss: 0.35 }); g.at(0, 0, 0, 0, () => { const r = superR(W + 0.09, D + 0.11); const m: number[][] = []; for (let i = 0; i < r.length; i += 2) m.push([r[i], -1.12, r[i + 1]]); g.tube(m, 0.022, 5, true); const b = g.n; for (let i = 0; i < 28; i++) g.v(r[i * 2], -1.115, r[i * 2 + 1], 0, -1, 0, 0.75); for (let i = 1; i < 27; i++) g.tri(b, b + i, b + i + 1); });
  g.brush(c, { gloss: 0.5 }); loft(g, [[f + 0.02, W * 0.8, D * 0.78], [f + 0.1, W * 0.93, D * 0.92], [f + 0.26, W, D], [f + 0.92, W, D]]); g.brush(mixc(c, hex('#ffffff'), 0.25), { gloss: 0.2 }); loft(g, [[f + 0.06, W - 0.08, D - 0.08], [f + 0.92, W - 0.07, D - 0.07]], true);
  g.brush(hex('#6f5f4c'), { pat: PAT.wood }); { const r = superR(W * 0.92, D * 0.9), b = g.n; for (let i = 0; i < 28; i++) g.v(r[i * 2], f + 0.1, r[i * 2 + 1], 0, 1, 0, 0.8); for (let i = 1; i < 27; i++) g.tri(b, b + i + 1, b + i); }
  g.brush(t, { gloss: 0.35 }); { const r = superR(W + 0.02, D + 0.02), m: number[][] = [], k: number[][] = []; for (let i = 0; i < r.length; i += 2) { m.push([r[i], f + 0.93, r[i + 1]]); k.push([r[i], f + 0.3, r[i + 1]]); } g.tube(m, 0.03, 6, true); g.tube(k, 0.014, 4, true); }
  for (const x of [-1, 1]) for (const z of [-1, 1]) g.bar(x * (W / 2 - 0.07), f + 0.9, z * (D / 2 - 0.07), x * (W / 2 - 0.05), -1.12, z * (D / 2 - 0.05), 0.02, 6);
  g.brush(hex('#B98E58'), { pat: PAT.wood, gloss: 0.2 }); for (let i = 0; i < 4; i++) g.box(0, f + 0.5, -0.36 + i * 0.1, W - 0.18, 0.03, 0.085); for (let i = 0; i < 3; i++) g.box(0, f + 0.66 + i * 0.12, -0.47 - i * 0.01, W - 0.24, 0.095, 0.03);
  g.brush(st, { gloss: 0.4 }); g.bar(-0.5, f + 1.12, 0.46, 0.5, f + 1.12, 0.46, 0.017, 6); // safety bar
  // painted pictures on every side, a cabin number in the head of the child who waits for "his" cabin
  g.brush([255, 255, 255], { gloss: 0.35 }); const S2 = 0.27; for (const [yw, k, w] of [[0, d1, D / 2], [Math.PI, d1, D / 2], [Math.PI / 2, d2, W / 2], [-Math.PI / 2, d2, W / 2]] as const) g.at(0, f + 0.6, 0, yw, () => g.quad([-S2, -S2, w + 0.008], [S2, -S2, w + 0.008], [S2, S2, w + 0.008], [-S2, S2, w + 0.008], false, uvOf(k)));
  return g;
}
function cabinLow(v: number): Geo { const g = new Geo(), [c, t] = COLORS[v], f = -HANG; g.brush(c); g.box(0, f, 0, 1.25, 0.92, 1.12); g.box(0, -1.14, 0, 1.36, 0.16, 1.24); g.brush(t); g.box(0, f + 0.9, 0, 1.29, 0.06, 1.16, { skip: 'b' }); for (const x of [-1, 1]) g.box(x * 0.56, f + 0.9, 0, 0.05, 1.1, 0.9, { skip: 'tb' }); g.brush(hex('#5b6468')); g.box(0, -1, 0, 0.07, 1, 0.07, { skip: 'tb' }); return g; }

function pylon(g: Geo, x: number, z: number, y0: number, yr: number) {
  const H = yr - y0 - 0.35, wb = Math.min(2.3, 1.1 + H * 0.09), wt = 0.62, n = Math.max(3, Math.round(H / 2.3)); const c = hex('#8FA9A6'), cd = hex('#7C9692');
  g.at(x, y0, z, YAW, () => {
    g.brush(hex('#A8A294'), { pat: PAT.plaster }); for (const p of [-1, 1]) for (const q of [-1, 1]) g.box(p * wb / 2, -1.6, q * wb / 2, 0.7, 2.0, 0.7);
    const w = (t: number) => (wb + (wt - wb) * t) / 2; g.brush(c, { pat: PAT.metal, gloss: 0.2 });
    for (const p of [-1, 1]) for (const q of [-1, 1]) g.bar(p * w(0), 0.2, q * w(0), p * w(1), H, q * w(1), 0.06, 4);
    g.brush(cd, { pat: PAT.metal, gloss: 0.2 });
    for (let i = 0; i < n; i++) { const t0 = i / n, t1 = (i + 1) / n, a = w(t0), b = w(t1), ya = 0.2 + (H - 0.2) * t0, yb = 0.2 + (H - 0.2) * t1; for (const [px, pz, qx, qz] of [[-1, 1, 1, 1], [1, 1, 1, -1], [1, -1, -1, -1], [-1, -1, -1, 1]]) { g.bar(px * a, ya, pz * a, qx * b, yb, qz * b, 0.028, 3); g.bar(qx * a, ya, qz * a, px * b, yb, pz * b, 0.028, 3); g.bar(px * b, yb, pz * b, qx * b, yb, qz * b, 0.034, 3); } }
    // crossarm and sheave trains; note local +X points NORTH of the line here, symmetric anyway
    g.brush(c, { pat: PAT.metal, gloss: 0.2 }); for (const q of [-0.26, 0.26]) { g.bar(-G - 0.2, H + 0.75, q, G + 0.2, H + 0.75, q, 0.055, 4); g.bar(-G, H + 0.75, q, 0, H + 1.5, q, 0.035, 4); g.bar(G, H + 0.75, q, 0, H + 1.5, q, 0.035, 4); g.bar(-wt / 2, H, q, -wt / 2, H + 0.75, q, 0.05, 4); g.bar(wt / 2, H, q, wt / 2, H + 0.75, q, 0.05, 4); }
    for (const s of [-1, 1]) { const X = s * G; g.brush(c, { pat: PAT.metal, gloss: 0.2 }); g.box(X - s * 0.17, H + 0.28, 0, 0.06, 0.55, 1.5); g.brush(hex('#3b4245'), { gloss: 0.4 }); for (const k of [-0.6, -0.2, 0.2, 0.6]) g.at(X - s * 0.1, H + 0.18, k, 0, () => g.at(0, 0, 0, 0, () => g.cyl(0, 0, 0, 0.17, 0.06, 12), 0, -Math.PI / 2 * s)); }
    g.brush(cd, { gloss: 0.2 }); for (let i = 0; i < H / 0.45; i++) { const t = i * 0.45 / H; g.bar(-0.2, 0.4 + i * 0.45, w(t) + 0.03, 0.2, 0.4 + i * 0.45, w(t) + 0.03, 0.012, 3); } // ladder
    g.at(0, 2.1, w(0.15) + 0.06, 0, () => { sign(g, 'notice:hop', 0, 0, 0, 0.8, undefined, { back: false }); });
  });
}
/** station: floor at y, building behind the wheel (dir = -1 upper: behind is inland; +1 lower: behind is the sea) */
function station(s: Site, d: number, dir: 1 | -1, y: number) {
  const [x, z] = at(d), yaw = dir < 0 ? YAW : YAW + Math.PI, H = s.H; // local +Z = where the rope leaves
  s.world((g) => g.at(x, y, z, yaw, () => {
    const L0 = -5.2, L1 = 8.2, W = 5.4; const mid = (L0 + L1) / 2, L = L1 - L0;
    g.brush(hex('#C9C0AE'), { pat: PAT.pave }); g.box(0, -0.35, mid, W * 2, 0.35, L); g.brush(hex('#D8B768'), { pat: PAT.stone }); g.box(0, -5.5, mid, W * 2 - 0.3, 5.15, L - 0.3, { skip: 'tb' });
    // yellow edge where one steps on
    g.brush(hex('#D9B23A')); for (const q of [-1, 1]) g.box(q * (G + 0.95), 0, mid + 1.5, 0.12, 0.012, L - 3.5);
    // canopy: thin folded roof on steel columns
    g.brush(hex('#E9E4D6'), { gloss: 0.2 }); for (const q of [-1, 1]) for (const zz of [L0 + 0.7, mid, L1 - 0.8]) g.cyl(q * (W - 0.35), 0, zz, 0.09, 4.5, 10); const N = 6; for (let i = 0; i < N; i++) { const z0 = L0 - 0.5 + i * (L + 1) / N, dz = (L + 1) / N, h = 0.55; g.brush(i % 2 ? hex('#3E83B5') : hex('#EDE8DA'), { gloss: 0.3 }); for (const f of [0, 1]) { const za = z0 + f * dz / 2, zb = za + dz / 2, ha = f ? h : 0, hb = f ? 0 : h; g.quad([-W, 4.5 + ha, za], [-W, 4.5 + hb, zb], [W, 4.5 + hb, zb], [W, 4.5 + ha, za], true); } }
    g.brush(hex('#2C6FA8'), { gloss: 0.3 }); g.box(0, 4.35, L1 + 0.55, W * 2 + 0.2, 0.22, 0.12); g.box(0, 4.35, L0 - 0.55, W * 2 + 0.2, 0.22, 0.12);
    sign(g, 'menu:cable', 0, 4.6, L1 + 0.66, 5.4); sign(g, 'menu:cable', 0, 4.6, L0 - 0.66, 5.4, undefined, { yaw: Math.PI });
    // wheel frame, motor house, counterweight
    g.brush(hex('#6f8f8c'), { pat: PAT.metal, gloss: 0.25 }); g.cyl(0, 0, 0, 0.16, HANG + 0.9, 12); g.box(0, HANG + 0.62, -1.6, 0.4, 0.28, 3.8); g.box(0, 0, -3.3, 0.4, HANG + 0.7, 0.4); g.brush(hex('#D9702E'), { gloss: 0.4 }); g.box(0, HANG + 0.9, -0.9, 0.8, 0.55, 1.2);
    // operator + tickets
    g.brush(hex('#EDE6D4'), { pat: PAT.plaster }); g.box(-3.9, 0, L0 + 1.4, 2.4, 2.6, 2.2); g.brush(hex('#2C6FA8'), { gloss: 0.3 }); g.box(-3.9, 2.6, L0 + 1.4, 2.7, 0.14, 2.5); g.brush(hex('#FFE2B0'), { glow: 0.6, gloss: 0.7 }); g.box(-3.9, 1.05, L0 + 2.53, 1.3, 0.95, 0.03); g.brush(hex('#C9A25E'), { pat: PAT.wood }); g.box(-3.9, 0.95, L0 + 2.68, 1.5, 0.05, 0.34); sign(g, 'menu:kasa', -3.9, 2.08, L0 + 2.55, 1.6, undefined, { back: false }); g.brush([255, 255, 255]); sign(g, 'notice:hop', -4.95, 1.1, L0 + 2.55, 0.62, undefined, { back: false });
    // rails around
    g.brush(hex('#2C6FA8'), { gloss: 0.35, pat: PAT.metal }); for (const q of [-1, 1]) { for (const h of [0.55, 1.05]) g.bar(q * (W - 0.12), h, L0 + 0.2, q * (W - 0.12), h, L1 - 0.2, 0.024, 6); for (let k = 0; k <= 8; k++) g.bar(q * (W - 0.12), 0, L0 + 0.2 + k * (L - 0.4) / 8, q * (W - 0.12), 1.05, L0 + 0.2 + k * (L - 0.4) / 8, 0.022, 5); }
    g.brush(hex('#B98E58'), { pat: PAT.wood }); for (let i = 0; i < 3; i++) g.box(4.75, 0.45, L0 + 2.6 + 0, 0.4, 0.05, 2.2); g.brush(hex('#444')); for (const k of [-0.9, 0.9]) g.box(4.75, 0, L0 + 2.6 + k, 0.36, 0.45, 0.06);
  }));
  const Rl = (lx: number, lz: number): P2 => [x + lx * Math.cos(yaw) + lz * Math.sin(yaw), z - lx * Math.sin(yaw) + lz * Math.cos(yaw)]; const c = [Rl(-5.4, -5.2), Rl(5.4, -5.2), Rl(5.4, 8.2), Rl(-5.4, 8.2)];
  s.floor(c.flat(), y, 0.5); for (const q of [-1, 1]) { const a = Rl(q * 5.28, -5), b = Rl(q * 5.28, 8); s.statics.push({ kind: 'segment', ax: a[0], az: a[1], bx: b[0], bz: b[1], thickness: 0.1, y0: y - 0.2, y1: y + 1.05, tag: 'landmark' }); } const k = Rl(-3.9, -3.8); s.rect(k[0], k[1], yaw, 2.4, 2.2, y - 0.2, y + 2.7); s.statics.push({ kind: 'circle', x, z, r: 0.3, y0: y, y1: y + 4, tag: 'landmark' });
  for (const lz of [-2, 5]) { const p = Rl(0, lz); s.lamps.push({ x: p[0], y: y + 4.1, z: p[1], kind: 'bulb', color: 0xffe2b0, range: 15, intensity: 0.8 }); }
  void H; return Rl;
}

const mod: LandmarkModule = {
  async build(ctx: GameContext) {
    const s = new Site(ctx, 'otrada', 1420, 2725), H = s.H, rope = profile(), g0 = new THREE.Group();
    // ── ropes, pylons
    await s.breathe();
    s.world((g) => {
      for (const [x, yr] of PYLONS) { const p = at((x - A[0]) / U[0]); const y0 = H(p[0], p[1]); pylon(g, p[0], p[1], y0, yr); s.statics.push({ kind: 'circle', x: p[0], z: p[1], r: 1.1, y0: y0 - 1, y1: yr, tag: 'landmark' }); }
      g.brush(hex('#3a3f42'), { gloss: 0.3 }); for (const o of [-G, G]) { const l: number[][] = [], h: number[][] = []; for (let d = 0; d <= LEN; d += 4) { const p = at(d, o); l.push([p[0], rope(d) + 0.02, p[1]]); h.push([p[0] - V[0] * 0.09 * Math.sign(o), rope(d) + 0.42 * (d > 9 && d < LEN - 9 ? 1 : 0.3), p[1] - V[1] * 0.09 * Math.sign(o)]); } g.tube(l, 0.026, 4); g.tube(h, 0.034, 4); }
    });
    const RA = station(s, 0, -1, YA), RB = station(s, LEN, 1, YB);
    // way in at the top: three steps and the gate; at the bottom two stairs down to the Health Road
    s.world((g) => {
      const p = RA(0, -5.2); g.at(p[0], YA, p[1], YAW + Math.PI, () => { g.brush(hex('#D8B768'), { pat: PAT.stone }); g.box(0, -0.9, 0.8, 4, 0.72, 1.6); });
      for (const zc of [2741, 2752.5]) { const x0 = B[0] + 3.4, x1 = 1637.5, y1 = H(1638.5, zc) + 0.02, n = Math.round((YB - y1) / 0.165), t = (x1 - x0) / n, r = (YB - y1) / n; g.brush(hex('#CFC4AA'), { pat: PAT.stone }); for (let i = 0; i < n; i++) g.box(x0 + (i + 0.5) * t, YB - (i + 1) * r - 1.4, zc, t + 0.02, 1.4, 2.2); g.brush(hex('#2C6FA8'), { gloss: 0.3 }); for (const q of [-1.05, 1.05]) { g.bar(x0, YB + 0.95, zc + q, x1, y1 + 0.95, zc + q, 0.026, 6); for (let k = 0; k <= 6; k++) { const u = k / 6; g.bar(x0 + (x1 - x0) * u, YB + (y1 - YB) * u - 0.1, zc + q, x0 + (x1 - x0) * u, YB + (y1 - YB) * u + 0.95, zc + q, 0.02, 5); } }
        s.floor([x0 - 0.4, zc - 1.1, x1, zc - 1.1, x1, zc + 1.1, x0 - 0.4, zc + 1.1], (x) => YB - Math.min(n, Math.max(0, Math.ceil((x - x0) / t))) * r, 1.4); }
    });
    s.floor([...RA(-2, -5.1), ...RA(2, -5.1), ...RA(2, -6.8), ...RA(-2, -6.8)], YA - 0.18, 0.7);

    // ── the yellow-stone embankment: retaining wall under the slope with blind arches, parapet above the sand, stairs with vases
    await s.breathe();
    const YEL = hex('#D6B25E'), CAP = hex('#E6D6A8');
    s.world((g) => {
      const back = resample([[1634.6, 2596], [1633.6, 2640], [1631.8, 2690], [1630.5, 2730]], 5.6); // landward
      for (let i = 0; i < back.length - 1; i++) { const [ax, az] = back[i], [bx, bz] = back[i + 1], mx = (ax + bx) / 2, mz = (az + bz) / 2, L = Math.hypot(bx - ax, bz - az), y = 3.9, h = 3.3, a = Math.atan2(-(bz - az), bx - ax); // local x along, +z = away...
        g.at(mx, y, mz, a + Math.PI, () => { const f = -1; void f; g.brush(YEL, { pat: PAT.stone }); g.box(0, -0.8, -0.6, L + 0.05, h + 0.8, 1.0); g.brush(YEL, { pat: PAT.stone }); g.box(-L / 2, -0.4, 0.05, 0.7, h + 0.35, 0.6); g.brush(CAP, { pat: PAT.plaster }); g.box(0, h, -0.5, L + 0.1, 0.16, 1.35); g.box(-L / 2, h - 0.05, 0.05, 0.9, 0.24, 0.8); g.brush(mixc(YEL, hex('#8a6a30'), 0.35), { pat: PAT.stone }); g.box(0, 0.1, -0.085, L * 0.52, 1.55, 0.02); g.lathe(0, 0, 0, [0, 0, 0, 0], 3); g.at(0, 1.65, -0.08, 0, () => { const R = L * 0.26; for (let k = 0; k < 10; k++) { const p = k / 10 * Math.PI, q = (k + 1) / 10 * Math.PI; g.quad([0, 0, 0.015], [Math.cos(p) * R, Math.sin(p) * R, 0.015], [Math.cos(q) * R, Math.sin(q) * R, 0.015], [0, 0, 0.015]); } g.brush(CAP, { pat: PAT.stone }); for (let k = 0; k < 9; k++) { const p = (k + 0.5) / 9 * Math.PI; g.at(Math.cos(p) * (R + 0.15), Math.sin(p) * (R + 0.15), 0.03, 0, () => g.box(0, -0.15, 0, R * 0.32, 0.3, 0.09), 0, p - Math.PI / 2); } }); });
        s.statics.push({ kind: 'segment', ax, az, bx, bz, thickness: 1.2, y0: 2, y1: y + h, tag: 'landmark' }); if (i % 3 === 1) s.prop('tBench', mx + 2.0, mz, Math.PI / 2, 0, 0); }
      const front = resample([[1655.5, 2546], [1656.4, 2600], [1657.2, 2660], [1658, 2692], [1659, 2722]], 3.1); // seaward parapet
      const gaps = [2572, 2628, 2688];
      for (let i = 0; i < front.length - 1; i++) { const [ax, az] = front[i], [bx, bz] = front[i + 1], mz = (az + bz) / 2, mx = (ax + bx) / 2, L = Math.hypot(bx - ax, bz - az), a = Math.atan2(-(bz - az), bx - ax), top = 4.0, gap = gaps.some((q) => Math.abs(mz - q) < 1.7);
        g.at(mx, 0, mz, a, () => { g.brush(YEL, { pat: PAT.stone }); g.box(0, 1.3, 0, L + 0.05, top - 1.3, 0.75); if (!gap) { g.box(0, top, 0, L + 0.05, 0.55, 0.42); g.brush(CAP, { pat: PAT.plaster }); g.box(0, top + 0.55, 0, L + 0.08, 0.12, 0.62); if (i % 4 === 0) { g.brush(YEL, { pat: PAT.stone }); g.box(0, top, 0, 0.8, 0.95, 0.8); g.brush(CAP, { pat: PAT.plaster }); g.box(0, top + 0.95, 0, 0.95, 0.12, 0.95); g.lathe(0, top + 1.07, 0, [0.14, 0, 0.12, 0.1, 0.36, 0.42, 0.4, 0.5, 0.33, 0.5, 0, 0.44], 14); g.brush(hex('#C9423A')); for (let k = 0; k < 8; k++) g.sphere(Math.cos(k * 0.8) * 0.2, top + 1.62, Math.sin(k * 0.8) * 0.2, 0.09, 5, 3); } } else { g.brush(CAP, { pat: PAT.plaster }); g.box(0, top - 0.02, 0, L, 0.06, 0.8); } });
        if (!gap) s.statics.push({ kind: 'segment', ax, az, bx, bz, thickness: 0.5, y0: 1.5, y1: top + 0.67, tag: 'landmark' }); }
      for (const zc of gaps) { const x0 = 1656.6, yb = 2.35, n = 11, t = 0.42, r = (4.0 - yb) / n; g.brush(CAP, { pat: PAT.stone }); for (let i = 0; i < n; i++) g.box(x0 + 0.3 + (i + 0.5) * t, 4.0 - (i + 1) * r - 1.2, zc, t + 0.02, 1.2, 3.4); g.brush(YEL, { pat: PAT.stone }); for (const q of [-1.95, 1.95]) g.box(x0 + 0.3 + n * t / 2, 1, zc + q, n * t + 0.5, 2.6, 0.5); s.floor([x0 - 0.6, zc - 1.7, x0 + 0.3 + n * t, zc - 1.7, x0 + 0.3 + n * t, zc + 1.7, x0 - 0.6, zc + 1.7], (x) => 4.0 - Math.min(n, Math.max(0, Math.ceil((x - x0 - 0.3) / t))) * r, 1.2); }
      g.brush(hex('#C9BFAE'), { pat: PAT.pave }); const pv: P2[] = resample([[1652, 2549], [1650.2, 2580], [1646, 2640], [1643, 2690], [1641.5, 2734]], 5); s.band(pv, 2.6, -11 + 5, (p) => H(p[0], p[1]) + 0.1, (p) => H(p[0], p[1]) + 0.1, g);
      // cats of Otrada: their houses stand by the path at (1651, 2777)
      for (const [x, z, a, c] of [[1651, 2777, 1.2, '#D9A92C'], [1652.4, 2778.2, 1.6, '#3E83B5'], [1649.6, 2778.6, 0.8, '#C2392E']] as const) g.at(x, H(x, z), z, a, () => { g.brush(hex('#B98E58'), { pat: PAT.wood }); g.box(0, 0.12, 0, 0.62, 0.42, 0.55); g.brush(hex(c), { gloss: 0.2 }); g.quad([-0.38, 0.52, 0.34], [0, 0.8, 0.34], [0, 0.8, -0.34], [-0.38, 0.52, -0.34], true); g.quad([0, 0.8, 0.34], [0.38, 0.52, 0.34], [0.38, 0.52, -0.34], [0, 0.8, -0.34], true); g.brush(hex('#2a241e')); g.box(0, 0.14, 0.27, 0.24, 0.26, 0.02); g.brush(hex('#B98E58')); for (const q of [-0.25, 0.25]) g.box(q, 0, 0, 0.06, 0.14, 0.5); });
      const c = H(1650.8, 2775.6); g.at(1650.4, c, 2775.4, 2.6, () => { g.brush(hex('#6b5f50')); g.cyl(-0.5, 0, 0, 0.03, 1.2, 6); sign(g, 'notice:cats', -0.5, 0.9, 0.03, 0.7); });
    });
    s.prop('chalk3', 1640.6, 2737.4, Math.PI / 2, 0, 0); s.prop('corn', 1641.5, 2734.8, Math.PI / 2, 0, 0);

    const done = await s.finish(); g0.add(done.object);

    // ── the cabins
    await s.breathe();
    const mat = kitMaterial(ctx), nV = COLORS.length, order = Array.from({ length: CABINS }, (_, i) => (i * 5 + (rand01(i, 71, 5) * 2 | 0)) % nV);
    // one draw object for all 65; each picks its version by distance and casts from a stand-in near by
    const crowd = new Crowd(ctx, 'landmark:otrada-cabins', pack(Object.fromEntries(COLORS.map((_, v) => { const g = cabin(v); return ['c' + v, { lods: [[g, 45], [coarse(g, 0.09), 130], [cabinLow(v), 2600]], shade: coarse(g, 0.13, true), castTo: 130 }]; }))), CABINS); crowd.group.userData.moving = true;
    crowd.set(order.map((v) => ({ type: 'c' + v, x: 0, y: 0, z: 0, yaw: 0 }))); 
    const lowG = new THREE.Group(); if (done.low) lowG.add(done.low);
    { const g = new Geo(); g.brush(hex('#8FA9A6')); const q = new Site(ctx, 'x', 1420, 2725); q.world((k) => { for (const [x, yr] of PYLONS) { const p = at((x - A[0]) / U[0]), y0 = H(p[0], p[1]); k.box(p[0], y0, p[1], 0.7, yr - y0, 0.7); k.at(p[0], yr, p[1], YAW, () => k.box(0, 0, 0, 5, 0.4, 0.5)); } for (const o of [-G, G]) { const l: number[][] = []; for (let d = 0; d <= LEN; d += 14) { const p = at(d, o); l.push([p[0], rope(d), p[1]]); } k.tube(l, 0.04, 3); } k.brush(hex('#EDE8DA')); for (const [d, y] of [[0, YA], [LEN, YB]]) { const p = at(d); k.at(p[0], y, p[1], YAW, () => { k.box(0, 4.5, 0, 10.8, 0.4, 13); k.box(0, -4, 0, 10.6, 4, 12.6); }); } }, g); const m = new THREE.Mesh(toGeometry(g.arrays()), mat); m.position.set(1420, 0, 2725); lowG.add(m); }
    // bullwheels
    const wheelG = new Geo(); wheelG.brush(hex('#D9702E'), { gloss: 0.4 }); { const m: number[][] = []; for (let i = 0; i < 36; i++) m.push([Math.cos(i / 36 * 6.2832) * (G - 0.06), 0.05, Math.sin(i / 36 * 6.2832) * (G - 0.06)]); wheelG.tube(m, 0.075, 6, true); for (let i = 0; i < 8; i++) { const a = i / 8 * 6.2832; wheelG.bar(0, 0.05, 0, Math.cos(a) * G * 0.97, 0.05, Math.sin(a) * G * 0.97, 0.05, 5); } wheelG.cyl(0, -0.15, 0, 0.32, 0.45, 14); }
    const wheels = [0, LEN].map((d) => { const m = new THREE.Mesh(toGeometry(wheelG.arrays()), mat), p = at(d); m.position.set(p[0], rope(d), p[1]); m.userData.moving = true; g0.add(m); return m; });

    // ── motion. Loop: down on the south side (+V), round the lower wheel, up on the north side, round the upper wheel
    await s.breathe();
    const ARC = Math.PI * G, LOOP = 2 * LEN + 2 * ARC; let clock = 0;
    const P = new THREE.Vector3(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), M = new THREE.Matrix4(), ONE = new THREE.Vector3(1, 1, 1);
    /** pose of cabin i: P = grip point, Q = orientation */
    function pose(i: number): number {
      let s0 = (i / CABINS * LOOP + clock * SPEED) % LOOP; let d: number, o: number, yaw: number, free = 1;
      if (s0 < LEN) { d = s0; o = G; yaw = YAW; } else if ((s0 -= LEN) < ARC) { const a = s0 / G; d = LEN + Math.sin(a) * G; o = Math.cos(a) * G; yaw = YAW + a; free = 0; } else if ((s0 -= ARC) < LEN) { d = LEN - s0; o = -G; yaw = YAW + Math.PI; } else { s0 -= LEN; const a = s0 / G; d = -Math.sin(a) * G; o = -Math.cos(a) * G; yaw = YAW + Math.PI + a; free = 0; }
      free *= Math.min(1, Math.max(0.08, Math.min(d, LEN - d) / 26)); const p = at(d, o); P.set(p[0], rope(d), p[1]);
      const h = rand01(i, 7, 5) * 6.2832, t = clock; let pitch = 0.012 * Math.sin(t * 1.35 + h) * free, dy = 0; const down = o > 0 ? 1 : -1;
      for (const [x] of PYLONS) { const since = (d - (x - A[0]) / U[0]) * down; if (since > -0.7 && since < 24) { const k = Math.max(0, since) / SPEED; pitch += 0.055 * Math.exp(-k * 0.22) * Math.sin(k * 1.75); dy += since < 1.4 ? 0.03 * Math.sin((since + 0.7) * 9) : 0; } }
      const wind = ctx.gfx.uniforms.uWind.value as { x: number; y: number }, ws = Math.min(1.6, 0.5 + Math.hypot(wind.x, wind.y) * 0.12);
      const roll = (0.022 * Math.sin(t * 1.21 + h * 2.1) + 0.014 * Math.sin(t * 0.63 + h * 3.7)) * free * ws; P.y += dy; Q.setFromEuler(E.set(pitch, yaw, roll)); return d;
    }
    function write() { for (let i = 0; i < CABINS; i++) { pose(i); crowd.move(i, M.compose(P, Q, ONE)); } crowd.moved(); }

    // ── riding
    await s.breathe();
    const seat = new THREE.Object3D(), rider = new THREE.Object3D(); seat.position.set(0.0, 0.54, -0.2); rider.add(seat); rider.userData.moving = true; g0.add(rider); let riding = -1; // unmarked nodes get their matrix frozen by the landmark loader
    const place = () => { pose(riding); rider.quaternion.copy(Q); rider.position.set(0, -HANG, 0).applyQuaternion(Q).add(P); rider.updateMatrixWorld(true); };
    const platform = (d: number, y: number, R: (a: number, b: number) => P2, k: number, lz: number) => { const p = R(k * (G + 1.7), lz); return { d, pos: new THREE.Vector3(p[0], y, p[1]) }; };
    const ends = [1, -1].flatMap((k) => [0, 3, 6].flatMap((lz) => [platform(0, YA, RA, k, lz), platform(LEN, YB, RB, k, lz)])); // both sides of both platforms
    const nearestEnd = () => { let b = ends[0], bd = 1e9; for (const e of ends) { const q = (P.x - e.pos.x) ** 2 + (P.z - e.pos.z) ** 2; if (q < bd) { bd = q; b = e; } } return b.pos.clone(); };
    const m: Mountable = { kind: 'cablecar', object: rider, seat, front: '+z', pose: 'sit', camera: { distance: 6.5, height: 2.4, firstPerson: new THREE.Vector3(0, 1.32, 0.02) }, speed: SPEED, label: 'Канатна дорога «Відрада»', cannotExitText: 'Не стрибайте! Кабінка сама приїде на станцію — помилуйтеся морем', exitPoint: () => { const d = pose(riding); return d < 9 || d > LEN - 9 ? nearestEnd() : null; }, onExit: () => { riding = -1; }, ref: { system: 'otrada' } };
    const offs: (() => void)[] = []; let dead = false;
    void ctx.when<InteractApi>('interact').then((it) => { if (dead) return; ends.forEach((e, k) => offs.push(it.add({ id: 'cablecar-' + k, position: e.pos, radius: 2.6, action: 'enterExit', label: 'Сісти в кабінку', onUse: () => { let best = -1, bd = 1e9; for (let i = 0; i < CABINS; i++) { pose(i); const q = (P.x - e.pos.x) ** 2 + (P.z - e.pos.z) ** 2; if (q < bd) { bd = q; best = i; } } riding = best; place(); if (!(ctx.player as PlayerApi).mount(m)) riding = -1; } }))); });
    write(); g0.add(crowd.group); let odd = 0;
    return {
      object: g0, low: lowG, collision: done.collision,
      update(dt) { clock += dt; const far = !g0.visible || !g0.parent; const home = far ? lowG : g0; if (crowd.group.parent !== home) home.add(crowd.group); if (!far) { write(); wheels[0].rotation.y = wheels[1].rotation.y = clock * SPEED / G; } else if (lowG.parent && ++odd % 3 === 0) write(); if (riding >= 0) place(); },
      dispose() { dead = true; if (riding >= 0) (ctx.player as PlayerApi).unmount(); for (const f of offs) f(); crowd.dispose(); done.dispose(); for (const r of [g0, lowG]) r.traverse((o) => { const q = o as THREE.InstancedMesh; if (q.isMesh) q.geometry.dispose(); if (q.isInstancedMesh) q.dispose(); }); },
    };
  },
};
void offset; void lantern;
export default mod;
