// Hulls and ships. Local space: +X = bow, y = 0 waterline, +Z = starboard.
import { MB, type V3 } from './mesh';
import { rngFor } from '@/shared/rng';
import { windows, winColor, CONTAINER_COLORS } from './models';
import type { Inst } from './mats';
import type { Lamp } from '@/systems/atmosphere/api';

const DARKRUB = 0x1f2022;
export interface HullOpt { L: number; B: number; D: number; draft?: number; sheer?: number; rake?: number; full?: number; stern?: number; hull: number; boot?: number; deck?: number; stripe?: number; bulwark?: number; flare?: number; n?: number; levels?: number }
/** returns the deck outline half-breadth function */
export function hull(m: MB, o: HullOpt) {
  const { L, B, D } = o, d = o.draft ?? 2.5, sheer = o.sheer ?? D * 0.35, rake = o.rake ?? D * 0.7, tb = o.full ?? 0.78, ts = o.stern ?? 0.14, n = o.n ?? 26, bw = o.bulwark ?? 1.1, fl = o.flare ?? 1;
  const sh = (t: number) => (t > 0.7 ? sheer * ((t - 0.7) / 0.3) ** 2 : t < 0.12 ? sheer * 0.25 * ((0.12 - t) / 0.12) ** 2 : 0);
  // half breadth at station t (0 stern … 1 bow) and height fraction h (0 = waterline … 1 = deck edge; negative below)
  const half = (t: number, h: number) => {
    let k = 1;
    if (t > tb) { const s = (t - tb) / (1 - tb), p = 1.7 + 1.9 * fl * Math.max(0, h); k *= Math.max(0, 1 - s ** p); }
    if (t < ts) { const s = (ts - t) / ts, amt = h >= 1 ? 0.12 : 0.12 + 0.55 * (1 - Math.max(0, h)); k *= 1 - amt * s * s; }
    if (h < 0) k *= 1 + h * 0.12;
    return Math.max(0.03, k * B / 2);
  };
  const X = (t: number, h: number) => -L / 2 + t * L + (t > 0.8 ? rake * Math.max(-0.3, h) * ((t - 0.8) / 0.2) ** 2 : 0) - (t > 0.8 ? rake * 0.6 * ((t - 0.8) / 0.2) ** 2 : 0);
  const st: number[] = []; for (let i = 0; i <= n; i++) { const u = i / n; st.push(u < 0.5 ? u : 0.5 + (1 - (1 - (u - 0.5) * 2) ** 1.6) * 0.5); }
  const Y = (t: number, h: number) => (h < 0 ? h * d : h * (D + sh(t)));
  const lay = (hs: number[], col: number, sg: number) => { m.color(col); m.loft(st.map((t) => hs.map((h) => [X(t, h), Y(t, h), sg * half(t, h)] as V3)), undefined, sg > 0 ? false : true); };
  const bootH = Math.min(0.75, D * 0.24) / D, sw = 0.45 / D;
  m.mat('paint');
  for (const sg of [1, -1]) {
    // loft winding: stations run aft→fwd (+X), rows run up (+Y): x × y = +z, i.e. starboard is the front face
    lay([-1, -0.4, 0, bootH], o.boot ?? 0x8b3a2f, sg);
    if (o.stripe !== undefined) { lay([bootH, 0.5, 0.86 - sw * 0], o.hull, sg); lay([0.86, 0.94], o.stripe, sg); lay([0.94, 1], o.hull, sg); }
    else lay([bootH, 0.4, 0.75, 1], o.hull, sg);
    // bulwark
    m.color(o.hull); m.loft(st.map((t) => [[X(t, 1), Y(t, 1), sg * half(t, 1)], [X(t, 1), Y(t, 1) + bw, sg * half(t, 1)]] as V3[]), undefined, sg < 0);
    m.color(o.hull, 0.8); m.loft(st.map((t) => [[X(t, 1), Y(t, 1), sg * half(t, 1) * 0.985], [X(t, 1), Y(t, 1) + bw, sg * half(t, 1) * 0.985]] as V3[]), undefined, sg > 0);
    // transom
    m.color(o.hull); const hs = [-0.3, 0, 0.5, 1]; for (let k = 0; k < 3; k++) { const a = half(0, hs[k]) * sg, b = half(0, hs[k + 1]) * sg, q: [V3, V3, V3, V3] = [[X(0, hs[k]), Y(0, hs[k]), 0], [X(0, hs[k]), Y(0, hs[k]), a], [X(0, hs[k + 1]), Y(0, hs[k + 1]), b], [X(0, hs[k + 1]), Y(0, hs[k + 1]), 0]]; sg > 0 ? m.quad(q[0], q[1], q[2], q[3]) : m.quad(q[1], q[0], q[3], q[2]); }
  }
  // deck
  m.color(o.deck ?? 0x7a5a48);
  for (let i = 0; i < st.length - 1; i++) { const a = st[i], b = st[i + 1]; m.quad([X(a, 1), Y(a, 1), half(a, 1)], [X(b, 1), Y(b, 1), half(b, 1)], [X(b, 1), Y(b, 1), -half(b, 1)], [X(a, 1), Y(a, 1), -half(a, 1)]); }
  return { half: (x: number) => half((x + L / 2) / L, 1), deckY: (x: number) => Y((x + L / 2) / L, 1), side: (x: number, h: number) => half((x + L / 2) / L, h) };
}

