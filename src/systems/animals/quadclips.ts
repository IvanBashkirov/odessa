// Every pose and movement of cats and dogs, written as functions of phase. Baked once at load into the shared bone texture.
import { ap, clamp, D, mix, ss, sub, wave, type V3 } from './math';
import { CAT, DOG, foot, qi, qJoints, rest, solveQuad, type Foot, type QPose, type QuadSpec } from './quad';

export interface ClipDef { name: string; /** seconds */ dur: number; /** baked frames */ n: number; loop: boolean; /** metres travelled per loop (locomotion) */ stride?: number; /** how much procedural head-look is allowed 0..1 */ look: number; /** geometry variant to use while this clip is settled */ geo?: string }
export interface QClip extends ClipDef { fn(t: number): QPose }

/** numeric blend of two poses */
export function blend(a: QPose, b: QPose, t: number): QPose {
  const go = (x: any, y: any): any => {
    if (typeof x === 'number') return mix(x, y ?? x, t);
    if (Array.isArray(x)) return x.map((v, i) => go(v, y?.[i]));
    const o: any = {}; for (const k of new Set([...Object.keys(x), ...Object.keys(y ?? {})])) { if (k === 'ty' || k === 'ns' || k === 'sh') { if (t < 0.5 ? x[k] : y?.[k]) o[k] = t < 0.5 ? x[k] : y[k]; continue; } const u = x[k], v = y?.[k]; o[k] = u === undefined ? go(neutral(v), v) : v === undefined ? go(u, neutral(u)) : go(u, v); } return o;
  };
  return go(a, b);
}
const neutral = (v: any): any => (typeof v === 'number' ? 0.15 : Array.isArray(v) ? v.map((q) => (typeof q === 'number' ? 1 : neutral(q))) : { p: [0, 0, 0], r: [0, 0, 0] });
function keys(t: number, ks: [number, QPose][]): QPose { for (let i = 0; i < ks.length - 1; i++) if (t <= ks[i + 1][0]) return blend(ks[i][1], ks[i + 1][1], ss(ks[i][0], ks[i + 1][0], t)); return ks[ks.length - 1][1]; }

const tail = (P: QPose, p: number[], y: number[] = [0, 0, 0, 0, 0, 0, 0]) => { P.t = p.map((v, i) => [v, y[i]] as [number, number]); return P; };
const breathe = (P: QPose, t: number, k = 1) => { const b = (0.5 + 0.5 * wave(t)) * k; const w: V3 = [1 + 0.035 * b, 1 + 0.02 * b, 1]; for (const n of ['chest', 'sp2', 'sp1'] as const) { const o = P.w[n] ?? [1, 1, 1]; P.w[n] = [o[0] * w[0], o[1] * w[1], o[2]]; } return P; };
/** shift the whole trunk so that the left shoulder joint sits at (y, z) — the front legs decide how high a sitting animal is */
function seat(s: QuadSpec, P: QPose, y: number, z: number, hipY = 0) {
  if (hipY) { let a = P.r[0] - 40, b = P.r[0] + 30; for (let i = 0; i < 12; i++) { P.r[0] = (a + b) / 2; seat(s, P, y, z); if (s.pelvis[1] + P.p[1] > hipY) a = P.r[0]; else b = P.r[0]; } return P; } const J = qJoints(s), q = solveQuad(s, P), at = ap(q.world[qi.chest], sub(J[qi.armL], J[qi.chest])); P.p = [P.p[0], P.p[1] + y - at[1], P.p[2] + z - at[2]]; return P; }

