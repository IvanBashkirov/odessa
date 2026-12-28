// The four-legged rig (cat, dog): joints in the standing bind pose, and the solver that turns a readable pose into bone matrices.
import { add, aim, ap, D, dir, ident, inv, knee, len, mm, mix, rot, sub, tr, type M, type V3 } from './math';

export interface QuadSpec {
  name: string;
  /** joints (left side = +x) */
  pelvis: V3; sp1: V3; sp2: V3; chest: V3; neck1: V3; neck2: V3; head: V3; jaw: V3; ear: V3;
  tail: V3[]; shoulder: V3; elbow: V3; wrist: V3; fpaw: V3; hip: V3; knee: V3; hock: V3; hpaw: V3;
}
export const QB = ['pelvis', 'sp1', 'sp2', 'chest', 'neck1', 'neck2', 'head', 'jaw', 'earL', 'earR',
  'tail0', 'tail1', 'tail2', 'tail3', 'tail4', 'tail5', 'tail6',
  'armL', 'foreL', 'handL', 'armR', 'foreR', 'handR', 'thighL', 'shinL', 'metaL', 'toeL', 'thighR', 'shinR', 'metaR', 'toeR'] as const;
export type QBone = (typeof QB)[number];
export const qi = Object.fromEntries(QB.map((n, i) => [n, i])) as Record<QBone, number>;
const mir = (v: V3): V3 => [-v[0], v[1], v[2]];

