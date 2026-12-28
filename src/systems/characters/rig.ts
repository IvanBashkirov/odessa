// Skeleton shared by the offline sculptor (assets-src/characters) and the runtime. No three.js dependency.
// Model space: metres, Y up, the figure FACES +Z, its LEFT is +X. In the neutral pose every bone frame is axis aligned
// and the arms hang straight down, so pose rotations read as plain anatomy.

export type V3 = [number, number, number];
export type Q4 = [number, number, number, number];

export const BONES = [
  'hips', 'spine1', 'spine2', 'spine3', 'neck', 'head',
  'clavL', 'upArmL', 'foreArmL', 'foreTwistL', 'handL', 'thumb1L', 'thumb2L', 'index1L', 'index2L', 'fing1L', 'fing2L',
  'clavR', 'upArmR', 'foreArmR', 'foreTwistR', 'handR', 'thumb1R', 'thumb2R', 'index1R', 'index2R', 'fing1R', 'fing2R',
  'thighL', 'shinL', 'footL', 'toeL', 'thighR', 'shinR', 'footR', 'toeR',
  'shoulderHL', 'elbowHL', 'hipHL', 'kneeHL', 'shoulderHR', 'elbowHR', 'hipHR', 'kneeHR',
  'prop',
] as const;
export type BoneName = (typeof BONES)[number];
export const NB = BONES.length;
export const B = Object.fromEntries(BONES.map((b, i) => [b, i])) as Record<BoneName, number>;

const P: Record<BoneName, BoneName | null> = {
  hips: null, spine1: 'hips', spine2: 'spine1', spine3: 'spine2', neck: 'spine3', head: 'neck',
  clavL: 'spine3', upArmL: 'clavL', foreArmL: 'upArmL', foreTwistL: 'foreArmL', handL: 'foreArmL',
  thumb1L: 'handL', thumb2L: 'thumb1L', index1L: 'handL', index2L: 'index1L', fing1L: 'handL', fing2L: 'fing1L',
  clavR: 'spine3', upArmR: 'clavR', foreArmR: 'upArmR', foreTwistR: 'foreArmR', handR: 'foreArmR',
  thumb1R: 'handR', thumb2R: 'thumb1R', index1R: 'handR', index2R: 'index1R', fing1R: 'handR', fing2R: 'fing1R',
  thighL: 'hips', shinL: 'thighL', footL: 'shinL', toeL: 'footL', thighR: 'hips', shinR: 'thighR', footR: 'shinR', toeR: 'footR',
  shoulderHL: 'clavL', elbowHL: 'upArmL', hipHL: 'hips', kneeHL: 'thighL',
  shoulderHR: 'clavR', elbowHR: 'upArmR', hipHR: 'hips', kneeHR: 'thighR',
  prop: null,
};
export const PARENT: Int8Array = Int8Array.from(BONES.map((b) => (P[b] ? B[P[b]!] : -1)));
/** helper bone → the bone whose rotation it halves */
export const HELPERS: [number, number][] = [
  [B.shoulderHL, B.upArmL], [B.elbowHL, B.foreArmL], [B.hipHL, B.thighL], [B.kneeHL, B.shinL],
  [B.shoulderHR, B.upArmR], [B.elbowHR, B.foreArmR], [B.hipHR, B.thighR], [B.kneeHR, B.shinR],
];

export const ARM_REST = (42 * Math.PI) / 180; // arm angle from vertical in the sculpting (bind) pose

export interface Rig {
  id: string;
  height: number;
  /** bind-pose joint positions, model space */
  joint: Float64Array;
  /** bind-pose world rotation of each bone (z-rotation angle only) */
  bindRot: Float64Array;
  /** joint offset from the parent, in the parent's frame (constant) */
  offset: Float64Array;
  // handy lengths
  upperArm: number; foreArm: number; hand: number; thigh: number; shin: number; ankleH: number; footFwd: number; heelBack: number;
  hipY: number; hipX: number; shoulderY: number; shoulderX: number; headR: number;
  posture: Posture;
}
export interface Posture { spine: number; neck: number; head: number; knee: number; shoulders: number; toeOut: number; armOut: number; /** extra half width of the trunk, in arm lengths */ girth: number }

export type Joints = Record<string, V3>;