interface Gait { stride: number; duty: number; ph: [number, number, number, number]; lift: number; narrow: number; bob: number; roll: number; yaw: number; swingM: number }
/** legs through one cycle; ph = [frontL, frontR, hindL, hindR] */
function gait(s: QuadSpec, P: QPose, t: number, g: Gait, dz: [number, number] = [0, 0]) {
  const R = rest(s), one = (ph: number, r: Foot, front: boolean): Foot => {
    const u = (((t + ph) % 1) + 1) % 1, A = (g.stride * g.duty) / 2, zc = r.z + dz[front ? 0 : 1]; const f = { ...r, x: r.x * g.narrow };
    if (u < g.duty) { const q = u / g.duty; f.z = zc + A - 2 * A * q; f.m = r.m + (front ? mix(-10, 22, q) : mix(-14, 26, q * q)); const off = ss(0.72, 1, q); f.a = -(front ? 38 : 46) * off; f.y = 0.1 * r.m * 0 + off * (front ? 0.004 : 0.008) * (s === DOG ? 2 : 1); } else {
      const q = (u - g.duty) / (1 - g.duty), e = q * q * (3 - 2 * q); f.z = zc - A + 2 * A * e; f.y = Math.sin(Math.PI * Math.pow(q, 0.8)) * g.lift; const c = Math.sin(Math.PI * clamp(q * 1.05));
      f.m = r.m + (front ? mix(22, -10, e) + c * g.swingM : mix(26, -14, e) - c * 10); f.a = mix(front ? -38 : -46, 6, e) - c * (front ? 38 : 22);
    }
    return f;
  };
  P.f = [one(g.ph[0], R.f[0], true), one(g.ph[1], R.f[1], true)]; P.b = [one(g.ph[2], R.b[0], false), one(g.ph[3], R.b[1], false)];
  const k = s === DOG ? 2 : 1; // shoulder blades roll under the skin, hips sway
  P.sh = [[0, 0.007 * k * wave(t, g.ph[0] + 0.05), 0.006 * k * wave(t, g.ph[0] + 0.3)], [0, 0.007 * k * wave(t, g.ph[1] + 0.05), 0.006 * k * wave(t, g.ph[1] + 0.3)]];
  P.r[1] += g.yaw * wave(t, g.ph[2]); P.s[1][1] -= g.yaw * 1.4 * wave(t, g.ph[2]); P.s[2][1] -= g.yaw * 0.5 * wave(t, g.ph[2]); P.r[2] += g.roll * wave(t, g.ph[2] + 0.2); P.s[1][2] -= g.roll * 1.6 * wave(t, g.ph[2] + 0.2);
  P.p[1] += g.bob * wave(2 * t, 0.1);
  return P;
}
const WALK: [number, number, number, number] = [0.75, 0.25, 0, 0.5], TROT: [number, number, number, number] = [0, 0.5, 0.5, 0];