/** white superstructure tier with a window band all round. x0..x1, half width hw */
function tier(m: MB, x0: number, x1: number, hw: number, y: number, h: number, seed: number, o: { col?: number; w?: number; wh?: number; gap?: number; lit?: number; roof?: number; over?: number; front?: number; low?: boolean } = {}) {
  const r = rngFor('tier', seed), cx = (x0 + x1) / 2, c = o.col ?? 0xf1efe8, fr = o.front ?? 0;
  m.mat('paint', c); const R = [x0, -hw, x0, hw, x1 - fr, hw, x1, hw * 0.55, x1, -hw * 0.55, x1 - fr, -hw]; m.prism(R, y, y + h, { ao: 0.86, top: false });
  const ov = o.over ?? 0.5; m.color(o.roof ?? 0xd8d6cc); m.prism([x0 - ov, -hw - ov, x0 - ov, hw + ov, x1 - fr + ov, hw + ov, x1 + ov, hw * 0.55 + ov * 0.6, x1 + ov, -hw * 0.55 - ov * 0.6, x1 - fr + ov, -hw - ov], y + h - 0.12, y + h + 0.1, { bottom: true });
  const wo = { w: (o.w ?? 1.1) * (o.low ? 2.4 : 1), h: o.wh ?? 1, gap: (o.gap ?? 0.9) * (o.low ? 2.4 : 1), lit: o.lit ?? 0.55, rng: r, margin: 1 }, wy = y + h * 0.42;
  windows(m, x0, hw, x1 - fr, hw, wy, wo); windows(m, x1 - fr, -hw, x0, -hw, wy, wo);
  windows(m, x1, hw * 0.55, x1, -hw * 0.55, wy, wo); windows(m, x0, -hw, x0, hw, wy, wo);
  void cx;
}
function navLights(m: MB, x: number, y: number, hw: number) { m.mat('glow', 0xff2a18, 0.8).box(x, y, -hw, 0.5, 0.4, 0.2, { bottom: true }); m.color(0x20d060, 0.8).box(x, y, hw, 0.5, 0.4, 0.2, { bottom: true }); }
function lattice(m: MB, x: number, y: number, z: number, h: number, low?: boolean) { m.mat('paint', 0xe6e4da); if (low) m.beam([x, y, z], [x, y + h, z], 0.5); else m.truss([x, y, z], [x, y + h, z], 1.4, 1.4, 0.4, 0.4, Math.round(h / 1.6), 0.12, 0.06); m.box(x, y + h * 0.6, z, 0.3, 0.2, 4, { bottom: true }); m.box(x + 0.5, y + h * 0.75, z, 0.3, 0.3, 2.6, { bottom: true }); }

