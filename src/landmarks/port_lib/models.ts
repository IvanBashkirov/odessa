// Cranes, vehicles, wagons, masts, tanks, containers. Every function returns / fills an MB in local coordinates (y = 0 on the quay).
import { MB, type V3 } from './mesh';
import { rngFor, type Rng } from '@/shared/rng';

const W = 0xffffff, DARK = 0x2a2c2e, GREY = 0x8f949a, GLASS = 0x000000;
export const WARM = [0xffc98a, 0xffb870, 0xffd9a8, 0xffe6c4, 0xf2c48a, 0xcfe0ff];
/** vertex colour for a window: 0 = dark */
export function winColor(r: Rng, lit: number, k = 0.85): [number, number] { return r() < lit ? [WARM[Math.floor(r() * WARM.length)], k * (0.45 + r() * 0.55)] : [0x000000, 1]; }

/** a row of windows on a vertical wall from a to b (seen from the side where a is left, b right) */
export function windows(mb: MB, ax: number, az: number, bx: number, bz: number, y: number, o: { w: number; h: number; gap: number; lit: number; rng: Rng; off?: number; frame?: number; margin?: number; key?: string }) {
  const L = Math.hypot(bx - ax, bz - az), ux = (bx - ax) / L, uz = (bz - az) / L, nx = -uz, nz = ux, m = o.margin ?? o.gap;
  const n = Math.max(1, Math.floor((L - 2 * m + o.gap) / (o.w + o.gap))), tot = n * o.w + (n - 1) * o.gap, s0 = (L - tot) / 2, f = o.off ?? 0.04;
  const q = (s0: number, s1: number, y0: number, y1: number, e: number) => mb.quad([ax + ux * s0 + nx * e, y0, az + uz * s0 + nz * e], [ax + ux * s1 + nx * e, y0, az + uz * s1 + nz * e], [ax + ux * s1 + nx * e, y1, az + uz * s1 + nz * e], [ax + ux * s0 + nx * e, y1, az + uz * s0 + nz * e]);
  for (let i = 0; i < n; i++) {
    const s = s0 + i * (o.w + o.gap);
    if (o.frame !== undefined) { mb.mat('paint', o.frame); q(s - 0.1, s + o.w + 0.1, y - 0.1, y + o.h + 0.1, f * 0.5); }
    const [c, k] = winColor(o.rng, o.lit); mb.mat(o.key ?? 'win', c, k); q(s, s + o.w, y, y + o.h, f);
  }
}