// ─────────────────────────────────────────────────────────────── cat
const C = CAT;
const TAIL_REST = [-52, -14, 8, 18, 22, 22, 18], TAIL_UP = [52, 26, 10, 2, -6, -16, -26], TAIL_LOW = [-30, -8, 6, 10, 8, 4, 2];
const wag = (t: number, a: number, k = 1) => Array.from({ length: 7 }, (_, i) => a * (0.15 + i / 6) * wave(k * t, -i * 0.07));
function cStand(t = 0): QPose { const P = rest(C); P.n = [[4, 0, 0], [4, 0, 0]]; P.h = [-4, 0, 0]; P.lev = 0.6; tail(P, TAIL_REST, wag(t, 7)); return breathe(P, t * 2); }
function cSit(t = 0): QPose {
  const P = rest(C); P.r = [64, 0, 0]; P.s = [[-3, 0, 0], [-12, 0, 0], [-17, 0, 0]]; P.ns = [0, -0.012, -0.014]; P.n = [[10, 0, 0], [6, 0, 0]]; P.h = [0, 0, 0]; P.lev = 1;
  P.f = [foot(0.021, 0.068, 82, { up: 0.1 }), foot(-0.021, 0.064, 82, { up: 0.1 })]; P.b = [foot(0.052, -0.016, 6, { out: 0.42, up: 0.75, yaw: 10 }), foot(-0.052, -0.016, 6, { out: 0.42, up: 0.75, yaw: 10 })];
  seat(C, P, 0.168, 0.044, 0.068); P.w = { pelvis: [1.34, 1.14, 1.08], sp1: [1.28, 1.14, 1], sp2: [1.08, 1.06, 1] };
  P.ty = { y: 0.013, yaw: [150, 118, 88, 58, 30, 4, -24] }; return breathe(P, t * 2);
}
function cLoaf(t = 0): QPose {
  const P = rest(C); P.p = [0, -0.15, 0.035]; P.r = [14, 0, 0]; P.s = [[0, 0, 0], [-8, 0, 0], [-10, 0, 0]]; P.ns = [0, -0.02, -0.03]; P.n = [[14, 0, 0], [10, 0, 0]]; P.h = [0, 0, 0]; P.lev = 1;
  P.f = [foot(0.012, 0.085, 172, { y: 0.01, a: -20, out: -0.1, up: -0.3 }), foot(-0.012, 0.085, 172, { y: 0.01, a: -20, out: -0.1, up: -0.3 })]; P.b = [foot(0.04, -0.028, 4, { out: 0.3, up: 0.5 }), foot(-0.04, -0.028, 4, { out: 0.3, up: 0.5 })];
  P.w = { pelvis: [1.34, 1.14, 1.02], sp1: [1.36, 1.24, 1.05], sp2: [1.32, 1.2, 1.05], chest: [1.2, 1.06, 1], armL: [0.86, 0.86, 0.86], armR: [0.86, 0.86, 0.86] };
  P.ty = { y: 0.013, yaw: [165, 128, 92, 58, 32, 12, -8] }; return breathe(P, t * 2, 1.2);
}
function cLie(t = 0): QPose { // sphinx, front paws out
  const P = cLoaf(t); P.f = [foot(0.026, 0.225, 3, { a: 0, out: 0.15 }), foot(-0.024, 0.21, 3, { a: 0, out: 0.15 })]; P.n = [[14, 0, 0], [10, 0, 0]]; P.w.armL = P.w.armR = [1, 1, 1]; P.ty = { y: 0.013, yaw: [172, 160, 150, 142, 150 + 8 * wave(t), 166 + 14 * wave(t, -0.1), 180 + 20 * wave(t, -0.2)] }; return P;
}
function cCurl(t = 0): QPose { // a ring: nose under the tail
  const P = rest(C); P.p = [0, -0.166, 0.07]; P.r = [0, -34, 0]; P.s = [[0, 46, 0], [0, 48, 0], [0, 46, 0]]; P.n = [[-30, 38, 0], [-16, 34, 0]]; P.h = [-16, 14, 24]; P.lev = 1;
  P.f = [foot(0.075, 0.012, 8, { y: 0.012, yaw: 150 }), foot(0.06, 0.02, 8, { y: 0.012, yaw: -150 })]; P.b = [foot(0.075, -0.02, 6, { y: 0.012, yaw: 30 }), foot(0.055, -0.01, 6, { y: 0.012, yaw: -30 })];
  P.w = { pelvis: [1.24, 1.02, 1.05], sp1: [1.24, 1.0, 1.08], sp2: [1.2, 1.0, 1.08], chest: [1.12, 0.96, 1.05] }; P.ear = [[0, 6, 6], [0, 6, 6]];
  P.ty = { y: 0.016, yaw: [146, 118, 92, 66, 38, 8, -22] }; return breathe(P, t, 1.7);
}
function cSide(t = 0): QPose { // flat out on the side in the sun
  const P = rest(C); P.s = [[-3, 0, 6], [-4, 0, 4], [2, 0, 0]]; P.n = [[-12, 0, 8], [-6, 0, 8]]; P.h = [-10, 0, 0];
  P.f = [foot(0.03, 0.2, 60, { y: 0.03, a: -30 }), foot(-0.03, 0.16, 70, { y: 0.02, a: -40 })]; P.b = [foot(0.03, -0.12, 40, { y: 0.0, a: -20 }), foot(-0.03, -0.19, 50, { y: -0.015, a: -30 })];
  tail(P, [-26, -4, 6, 10, 8, 4, 4], [-4, -8, -8, -4, 6, 10, 12].map((v, i) => v + wag(t, 6)[i])); P.ear = [[0, 4, 4], [0, 4, 4]]; P.g = { p: [0.2, 0.046, 0], r: [0, 0, 88] }; return breathe(P, t, 1.7);
}
function cWalk(t: number): QPose { const P = rest(C); P.n = [[8, 0, 0], [6, 0, 0]]; P.h = [-3 + 1.5 * wave(2 * t, 0.2), 0, 0]; P.lev = 1; gait(C, P, t, { stride: 0.44, duty: 0.63, ph: WALK, lift: 0.03, narrow: 0.62, bob: 0.0035, roll: 2.4, yaw: 3.2, swingM: 52 }); return tail(P, TAIL_UP, wag(t, 9)); }
function cTrot(t: number): QPose { const P = rest(C); P.n = [[0, 0, 0], [0, 0, 0]]; P.h = [-4, 0, 0]; P.lev = 1; P.p[1] = -0.008; gait(C, P, t, { stride: 0.68, duty: 0.46, ph: TROT, lift: 0.042, narrow: 0.6, bob: 0.007, roll: 1.6, yaw: 2.4, swingM: 60 }); return tail(P, [-14, 0, 4, 6, 6, 6, 4], wag(t, 8)); }
function cRun(t: number): QPose { // half-bound: gather and stretch
  const P = rest(C), f = wave(t, 0.03); P.p = [0, 0.004 + 0.022 * wave(t, 0.27), 0]; P.r = [-16 * f - 4, 0, 0]; P.s = [[17 * f, 0, 0], [14 * f, 0, 0], [8 * f, 0, 0]]; P.n = [[-6, 0, 0], [-6, 0, 0]]; P.h = [-4, 0, 0]; P.lev = 1; P.ear = [[-26, 8, 6], [-26, 8, 6]];
  gait(C, P, t, { stride: 1.15, duty: 0.24, ph: [0.02, 0.92, 0.52, 0.46], lift: 0.055, narrow: 0.75, bob: 0, roll: 0, yaw: 0, swingM: 70 }); return tail(P, [-4 - 14 * f, 4, 4, 4, 2, 2, 2], wag(t, 4));
}
function cStalk(t: number): QPose {
  const P = rest(C); P.p[1] = -0.062; P.r = [2, 0, 0]; P.n = [[-12, 0, 0], [-4, 0, 0]]; P.h = [0, 0, 0]; P.lev = 1; gait(C, P, t, { stride: 0.26, duty: 0.74, ph: WALK, lift: 0.024, narrow: 0.8, bob: 0.001, roll: 1.5, yaw: 1.6, swingM: 44 });
  P.sh = P.sh!.map((v) => [v[0], v[1] * 1.9 + 0.012, v[2]] as V3) as [V3, V3]; P.f.forEach((f) => (f.out = 0.2)); P.b.forEach((f) => (f.out = 0.2)); P.ear = [[10, -10, 0], [10, -10, 0]]; return tail(P, TAIL_LOW, [0, 0, 0, 0, 8 * wave(2 * t), 18 * wave(2 * t, -0.08), 24 * wave(2 * t, -0.16)]);
}
function cCrouch(t = 0): QPose { const P = cStalk(0.1); const R = rest(C); P.f = R.f.map((f) => ({ ...f, z: f.z - 0.015, out: 0.25 })) as any; P.b = R.b.map((f, i) => ({ ...f, z: f.z + 0.05 + 0.004 * wave(4 * t, i * 0.5), m: 30, out: 0.25 })) as any; P.r[1] = 4 * wave(4 * t); P.r[2] = 3 * wave(4 * t, 0.2); P.sh = undefined; P.s[1][1] = -4 * wave(4 * t); return P; }
function cEat(t = 0): QPose { // hunched over a fish head
  const P = rest(C); P.p[1] = -0.095; P.r = [-10, 0, 0]; P.s = [[-4, 0, 0], [-6, 0, 0], [-2, 0, 0]]; P.n = [[-26, 0, 0], [-16, 0, 0]]; const c = wave(6 * t); P.h = [-46 + 5 * c, 8 * wave(t), 0]; P.lev = 1; P.jaw = 9 + 8 * c;
  P.f = [foot(0.03, 0.115, 62, { out: 0.3 }), foot(-0.03, 0.105, 62, { out: 0.3 })]; P.b = [foot(0.042, -0.055, 14, { out: 0.35, up: 0.5 }), foot(-0.042, -0.055, 14, { out: 0.35, up: 0.5 })]; P.w = { sp1: [1.1, 1.08, 1], pelvis: [1.1, 1.05, 1] }; P.ear = [[4, 4, 0], [4, 4, 0]];
  return P.ty = { y: 0.013, yaw: [176, 168, 158, 146, 132, 118, 104] }, P;
}
function cLick(t: number): QPose { // washing: paw to the mouth, then over the ear
  const P = cSit(t), w = ss(0.5, 0.6, t) * (1 - ss(0.92, 1, t)), n = wave(7 * t);
  P.f[0] = { ...foot(0, 0, 0), x: mix(0.012, 0.034, w), y: mix(0.196, 0.262 + 0.022 * wave(4 * t), w), z: mix(0.118, 0.098 + 0.014 * wave(4 * t), w), m: mix(128, 150, w), a: mix(-70, -50, w), out: 0.35, yaw: -20 };
  P.h = [mix(-36 + 7 * n, -30, w), mix(4, 10, w), mix(0, 16, w)]; P.n = [[18, 0, 0], [8, 0, 0]]; P.jaw = (1 - w) * (6 + 6 * n); return P;
}
function cGroom(t: number): QPose { // the cello
  const P = cSit(t), n = wave(6 * t); P.r = [82, 0, -10]; P.s = [[-26, 4, 0], [-30, 8, 0], [-24, 8, 0]]; P.n = [[-22, 12, 0], [-24, 10, 0]]; P.h = [-34 + 6 * n, 10, 0]; P.lev = 0; P.jaw = 6 + 6 * n;
  P.f = [foot(0.01, 0.085, 80, { up: 0 }), foot(-0.035, 0.075, 80, { up: 0 })]; seat(C, P, 0.15, 0.052, 0.066);
  P.b[0] = { ...foot(0.062, 0.085, 0), y: 0.255 + 0.006 * n, z: 0.03, m: 262, a: 80, out: 0.55, up: 0.8, yaw: 10 }; P.b[1] = foot(-0.062, 0.03, 8, { out: 0.7, up: 0.4, yaw: 24 }); P.w.pelvis = [1.2, 1.08, 1.05]; return P;
}
function cBow(): QPose { const P = rest(C); P.p = [0, 0.012, -0.03]; P.r = [-30, 0, 0]; P.s = [[-8, 0, 0], [4, 0, 0], [16, 0, 0]]; P.n = [[34, 0, 0], [18, 0, 0]]; P.h = [16, 0, 0]; P.lev = 1; P.f = [foot(0.036, 0.262, 6), foot(-0.036, 0.262, 6)]; P.b.forEach((f) => (f.z -= 0.012)); P.ear = [[-14, 10, 6], [-14, 10, 6]]; return tail(P, [58, 24, 6, -4, -10, -12, -12]); }
function cReach(): QPose { const P = rest(C); P.p = [0, -0.006, 0.045]; P.r = [6, 0, 0]; P.s = [[6, 0, 0], [4, 0, 0], [0, 0, 0]]; P.n = [[20, 0, 0], [16, 0, 0]]; P.h = [16, 0, 0]; P.lev = 1; P.b[0] = foot(0.03, -0.27, 30, { y: 0.03, a: -70 }); return tail(P, [20, 10, 6, 2, 0, -6, -10]); }
function cStretch(t: number): QPose { const yawn = ss(0.2, 0.32, t) * (1 - ss(0.42, 0.52, t)); const P = keys(t, [[0, cStand()], [0.2, cBow()], [0.5, cBow()], [0.72, cReach()], [0.84, cReach()], [1, cStand()]]); P.jaw += 34 * yawn; return P; }
function cScratch(t: number): QPose { const P = cSit(t), n = wave(12 * t); P.r[2] = -8; P.n = [[14, 10, -8], [8, 14, -10]]; P.h = [-10, 26, 28]; P.lev = 0.9; P.b[0] = { ...foot(0.058, 0, 0), y: 0.205 + 0.016 * n, z: 0.055 + 0.01 * n, m: 236, a: 50, out: 0.75, up: 0.7 }; P.ear = [[-10, 14, 12], [0, 0, 0]]; return P; }
function cRub(t: number): QPose { // leaning along a corner or a shin (contact on +X)
  const P = cWalk(t); P.r[2] += -9; P.s[1][1] += 9; P.s[2][1] += 7; P.n = [[8, 10, 0], [8, 14, 0]]; P.h = [6 + 9 * wave(t), 18, -26 + 12 * wave(t, 0.2)]; P.lev = 0.85; P.ear = [[-16, 12, 8], [0, 0, 0]]; P.p[1] += 0.006; return tail(P, [58, 26, 8, 0, -4, -10, -18], [6, 6, 4, 2, 0, 2, 4].map((v) => v + 3 * wave(6 * t)));
}
function cPet(t: number): QPose { // back rises into the hand
  const P = rest(C), k = 0.5 + 0.5 * wave(t); P.p = [0, 0.008 + 0.012 * k, 0]; P.r = [-14 - 4 * k, 0, 3 * wave(t, 0.3)]; P.s = [[2, 0, 0], [20, 0, 0], [8, 0, 0]]; P.n = [[14, 0, 0], [12, 0, 0]]; P.h = [18 + 8 * wave(t, 0.4), 10 * wave(t, 0.15), 12 * wave(t, 0.15)]; P.lev = 1; P.ear = [[-10, 14, 8], [-10, 14, 8]]; P.f[0].y = 0.012 * Math.max(0, wave(t)); P.f[1].y = 0.012 * Math.max(0, -wave(t));
  return tail(P, [62, 26, 6, 0, -4, -12, -20], wag(t, 10));
}
function cRoll(t: number): QPose { // belly up, wriggling
  const P = rest(C), q = wave(t); P.r = [0, 0, 0]; P.s = [[-10, 10 * q, 0], [-12, 12 * q, 0], [-10, 10 * q, 0]]; P.n = [[-6, 8 * q, 0], [-4, 10 * q, 0]]; P.h = [-6, 0, 14 * q];
  P.f = [foot(0.034, 0.125, 130, { y: 0.075 + 0.012 * wave(2 * t), a: -60 }), foot(-0.034, 0.12, 130, { y: 0.08 - 0.012 * wave(2 * t), a: -60 })]; P.b = [foot(0.055, -0.1, 60, { y: 0.06, a: -20, out: 0.5 }), foot(-0.055, -0.11, 60, { y: 0.065, a: -20, out: 0.5 })];
  tail(P, [-20, 0, 0, 0, 0, 0, 0], wag(t, 16)); P.g = { p: [0, 0.262, 0], r: [0, 0, 168 + 22 * q] }; return breathe(P, 2 * t);
}
function cMeow(base: (t: number) => QPose) { return (t: number) => { const P = base(t), k = ss(0.12, 0.3, t) * (1 - ss(0.62, 0.85, t)); P.jaw = 24 * k; P.h[0] += 14 * k; P.n[0][0] += 5 * k; P.ear = [[-6 * k, 3 * k, 0], [-6 * k, 3 * k, 0]]; return P; }; }
function cJump(t: number): QPose { // launch → stretched → land; vertical path is added by the behaviour
  const a = cCrouch(0), b = rest(C), c = rest(C), d = rest(C);
  b.r = [34, 0, 0]; b.p = [0, 0.03, 0.03]; b.f = [foot(0.03, 0.2, 60, { y: 0.17, a: -40 }), foot(-0.03, 0.2, 60, { y: 0.17, a: -40 })]; b.b = [foot(0.034, -0.17, 78, { a: -50 }), foot(-0.034, -0.17, 78, { a: -50 })]; b.n = [[-14, 0, 0], [-8, 0, 0]]; b.lev = 1; b.h = [4, 0, 0]; tail(b, [-30, 0, 4, 4, 4, 4, 4]);
  c.r = [4, 0, 0]; c.f = [foot(0.03, 0.21, 40, { y: 0.09, a: -30 }), foot(-0.03, 0.21, 40, { y: 0.09, a: -30 })]; c.b = [foot(0.034, -0.24, 60, { y: 0.09, a: -60 }), foot(-0.034, -0.24, 60, { y: 0.09, a: -60 })]; c.lev = 1; tail(c, [10, 10, 4, 0, 0, 0, 0]);
  d.r = [-20, 0, 0]; d.p = [0, -0.02, 0]; d.f = [foot(0.034, 0.15, 60), foot(-0.034, 0.15, 60)]; d.b = [foot(0.034, -0.06, 40, { y: 0.03 }), foot(-0.034, -0.06, 40, { y: 0.03 })]; d.lev = 1; tail(d, [30, 16, 8, 0, 0, 0, 0]);
  return keys(t, [[0, a], [0.25, a], [0.42, b], [0.62, c], [0.84, d], [1, cStand()]]);
}
const cLook = (t: number): QPose => { const P = cSit(t); const y = 26 * (ss(0.1, 0.2, t) - ss(0.42, 0.52, t)) - 30 * (ss(0.55, 0.65, t) - ss(0.88, 0.98, t)); P.n[0][1] = y * 0.5; P.n[1][1] = y * 0.6; P.h[0] = -4; P.ear = [[0, -8 * Math.max(0, wave(3 * t)), 0], [0, 10 * Math.max(0, wave(2 * t, 0.3)), 0]]; P.ty!.yaw[5] += 14 * wave(4 * t); P.ty!.yaw[6] += 26 * wave(4 * t, -0.1); return P; };