/** passenger ferry in the manner of the old Black Sea liners: ~150 m, white, blue ribbon, raked blue funnel */
export function cruiseFerry(low = false): { mb: MB; lamps: Lamp[] } {
  const m = new MB(), L = 152, B = 21.5, D = 8.2, lamps: Lamp[] = [], r = rngFor('ferry-ports');
  const hf = hull(m, { L, B, D, draft: 3, sheer: 3.4, rake: 9, full: 0.66, stern: 0.16, hull: 0xf4f2ea, boot: 0x9a3a30, stripe: 0x2a4f86, deck: 0xb08a60, bulwark: 1.15, n: low ? 14 : 40 });
  // portholes, two rows, following the hull
  for (const sg of [1, -1]) for (const [h, st] of [[0.36, 3.1], [0.64, 2.6]] as [number, number][]) for (let x = -L * 0.44; x < L * 0.36; x += low ? st * 3 : st) {
    const z = hf.side(x, h) * sg, z2 = hf.side(x + 1, h) * sg, y = h * D, [c, k] = winColor(r, 0.6), w = low ? 1.2 : 0.42;
    if (low) { m.mat('win', c, k); sg > 0 ? m.quad([x, y - 0.4, z + 0.1], [x + w * 2, y - 0.4, z2 + 0.1], [x + w * 2, y + 0.4, z2 + 0.1], [x, y + 0.4, z + 0.1]) : m.quad([x + w * 2, y - 0.4, z2 - 0.1], [x, y - 0.4, z - 0.1], [x, y + 0.4, z - 0.1], [x + w * 2, y + 0.4, z2 - 0.1]); continue; }
    m.push(x, y, z + sg * 0.05, Math.atan2(z2 - z, 1) * -1, Math.PI / 2 * sg); m.mat('paint', 0xc9c6ba).disc(0, -0.01, 0, w + 0.1, 10); m.mat('win', c, k).disc(0, 0.02, 0, w, 10); m.pop();
  }
  const y0 = D; m.mat('paint');
  // passenger decks
  tier(m, -62, 46, 9.9, y0, 2.9, 1, { w: 1.5, gap: 0.8, lit: 0.8, front: 7, wh: 1.15, low, over: 0.7 });
  tier(m, -56, 41, 9.1, y0 + 3, 2.8, 2, { w: 1.0, gap: 0.9, lit: 0.6, front: 6, low, over: 1.5 });
  tier(m, -48, 37, 7.4, y0 + 5.9, 2.7, 3, { w: 1.0, gap: 1.0, lit: 0.55, front: 5, low, over: 2.0 });
  tier(m, -30, 33, 7.2, y0 + 8.7, 2.7, 4, { w: 1.6, gap: 0.6, lit: 0.75, front: 5, low, over: 0.6 });
  tier(m, 14, 30, 6.4, y0 + 11.5, 2.8, 5, { w: 1.5, gap: 0.25, lit: 0.15, wh: 1.1, front: 3, low, over: 0.5 });
  m.mat('paint', 0xf1efe8); for (const s of [-1, 1]) { m.box(25, y0 + 11.5, s * 8.6, 4, 1.2, 4.6, { bottom: true }); m.box(25, y0 + 13.9, s * 8.6, 4.4, 0.15, 4.8, { bottom: true }); m.mat('win', 0).box(25, y0 + 12.8, s * 8.6, 4, 1, 4.4); m.mat('paint', 0xf1efe8); } // bridge wings
  navLights(m, 25, y0 + 12.3, 11);
  // lifeboats
  for (const s of [-1, 1]) for (let i = 0; i < 6; i++) {
    const x = -38 + i * 12.5, z = s * 10.1, y = y0 + 6.4; m.push(x, y, z);
    m.mat('paint', 0xe07a2c); m.push(0, 1.1, 0, 0, 0, Math.PI / 2); m.lathe(0, 0, [[0.05, -4], [0.9, -3.3], [1.3, -1.8], [1.35, 1.8], [0.9, 3.3], [0.05, 4]], low ? 6 : 10); m.pop(); m.color(0xf2f0e6).box(0, 0.1, 0, 6.6, 0.9, 1.9, { bottom: true });
    if (!low) { m.color(0xe6e4da); for (const dx of [-3, 3]) m.tube([[dx, -0.4, -s * 2.4], [dx, 2.6, -s * 1.8], [dx, 3.1, 0], [dx, 2.2, s * 0.2]], 0.14, 5); }
    m.pop();
  }
  // funnel: raked, blue, gold band
  m.push(-14, y0 + 11.4, 0); const F = (y: number, k: number): V3[] => { const p: V3[] = [], n = low ? 10 : 20; for (let i = 0; i <= n; i++) { const a = i / n * Math.PI * 2; p.push([Math.cos(a) * 5 * k - y * 0.28, y, Math.sin(a) * 2.6 * k]); } return p; };
  for (const [a, b, c] of [[0, 4.6, 0x24487c], [4.6, 6.2, 0xd8a53a], [6.2, 9, 0x24487c], [9, 9.6, 0x1d1f21]] as [number, number, number][]) { m.mat('paint', c); const A = F(a, 1 - a * 0.012), Bq = F(b, 1 - b * 0.012); for (let i = 0; i < A.length - 1; i++) m.quad(A[i + 1], A[i], Bq[i], Bq[i + 1]); } m.color(0x1d1f21); { const T = F(9.55, 0.88); for (let i = 0; i < T.length - 1; i++) m.quad([-2.7, 9.55, 0], [-2.7, 9.55, 0], T[i + 1], T[i]); } m.pop();
  // pool deck, awnings, masts
  m.mat('paint', 0x3b93b4).box(-41, y0 + 5.95, 0, 9, 0.12, 5); m.color(0xf4f2ea).box(-41, y0 + 5.9, 0, 10, 0.12, 6); m.color(0xe9dcc0).box(-52, y0 + 5.9, 0, 6, 2.4, 9);
  lattice(m, 20, y0 + 14.5, 0, 9, low); m.mat('paint', 0xf1efe8).beam([56, D + 1.6, 0], [55, D + 13, 0], 0.4); m.beam([-60, y0 + 3, 0], [-62, y0 + 12, 0], 0.25);
  m.mat('glow', 0xfff0d0).sphere(19.8, y0 + 23.7, 0, 0.3, 6, 4); m.sphere(55, D + 13.2, 0, 0.3, 6, 4);
  if (!low) {
    m.mat('paint', 0xe4e2d8); for (const s of [-1, 1]) { m.railing([-58, s * 10.5, 40, s * 10.5], y0 + 3.0, 1.1, 2.6, 3, 0.05); m.railing([-50, s * 9.3, -36, s * 9.3], y0 + 5.95, 1.1, 2, 3, 0.05); m.railing([-28, s * 7.6, 12, s * 7.6], y0 + 11.5, 1.1, 2, 3, 0.05); }
    m.railing([-49, -9.3, -57, -9.3, -57, 9.3, -49, 9.3], y0 + 5.95, 1.1, 2, 3, 0.05); m.color(0x4c5052); for (const s of [-1, 1]) m.box(60, D + 1.4, s * 2.2, 3, 1, 1.4); m.cyl(66, hf.deckY(66), 0, 0.5, 0.4, 1, 8);
    for (let k = 0; k < 30; k++) { m.color(k % 3 ? 0xf4f2ea : 0x2f6d9a); const x = -47 + (k % 10) * 1.3, z = (k < 15 ? 1 : -1) * (4.4 + (k % 3)); m.box(x, y0 + 6, z, 0.6, 0.35, 1.7); }
  }
  for (const s of [-1, 1]) for (let x = -54; x <= 36; x += 9) { m.mat('glow', 0xffe0b0).box(x, y0 + 2.75, s * 10.3, 0.5, 0.12, 0.3, { bottom: true }); lamps.push({ x, y: y0 + 2.6, z: s * 11.2, color: 0xffdcae, range: 13, intensity: 0.7, kind: 'bulb', size: 0.9 }); }
  // festoon bow–mast–funnel–stern
  const fest: V3[] = [[70, D + 5, 0], [55, D + 13, 0], [20, y0 + 23, 0], [-16, y0 + 21.4, 0], [-61, y0 + 12, 0]]; m.mat('glow', 0xffe2a8);
  for (let i = 0; i < 4; i++) { const n = low ? 6 : 12; for (let k = 0; k < n; k++) { const t = (k + 0.5) / n, q = fest[i], w = fest[i + 1], x = q[0] + (w[0] - q[0]) * t, y = q[1] + (w[1] - q[1]) * t - Math.sin(t * Math.PI) * 1.6; m.box(x, y, 0, 0.24, 0.24, 0.24, { bottom: true }); if (k % 3 === 1) lamps.push({ x, y, z: 0, color: 0xffe2a8, range: 5, intensity: 0.4, kind: 'glow', size: 1.1 }); } }
  return { mb: m, lamps };
}