// ───────────────────────────────────────── level-luffing portal crane
/** fixed gantry: legs on a 10.5 m rail gauge (rails run along local Z), 12.6 m to the slew ring. White = tinted by instance colour */
export function jibGantry(low = false): MB {
  const m = new MB();
  m.mat('paint', W);
  for (const x of [-5.25, 5.25]) for (const z of [-4.6, 4.6]) {
    m.color(W); m.beam([x, 1.2, z], [x * 0.42, 10.6, z * 0.42], 0.95, 0.95);
    m.color(DARK); m.box(x, 0, z, 0.7, 1.25, 3.4);
    if (!low) { for (const w of [-1, 1]) m.cyl(x, 0.35, z + w, 0.36, 0.36, 0.02, 8); m.color(0xd8b13a).box(x, 1.2, z, 0.95, 0.25, 3.6); }
  }
  m.color(W);
  for (const x of [-4.5, 4.5]) m.box(x, 2.6, 0, 0.7, 0.9, 7.6, { bottom: true });
  for (const z of [-2.2, 2.2]) m.box(0, 9.6, z, 5.4, 1.1, 0.8, { bottom: true });
  for (const x of [-2.4, 2.4]) m.box(x, 9.6, 0, 0.8, 1.1, 5, { bottom: true });
  m.color(0xdadada).cyl(0, 10.4, 0, 2.6, 2.1, 1.6, low ? 8 : 16); m.color(DARK).cyl(0, 12, 0, 2.3, 2.3, 0.6, low ? 8 : 16);
  if (!low) {
    m.color(0xd8b13a); m.beam([4.9, 1.6, -4.2], [2.6, 10.3, 2.0], 0.8, 0.12); // stairs
    m.color(0xe8c24c).railing([4.5, -4.2, 2.2, 2.0], (x) => 1.7 + (4.5 - x) / 2.3 * 8.7, 1, 2.4, 2, 0.05);
    m.color(0x9aa0a4).box(0, 10.72, 0, 6.4, 0.08, 6.4); m.color(0xe8c24c).railing([-3.2, -3.2, 3.2, -3.2, 3.2, 3.2, -3.2, 3.2, -3.2, -3.2], 10.8, 1, 2.2, 2, 0.05);
  }
  return m;
}
/** slewing part; origin = slew ring centre at quay + 12.6 m; boom points to +X. reach 0..1 = luffing position baked in */
export function jibUpper(low = false, reach = 0.55): MB {
  const m = new MB(); m.mat('paint', W);
  const tri = low;
  // platform + machinery house + counterweight
  m.color(0xb9bdbf).box(-1.6, 0, 0, 9.6, 0.5, 4.4, { bottom: true });
  m.color(W).box(-3.4, 0.5, 0, 5.6, 3.3, 3.9, { ao: 0.75 }); m.color(0x777c80).box(-3.4, 3.8, 0, 5.8, 0.18, 4.1);
  m.color(0x5b5f62).box(-6.9, 0.2, 0, 1.4, 2.6, 4.2, { bottom: true });
  // cab
  m.color(W).box(2.6, 0.4, 1.7, 2.3, 2.5, 1.7, { bottom: true });
  m.mat('win', GLASS); m.quad([3.78, 1.2, 2.5], [3.78, 1.2, 0.9], [3.78, 2.7, 0.9], [3.78, 2.7, 2.5]); m.quad([1.7, 1.4, 2.58], [3.7, 1.4, 2.58], [3.7, 2.7, 2.58], [1.7, 2.7, 2.58]);
  m.mat('paint', W);
  // A-frame
  const top: V3 = [-2.6, 13.5, 0];
  for (const z of [-1.6, 1.6]) { m.beam([0.8, 0.5, z], [top[0], top[1], z * 0.35], 0.55); m.beam([-4.8, 3.8, z], [top[0], top[1], z * 0.35], 0.45); }
  m.box(top[0], top[1] - 0.3, 0, 1.2, 0.8, 1.8, { bottom: true });
  if (!low) for (const y of [0.3, 0.6]) m.beam([0.8 + (top[0] - 0.8) * y, 0.5 + 13 * y, -1.6 + 1.04 * y], [0.8 + (top[0] - 0.8) * y, 0.5 + 13 * y, 1.6 - 1.04 * y], 0.3);
  // main boom, horse-head jib, tie (articulated quadrilateral)
  const a = (66 - 28 * reach) * Math.PI / 180, Lb = 25, foot: V3 = [2.2, 0.8, 0], bt: V3 = [foot[0] + Math.cos(a) * Lb, foot[1] + Math.sin(a) * Lb, 0];
  m.truss(foot, bt, 2.8, 1.0, 1.1, 1.3, low ? 5 : 11, 0.3, 0.14, tri);
  const d = (6 - reach * 10) * Math.PI / 180, back: V3 = [bt[0] - Math.cos(d) * 5.6, bt[1] + 1.4 - Math.sin(d) * 5.6, 0], tip: V3 = [bt[0] + Math.cos(d) * 12.5, bt[1] + Math.sin(d) * 12.5 - 0.6, 0];
  m.truss(back, [bt[0], bt[1] + 0.7, 0], 0.9, 0.8, 1.3, 2.2, low ? 2 : 3, 0.24, 0.12, tri); m.truss([bt[0], bt[1] + 0.7, 0], tip, 1.3, 2.2, 0.7, 0.5, low ? 3 : 6, 0.24, 0.12, tri);
  m.beam(top, back, 0.34, 0.5); // tie
  m.beam([-3.0, 9.5, 0], [foot[0] + Math.cos(a) * 9, foot[1] + Math.sin(a) * 9, 0], 0.45, 0.3); // luffing rack
  // ropes + grab
  m.color(DARK); const gy = -4 - reach * 3;
  for (const z of [-0.25, 0.25]) { m.beam([tip[0], tip[1], z], [tip[0], gy + 2, z], 0.07); if (!low) m.beam(tip, [top[0], top[1] + 0.4, z], 0.05); }
  m.color(0x4a4d50).box(tip[0], gy, 0, 1.6, 1.2, 1.9, { bottom: true }); m.box(tip[0], gy + 1.2, 0, 0.7, 0.9, 0.7);
  if (!low) {
    m.color(0xe8c24c).railing([-6.4, 2.2, 3.1, 2.2], 0.5, 1, 2.4, 2, 0.05); m.railing([-6.4, -2.2, 3.1, -2.2], 0.5, 1, 2.4, 2, 0.05);
    m.color(0xd9dcdd).cyl(tip[0], tip[1] - 0.3, 0, 0.6, 0.6, 0.12, 10); m.color(0x6a6e72).box(-3.4, 3.98, 0.8, 1.6, 0.8, 1.2);
  }
  m.mat('glow', 0xffe2b0).box(3.4, 0.05, -1.6, 0.5, 0.25, 0.8, { bottom: true }); m.color(0xff3020, 0.6).sphere(top[0], top[1] + 0.8, 0, 0.22, 6, 4); m.sphere(tip[0], tip[1] + 0.5, 0, 0.22, 6, 4);
  return m;
}
export const JIB_COLORS = [0xd9a441, 0xd9a441, 0xcf9a3c, 0x8f979c, 0x8f979c, 0x5f7f6a, 0x6b8f7a, 0xc7b38a];