export const CAT_CLIPS: QClip[] = [
  { name: 'stand', dur: 4, n: 16, loop: true, look: 1, fn: cStand },
  { name: 'walk', dur: 0.62, n: 20, loop: true, stride: 0.44, look: 1, fn: cWalk },
  { name: 'trot', dur: 0.4, n: 16, loop: true, stride: 0.68, look: 0.5, fn: cTrot },
  { name: 'run', dur: 0.3, n: 14, loop: true, stride: 1.15, look: 0, fn: cRun },
  { name: 'stalk', dur: 1.05, n: 20, loop: true, stride: 0.26, look: 0.6, fn: cStalk },
  { name: 'crouch', dur: 1.8, n: 32, loop: true, look: 0.5, fn: cCrouch },
  { name: 'sit', dur: 4, n: 16, loop: true, look: 1, geo: 'sit', fn: cSit },
  { name: 'sitlook', dur: 9, n: 72, loop: true, look: 0.4, geo: 'sit', fn: cLook },
  { name: 'loaf', dur: 4.4, n: 16, loop: true, look: 1, geo: 'loaf', fn: cLoaf },
  { name: 'lie', dur: 4.4, n: 16, loop: true, look: 1, geo: 'lie', fn: cLie },
  { name: 'curl', dur: 3.6, n: 16, loop: true, look: 0, geo: 'curl', fn: cCurl },
  { name: 'side', dur: 3.6, n: 16, loop: true, look: 0, geo: 'side', fn: cSide },
  { name: 'lick', dur: 5, n: 90, loop: true, look: 0, geo: 'sit', fn: cLick },
  { name: 'groom', dur: 2.6, n: 40, loop: true, look: 0, geo: 'groom', fn: cGroom },
  { name: 'scratch', dur: 1.7, n: 60, loop: true, look: 0, geo: 'sit', fn: cScratch },
  { name: 'stretch', dur: 3.6, n: 50, loop: false, look: 0, fn: cStretch },
  { name: 'eat', dur: 2.2, n: 40, loop: true, look: 0, fn: cEat },
  { name: 'rub', dur: 1.1, n: 24, loop: true, stride: 0.44, look: 0, fn: cRub },
  { name: 'pet', dur: 1.8, n: 24, loop: true, look: 0.3, fn: cPet },
  { name: 'roll', dur: 2.2, n: 32, loop: true, look: 0, fn: cRoll },
  { name: 'meow', dur: 0.95, n: 20, loop: false, look: 1, fn: cMeow(cStand) },
  { name: 'sitmeow', dur: 0.95, n: 20, loop: false, look: 1, geo: 'sit', fn: cMeow(cSit) },
  { name: 'jump', dur: 0.8, n: 28, loop: false, look: 0, fn: cJump },
];