/** harbour passenger boat (катер) ~ 28 m, two decks with awning */
export function kater(hullCol = 0xf2f0e8, trim = 0x2a5f8f, low = false): MB {
  const m = new MB(), L = 28, B = 6, D = 1.7; hull(m, { L, B, D, draft: 1.2, sheer: 1, rake: 2.6, full: 0.62, stern: 0.12, hull: hullCol, boot: 0x2b6f5a, stripe: trim, deck: 0x9c8a70, bulwark: 0.7, n: low ? 10 : 20 });
  tier(m, -10, 6.5, 2.3, D, 2.2, 21 + trim, { w: 1.2, gap: 0.35, lit: 0.6, front: 1.6, over: 0.35, low, wh: 0.95 }); tier(m, 2.4, 6.2, 1.7, D + 2.3, 2, 22 + trim, { w: 1, gap: 0.25, lit: 0.2, front: 1, over: 0.3, low });
  m.mat('paint', 0xeeeae0); for (const s of [-1, 1]) for (let x = -10; x <= 2; x += 3) m.beam([x, D + 2.3, s * 2.3], [x, D + 4.3, s * 2.3], 0.09); m.mat('matte', trim === 0x2a5f8f ? 0x3f7fae : 0xb8452f).box(-4, D + 4.3, 0, 12.6, 0.1, 5, { bottom: true });
  if (!low) { m.mat('paint', 0xe4e2d8).railing([2, -2.4, -10.2, -2.4, -10.2, 2.4, 2, 2.4], D + 2.3, 1, 1.5, 3, 0.04); m.mat('matte', 0xc9a26b); for (let x = -9; x < 1; x += 1.3) for (const s of [-1, 1]) { m.box(x, D + 2.3, s * 1.2, 0.45, 0.45, 1.6); m.box(x - 0.2, D + 2.7, s * 1.2, 0.08, 0.45, 1.6); } m.mat('paint', 0xe07a2c); for (const s of [-1, 1]) for (const x of [-7, -3]) { m.push(x, D + 2.9, s * 2.5, 0, Math.PI / 2); m.cyl(0, 0, 0, 0.36, 0.36, 0.12, 10, { bottom: true }); m.pop(); } }
  m.mat('paint', 0xeeeae0).beam([3, D + 4.4, 0], [2.6, D + 7.4, 0], 0.14); m.box(2.95, D + 5.5, 0, 0.5, 0.08, 0.5, { bottom: true }); m.box(2.95, D + 5.62, 0, 0.16, 0.14, 1.5, { bottom: true }); if (!low) { m.mat('metal', 0x9aa2a6); for (const [ex, ez] of [[-1, 1.7], [-1, -1.7], [8.6, 0]]) m.tube([[2.62, D + 7.2, 0], [ex, D + (ex > 0 ? 1.1 : 4.4), ez]], 0.012, 3); } m.mat('glow', 0xfff0d0).sphere(2.6, D + 7.5, 0, 0.14, 6, 4); navLights(m, 5, D + 3.4, 1.85); m.mat('glow', 0xffd090, 0.6).box(-4, D + 4.2, 0, 10, 0.05, 0.12, { bottom: true });
  return m;
}
/** harbour tug ~ 30 m */
export function tug(low = false): MB {
  const m = new MB(), L = 29, B = 9, D = 2.6; hull(m, { L, B, D, draft: 1.6, sheer: 1.8, rake: 2, full: 0.6, stern: 0.2, hull: 0x23282c, boot: 0x8b3a2f, deck: 0x5f7f6a, bulwark: 0.9, n: low ? 10 : 18 }); m.mat('paint', DARKRUB).beam([15, D + 1.6, -1.2], [15, D + 1.6, 1.2], 1.1);
  tier(m, -3, 9, 3.2, D, 2.6, 31, { front: 1.5, low, w: 0.6, gap: 1 }); tier(m, 0, 7.6, 2.6, D + 2.7, 2.4, 32, { front: 1.6, low, w: 1.2, gap: 0.2, lit: 0.2 }); m.mat('paint', 0xc8552f).cyl(-1, D + 2.7, 1.8, 0.7, 0.6, 3.4, 10); m.cyl(-1, D + 2.7, -1.8, 0.7, 0.6, 3.4, 10); lattice(m, 1.5, D + 5.2, 0, 6, low); m.mat('paint', 0x55595c).box(-8, D, 0, 2.6, 1.4, 2.4); navLights(m, 6, D + 5.3, 2.7); m.mat('glow', 0xfff0d0).box(-1, D + 5, 0, 0.6, 0.4, 0.6); return m;
}