// ───────────────────────────────────────── ship-to-shore gantry
/** legs straddle x = 0 (landside) … -30 ; quay edge at +3; boom reaches +X over the ship. rails along Z */
export function stsCrane(low = false): MB {
  const m = new MB(), P = 0xe9ecec, B = 0x2d5f86, zs = [-9, 9], xs = [0, -28]; m.mat('paint', B);
  const Hp = 31, Hb = 36;
  for (const x of xs) for (const z of zs) {
    m.color(B).box(x, 1.4, z, 1.5, 15, 1.7); m.color(P).box(x, 16.4, z, 1.35, Hb - 16.4, 1.5);
    m.color(DARK).box(x, 0, z, 1.1, 1.4, 6.5);
  }
  m.color(B); for (const x of xs) m.box(x, 3, 0, 1.2, 1.8, 18, { bottom: true });
  m.color(P); for (const z of zs) { m.box(-14, 16, z, 27, 1.5, 1.1, { bottom: true }); m.beam([-1, 17, z], [-27, Hp + 3, z], 0.8); m.box(-14, Hb - 0.8, z, 29, 1.6, 1.2, { bottom: true }); }
  for (const x of xs) m.box(x, Hb - 0.6, 0, 1.4, 1.6, 18, { bottom: true });
  // boom girders
  for (const z of [-2.8, 2.8]) { m.color(P).box(5, Hb + 0.6, z, 92, 1.9, 0.9, { bottom: true }); if (!low) m.color(0xe8c24c).railing([-40, z * 1.45, 50, z * 1.45], Hb + 1.2, 1.1, 4.5, 2, 0.06); }
  m.color(P); for (let x = -40; x <= 50; x += low ? 18 : 9) m.box(x, Hb + 1, 0, 0.5, 0.8, 5.6, { bottom: true });
  // A-frame + forestays
  const top = 62; for (const z of [-2.8, 2.8]) {
    m.beam([0, Hb + 2, z * 1.8], [1.5, top, z], 0.95); m.beam([-26, Hb + 2, z], [1.5, top - 0.6, z], 0.6);
    m.beam([1.5, top, z], [24, Hb + 2.4, z], 0.36, 0.5); m.beam([1.5, top, z], [47, Hb + 2.4, z], 0.36, 0.5); if (!low) m.beam([0.6, 48, z * 1.4], [-13, 49, z], 0.4);
  }
  m.box(1.5, top - 0.4, 0, 1, 1.2, 6.4, { bottom: true }); m.box(0.8, 49, 0, 0.8, 0.9, 7.4, { bottom: true });
  // machinery house, trolley, cab, spreader
  m.color(0xd4d8d8).box(-24, Hb + 2.5, 0, 14, 5, 6.6, { ao: 0.8 }); m.color(B).box(-24, Hb + 6.4, 0, 14.1, 0.5, 6.7);
  m.color(0xd98a2b).box(20, Hb - 0.5, 0, 6, 1.2, 5, { bottom: true }); m.color(P).box(16, Hb - 3.4, 1.6, 2.2, 2.6, 2.2, { bottom: true }); m.mat('win', 0).box(16.1, Hb - 3.2, 1.6, 2.3, 1.5, 2.3);
  m.mat('paint', DARK); for (const z of [-3, 3]) for (const x of [19, 21.5]) m.beam([x, Hb - 0.5, z * 0.6], [x, 24, z], 0.07);
  m.color(0xe0b030).box(20.2, 23.2, 0, 1.6, 0.8, 12, { bottom: true }); 
  if (!low) { m.color(0xc9cdcd); for (let k = 0; k < 7; k++) { const y0 = 2 + k * 5, s = k % 2 ? 1 : -1; m.beam([-28 - 1.4, y0, -9 + s * 2.2], [-29.4, y0 + 5, -9 - s * 2.2], 0.9, 0.15); m.box(-29.4, y0 + 5, -9 - s * 2.2, 1.6, 0.1, 1.4); } }
  m.mat('glow', 0xfff0d0); for (let x = -36; x <= 46; x += 11) m.box(x, Hb + 0.2, 2.8, 0.9, 0.35, 0.9, { bottom: true });
  m.color(0xff3020, 0.7).sphere(1.5, top + 1.3, 0, 0.35, 6, 4); m.sphere(50.5, Hb + 3, 0, 0.35, 6, 4);
  return m;
}
/** rubber-tyred / rail-mounted yard gantry; span along X */
export function yardGantry(low = false, span = 23.5): MB {
  const m = new MB(), h = 18.5, P = 0xe2b23c; m.mat('paint', P);
  for (const x of [-span / 2, span / 2]) {
    m.color(DARK).box(x, 0, -4.2, 0.8, 1.5, 3); m.box(x, 0, 4.2, 0.8, 1.5, 3); m.color(P).box(x, 1.4, 0, 0.9, 1, 11.6, { bottom: true });
    for (const z of [-3.4, 3.4]) m.box(x, 2.4, z, 0.8, h - 2.4, 1); m.box(x, h - 1.6, 0, 0.9, 1.2, 6.8, { bottom: true });
  }
  for (const z of [-3.4, 3.4]) m.box(0, h - 0.4, z, span + 1, 1.5, 0.8, { bottom: true });
  m.color(0xd0d4d6).box(span * 0.18, h + 1.1, 0, 5, 1.8, 6); m.color(W).box(span * 0.18 + 3.4, h - 3, 0, 1.8, 2.4, 2, { bottom: true }); m.mat('win', 0).box(span * 0.18 + 3.4, h - 2.8, 0, 1.9, 1.4, 2.1);
  m.mat('paint', DARK); for (const z of [-2.6, 2.6]) m.beam([span * 0.18, h, z], [span * 0.18, 12.6, z], 0.08); m.color(0xc23b2a).box(span * 0.18, 12, 0, 1.4, 0.7, 12, { bottom: true });
  m.color(0x666b6e).box(-span / 2 - 1, 2.4, 0, 1.4, 2.2, 3.2);
  if (!low) { m.color(P).railing([-span / 2, 4, span / 2, 4], h + 1.1, 1, 4, 2, 0.05); m.railing([-span / 2, -4, span / 2, -4], h + 1.1, 1, 4, 2, 0.05); }
  m.mat('glow', 0xfff0d0); for (const x of [-span * 0.3, span * 0.3]) m.box(x, h - 0.7, 3.4, 0.7, 0.3, 0.7, { bottom: true });
  return m;
}

