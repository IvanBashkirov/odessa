// Birds (and everything else that flaps). Two rigs per species: 'x' on its feet with folded wings, 'x_f' in the air with spread wings.
import { add, aim, D, dir, knee, len, mix, mm, rot, ss, sub, tr, TAU, wave, clamp, type M, type V3 } from './math';
import type { ClipDef } from './quadclips';
export const BB = ['body', 'neck1', 'neck2', 'head', 'bill', 'tail', 'wuL', 'wfL', 'whL', 'wuR', 'wfR', 'whR', 'thL', 'shL', 'ftL', 'thR', 'shR', 'ftR'] as const;
export type BBone = (typeof BB)[number]; export const bi = Object.fromEntries(BB.map((n, i) => [n, i])) as Record<BBone, number>;
export const BPAR = [-1, 0, 1, 2, 3, 0, 0, 6, 7, 0, 9, 10, 0, 12, 13, 0, 15, 16];
export interface BirdSpec {
  name: string; /** body centre height standing */ h: number; /** body half length, half width, half height */ L: number; w: number; d: number; /** body tilt standing (deg, breast up) */ tilt: number;
  /** neck base, middle, head centre relative to the body centre (untilted frame, standing) */ neck: [V3, V3, V3]; headR: number; bill: { l: number; r: number; hook?: number; flat?: boolean; col: V3 }; /** tail from the body end: length, half width, and fork depth */ tail: [number, number, number];
  leg: { x: number; z: number; l: number; r: number; toe: number; col: V3 }; /** folded wing tip beyond the body end */ tip: number;
  /** half span, root chord, sweep back of the tip, tip roundness 0 pointed … 1 round */ wing: { s: number; c: number; sweep: number; round: number; wrist: number }; /** neck reach in flight */ fneck: number; legsBack?: boolean; water?: boolean; dry?: boolean; ground?: boolean; tris: number;
  /** flaps per second, amplitude deg */ flap: [number, number];
}
const B = (o: Partial<BirdSpec> & Pick<BirdSpec, 'name' | 'h' | 'L' | 'w' | 'd' | 'neck' | 'headR' | 'bill' | 'leg' | 'wing'>): BirdSpec => ({ tilt: 14, tail: [0.4, 0.5, 0], tip: 0.3, fneck: 1, tris: 900, flap: [3, 38], ground: true, ...o });
export const BIRDS: Record<string, BirdSpec> = {
  // жовтоногий мартин, Larus cachinnans: 60 cm, 1.4 m across
  gull: B({ name: 'gull', h: 0.215, L: 0.165, w: 0.068, d: 0.074, tilt: 10, neck: [[0, 0.03, 0.115], [0, 0.085, 0.148], [0, 0.132, 0.17]], headR: 0.034, bill: { l: 0.056, r: 0.0095, hook: 0.6, col: [0.93, 0.7, 0.16] }, tail: [0.105, 0.042, 0], leg: { x: 0.027, z: -0.005, l: 0.15, r: 0.0042, toe: 0.045, col: [0.88, 0.72, 0.3] }, tip: 0.1, wing: { s: 0.69, c: 0.165, sweep: 0.2, round: 0.12, wrist: 0.42 }, flap: [2.6, 30], tris: 1100, water: true }),
  pigeon: B({ name: 'pigeon', h: 0.118, L: 0.098, w: 0.05, d: 0.053, tilt: 22, neck: [[0, 0.022, 0.066], [0, 0.058, 0.082], [0, 0.088, 0.092]], headR: 0.0185, bill: { l: 0.021, r: 0.0042, col: [0.25, 0.24, 0.26] }, tail: [0.09, 0.03, 0], leg: { x: 0.02, z: 0.004, l: 0.07, r: 0.0035, toe: 0.03, col: [0.78, 0.3, 0.27] }, tip: 0.055, wing: { s: 0.33, c: 0.125, sweep: 0.075, round: 0.35, wrist: 0.4 }, flap: [6.2, 58], tris: 900 }),
  cormorant: B({ name: 'cormorant', h: 0.27, L: 0.2, w: 0.075, d: 0.085, tilt: 48, neck: [[0, 0.02, 0.16], [0, 0.13, 0.21], [0, 0.235, 0.2]], headR: 0.03, bill: { l: 0.07, r: 0.008, hook: 1, col: [0.55, 0.5, 0.42] }, tail: [0.15, 0.04, 0], leg: { x: 0.036, z: 0.02, l: 0.13, r: 0.0085, toe: 0.07, col: [0.09, 0.09, 0.1] }, tip: 0.02, wing: { s: 0.62, c: 0.2, sweep: 0.08, round: 0.4, wrist: 0.42 }, flap: [3.6, 34], tris: 1000, dry: true, fneck: 1.4 }),
  crow: B({ name: 'crow', h: 0.18, L: 0.135, w: 0.06, d: 0.064, tilt: 20, neck: [[0, 0.025, 0.09], [0, 0.065, 0.115], [0, 0.1, 0.13]], headR: 0.031, bill: { l: 0.052, r: 0.0125, hook: 0.35, col: [0.08, 0.08, 0.09] }, tail: [0.14, 0.036, 0], leg: { x: 0.026, z: 0, l: 0.11, r: 0.0055, toe: 0.045, col: [0.08, 0.08, 0.09] }, tip: 0.1, wing: { s: 0.47, c: 0.2, sweep: 0.05, round: 0.85, wrist: 0.42 }, flap: [3.6, 42], tris: 900 }),
  sparrow: B({ name: 'sparrow', h: 0.052, L: 0.042, w: 0.024, d: 0.0255, tilt: 26, neck: [[0, 0.011, 0.024], [0, 0.021, 0.03], [0, 0.031, 0.036]], headR: 0.0148, bill: { l: 0.0095, r: 0.0045, col: [0.2, 0.18, 0.17] }, tail: [0.05, 0.011, 0], leg: { x: 0.009, z: 0.002, l: 0.028, r: 0.0014, toe: 0.014, col: [0.6, 0.42, 0.34] }, tip: 0.012, wing: { s: 0.115, c: 0.052, sweep: 0.012, round: 0.7, wrist: 0.4 }, flap: [13, 55], tris: 620 }),
  swift: B({ name: 'swift', h: 0, L: 0.062, w: 0.021, d: 0.021, tilt: 0, neck: [[0, 0.002, 0.04], [0, 0.003, 0.05], [0, 0.003, 0.058]], headR: 0.017, bill: { l: 0.006, r: 0.004, flat: true, col: [0.1, 0.09, 0.08] }, tail: [0.052, 0.013, 0.5], leg: { x: 0, z: 0, l: 0, r: 0, toe: 0, col: [0, 0, 0] }, wing: { s: 0.215, c: 0.043, sweep: 0.13, round: 0, wrist: 0.2 }, flap: [8, 38], tris: 220, ground: false }),
  swan: B({ name: 'swan', h: 0.12, L: 0.42, w: 0.2, d: 0.17, tilt: 2, neck: [[0, 0.03, 0.34], [0, 0.28, 0.36], [0, 0.56, 0.42]], headR: 0.05, bill: { l: 0.1, r: 0.021, flat: true, col: [0.9, 0.42, 0.14] }, tail: [0.16, 0.07, 0], leg: { x: 0.08, z: -0.05, l: 0.1, r: 0.012, toe: 0.1, col: [0.1, 0.1, 0.1] }, tip: 0.02, wing: { s: 1.1, c: 0.3, sweep: 0.1, round: 0.4, wrist: 0.42 }, tris: 1300, water: true }),
  duck: B({ name: 'duck', h: 0.055, L: 0.19, w: 0.085, d: 0.075, tilt: 3, neck: [[0, 0.035, 0.13], [0, 0.085, 0.155], [0, 0.128, 0.17]], headR: 0.034, bill: { l: 0.052, r: 0.012, flat: true, col: [0.75, 0.68, 0.25] }, tail: [0.09, 0.035, 0], leg: { x: 0.035, z: -0.02, l: 0.05, r: 0.006, toe: 0.05, col: [0.9, 0.45, 0.1] }, tip: 0.03, wing: { s: 0.44, c: 0.13, sweep: 0.06, round: 0.3, wrist: 0.42 }, tris: 900, water: true }),
  butterfly: B({ name: 'butterfly', h: 0, L: 0.012, w: 0.0017, d: 0.0017, tilt: 0, neck: [[0, 0, 0.008], [0, 0, 0.01], [0, 0, 0.011]], headR: 0.0016, bill: { l: 0.001, r: 0.0006, col: [0.1, 0.1, 0.1] }, tail: [0.001, 0.0006, 0], leg: { x: 0, z: 0, l: 0, r: 0, toe: 0, col: [0, 0, 0] }, wing: { s: 0.03, c: 0.036, sweep: -0.004, round: 1, wrist: 0.3 }, flap: [7, 72], tris: 40, ground: false }),
};
/** joints of the standing rig */
export function groundJoints(s: BirdSpec): V3[] {
  const o: V3[] = [], T = rot(s.tilt), c: V3 = [0, s.h, 0], at = (v: V3) => add(c, v), b = (v: V3) => add(c, dir(T, v)); // the neck is given upright, the trunk tilted
  o[0] = c; o[1] = at(s.neck[0]); o[2] = at(s.neck[1]); o[3] = at([s.neck[2][0], s.neck[2][1], s.neck[2][2] - s.headR * 0.4]); o[4] = at([0, s.neck[2][1] - s.headR * 0.12, s.neck[2][2] + s.headR * 0.55]); o[5] = b([0, 0, -s.L * 0.8]);
  for (const [k, x] of [[6, 1], [9, -1]] as const) { o[k] = b([x * s.w * 0.72, s.d * 0.35, s.L * 0.52]); o[k + 1] = b([x * s.w * 0.9, s.d * 0.2, 0]); o[k + 2] = b([x * s.w * 0.7, s.d * 0.1, -s.L * 0.6]); }
  for (const [k, x] of [[12, 1], [15, -1]] as const) { o[k] = [x * s.leg.x, s.leg.l * 1.0, s.leg.z]; o[k + 1] = [x * s.leg.x, s.leg.l * 0.55, s.leg.z - s.leg.l * 0.16]; o[k + 2] = [x * s.leg.x, 0.0, s.leg.z + s.leg.l * 0.02]; }
  return o;
}
export function flyJoints(s: BirdSpec): V3[] {
  const o: V3[] = [], k = s.fneck; o[0] = [0, 0, 0]; const reach = s.L * 0.72; const n = (i: number): V3 => { const q = s.neck[i], l = s.neck[2]; const z = reach + (Math.hypot(l[1], l[2] - s.neck[0][2]) * 0.62 * i * k) / 2; return [0, q[1] * 0.12 + 0.02 * s.L * i, z]; };
  o[1] = n(0); o[2] = n(1); const H = n(2); o[3] = [0, H[1], H[2] - s.headR * 0.4]; o[4] = [0, H[1] - s.headR * 0.12, H[2] + s.headR * 0.55]; o[5] = [0, 0, -s.L * 0.8];
  for (const [q, x] of [[6, 1], [9, -1]] as const) { o[q] = [x * s.w * 0.55, s.d * 0.35, s.L * 0.3]; o[q + 1] = [x * s.wing.s * s.wing.wrist * 0.55, s.d * 0.35, s.L * 0.3]; o[q + 2] = [x * s.wing.s * s.wing.wrist, s.d * 0.35, s.L * 0.3 + s.wing.c * 0.12]; }
  for (const [q, x] of [[12, 1], [15, -1]] as const) { o[q] = [x * s.w * 0.4, -s.d * 0.5, -s.L * 0.55]; o[q + 1] = [x * s.w * 0.35, -s.d * 0.4, -s.L * 0.8]; o[q + 2] = [x * s.w * 0.3, -s.d * 0.3, -s.L * 1.05]; }
  return o;
}
interface GP { p: V3; r: V3; n: [V3, V3]; h: V3; lev: number; bill: number; t: V3; wing: [V3, V3]; f: [V3, V3]; toe: [number, number]; wsc?: number }
const gp = (): GP => ({ p: [0, 0, 0], r: [0, 0, 0], n: [[0, 0, 0], [0, 0, 0]], h: [0, 0, 0], lev: 1, bill: 0, t: [0, 0, 0], wing: [[0, 0, 0], [0, 0, 0]], f: [[0, 0, 0], [0, 0, 0]], toe: [0, 0] });
export function solveGround(s: BirdSpec, P: GP): { m: M[]; pivot: V3 } {
  const J = groundJoints(s), W: M[] = []; const ch = (i: number, r: V3) => { const p = BPAR[i]; W[i] = mm(mm(W[p], tr(sub(J[i], J[p]))), rot(r[0], r[1], r[2])); };
  W[0] = mm(tr(add(J[0], P.p)), rot(P.r[0], P.r[1], P.r[2])); ch(1, P.n[0]); ch(2, P.n[1]); ch(3, P.h);
  if (P.lev) { const y = Math.atan2(W[3][2], W[3][10]) / D, R = rot(P.h[0], y, P.h[2]); for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) W[3][k] = mix(W[3][k], R[k], P.lev); }
  ch(4, [-P.bill, 0, 0]); ch(5, P.t);
  for (const [k, q] of [[6, 0], [9, 1]] as const) { const r = P.wing[q], sx = q ? -1 : 1; ch(k, [r[0], r[1] * sx, r[2] * sx]); ch(k + 1, [0, 0, 0]); ch(k + 2, [0, 0, 0]); }
  for (const [k, q] of [[12, 0], [15, 1]] as const) {
    const A = add(J[k], P.p), F = add(J[k + 2], P.f[q]); if (s.leg.l < 1e-4) { W[k] = tr(A); W[k + 1] = tr(A); W[k + 2] = tr(A); continue; }
    const l1 = len(sub(J[k + 1], J[k])), l2 = len(sub(J[k + 2], J[k + 1])), { k: K, c } = knee(A, F, l1, l2, [0, 0, -1]); const set = (i: number, at: V3, d0: V3, d1: V3) => { const R = aim(d0, [0, 0, -1], d1, [0, 0, -1]); R[3] = at[0]; R[7] = at[1]; R[11] = at[2]; W[i] = R; };
    set(k, A, sub(J[k + 1], J[k]), sub(K, A)); set(k + 1, K, sub(J[k + 2], J[k + 1]), sub(c, K)); W[k + 2] = mm(tr(c), rot(P.toe[q]));
  }
  return { m: W.map((w, i) => mm(w, tr([-J[i][0], -J[i][1], -J[i][2]]))), pivot: [W[3][3], W[3][7], W[3][11]] };
}
/** a = wing angles: [dihedral, sweep, twist] for upper, fore, hand; positive dihedral = up */
export function solveFly(s: BirdSpec, a: { u: V3; f: V3; h: V3; p?: V3; r?: V3; head?: V3; t?: V3; legs?: number }, a2 = a): { m: M[]; pivot: V3 } {
  const J = flyJoints(s), W: M[] = []; const ch = (i: number, r: V3) => { const p = BPAR[i]; W[i] = mm(mm(W[p], tr(sub(J[i], J[p]))), rot(r[0], r[1], r[2])); };
  W[0] = mm(tr(a.p ?? [0, 0, 0]), rot(...((a.r ?? [0, 0, 0]) as V3))); const h = a.head ?? [0, 0, 0]; ch(1, [h[0] * 0.3, 0, 0]); ch(2, [h[0] * 0.3, 0, 0]); ch(3, [h[0] * 0.4, h[1], h[2]]); ch(4, [0, 0, 0]); ch(5, a.t ?? [0, 0, 0]);
  const w = (k: number, q: typeof a, x: number) => { ch(k, [q.u[2], q.u[1] * x, q.u[0] * x]); ch(k + 1, [q.f[2], q.f[1] * x, q.f[0] * x]); ch(k + 2, [q.h[2], q.h[1] * x, q.h[0] * x]); }; w(6, a, 1); w(9, a2, -1);
  for (const k of [12, 15]) { ch(k, [-(a.legs ?? 0), 0, 0]); ch(k + 1, [0, 0, 0]); ch(k + 2, [0, 0, 0]); }
  return { m: W.map((q, i) => mm(q, tr([-J[i][0], -J[i][1], -J[i][2]]))), pivot: [W[3][3], W[3][7], W[3][11]] };
}
export interface BClip extends ClipDef { m(t: number): { m: M[]; pivot: V3 } }
function flapPose(s: BirdSpec, t: number, A: number, o: { up?: number; fold?: number; bob?: number; pitch?: number; tail?: number; legs?: number } = {}) {
  const c = Math.cos(t * TAU), dn = Math.sin(t * TAU), up = clamp(-dn), f = o.fold ?? 1; // cos: + at the top
  const u = A * (0.72 * c + 0.12) + (o.up ?? 0), fo = A * 0.32 * Math.cos((t - 0.1) * TAU) - up * 12 * f, ha = A * 0.62 * Math.cos((t - 0.17) * TAU) - up * 18 * f;
  return solveFly(s, { u: [u, up * 10 * f, -8 * dn], f: [fo, -up * 26 * f, -4 * dn], h: [ha, up * 34 * f, -10 * dn], p: [0, -s.L * (o.bob ?? 0.1) * c, 0], r: [o.pitch ?? 0, 0, 0], head: [-(o.pitch ?? 0), 0, 0], t: [o.tail ?? 0, 0, 0], legs: o.legs ?? 0 });
}
export function flyClips(s: BirdSpec): BClip[] {
  const A = s.flap[1], per = 1 / s.flap[0];
  const o: BClip[] = [
    { name: 'flap', dur: per, n: 14, loop: true, look: 0, m: (t) => flapPose(s, t, A) },
    { name: 'glide', dur: 3, n: 16, loop: true, look: 0, m: (t) => { const g = s.name === 'gull' ? [9, -6, -10] : s.name === 'pigeon' ? [24, 0, 0] : s.name === 'swift' ? [6, -5, -7] : [8, -2, -2], w = 1.4 * wave(t); return solveFly(s, { u: [g[0] + w, 2, 2], f: [g[1] + w, -3, 0], h: [g[2] + w * 1.5, 3, 0] }); } },
    { name: 'dive', dur: 1, n: 4, loop: true, look: 0, m: () => solveFly(s, { u: [14, 26, 0], f: [-6, -58, 0], h: [-8, 66, 0], r: [-8, 0, 0], legs: 0 }) },
    { name: 'takeoff', dur: per * 0.8, n: 14, loop: true, look: 0, m: (t) => flapPose(s, t, A * 1.35, { up: 12, pitch: 28, tail: -14, bob: 0.2, legs: 50 }) },
    { name: 'land', dur: per * 0.85, n: 14, loop: true, look: 0, m: (t) => flapPose(s, t, A * 0.9, { up: 22, pitch: 42, tail: -26, legs: 95 }) },
  ]; return o;
}
export function groundClips(s: BirdSpec): BClip[] {
  const l = s.leg.l, st = s.name === 'gull' || s.name === 'crow' ? 0.17 : s.name === 'pigeon' ? 0.1 : 0.12, hd = s.neck[2]; const S = (f: (t: number) => GP) => (t: number) => solveGround(s, f(t));
  const idle = (t: number) => { const P = gp(); P.p[1] = 0.004 * s.h * wave(2 * t); return P; };
  const walk = (t: number) => { const P = gp(), duty = 0.58; for (const q of [0, 1] as const) { const u = (t + q * 0.5) % 1, A = (st * duty) / 2; if (u < duty) { P.f[q] = [-(q ? -1 : 1) * s.leg.x * 0.35, 0, A - (2 * A * u) / duty]; P.toe[q] = -40 * ss(0.8, 1, u / duty); } else { const e = (u - duty) / (1 - duty), k = e * e * (3 - 2 * e); P.f[q] = [-(q ? -1 : 1) * s.leg.x * 0.35, Math.sin(Math.PI * e) * l * 0.32, -A + 2 * A * k]; P.toe[q] = -55 * Math.sin(Math.PI * e); } }
    const b = (2 * t) % 1, hz = b < 0.62 ? mix(0.5, -0.5, b / 0.62) : mix(-0.5, 0.5, ss(0.62, 1, b)); const amp = st * 0.42 * (s.name === 'gull' || s.name === 'crow' ? 0.35 : 1), g = (hz * amp) / Math.max(0.01, hd[1]) / D; P.n = [[-g * 0.62, 0, 0], [-g * 0.62, 0, 0]]; P.r = [0, 0, 2.5 * wave(t)]; P.p[1] = 0.012 * s.h * wave(2 * t); P.t = [0, 2 * wave(t), 0]; return P; };
  const down = (k: number, t2 = 0) => { const P = gp(); P.r = [-(34 + s.tilt * 0.7) * k, 0, 0]; P.p[1] = -0.1 * l * k; P.n = [[-52 * k, 0, 0], [-34 * k, 0, 0]]; P.h = [-62 * k + t2, 0, 0]; P.t = [4 * k, 0, 0]; return P; };
  const o: BClip[] = [
    { name: 'stand', dur: 3, n: 12, loop: true, look: 1, m: S(idle) },
    { name: 'walk', dur: st / (s.name === 'sparrow' ? 0.3 : 0.32), n: 20, loop: true, stride: st, look: 0, m: S(walk) },
    { name: 'peck', dur: 1.7, n: 34, loop: true, look: 0, m: S((t) => { const k = ss(0.05, 0.18, t) * (1 - ss(0.72, 0.9, t)), j = Math.max(0, wave(t * 5)) * k; const P = down(k * (0.72 + 0.28 * j)); P.bill = 14 * j; return P; }) },
    { name: 'preen', dur: 2.4, n: 40, loop: true, look: 0, m: S((t) => { const P = gp(), j = wave(5 * t); P.n = [[-6, 62, 0], [-18, 58, 0]]; P.h = [-34 + 8 * j, 0, 10]; P.lev = 0; P.wing[0] = [0, 0, 7]; P.bill = 6 + 6 * j; return P; }) },
    { name: 'sleep', dur: 4, n: 10, loop: true, look: 0, m: S((t) => { const P = gp(); P.p[1] = -l * 0.22 + 0.006 * s.h * wave(t); P.r = [-s.tilt * 0.6, 0, 0]; P.n = [[-14, 80, 0], [-52, 66, 0]]; P.h = [-10, 28, 0]; P.lev = 0; return P; }) },
    { name: 'call', dur: 1.8, n: 30, loop: false, look: 0, m: S((t) => { const d = ss(0, 0.15, t) * (1 - ss(0.3, 0.42, t)), u = ss(0.34, 0.5, t) * (1 - ss(0.85, 1, t)); const P = down(d * 0.62); P.n[0][0] += -10 * u; P.n[1][0] += 16 * u; P.h[0] += 52 * u; P.bill = 28 * Math.max(d, u) * (0.6 + 0.4 * wave(6 * t)); P.wing = [[0, 0, 8 * u], [0, 0, 8 * u]]; return P; }) },
    { name: 'hop', dur: 0.34, n: 12, loop: true, stride: 0.13, look: 0, m: S((t) => { const P = gp(), y = Math.sin(Math.PI * clamp(t / 0.7)) * l * 0.8, z = t < 0.7 ? 0 : 0; P.p[1] = y; for (const q of [0, 1] as const) { P.f[q] = [0, Math.max(0, y - l * 0.1), z]; P.toe[q] = -40 * Math.sin(Math.PI * clamp(t / 0.7)); } return P; }) },
  ];
  if (s.water) o.push({ name: 'swim', dur: 3.2, n: 16, loop: true, look: 0.7, m: S((t) => { const P = gp(); P.p = [0, -s.h + s.d * 0.38 + 0.006 * wave(t), 0]; P.r = [-s.tilt + 1.2 * wave(t, 0.2), 0, 0]; P.f = [[0, -s.h + s.d * 0.3, -0.03], [0, -s.h + s.d * 0.3, 0.03]]; P.n = [[wave(t, 0.4) * 1.5, 0, 0], [0, 0, 0]]; return P; }) });
  if (s.dry) o.push({ name: 'dry', dur: 3.5, n: 24, loop: true, look: 1, m: S((t) => { const P = gp(); P.p[1] = 0.002 * wave(t); P.wing = [[0, 0, 3 * wave(t) + 1.6 * wave(5 * t)], [0, 0, 3 * wave(t, 0.06) + 1.6 * wave(5 * t, 0.1)]]; return P; }) });
  return o;
}