export interface CargoShip { mb: MB; containers?: Inst[]; lamps: Lamp[]; L: number; B: number; D: number }
function aftHouse(m: MB, x: number, y: number, hw: number, decks: number, funnel: number, seed: number, lamps: Lamp[], low?: boolean) {
  for (let k = 0; k < decks; k++) tier(m, x - 6.5, x + 6.5 - (k > decks - 2 ? 1 : 0), hw * (k ? 0.82 : 1), y + k * 2.75, 2.7, seed + k, { w: 0.8, gap: 1.5, lit: 0.4, low, over: k ? 0.9 : 0.4, wh: 0.9 });
  const t = y + decks * 2.75; tier(m, x - 2.5, x + 5.5, hw * 0.62, t, 2.8, seed + 20, { w: 1.4, gap: 0.2, lit: 0.12, wh: 1.2, low }); m.mat('paint', 0xf1efe8).box(x + 2.5, t, 0, 3.2, 1.2, hw * 2, { bottom: true }); m.box(x + 2.5, t + 2.6, 0, 3.6, 0.15, hw * 2, { bottom: true }); navLights(m, x + 3, t + 0.6, hw);
  m.mat('paint', funnel).box(x - 8.8, y + 2, 0, 4.6, decks * 2.75 + 1, 5.6); m.color(0xf1efe8).box(x - 8.8, y + decks * 2.4, 0, 4.7, 1.5, 5.7, { top: false }); m.color(0x1d1f21).box(x - 8.8, y + decks * 2.75 + 3, 0, 4.7, 0.6, 5.7); for (const z of [-1, 1]) m.cyl(x - 8.8, y + decks * 2.75 + 3.6, z, 0.4, 0.4, 1.4, 8);
  m.mat('paint', 0xe07a2c); for (const s of [-1, 1]) { m.push(x - 3, y + 6.4, s * (hw + 0.4), 0, 0, Math.PI / 2); m.lathe(0, 0, [[0.05, -3.4], [1.1, -2.4], [1.25, 1.6], [0.6, 3.3], [0.05, 3.4]], 8); m.pop(); }
  lattice(m, x + 1.5, t + 2.9, 0, 8, low); m.mat('glow', 0xfff0d0).sphere(x + 1.5, t + 11.2, 0, 0.3, 6, 4);
  for (const s of [-1, 1]) for (let k = 0; k < decks; k += 2) { m.mat('glow', 0xffe0b0).box(x, y + k * 2.75 + 2.5, s * (hw * 0.86), 0.5, 0.2, 0.3, { bottom: true }); lamps.push({ x, y: y + k * 2.75 + 2.4, z: s * (hw + 0.8), color: 0xffe0b0, range: 16, intensity: 0.8, kind: 'bulb', size: 1.4 }); }
  lamps.push({ x: x + 7.5, y: t + 1.5, z: 0, color: 0xfff0d0, range: 34, intensity: 1.2, kind: 'bulb', size: 2 });
}
/** geared bulk carrier */
export function bulker(o: { L?: number; hull?: number; seed?: number; open?: number; low?: boolean; cargo?: number } = {}): CargoShip {
  const m = new MB(), L = o.L ?? 176, B = L * 0.155, D = L * 0.045, low = o.low, lamps: Lamp[] = [], seed = o.seed ?? 1;
  hull(m, { L, B, D, draft: 3.5, sheer: 2.6, rake: 3.5, full: 0.86, stern: 0.12, hull: o.hull ?? 0x2f4a5c, deck: 0x8a4a3c, bulwark: 0.3, n: low ? 14 : 28 });
  const n = 5, x0 = -L * 0.32, x1 = L * 0.42, s = (x1 - x0) / n;
  for (let i = 0; i < n; i++) {
    const cx = x0 + (i + 0.5) * s, hl = s * 0.62, hw = B * 0.58, open = i === (o.open ?? 2); m.mat('paint', 0x7f4436); m.box(cx, D, 0, hl, 1.6, hw, { top: !open });
    if (open) { m.mat('matte', o.cargo ?? 0xc9a24a).box(cx, D + 0.4, 0, hl - 0.6, 0.6, hw - 0.6); m.mat('paint', 0x8c4d3d); for (const e of [-1, 1]) { m.box(cx + e * (hl / 2 + 0.8), D + 0.5, 0, 0.5, 4.4, hw); m.box(cx + e * (hl / 2 + 1.7), D + 0.5, 0, 0.5, 4.4, hw); } }
    else { m.color(0x8c4d3d).box(cx, D + 1.6, 0, hl + 0.5, 0.7, hw + 0.5); if (!low) for (let k = -3; k <= 3; k++) m.box(cx + k * hl / 7, D + 2.3, 0, 0.25, 0.25, hw); }
    if (i < n - 1) { // deck crane
      const kx = x0 + (i + 1) * s, a = [0.25, -0.2, 2.9, 0.1][i]; m.mat('paint', 0xd8a441).cyl(kx, D, 0, 1.3, 1.2, 9, low ? 8 : 12); m.push(kx, D + 9, 0, o.open === undefined ? 0 : a * 0.6); m.box(-0.4, 0, 0, 3.6, 3.6, 2.8, { bottom: true }); m.mat('win', 0).box(1.2, 1.4, 1.1, 0.8, 1.6, 0.9); m.mat('paint', 0xd8a441); if (low) m.beam([1, 1, 0], [s * 0.95, 5.5, 0], 1); else m.truss([1, 1, 0], [s * 0.95, 5.5, 0], 1.8, 0.9, 0.7, 0.6, 6, 0.22, 0.12); m.color(0x2a2c2e).beam([-1, 4.6, 0], [s * 0.95, 5.6, 0], 0.08); m.pop();
      lamps.push({ x: kx, y: D + 9, z: 0, color: 0xffd9a8, range: 26, intensity: 1, kind: 'bulb', size: 1.8 }); m.mat('glow', 0xffe0b0).box(kx, D + 8.6, 1.4, 0.6, 0.3, 0.3); m.box(kx, D + 8.6, -1.4, 0.6, 0.3, 0.3);
    }
  }
  if (!low) { m.mat('paint', 0xe6e4da); for (const sg of [-1, 1]) m.railing([-L * 0.3, sg * (B / 2 - 0.4), L * 0.36, sg * (B / 2 - 0.4)], D, 1.1, 4, 3, 0.05); m.color(0x4c5052); m.box(L * 0.45, D + 1.6, 2, 3, 1.2, 1.6); m.box(L * 0.45, D + 1.6, -2, 3, 1.2, 1.6); }
  aftHouse(m, -L * 0.40, D, B * 0.44, 4, 0x24487c, seed * 100, lamps, low); m.mat('paint', 0xe6e4da).beam([L * 0.46, D + 2, 0], [L * 0.46, D + 12, 0], 0.45); m.mat('glow', 0xfff0d0).sphere(L * 0.46, D + 12.3, 0, 0.3, 6, 4);
  return { mb: m, lamps, L, B, D };
}
/** feeder container ship, deck stacks returned as instances (local coordinates) */
export function boxship(o: { L?: number; hull?: number; seed?: number; low?: boolean } = {}): CargoShip {
  const m = new MB(), L = o.L ?? 208, B = 30, D = 11, low = o.low, lamps: Lamp[] = [], r = rngFor('boxship', o.seed ?? 3), containers: Inst[] = [];
  hull(m, { L, B, D, draft: 4, sheer: 3.6, rake: 7, full: 0.72, stern: 0.12, hull: o.hull ?? 0x27506f, deck: 0x7a4638, bulwark: 0.5, n: low ? 16 : 34, flare: 1.4 });
  aftHouse(m, -L * 0.30, D, B * 0.42, 6, 0x9c3b2e, (o.seed ?? 3) * 100, lamps, low);
  const bays = [-0.44, -0.205, -0.135, -0.065, 0.005, 0.075, 0.145, 0.215, 0.285, 0.355];
  for (const b of bays) {
    const cx = b * L, wide = b > 0.33 ? 7 : b > 0.27 ? 9 : 11, ht = b < -0.4 ? 2 : b > 0.3 ? 2 : 3 + Math.floor(r() * 3); m.mat('paint', 0x6a3b30).box(cx, D, 0, 12.6, 1.8, wide * 2.5 + 0.4);
    for (let i = 0; i < wide; i++) { const h = Math.max(0, ht - Math.floor(r() * 1.6)); for (let k = 0; k < h; k++) containers.push({ x: cx, y: D + 1.85 + k * 2.6, z: (i - (wide - 1) / 2) * 2.5, ry: Math.PI / 2, color: CONTAINER_COLORS[Math.floor(r() * CONTAINER_COLORS.length)] }); }
    m.mat('paint', 0xb9bdbf); if (!low) m.box(cx + 6.9, D, 0, 0.5, 8, wide * 2.5, { ao: 0.8 });
  }
  m.mat('paint', 0xe6e4da).beam([L * 0.45, D + 3, 0], [L * 0.45, D + 14, 0], 0.5); m.mat('glow', 0xfff0d0).sphere(L * 0.45, D + 14.3, 0, 0.3, 6, 4);
  return { mb: m, containers, lamps, L, B, D };
}