// ───────────────────────────────────────── yard things
/** container, 1 m unit length along Z scaled by the instance: use CONT20 / CONT40 builders. variant 0..3 picks the marking row */
export function container(len: number, variant: number): MB {
  const m = new MB(); m.mat('container', W); const w = 2.44, h = 2.59, x0 = -w / 2, x1 = w / 2, z0 = -len / 2, z1 = len / 2, v0 = 1 - (variant + 1) / 4, v1 = 1 - variant / 4;
  m.quad([x1, 0, z1], [x1, 0, z0], [x1, h, z0], [x1, h, z1], 0.85, 1, [0, v0, 0.8, v1]); m.quad([x0, 0, z0], [x0, 0, z1], [x0, h, z1], [x0, h, z0], 0.85, 1, [0, v0, 0.8, v1]);
  m.quad([x0, 0, z1], [x1, 0, z1], [x1, h, z1], [x0, h, z1], 0.85, 1, [0.8, v0, 0.9, v1]); m.quad([x1, 0, z0], [x0, 0, z0], [x0, h, z0], [x1, h, z0], 0.85, 1, [0.9, v0, 1, v1]);
  m.quad([x0, h, z1], [x1, h, z1], [x1, h, z0], [x0, h, z0], 0.95, 0.95, [0.02, v0 + 0.03, 0.02 + 0.76 * 0.2, v1 - 0.03]);
  return m;
}
export const CONTAINER_COLORS = [0x9c4a34, 0x9c4a34, 0x8a3b2c, 0xa9552f, 0x2f5d86, 0x2a4d74, 0x3a6d98, 0x4a7a5c, 0x3f6a4f, 0xc9c5ba, 0xd6d2c6, 0x8d9296, 0xc98a2e, 0xb9742a, 0x6a3a52, 0x3d8f8f, 0xb8322a];