/** canonical adult sculpts */
export function canonJoints(sex: 'm' | 'f'): Joints {
  const s = sex === 'm' ? 1 : 0.933;
  const sh = sex === 'm' ? 0.182 : 0.153;
  const hx = sex === 'm' ? 0.092 : 0.094;
  const a = ARM_REST;
  const Lu = 0.285 * s, Lf = 0.252 * s;
  const S: V3 = [sh, 1.44 * s, -0.02 * s];
  const d: V3 = [Math.sin(a), -Math.cos(a), 0];
  const at = (o: V3, t: number, side = 0, fwd = 0): V3 => [o[0] + d[0] * t + Math.cos(a) * side, o[1] + d[1] * t + Math.sin(a) * side, o[2] + fwd];
  const E = at(S, Lu), W = at(E, Lf);
  const h = sex === 'm' ? 1 : 0.9;
  // hand hangs with the palm facing the thigh, thumb forward (+Z). `side` > 0 = back of the hand
  const j: Joints = {
    hips: [0, 0.965 * s, 0], spine1: [0, 1.055 * s, -0.012 * s], spine2: [0, 1.165 * s, -0.018 * s], spine3: [0, 1.29 * s, -0.022 * s],
    neck: [0, 1.485 * s, -0.03 * s], head: [0, 1.572 * s, -0.012 * s],
    clavL: [0.025, 1.45 * s, -0.005 * s], upArmL: S, foreArmL: E, foreTwistL: at(E, Lf * 0.5), handL: W,
    thumb1L: at(W, 0.03 * h, -0.006, 0.026 * h), thumb2L: at(W, 0.063 * h, -0.012, 0.05 * h),
    index1L: at(W, 0.09 * h, 0, 0.027 * h), index2L: at(W, 0.13 * h, 0, 0.029 * h),
    fing1L: at(W, 0.09 * h, 0, -0.008 * h), fing2L: at(W, 0.133 * h, 0, -0.008 * h),
    thighL: [hx, 0.925 * s, -0.002], shinL: [hx + 0.018 * s, 0.495 * s, 0.006 * s], footL: [hx + 0.036 * s, 0.08 * s, -0.028 * s],
    toeL: [hx + 0.036 * s, 0.022 * s, 0.112 * s],
    prop: [0, 0, 0],
  };
  j.shoulderHL = S; j.elbowHL = E; j.hipHL = j.thighL; j.kneeHL = j.shinL;
  return mirror(j);
}
function mirror(j: Joints): Joints {
  for (const b of BONES) if (b.endsWith('R') && !j[b]) { const l = j[b.slice(0, -1) + 'L']; j[b] = [-l[0], l[1], l[2]]; }
  return j;
}

/** per-bone fit factors, [along, radial] */
export interface Fit { len: Partial<Record<string, number>>; rad: Partial<Record<string, number>> }
const base = (b: string) => b.replace(/[LR]$/, '');
const FITS: Record<string, Fit> = {
  adult: { len: {}, rad: {} },
  elder: { len: { thigh: 0.97, shin: 0.97 }, rad: { upArm: 0.95, foreArm: 0.96, foreTwist: 0.96, shin: 0.95 } },
  // broad builds: a wider girdle and pelvis so that the arms and legs clear the bigger trunk
  adultH: { len: {}, rad: { clav: 1.08, neck: 1.13, upArm: 1.16, foreArm: 1.10, foreTwist: 1.06, hand: 1.04, thigh: 1.10, shin: 1.09, hips: 1.06, spine3: 1.05 } },
  elderH: { len: { thigh: 0.97, shin: 0.97 }, rad: { clav: 1.06, neck: 1.10, upArm: 1.13, foreArm: 1.06, foreTwist: 1.03, hand: 1.02, thigh: 1.08, shin: 1.05, hips: 1.06, spine3: 1.04 } },
  teen: {
    len: { spine1: 0.97, spine2: 0.95, spine3: 0.93, clav: 0.9, upArm: 1.0, foreArm: 1.0 },
    rad: { hips: 0.88, spine1: 0.88, spine2: 0.87, spine3: 0.87, clav: 0.86, upArm: 0.84, foreArm: 0.86, foreTwist: 0.88, thigh: 0.86, shin: 0.86, hand: 0.95, head: 1.05, neck: 0.88, foot: 1.0, toe: 1.0, shoulderH: 0.85, elbowH: 0.85, hipH: 0.87, kneeH: 0.87 },
  },
  child: {
    len: { spine1: 1.0, spine2: 0.98, spine3: 0.93, neck: 0.85, clav: 0.86, upArm: 0.9, foreArm: 0.9, thigh: 0.88, shin: 0.88, hand: 0.98, head: 1.3 },
    rad: { hips: 0.93, spine1: 0.96, spine2: 0.94, spine3: 0.88, clav: 0.84, upArm: 0.86, foreArm: 0.9, foreTwist: 0.93, thigh: 0.88, shin: 0.9, hand: 1.02, thumb: 1, head: 1.3, neck: 0.95, foot: 1.08, toe: 1.08, shoulderH: 0.86, elbowH: 0.88, hipH: 0.9, kneeH: 0.9 },
  },
};
export function fitFor(age: string): (bone: string) => [number, number] {
  const f = FITS[age] ?? FITS.adult;
  return (b) => {
    const k = base(b);
    const map: Record<string, string> = { shoulderH: 'upArm', elbowH: 'foreArm', hipH: 'thigh', kneeH: 'shin', foreTwist: 'foreArm' };
    const fing = /^(thumb|index|fing)/.test(k) ? 'hand' : k;
    const l = f.len[fing] ?? f.len[map[k] ?? ''] ?? 1;
    const r = f.rad[k] ?? f.rad[fing] ?? f.rad[map[k] ?? ''] ?? 1;
    return [l, r];
  };
}