/** Feet are given in model space: ground contact of the paw; m = angle of the pastern / metatarsus above the horizontal (90 = upright, 0 = flat on the ground), a = paw pitch, out = how far elbow / knee turns outward, yaw = where the paw points */
export interface Foot { x: number; y: number; z: number; m: number; a: number; out: number; yaw: number; /** 0..1: pole pushed up/back instead of the default */ up?: number }
export interface QPose {
  p: V3; r: V3; s: [V3, V3, V3]; n: [V3, V3]; h: V3;
  /** 0..1: how much the head keeps the given pitch/roll relative to the world instead of the neck */ lev: number;
  ear: [V3, V3]; jaw: number;
  /** pitch, yaw per tail joint */ t: [number, number][];
  f: [Foot, Foot]; b: [Foot, Foot];
  /** cross-section scale of the trunk bones */ w: Partial<Record<QBone, V3>>;
  /** whole-body transform applied last (rolling on the side) */ g?: { p: V3; r: V3 };
  /** tail lying on the ground: absolute compass-like yaw (0 = +Z, 90 = +X) per joint; the height follows the floor at `ty` */ ty?: { y: number; yaw: number[] };
  /** neck root shift in chest space: sinks the head into the shoulders */ ns?: V3;
  /** shoulder joint shift */ sh?: [V3, V3];
}
export const CAT: QuadSpec = {
  name: 'cat', pelvis: [0, 0.214, -0.13], sp1: [0, 0.222, -0.075], sp2: [0, 0.222, -0.01], chest: [0, 0.216, 0.055], neck1: [0, 0.222, 0.125], neck2: [0, 0.246, 0.155], head: [0, 0.276, 0.185],
  jaw: [0, 0.281, 0.232], ear: [0.0285, 0.327, 0.212],
  tail: [[0, 0.229, -0.172], [0, 0.229, -0.212], [0, 0.229, -0.254], [0, 0.229, -0.298], [0, 0.229, -0.342], [0, 0.229, -0.384], [0, 0.229, -0.424], [0, 0.229, -0.462]],
  shoulder: [0.034, 0.163, 0.122], elbow: [0.036, 0.122, 0.078], wrist: [0.034, 0.038, 0.098], fpaw: [0.034, 0, 0.112],
  hip: [0.03, 0.196, -0.137], knee: [0.038, 0.128, -0.088], hock: [0.034, 0.07, -0.168], hpaw: [0.034, 0, -0.14],
};
/** дворняга: sandy, narrow, deep-chested, 52 cm at the shoulder, half-pricked ears, sabre tail */
export const DOG: QuadSpec = {
  name: 'dog', pelvis: [0, 0.475, -0.27], sp1: [0, 0.49, -0.16], sp2: [0, 0.487, -0.03], chest: [0, 0.472, 0.1], neck1: [0, 0.5, 0.21], neck2: [0, 0.565, 0.275], head: [0, 0.632, 0.325],
  jaw: [0, 0.628, 0.39], ear: [0.044, 0.7, 0.355],
  tail: [[0, 0.492, -0.345], [0, 0.492, -0.39], [0, 0.492, -0.435], [0, 0.492, -0.48], [0, 0.492, -0.525], [0, 0.492, -0.57], [0, 0.492, -0.615], [0, 0.492, -0.655]],
  shoulder: [0.062, 0.375, 0.235], elbow: [0.068, 0.275, 0.14], wrist: [0.064, 0.092, 0.165], fpaw: [0.064, 0, 0.2],
  hip: [0.056, 0.435, -0.285], knee: [0.068, 0.29, -0.19], hock: [0.062, 0.145, -0.37], hpaw: [0.062, 0, -0.325],
};
export function qJoints(s: QuadSpec): V3[] {
  const o: V3[] = []; const set = (n: QBone, v: V3) => { o[qi[n]] = v; };
  set('pelvis', s.pelvis); set('sp1', s.sp1); set('sp2', s.sp2); set('chest', s.chest); set('neck1', s.neck1); set('neck2', s.neck2); set('head', s.head); set('jaw', s.jaw);
  set('earL', s.ear); set('earR', mir(s.ear)); for (let i = 0; i < 7; i++) o[qi.tail0 + i] = s.tail[i];
  for (const [k, f] of [['L', (v: V3) => v], ['R', mir]] as const) {
    set(('arm' + k) as QBone, f(s.shoulder)); set(('fore' + k) as QBone, f(s.elbow)); set(('hand' + k) as QBone, f(s.wrist));
    set(('thigh' + k) as QBone, f(s.hip)); set(('shin' + k) as QBone, f(s.knee)); set(('meta' + k) as QBone, f(s.hock)); set(('toe' + k) as QBone, [f(s.hpaw)[0], 0.012, s.hpaw[2] + 0.002]);
  }
  return o;
}
export const foot = (x: number, z: number, m: number, o: Partial<Foot> = {}): Foot => ({ x, y: 0, z, m, a: 0, out: 0, yaw: 0, ...o });
export function rest(s: QuadSpec): QPose {
  const fm = Math.atan2(s.wrist[1], s.fpaw[2] - s.wrist[2]) / D, hm = Math.atan2(s.hock[1], s.hpaw[2] - s.hock[2]) / D;
  return {
    p: [0, 0, 0], r: [0, 0, 0], s: [[0, 0, 0], [0, 0, 0], [0, 0, 0]], n: [[0, 0, 0], [0, 0, 0]], h: [0, 0, 0], lev: 0, ear: [[0, 0, 0], [0, 0, 0]], jaw: 0,
    t: Array.from({ length: 7 }, () => [0, 0] as [number, number]),
    f: [foot(s.fpaw[0], s.fpaw[2], fm), foot(-s.fpaw[0], s.fpaw[2], fm)], b: [foot(s.hpaw[0], s.hpaw[2], hm), foot(-s.hpaw[0], s.hpaw[2], hm)], w: {},
  };
}
/** Bone matrices (bind → posed) in QB order, plus the posed head pivot. */
export function solveQuad(s: QuadSpec, P: QPose): { m: M[]; pivot: V3; world: M[] } {
  const J = qJoints(s), W: M[] = new Array(QB.length);
  const chain = (i: QBone, par: QBone, r: V3) => { W[qi[i]] = mm(mm(W[qi[par]], tr(sub(J[qi[i]], J[qi[par]]))), rot(r[0], r[1], r[2])); };
  W[0] = mm(tr(add(J[0], P.p)), rot(P.r[0], P.r[1], P.r[2]));
  chain('sp1', 'pelvis', P.s[0]); chain('sp2', 'sp1', P.s[1]); chain('chest', 'sp2', P.s[2]); chain('neck1', 'chest', P.n[0]); if (P.ns) { const q = dir(W[qi.chest], P.ns); W[qi.neck1][3] += q[0]; W[qi.neck1][7] += q[1]; W[qi.neck1][11] += q[2]; } chain('neck2', 'neck1', P.n[1]); chain('head', 'neck2', P.h);
  if (P.lev > 0) { // re-level: keep the head's yaw, take pitch / roll from h
    const H = W[qi.head], f = dir(H, [0, 0, 1]), y = Math.atan2(f[0], f[2]) / D, R = rot(P.h[0], y, P.h[2]);
    for (const k of [0, 1, 2, 4, 5, 6, 8, 9, 10]) H[k] = mix(H[k], R[k], P.lev);
    ortho(H);
  }
  chain('jaw', 'head', [-P.jaw, 0, 0]);
  chain('earL', 'head', P.ear[0]); chain('earR', 'head', [P.ear[1][0], -P.ear[1][1], -P.ear[1][2]]);
  // tail points backward (−Z): + pitch curls it up
  for (let i = 0; i < 7; i++) chain(QB[qi.tail0 + i], i ? QB[qi.tail0 + i - 1] : 'pelvis', [-P.t[i][0], -P.t[i][1], 0]);
  if (P.ty) { let at: V3 = [W[qi.tail0][3], W[qi.tail0][7], W[qi.tail0][11]]; for (let i = 0; i < 7; i++) {
    const l = s.tail[i][2] - s.tail[i + 1][2], g = P.ty.y * (1 - i * 0.05), dy = Math.max(-0.92, Math.min(0.6, ((g - at[1]) / l) * 0.8)), a = P.ty.yaw[i] * D, c = Math.sqrt(1 - dy * dy), d: V3 = [Math.sin(a) * c, dy, Math.cos(a) * c];
    const R = aim([0, 0, -1], [0, 1, 0], d, [0, 1, 0]); R[3] = at[0]; R[7] = at[1]; R[11] = at[2]; W[qi.tail0 + i] = R; at = add(at, [d[0] * l, d[1] * l, d[2] * l]); } }
  const leg = (front: boolean, k: 'L' | 'R', F: Foot) => {
    const sx = k === 'L' ? 1 : -1, n = front ? (['arm', 'fore', 'hand'] as const) : (['thigh', 'shin', 'meta'] as const);
    const i0 = qi[(n[0] + k) as QBone], i1 = qi[(n[1] + k) as QBone], i2 = qi[(n[2] + k) as QBone];
    const body = W[front ? qi.chest : 0]; let A = ap(body, sub(J[i0], J[front ? qi.chest : 0]));
    if (front && P.sh) A = add(A, dir(body, P.sh[k === 'L' ? 0 : 1]));
    const pawB: V3 = front ? [sx * s.fpaw[0], s.fpaw[1], s.fpaw[2]] : [sx * s.hpaw[0], s.hpaw[1], s.hpaw[2]];
    const L3 = len(sub(pawB, J[i2])), yaw = F.yaw * sx * D, c = Math.cos(F.m * D), paw: V3 = [F.x, F.y, F.z];
    const C: V3 = [paw[0] - Math.sin(yaw) * c * L3, paw[1] + Math.sin(F.m * D) * L3, paw[2] - Math.cos(yaw) * c * L3];
    const bodyF = dir(body, [0, 0, 1]), bodyU = dir(body, [0, 1, 0]), bodyX = dir(body, [sx, 0, 0]);
    const fw = front ? -1 : 1, up = F.up ?? 0.15;
    const pole: V3 = [0, 1, 2].map((q) => bodyF[q] * fw * (1 - Math.abs(F.out) * 0.6) + bodyX[q] * F.out + bodyU[q] * up) as V3;
    const l1 = len(sub(J[i1], J[i0])), l2 = len(sub(J[i2], J[i1])); const { k: K, c: C2 } = knee(A, C, l1, l2, pole);
    const over = sub(C2, C); paw[0] += over[0]; paw[1] += over[1]; paw[2] += over[2]; C[0] = C2[0]; C[1] = C2[1]; C[2] = C2[2]; // out of reach: the paw stays on the leg
    const poleB: V3 = [0, 0.15, fw];
    const set = (i: number, at: V3, d0: V3, d1: V3, p0: V3, p1: V3) => { const R = aim(d0, p0, d1, p1); R[3] = at[0]; R[7] = at[1]; R[11] = at[2]; W[i] = R; };
    set(i0, A, sub(J[i1], J[i0]), sub(K, A), poleB, pole); set(i1, K, sub(J[i2], J[i1]), sub(C2, K), poleB, pole);
    const pf: V3 = [Math.sin(yaw), 0, Math.cos(yaw)];
    if (front) { // the hand is one bone: pastern + paw
      const R = aim(sub(pawB, J[i2]), [0, 1, 0.3], sub(paw, C), [pf[0] * Math.sin(F.m * D) * 0.6, 1, pf[2] * Math.sin(F.m * D) * 0.6 + 0.0]);
      const Q = mm(rot(F.a, F.yaw * sx), ident()); const bl = Math.min(1, F.m / 45); // a steep pastern keeps the paw flat; a lying one follows the arm
      for (const q of [0, 1, 2, 4, 5, 6, 8, 9, 10]) R[q] = mix(R[q], Q[q], bl); ortho(R);
      const at = sub(paw, dir(R, sub(pawB, J[i2]))); const w = mix(1, 0.0, 0) ; R[3] = mix(C2[0], at[0], w); R[7] = mix(C2[1], at[1], w); R[11] = mix(C2[2], at[2], w); W[i2] = R;
    } else {
      set(i2, C2, sub(pawB, J[i2]), sub(paw, C), [0, 0.4, 1], [pf[0], 0.4, pf[2]]);
      const T = rot(F.a, F.yaw * sx), it = qi[('toe' + k) as QBone]; const off = sub(J[it], pawB); T[3] = paw[0] + off[0]; T[7] = paw[1] + off[1]; T[11] = paw[2] + off[2]; W[it] = T;
    }
  };
  leg(true, 'L', P.f[0]); leg(true, 'R', P.f[1]); leg(false, 'L', P.b[0]); leg(false, 'R', P.b[1]);
  const G = P.g ? mm(tr(P.g.p), rot(P.g.r[0], P.g.r[1], P.g.r[2])) : null;
  const m = W.map((w, i) => {
    let q = G ? mm(G, w) : w; const sc = P.w[QB[i]];
    if (sc) q = mm(q, Float64Array.of(sc[0], 0, 0, 0, 0, sc[1], 0, 0, 0, 0, sc[2], 0));
    return mm(q, tr([-J[i][0], -J[i][1], -J[i][2]]));
  });
  return { m, pivot: ap(m[qi.head], J[qi.head]), world: W };
}
function ortho(H: M) {
  let x: V3 = [H[0], H[4], H[8]], y: V3 = [H[1], H[5], H[9]]; const l = Math.hypot(...x) || 1; x = [x[0] / l, x[1] / l, x[2] / l];
  const d = x[0] * y[0] + x[1] * y[1] + x[2] * y[2]; y = [y[0] - d * x[0], y[1] - d * x[1], y[2] - d * x[2]]; const q = Math.hypot(...y) || 1; y = [y[0] / q, y[1] / q, y[2] / q];
  const z: V3 = [x[1] * y[2] - x[2] * y[1], x[2] * y[0] - x[0] * y[2], x[0] * y[1] - x[1] * y[0]];
  H[0] = x[0]; H[4] = x[1]; H[8] = x[2]; H[1] = y[0]; H[5] = y[1]; H[9] = y[2]; H[2] = z[0]; H[6] = z[1]; H[10] = z[2];
}
export { inv };