export function mast(h = 30, low = false): MB {
  const m = new MB(); m.mat('paint', 0xb4b8ba).cyl(0, 0, 0, 0.45, 0.16, h, low ? 5 : 8, { top: false }); m.mat('matte', 0xa8a49a).box(0, 0, 0, 1.4, 0.7, 1.4);
  m.mat('paint', 0x6f7478).cyl(0, h - 0.6, 0, 1.25, 1.25, 0.25, 8, { bottom: true });
  for (let k = 0; k < 6; k++) { const a = k * Math.PI / 3; m.push(Math.cos(a) * 1.35, h - 1.1, Math.sin(a) * 1.35, -a); if (!low) m.mat('paint', 0x55595c).box(0, 0, 0, 0.35, 0.6, 0.8, { bottom: true }); m.mat('glow', 0xffcf98).quad([0.19, 0.02, 0.36], [0.05, -0.02, -0.36], [0.19, 0.52, -0.36], [0.19, 0.52, 0.36]).box(0.1, -0.06, 0, 0.4, 0.05, 0.7, { bottom: true }); m.pop(); }
  return m;
}
export function reachStacker(): MB {
  const m = new MB(); m.mat('paint', W).box(0, 0.9, 0, 2.6, 1.3, 7.6, { bottom: true, ao: 0.7 }); m.color(DARK);
  for (const x of [-1.6, 1.6]) for (const [z, r] of [[-2.6, 0.75], [2.6, 0.85]]) { m.push(x, r, z, 0, 0, Math.PI / 2); m.cyl(0, -0.35, 0, r, r, 0.7, 10, { bottom: true }); m.pop(); }
  m.color(W).box(-0.7, 2.2, 0.6, 1.3, 1.6, 1.8); m.mat('win', 0).box(-0.7, 2.6, 0.6, 1.36, 0.9, 1.86); m.mat('paint', W).beam([0.5, 2.5, -3], [0.5, 6.6, 4.6], 0.7, 0.8, true); m.color(0x55595c).beam([0.5, 5.9, 3.6], [0.5, 7.2, 6.2], 0.5, 0.6, true); m.color(DARK).box(0.5, 5.4, 6.2, 6, 0.4, 1.4, { bottom: true }); m.beam([0.5, 7, 6.2], [0.5, 5.8, 6.2], 0.5);
  return m;
}
/** terminal tractor + skeletal trailer (length 16 m along Z, cab at +Z) */
export function tractor(): MB {
  const m = new MB(); m.mat('paint', W).box(0, 0.7, 5.6, 2.4, 0.7, 4.4, { bottom: true }); m.box(-0.4, 1.4, 6.6, 1.5, 1.6, 1.7); m.mat('win', 0).box(-0.4, 2.0, 6.6, 1.56, 0.8, 1.76);
  m.mat('paint', 0x5a5e61).box(0, 1.05, -1.6, 2.3, 0.35, 12.6, { bottom: true }); m.color(DARK);
  for (const x of [-1, 1]) for (const z of [7, 4.2, -5.4, -6.7]) { m.push(x, 0.5, z, 0, 0, Math.PI / 2); m.cyl(0, -0.25, 0, 0.5, 0.5, 0.5, 8, { bottom: true }); m.pop(); }
  return m;
}
export function bollard(): MB { const m = new MB(); m.mat('paint', 0x33363a).cyl(0, 0, 0, 0.34, 0.24, 0.42, 8, { top: false }); m.lathe(0, 0, [[0.24, 0.42], [0.42, 0.5], [0.42, 0.62], [0.2, 0.7], [0, 0.7]], 8); return m; }