const POSTURE: Record<string, Posture> = {
  adult: { spine: 0, neck: 0, head: 0, knee: 0, shoulders: 0, toeOut: 0.14, armOut: 0.09, girth: 0.03 },
  teen: { spine: 0.05, neck: 0.1, head: -0.08, knee: 0, shoulders: 0.04, toeOut: 0.08, armOut: 0.07, girth: 0.0 },
  child: { spine: -0.02, neck: 0, head: 0, knee: 0, shoulders: 0, toeOut: 0.06, armOut: 0.12, girth: 0.0 },
  adultH: { spine: -0.03, neck: 0.03, head: 0, knee: 0, shoulders: 0, toeOut: 0.24, armOut: 0.24, girth: 0.1 },
  elderH: { spine: 0.2, neck: 0.18, head: -0.24, knee: 0.12, shoulders: 0.1, toeOut: 0.27, armOut: 0.24, girth: 0.09 },
  elder: { spine: 0.3, neck: 0.2, head: -0.34, knee: 0.16, shoulders: 0.12, toeOut: 0.22, armOut: 0.12, girth: 0.04 },
};

function dirAngle(a: V3, b: V3): number { return Math.atan2(b[0] - a[0], -(b[1] - a[1])); } // rotation about Z taking -Y to a→b (xy only)

const rigCache = new Map<string, Rig>();
export function rigFor(sex: 'm' | 'f', age: string): Rig {
  const id = sex + '_' + age;
  let r = rigCache.get(id);
  if (!r) rigCache.set(id, (r = makeRig(id, sex, age)));
  return r;
}

function makeRig(id: string, sex: 'm' | 'f', age: string): Rig {
  const c = canonJoints(sex);
  const fit = fitFor(age);
  // rebuild joints by walking the tree with scaled offsets
  const j: Joints = {};
  for (const b of BONES) {
    const p = P[b];
    if (!p) { j[b] = [...c[b]] as V3; continue; }
    const helperOf: Record<string, string> = { shoulderH: 'upArm', elbowH: 'foreArm', hipH: 'thigh', kneeH: 'shin' };
    const hb = helperOf[base(b)];
    if (hb) continue;
    const [l, rad] = fit(p);
    const d: V3 = [c[b][0] - c[p][0], c[b][1] - c[p][1], c[b][2] - c[p][2]];
    // the pelvis→hip joint and chest→clavicle offsets are widths, the rest lengths
    const wide = b.startsWith('thigh') || b.startsWith('clav');
    j[b] = [j[p][0] + d[0] * (wide ? rad : l), j[p][1] + d[1] * l, j[p][2] + d[2] * (wide ? rad : l)];
  }
  for (const s of ['L', 'R']) { j['shoulderH' + s] = j['upArm' + s]; j['elbowH' + s] = j['foreArm' + s]; j['hipH' + s] = j['thigh' + s]; j['kneeH' + s] = j['shin' + s]; }
  // drop so that the ankle keeps its height above the sole
  const sole = j.footL[1] - c.footL[1] * fit('footL')[1];
  for (const k of new Set(Object.keys(j))) if (k !== 'prop' && !j[k].hasOwnProperty('done')) { j[k] = [j[k][0], j[k][1] - sole, j[k][2]]; }
  return finishRig(id, sex, j, c, fit, age);
}