// ─────────────────────────────────────────────────────────────── yard dog
const K = DOG;
const DT_REST = [-38, -12, 0, 10, 14, 16, 14], DT_UP = [34, 24, 18, 14, 10, 6, 4];
function dStand(t = 0): QPose { const P = rest(K); P.h = [-6, 0, 0]; P.lev = 0.7; tail(P, DT_REST, wag(t, 8, 2)); return breathe(P, t * 2); }
function dWag(t = 0): QPose { const P = dStand(t); P.jaw = 12 + 4 * wave(4 * t); P.n[0][0] = 6; P.r[1] = 3 * wave(6 * t); P.s[1][1] = -3 * wave(6 * t); P.ear = [[-20, 8, 0], [-20, 8, 0]]; return tail(P, DT_UP, wag(t, 38, 6)); }
function dWalk(t: number): QPose { const P = rest(K); P.n = [[-6, 0, 0], [-6, 0, 0]]; P.h = [-10 + 3 * wave(2 * t, 0.2), 0, 0]; P.lev = 1; gait(K, P, t, { stride: 0.92, duty: 0.62, ph: WALK, lift: 0.06, narrow: 0.75, bob: 0.007, roll: 2, yaw: 2.4, swingM: 48 }); return tail(P, [-24, 0, 8, 10, 12, 10, 8], wag(t, 10)); }
function dTrot(t: number): QPose { const P = rest(K); P.p[1] = -0.012; P.n = [[-4, 0, 0], [-6, 0, 0]]; P.h = [-8 + 2 * wave(2 * t), 0, 0]; P.lev = 1; P.jaw = 9; gait(K, P, t, { stride: 1.35, duty: 0.44, ph: TROT, lift: 0.085, narrow: 0.6, bob: 0.016, roll: 1.4, yaw: 1.8, swingM: 58 }); return tail(P, [18, 16, 12, 8, 6, 4, 2], wag(t, 9)); }
function dSit(t = 0): QPose {
  const P = rest(K); P.r = [58, 0, 0]; P.s = [[0, 0, 0], [-10, 0, 0], [-14, 0, 0]]; P.n = [[14, 0, 0], [6, 0, 0]]; P.h = [-4, 0, 0]; P.lev = 1; P.jaw = 11 + 5 * wave(5 * t); P.f = [foot(0.05, 0.14, 84, { up: 0.1 }), foot(-0.05, 0.14, 84, { up: 0.1 })]; P.b = [foot(0.1, -0.02, 7, { out: 0.45, up: 0.75, yaw: 14 }), foot(-0.1, -0.02, 7, { out: 0.45, up: 0.75, yaw: 14 })];
  seat(K, P, 0.385, 0.1, 0.14); P.w = { pelvis: [1.15, 1.05, 1] }; P.ty = { y: 0.03, yaw: wag(t, 16, 2).map((v, i) => 170 - i * 12 + v) }; return breathe(P, t * 3);
}
function dLie(t = 0): QPose { // dozing, chin on the paws
  const P = rest(K); P.p = [0, -0.362, 0]; P.r = [0, 0, 8]; P.s = [[0, 0, 0], [2, 0, 0], [0, 0, -6]]; P.n = [[-22, 0, 0], [-24, 0, 0]]; P.h = [-3, 0, 0]; P.lev = 1; P.f = [foot(0.062, 0.45, 3, { out: 0.3 }), foot(-0.055, 0.42, 3, { out: 0.3 })]; P.b = [foot(0.105, -0.185, 5, { out: 0.35, up: 0.1, yaw: 8 }), foot(-0.095, -0.17, 5, { out: 0.35, up: 0.1, yaw: 8 })];
  P.w = { pelvis: [1.12, 0.96, 1], sp1: [1.14, 1, 1], sp2: [1.1, 1, 1] }; P.ty = { y: 0.028, yaw: [166, 146, 124, 104, 88, 76, 66] }; return breathe(P, t, 1.2);
}
function dSphinx(t = 0): QPose { const P = dLie(t); P.n = [[16, 0, 0], [10, 0, 0]]; P.h = [-6, 0, 0]; P.jaw = 12 + 6 * wave(6 * t); return P; }
function dSide(t = 0): QPose { const P = rest(K); P.s = [[-2, 0, 0], [-4, 0, 0], [0, 0, 0]]; P.n = [[-12, 0, 5], [-10, 0, 5]]; P.h = [-6, 0, 0]; P.f = [foot(0.07, 0.3, 62, { y: 0.09, a: -30 }), foot(-0.06, 0.24, 66, { y: 0.07, a: -40 })]; P.b = [foot(0.07, -0.24, 44, { y: 0.06, a: -20 }), foot(-0.06, -0.34, 50, { y: 0.03, a: -30 })]; tail(P, [-30, -4, 8, 10, 6, 4, 4]); P.g = { p: [0.42, 0.092, 0], r: [0, 0, 88] }; return breathe(P, t, 1.5); }
function dBark(t: number): QPose { const P = dStand(0), k = Math.pow(Math.max(0, wave(2 * t)), 0.6); P.p = [0, 0.006 * k, -0.02 * k]; P.r = [3 * k, 0, 0]; P.n = [[16 + 6 * k, 0, 0], [10, 0, 0]]; P.h = [6 + 10 * k, 0, 0]; P.lev = 1; P.jaw = 28 * k; P.ear = [[8, -6, 0], [8, -6, 0]]; return tail(P, DT_UP, wag(t, 10, 2)); }
function dSniff(t: number): QPose { const P = dWalk(t); P.n = [[-44, 0, 0], [-38, 8 * wave(t), 0]]; P.h = [-52 + 4 * wave(4 * t), 10 * wave(t), 0]; P.r[0] = -5; P.p[1] -= 0.02; return P; }
export const DOG_CLIPS: QClip[] = [
  { name: 'stand', dur: 4, n: 20, loop: true, look: 1, fn: dStand }, { name: 'wag', dur: 1.6, n: 48, loop: true, look: 1, fn: dWag }, { name: 'walk', dur: 0.82, n: 20, loop: true, stride: 0.92, look: 1, fn: dWalk }, { name: 'trot', dur: 0.52, n: 16, loop: true, stride: 1.35, look: 0.6, fn: dTrot },
  { name: 'sit', dur: 3, n: 40, loop: true, look: 1, geo: 'sit', fn: dSit }, { name: 'doze', dur: 4.2, n: 16, loop: true, look: 0, geo: 'lie', fn: dLie }, { name: 'lie', dur: 3, n: 44, loop: true, look: 1, geo: 'lie', fn: dSphinx }, { name: 'side', dur: 4.2, n: 16, loop: true, look: 0, geo: 'side', fn: dSide },
  { name: 'bark', dur: 0.9, n: 24, loop: true, look: 0.5, fn: dBark }, { name: 'sniff', dur: 1.1, n: 24, loop: true, stride: 0.7, look: 0, fn: dSniff },
];
void D;