// ───────────────────────────────────────── railway wagons (1520 mm), length along Z
function bogies(m: MB, L: number) {
  m.color(0x33302d); for (const z of [-L / 2 + 2.6, L / 2 - 2.6]) { m.box(0, 0.35, z, 2.0, 0.55, 2.7); for (const dz of [-0.92, 0.92]) for (const x of [-0.76, 0.76]) { m.push(x, 0.475, z + dz, 0, 0, Math.PI / 2); m.cyl(0, -0.07, 0, 0.475, 0.475, 0.14, 10, { bottom: true }); m.pop(); } }
  for (const s of [-1, 1]) { m.box(0, 0.95, s * (L / 2 + 0.35), 0.3, 0.25, 0.7, { bottom: true }); m.box(0, 0.9, s * (L / 2 - 0.05), 2.6, 0.35, 0.3, { bottom: true }); }
}
export function hopperWagon(): MB { // grain hopper
  const m = new MB(), L = 13.4; m.mat('paint'); bogies(m, L); m.color(W);
  const a = 1.5, b = 0.7, y0 = 1.25, y1 = 2.2, y2 = 4.0;
  for (const s of [-1, 1]) {
    m.quad([s * a, y1, s * L / 2], [s * a, y1, -s * L / 2], [s * 1.55, y2, -s * L / 2], [s * 1.55, y2, s * L / 2], 0.8, 1);
    m.quad([s * b, y0, s * L * 0.36], [s * b, y0, -s * L * 0.36], [s * a, y1, -s * L / 2], [s * a, y1, s * L / 2], 0.55, 0.8);
    for (let k = -5; k <= 5; k++) m.box(s * 1.56, y1 - 0.2, k * L / 11, 0.12, 2.0, 0.12);
    m.quad([-s * a, y1, s * L / 2], [s * a, y1, s * L / 2], [s * 1.55, y2, s * L / 2], [-s * 1.55, y2, s * L / 2], 0.8, 1);
  }
  for (let i = 0; i < 6; i++) { const t0 = i / 6 * Math.PI, t1 = (i + 1) / 6 * Math.PI, p = (t: number): [number, number] => [Math.cos(t) * 1.55, y2 + Math.sin(t) * 0.55]; const [xa, ya] = p(t0), [xb, yb] = p(t1); m.quad([xa, ya, L / 2], [xa, ya, -L / 2], [xb, yb, -L / 2], [xb, yb, L / 2]); }
  m.color(0x777b7e).box(0, y2 + 0.55, 0, 0.7, 0.12, L * 0.9); for (let k = 0; k < 4; k++) m.cyl(0, y2 + 0.6, (k - 1.5) * 3, 0.35, 0.35, 0.18, 8); return m;
}
export function tankWagon(): MB {
  const m = new MB(), L = 11.4; m.mat('paint'); bogies(m, L); m.color(0x4a4643).box(0, 1.05, 0, 0.6, 0.4, L, { bottom: true }); m.color(W);
  m.push(0, 2.85, 0, 0, Math.PI / 2); m.lathe(0, 0, [[0, -5.4], [0.9, -5.3], [1.4, -5], [1.5, -4.8], [1.5, 4.8], [1.4, 5], [0.9, 5.3], [0, 5.4]], 14); m.color(0x3c3a38, 1); for (const z of [-3, 3]) m.cyl(0, z - 0.1, 0, 1.52, 1.52, 0.2, 14, { top: false }); m.pop();
  m.color(0x8a8f92).cyl(0, 4.3, 0, 0.5, 0.45, 0.45, 8); m.railing([-0.9, -1.4, 0.9, -1.4, 0.9, 1.4, -0.9, 1.4, -0.9, -1.4], 4.32, 0.8, 1.5, 2, 0.05); return m;
}
export function gondolaWagon(): MB {
  const m = new MB(), L = 12.7; m.mat('paint'); bogies(m, L); m.color(W); m.box(0, 1.2, 0, 2.9, 2.0, L, { top: false, bottom: true, ao: 0.75 });
  for (const s of [-1, 1]) { for (let k = -4; k <= 4; k++) m.box(s * 1.5, 1.2, k * L / 9, 0.14, 2.0, 0.16); m.box(s * 1.47, 3.15, 0, 0.18, 0.14, L); }
  m.mat('matte', 0x3a3430); const n = 6; for (let k = 0; k < n; k++) { const z0 = -L / 2 + k * L / n, z1 = z0 + L / n, zm = (z0 + z1) / 2, c: V3 = [0, 3.7, zm]; for (const [a, b] of [[[-1.4, 2.95, z1], [1.4, 2.95, z1]], [[1.4, 2.95, z1], [1.4, 2.95, z0]], [[1.4, 2.95, z0], [-1.4, 2.95, z0]], [[-1.4, 2.95, z0], [-1.4, 2.95, z1]]] as [V3, V3][]) m.quad(a, b, c, c); }
  return m;
}
/** ChME3-style shunter */
export function shunter(): MB {
  const m = new MB(), L = 16; m.mat('paint'); bogies(m, L); m.color(0x3f6b4a).box(0, 1.15, 0, 3, 0.5, L, { bottom: true }); m.box(0, 1.65, 2.2, 1.9, 2.1, 9.6); m.box(0, 1.65, -6.2, 1.9, 1.5, 2.6); m.color(0xd8a53a).box(0, 2.5, 2.2, 1.94, 0.35, 9.64); m.box(0, 1.35, 0, 3.04, 0.14, L + 0.04);
  m.color(0x3f6b4a).box(0, 1.65, -3.6, 3, 2.7, 2.6); m.color(0xc9ccc6).box(0, 4.35, -3.6, 3.2, 0.16, 3); m.mat('win', 0xffd9a8, 0.4).box(0, 3, -3.6, 3.06, 0.95, 2.1); m.box(0, 3, -3.6, 2.4, 0.95, 2.66);
  m.mat('paint', 0xe8c24c).railing([1.45, -2, 1.45, 7.9, -1.45, 7.9, -1.45, -2], 1.65, 1, 2, 2, 0.05); m.mat('glow', 0xfff0d0).sphere(0, 3.95, 7.0, 0.22, 6, 4); return m;
}