/** sailing yacht, 11 m unit; tinted hull stripe by instance colour on the sail cover */
export function yacht(): MB {
  const m = new MB(), L = 11, B = 3.3, D = 1.05; hull(m, { L, B, D, draft: 0.6, sheer: 0.35, rake: 1.3, full: 0.4, stern: 0.3, hull: 0xf4f2ea, boot: 0x2a4d74, deck: 0xd8c39a, bulwark: 0.08, n: 10 });
  m.mat('paint', 0xf4f2ea).prism([-1.2, -1.0, -1.2, 1.0, 1.6, 0.85, 3, 0.2, 3, -0.2, 1.6, -0.85], D, D + 0.5); m.mat('win', 0xffd9a8, 0.25); for (const s of [-1, 1]) m.box(0.3, D + 0.16, s * 0.93, 2, 0.2, 0.06);
  m.mat('paint', 0x9c7a50).box(-3, D - 0.02, 0, 2.6, 0.06, 1.5); m.mat('metal', 0xd4d8da).cyl(0.9, D + 0.4, 0, 0.09, 0.06, 13.6, 6); m.beam([0.9, D + 1.5, 0], [-3.9, D + 1.55, 0], 0.1); for (const y of [5, 9.2]) m.beam([0.9, D + y, -0.75], [0.9, D + y, 0.75], 0.05);
  m.mat('matte', 0xffffff).tube([[0.8, D + 1.72, 0], [-1.5, D + 1.74, 0], [-3.8, D + 1.68, 0]], 0.2, 6, 0.1); // sail cover, tinted
  m.mat('paint', 0x6e7376).beam([0.9, D + 14, 0], [5.6, D + 0.4, 0], 0.03); m.beam([0.9, D + 14, 0], [-5.2, D + 0.2, 0], 0.03); for (const s of [-1, 1]) { m.beam([0.9, D + 13.8, 0], [0.9, D + 9.2, s * 0.75], 0.025); m.beam([0.9, D + 9.2, s * 0.75], [0.7, D, s * 1.5], 0.025); }
  return m;
}
export function motorboat(): MB {
  const m = new MB(), L = 10, B = 3.4, D = 1.2; hull(m, { L, B, D, draft: 0.6, sheer: 0.5, rake: 1.8, full: 0.45, stern: 0.1, hull: 0xf4f2ea, boot: 0x1d1f21, deck: 0xe9e2d0, bulwark: 0.1, n: 10 });
  m.mat('paint', 0xf4f2ea).prism([-1.5, -1.2, -1.5, 1.2, 1.4, 1.05, 2.6, 0.5, 2.6, -0.5, 1.4, -1.05], D, D + 0.95); m.mat('win', 0).prism([-1.3, -1.23, -1.3, 1.23, 1.3, 1.08, 2.45, 0.55, 2.45, -0.55, 1.3, -1.08], D + 0.35, D + 0.8, { top: false }); m.mat('matte', 0xffffff).box(-1.8, D + 2.1, 0, 2.6, 0.08, 2.3, { bottom: true }); m.mat('paint', 0xe8e6de); for (const x of [-3, -0.6]) for (const s of [-1, 1]) m.beam([x, D, s * 1.1], [x, D + 2.1, s * 1.1], 0.06); m.color(0x2a2c2e).box(-5.2, 0.4, 0, 0.6, 1.2, 0.9); return m;
}