function finishRig(id: string, sex: 'm' | 'f', j: Joints, c: Joints, fit: (b: string) => [number, number], age: string): Rig {
  const joint = new Float64Array(NB * 3), bindRot = new Float64Array(NB), offset = new Float64Array(NB * 3);
  const ang: Record<string, number> = {};
  for (const s of ['L', 'R']) {
    const arm = dirAngle(j['upArm' + s], j['foreArm' + s]);
    for (const b of ['upArm', 'foreArm', 'foreTwist', 'hand', 'thumb1', 'thumb2', 'index1', 'index2', 'fing1', 'fing2', 'shoulderH', 'elbowH']) ang[b + s] = arm;
    ang['thigh' + s] = ang['hipH' + s] = dirAngle(j['thigh' + s], j['shin' + s]);
    ang['shin' + s] = ang['kneeH' + s] = dirAngle(j['shin' + s], j['foot' + s]);
  }
  BONES.forEach((b, i) => { joint.set(j[b], i * 3); bindRot[i] = ang[b] ?? 0; });
  for (let i = 0; i < NB; i++) {
    const p = PARENT[i];
    if (p < 0) { offset.set(joint.subarray(i * 3, i * 3 + 3), i * 3); continue; }
    const dx = joint[i * 3] - joint[p * 3], dy = joint[i * 3 + 1] - joint[p * 3 + 1], dz = joint[i * 3 + 2] - joint[p * 3 + 2];
    const a = -bindRot[p], ca = Math.cos(a), sa = Math.sin(a);
    offset[i * 3] = ca * dx - sa * dy; offset[i * 3 + 1] = sa * dx + ca * dy; offset[i * 3 + 2] = dz;
  }
  const L = (a: string, b: string) => Math.hypot(j[a][0] - j[b][0], j[a][1] - j[b][1], j[a][2] - j[b][2]);
  const hs = fit('head')[0], s = sex === 'm' ? 1 : 0.933, ft = fit('footL')[1];
  return {
    id, joint, bindRot, offset,
    height: j.head[1] + (1.78 * s - c.head[1]) * hs,
    upperArm: L('upArmL', 'foreArmL'), foreArm: L('foreArmL', 'handL'), hand: 0.18 * (sex === 'm' ? 1 : 0.9) * fit('handL')[0],
    thigh: L('thighL', 'shinL'), shin: L('shinL', 'footL'), ankleH: j.footL[1], footFwd: 0.14 * s * ft, heelBack: 0.05 * s * ft,
    hipY: j.thighL[1], hipX: j.thighL[0], shoulderY: j.upArmL[1], shoulderX: j.upArmL[0], headR: 0.1 * s * hs,
    posture: { ...(POSTURE[age] ?? POSTURE.adult), ...(sex === 'f' && age === 'adult' ? { armOut: 0.17 } : {}) },
  };
}

/** Matrices that carry canonical-sculpt vertices onto a fitted rig: for bone b, v' = J' + A (v - J), A = R diag(rad, len, rad) R^T. 12 floats per bone (row major 3x4). */
export function fitMatrices(sex: 'm' | 'f', age: string): Float64Array {
  const c = rigFor(sex, 'adult'), r = rigFor(sex, age), fit = fitFor(age);
  const m = new Float64Array(NB * 12);
  for (let b = 0; b < NB; b++) {
    const [l, rad] = b === B.prop ? [1, 1] : fit(BONES[b]);
    const a = c.bindRot[b], ca = Math.cos(a), sa = Math.sin(a);
    const a00 = ca * ca * rad + sa * sa * l, a01 = ca * sa * (rad - l), a11 = sa * sa * rad + ca * ca * l;
    const jx = c.joint[b * 3], jy = c.joint[b * 3 + 1], jz = c.joint[b * 3 + 2];
    m.set([a00, a01, 0, r.joint[b * 3] - (a00 * jx + a01 * jy), a01, a11, 0, r.joint[b * 3 + 1] - (a01 * jx + a11 * jy), 0, 0, rad, r.joint[b * 3 + 2] - rad * jz], b * 12);
  }
  return m;
}