// ───────────────────────────────────────── tanks / silos (written into a shared builder, world or local coordinates)
export function oilTank(m: MB, x: number, z: number, y: number, r: number, h: number, seed: number, low = false) {
  const seg = low ? 14 : Math.max(20, Math.min(40, Math.round(r * 2.4))), rng = rngFor('tank', seed), tint = [0xe6e4dc, 0xdedcd2, 0xd2d6d6, 0xe9e5d6][Math.floor(rng() * 4)];
  m.mat('paint', tint).cyl(x, y, z, r, r, h, seg, { top: false, ao: 0.72 }); m.color(tint, 0.93).lathe(x, z, [[r, y + h], [r * 0.5, y + h + r * 0.07], [0, y + h + r * 0.1]], seg);
  if (low) return;
  m.color(tint, 0.82); for (let k = 1; k < Math.floor(h / 2.4); k++) m.cyl(x, y + k * 2.4, z, r + 0.05, r + 0.05, 0.12, seg, { top: false });
  m.color(0x9aa0a4).cyl(x, y + h - 0.1, z, r + 0.14, r + 0.14, 0.24, seg);
  // spiral stair + rails
  const a0 = rng() * 6.28, turn = Math.min(2.6, h * 1.35 / r), n = Math.max(8, Math.round(h * 1.6)); m.color(0xc9a23a);
  let pi: V3 | null = null, po: V3 | null = null, ph: V3 | null = null;
  for (let i = 0; i <= n; i++) {
    const a = a0 + turn * i / n, yy = y + h * i / n, c = Math.cos(a), s = Math.sin(a), I: V3 = [x + c * (r + 0.1), yy, z + s * (r + 0.1)], O: V3 = [x + c * (r + 1), yy, z + s * (r + 1)], H: V3 = [O[0], yy + 1, O[2]];
    m.beam(I, O, 0.3, 0.05); if (i % 2 === 0) m.beam(O, H, 0.05);
    if (pi) { m.beam(po!, O, 0.08, 0.2); m.beam(ph!, H, 0.06); } pi = I; po = O; ph = H;
  }
  const rr: number[] = []; for (let i = 0; i <= 20; i++) rr.push(x + Math.cos(i / 20 * 6.283) * (r - 0.15), z + Math.sin(i / 20 * 6.283) * (r - 0.15)); m.color(0xb9bdbf).railing(rr, y + h + 0.1, 1, 3, 2, 0.05);
  m.color(0x8f949a); const pa = a0 + 3.4; m.tube([[x + Math.cos(pa) * r, y + 0.8, z + Math.sin(pa) * r], [x + Math.cos(pa) * (r + 2.2), y + 0.8, z + Math.sin(pa) * (r + 2.2)], [x + Math.cos(pa) * (r + 2.6), y, z + Math.sin(pa) * (r + 2.6)]], 0.22, 6);
}
/** reinforced-concrete or steel grain silo */
export function silo(m: MB, x: number, z: number, y: number, r: number, h: number, steel: boolean, low = false) {
  const seg = low ? 12 : 20;
  if (steel) {
    m.mat('metal', 0xc4c9cb).cyl(x, y + 0.6, z, r, r, h, seg, { top: false, ao: 0.8 }); m.lathe(x, z, [[r + 0.15, y + h + 0.6], [r * 0.18, y + h + 0.6 + r * 0.5], [0, y + h + 0.6 + r * 0.5]], seg); m.mat('matte', 0xa9a498).cyl(x, y, z, r + 0.3, r + 0.3, 0.6, seg);
    if (!low) { m.mat('metal', 0xa9aeb0); for (let k = 1; k < h / 2.2; k++) m.cyl(x, y + 0.6 + k * 2.2, z, r + 0.05, r + 0.05, 0.1, seg, { top: false }); m.mat('paint', 0xbcc0c2); for (let k = 0; k < 10; k++) { const a = k / 10 * 6.283; m.box(x + Math.cos(a) * (r + 0.08), y + 0.6, z + Math.sin(a) * (r + 0.08), 0.14, h, 0.14); } }
  } else {
    m.mat('concrete', 0xd2cbb8).cyl(x, y, z, r, r, h, seg, { ao: 0.7 }); m.mat('matte', 0xb9b2a0).cyl(x, y + h, z, r + 0.2, r + 0.2, 0.7, seg);
    if (!low) { m.mat('matte', 0xbdb5a2); for (let k = 1; k < h / 6; k++) m.cyl(x, y + k * 6, z, r + 0.03, r + 0.03, 0.15, seg, { top: false }); }
  }
}
/** closed belt gallery between two points */
export function gallery(m: MB, a: V3, b: V3, w = 3, h = 2.8, ground = 2.2, low = false, col = 0xb9bfc0) {
  m.mat('corr', col).beam([a[0], a[1] + h / 2, a[2]], [b[0], b[1] + h / 2, b[2]], w, h, true); const L = Math.hypot(b[0] - a[0], b[2] - a[2]), n = Math.max(1, Math.round(L / 24));
  if (!low) { m.mat('paint', 0x7d8285); m.truss([a[0], a[1] - 0.6, a[2]], [b[0], b[1] - 0.6, b[2]], w, 1.2, w, 1.2, Math.max(2, Math.round(L / 4)), 0.2, 0.12); }
  const ux = (b[0] - a[0]) / (L || 1), uz = (b[2] - a[2]) / (L || 1);
  for (let i = 0; i <= n; i++) { const t = i / n, x = a[0] + (b[0] - a[0]) * t, y = a[1] + (b[1] - a[1]) * t - 1, z = a[2] + (b[2] - a[2]) * t; if (y < ground + 1.5) continue; m.mat('paint', 0x8a9094); for (const s of [-1, 1]) m.beam([x - uz * s * (w * 0.5 + y * 0.03), ground, z + ux * s * (w * 0.5 + y * 0.03)], [x - uz * s * w * 0.4, y, z + ux * s * w * 0.4], 0.4); if (!low) m.beam([x - uz * w * 0.5, ground + (y - ground) * 0.5, z + ux * w * 0.5], [x + uz * w * 0.5, ground + (y - ground) * 0.5, z - ux * w * 0.5], 0.25); }
}
/** pile of bulk cargo */
export function heap(m: MB, x: number, z: number, y: number, r: number, h: number, col: number, seed: number) {
  const g = rngFor('heap', seed), seg = 18, rings = 5, ph = g() * 6, P = (i: number, j: number): V3 => { const t = j / rings, a = i / seg * 6.283185, rr = r * t * (1 + 0.14 * Math.sin(a * 3 + ph) + 0.08 * Math.sin(a * 5 - ph)); return [x + Math.cos(a) * rr, y + h * Math.pow(1 - t, 1.15) * (1 + 0.1 * Math.sin(a * 4 + ph * 2) * t), z + Math.sin(a) * rr]; };
  for (let j = 0; j < rings; j++) for (let i = 0; i < seg; i++) { m.mat('matte', col, 0.86 + g() * 0.24); const a = P(i, j), b = P(i + 1, j), c = P(i + 1, j + 1), d = P(i, j + 1); m.quad(d, a, b, c); }
}
/** long port warehouse on a rotated rectangle: plaster walls, gabled roof with ridge light, sliding doors, loading ramp */
export function warehouse(m: MB, x: number, z: number, y: number, ry: number, L: number, D: number, h: number, seed: number, low = false, floors = 0) {
  const r = rngFor('wh', seed), wall = [0xd9c9a4, 0xcfc4ac, 0xc9b48a, 0xbfc3c0, 0xd6b896][Math.floor(r() * 5)], roof = [0x8e4b3a, 0x8c9196, 0x9a9a92, 0x7f8a86][Math.floor(r() * 4)], corr = !floors && r() < 0.4, rise = Math.min(4.5, D * 0.13);
  m.push(x, y, z, ry); m.mat(corr ? 'corr' : 'plaster', wall).box(0, 0, 0, L, h, D, { top: false, ao: 0.72 });
  for (const s of [-1, 1]) { m.quad([s * L / 2, h, s * D / 2], [s * L / 2, h, -s * D / 2], [s * L / 2, h + rise, 0], [s * L / 2, h + rise, 0]); }
  m.mat('corr', roof); for (const s of [-1, 1]) m.quad([-s * (L / 2 + 0.5), h - 0.12, s * (D / 2 + 0.7)], [s * (L / 2 + 0.5), h - 0.12, s * (D / 2 + 0.7)], [s * (L / 2 + 0.5), h + rise, 0], [-s * (L / 2 + 0.5), h + rise, 0], 1, 1);
  m.mat('win', 0xffd9a8, 0.5).box(0, h + rise - 0.35, 0, L * 0.86, 1.1, 2.4); m.mat('paint', roof, 0.8).box(0, h + rise + 0.75, 0, L * 0.87, 0.18, 2.9);
  if (floors) for (let f = 1; f < floors; f++) for (const s of [-1, 1]) {
    windows(m, -s * L / 2, s * D / 2, s * L / 2, s * D / 2, 1.2 + f * (h / floors), { w: 1.5, h: 1.7, gap: low ? 5 : 2.4, lit: 0.25, rng: r, off: 0.05, margin: 2 }); m.mat('matte', wall, 1.08).box(0, f * h / floors + 0.2, s * (D / 2 + 0.08), L, 0.25, 0.2, { bottom: true });
    windows(m, s * L / 2, s * D / 2, s * L / 2, -s * D / 2, 1.2 + f * (h / floors), { w: 1.5, h: 1.7, gap: low ? 5 : 2.4, lit: 0.25, rng: r, off: 0.05, margin: 2 });
  }
  const n = Math.max(2, Math.round(L / 13));
  for (const s of [-1, 1]) for (let i = 0; i < n; i++) {
    const px = -L / 2 + (i + 0.5) * L / n; m.push(0, 0, 0, s > 0 ? 0 : Math.PI);
    m.mat('corr', [0x5f7f6a, 0x7a4a38, 0x6b7f92][Math.floor(r() * 3)]).box(px, 0, D / 2 + 0.05, 4.2, 4.4, 0.2); m.mat('paint', 0x4a4d50).box(px + 1, 4.4, D / 2 + 0.15, 7, 0.25, 0.25);
    if (!low) { if (!floors) { const [c, k] = winColor(r, 0.4); for (const dx of [-4.4, 4.4]) if (Math.abs(dx) < L / n / 2 + 0.5) { m.mat('win', c, k).box(px + dx, h - 2.2, D / 2 + 0.02, 2.2, 1.1, 0.08); m.mat('matte', wall, 0.9).box(px + dx, h - 2.4, D / 2 + 0.05, 2.5, 0.16, 0.2); } } m.mat('glow', 0xffc98a, 0.8).box(px, 4.9, D / 2 + 0.35, 0.5, 0.2, 0.4, { bottom: true }); }
    m.pop();
  }
  if (!low) { m.mat('concrete', 0xb6afa0).box(0, 0, 0, L + 0.3, 0.7, D + 0.3, { top: false, ao: 0.7 }); }
  m.pop();
}
