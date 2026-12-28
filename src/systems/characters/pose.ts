// Posing kit: anatomical joint setters, two-bone IK with planted feet and oriented hands, periodic key curves.
// All angles in radians in the neutral frame (arms hanging): X+ bends the trunk forward / flexes knees, X− raises a limb forward,
// Y+ turns left, Z+ moves the left limb outward. Side `s` is +1 (left) or −1 (right); y/z angles are mirrored automatically.
import { ARM_REST, B, HELPERS, NB, PARENT, type Rig } from './rig';

export type Vec = [number, number, number];
export const TAU = Math.PI * 2;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
/** periodic smooth key curve: keys [time 0..1, ...values]; monotone cubic with flat extremes, so holds really hold */
export function keys(ph: number, k: number[][]): number[] {
  const n = k.length; ph -= Math.floor(ph);
  let i = n - 1; for (let j = 0; j < n; j++) if (k[j][0] <= ph) i = j; else break;
  if (k[0][0] > ph) i = n - 1;
  const a = k[i], b = k[(i + 1) % n];
  let ta = a[0], tb = b[0]; if (tb <= ta) tb += 1; let p = ph; if (p < ta) p += 1;
  const u = (p - ta) / (tb - ta || 1), e = u * u * u * (u * (u * 6 - 15) + 10);
  const m = mix(u * u * (3 - 2 * u), e, 0.35), out: number[] = [];
  for (let c = 1; c < a.length; c++) out.push(a[c] + (b[c] - a[c]) * m);
  return out;
}
/** loopable noise-like wander */
export const wob = (ph: number, seed: number, n = 1) => 0.5 * Math.sin(TAU * (ph * n + seed * 0.37)) + 0.3 * Math.sin(TAU * (ph * (n + 1) + seed * 0.71)) + 0.2 * Math.sin(TAU * (ph * (n + 2) + seed * 0.13));

export const POSE_LEN = NB * 4 + 6;
/** layout: NB local quaternions, hips position (3), prop position (3) */
export type PoseData = Float32Array;

const q0 = new Float64Array(4), q1 = new Float64Array(4), q2 = new Float64Array(4);
function qmul(o: Float64Array | number[], a: ArrayLike<number>, b: ArrayLike<number>, ai = 0, bi = 0, oi = 0) {
  const ax = a[ai], ay = a[ai + 1], az = a[ai + 2], aw = a[ai + 3], bx = b[bi], by = b[bi + 1], bz = b[bi + 2], bw = b[bi + 3];
  o[oi] = aw * bx + ax * bw + ay * bz - az * by; o[oi + 1] = aw * by - ax * bz + ay * bw + az * bx; o[oi + 2] = aw * bz + ax * by - ay * bx + az * bw; o[oi + 3] = aw * bw - ax * bx - ay * by - az * bz;
}
function qeul(o: Float64Array, x: number, y: number, z: number) { // Y * X * Z
  const cx = Math.cos(x / 2), sx = Math.sin(x / 2), cy = Math.cos(y / 2), sy = Math.sin(y / 2), cz = Math.cos(z / 2), sz = Math.sin(z / 2);
  o[0] = sx * cy * cz + cx * sy * sz; o[1] = cx * sy * cz - sx * cy * sz; o[2] = cx * cy * sz - sx * sy * cz; o[3] = cx * cy * cz + sx * sy * sz;
}
function qrot(q: ArrayLike<number>, qi: number, v: Vec): Vec {
  const x = q[qi], y = q[qi + 1], z = q[qi + 2], w = q[qi + 3];
  const tx = 2 * (y * v[2] - z * v[1]), ty = 2 * (z * v[0] - x * v[2]), tz = 2 * (x * v[1] - y * v[0]);
  return [v[0] + w * tx + y * tz - z * ty, v[1] + w * ty + z * tx - x * tz, v[2] + w * tz + x * ty - y * tx];
}
function qbasis(o: Float64Array, x: Vec, y: Vec, z: Vec) {
  const t = x[0] + y[1] + z[2]; let s;
  if (t > 0) { s = Math.sqrt(t + 1) * 2; o[3] = s / 4; o[0] = (y[2] - z[1]) / s; o[1] = (z[0] - x[2]) / s; o[2] = (x[1] - y[0]) / s; }
  else if (x[0] > y[1] && x[0] > z[2]) { s = Math.sqrt(1 + x[0] - y[1] - z[2]) * 2; o[3] = (y[2] - z[1]) / s; o[0] = s / 4; o[1] = (y[0] + x[1]) / s; o[2] = (z[0] + x[2]) / s; }
  else if (y[1] > z[2]) { s = Math.sqrt(1 + y[1] - x[0] - z[2]) * 2; o[3] = (z[0] - x[2]) / s; o[0] = (y[0] + x[1]) / s; o[1] = s / 4; o[2] = (z[1] + y[2]) / s; }
  else { s = Math.sqrt(1 + z[2] - x[0] - y[1]) * 2; o[3] = (x[1] - y[0]) / s; o[0] = (z[0] + x[2]) / s; o[1] = (z[1] + y[2]) / s; o[2] = s / 4; }
}
const dot = (a: Vec, b: Vec) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
const cross = (a: Vec, b: Vec): Vec => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
const norm = (a: Vec): Vec => { const l = Math.hypot(a[0], a[1], a[2]) || 1; return [a[0] / l, a[1] / l, a[2] / l]; };
const orth = (a: Vec, y: Vec): Vec => { const d = dot(a, y); return norm([a[0] - d * y[0], a[1] - d * y[1], a[2] - d * y[2]]); };

export interface Hand {
  /** wrist target. Units: arm lengths in frame 'chest' / 'head' / 'hips'; metres scaled by rig height / 1.78 in frame 'model'. x is outward for that side */
  p: Vec; frame?: 'chest' | 'head' | 'hips' | 'model';
  /** where the fingers point, where the thumb points (same frame, x outward) */
  f?: Vec; t?: Vec;
  /** where the elbow points */
  pole?: Vec;
  curl?: number | [number, number, number];
}
const SFX = (s: number) => (s > 0 ? 0 : B.clavR - B.clavL), LFX = (s: number) => (s > 0 ? 0 : B.thighR - B.thighL);

export class Poser {
  q = new Float64Array(NB * 4);
  hips: Vec = [0, 0, 0];
  prop: Vec = [0, 0, 0];
  wq = new Float64Array(NB * 4);
  wp = new Float64Array(NB * 3);
  rig!: Rig; k = 1; arm = 1; leg = 1;

  begin(rig: Rig) {
    this.rig = rig; this.k = rig.height / 1.78; this.arm = rig.upperArm + rig.foreArm; this.leg = rig.thigh + rig.shin;
    this.q.fill(0); for (let i = 0; i < NB; i++) this.q[i * 4 + 3] = 1;
    this.hips = [0, rig.joint[1], 0]; this.prop = [0, 0, 0];
    const p = rig.posture;
    if (p.spine) this.spine(p.spine);
    if (p.neck || p.head) { this.add(B.neck, p.neck, 0, 0); this.add(B.head, p.head, 0, 0); }
    for (const s of [1, -1]) { this.add(B.clavL + SFX(s), 0, -p.shoulders * s, 0); this.fingers(s, 0.42, 0.55, 0.25); }
  }
  set(b: number, x: number, y = 0, z = 0) { qeul(q0, x, y, z); this.q.set(q0, b * 4); }
  add(b: number, x: number, y = 0, z = 0) { qeul(q0, x, y, z); qmul(q1, this.q, q0, b * 4, 0, 0); this.q.set(q1, b * 4); }
  spine(flex: number, side = 0, twist = 0) { this.add(B.spine1, flex * 0.3, twist * 0.25, side * 0.3); this.add(B.spine2, flex * 0.38, twist * 0.35, side * 0.35); this.add(B.spine3, flex * 0.32, twist * 0.4, side * 0.35); }
  /** yaw + = left, pitch + = down, roll + = toward the right shoulder… (left ear up) */
  look(yaw: number, pitch = 0, roll = 0) { this.add(B.neck, pitch * 0.4, yaw * 0.42, roll * 0.45); this.add(B.head, pitch * 0.6, yaw * 0.58, roll * 0.55); }
  hipRot(x: number, y = 0, z = 0) { this.add(0, x, y, z); }
  /** forward kinematics for bones [from, to) — parents always precede children except the helpers, which are done in finish() */
  fk(from = 0, to = B.shoulderHL): void {
    if (from === 0 && to === 6) { this.fk(0, 5); this.fk(5, B.clavL); this.fk(B.clavL, B.upArmL + 1); this.fk(B.clavR, B.upArmR + 1); return; } // the trunk carries the shoulders with it: hand targets are measured from them
    const { q, wq, wp, rig } = this;
    for (let i = from; i < to; i++) {
      const p = PARENT[i];
      if (p < 0) { for (let c = 0; c < 4; c++) wq[i * 4 + c] = q[i * 4 + c]; for (let c = 0; c < 3; c++) wp[i * 3 + c] = this.hips[c]; continue; }
      qmul(wq, wq, q, p * 4, i * 4, i * 4);
      const o = qrot(wq, p * 4, [rig.offset[i * 3], rig.offset[i * 3 + 1], rig.offset[i * 3 + 2]]);
      wp[i * 3] = wp[p * 3] + o[0]; wp[i * 3 + 1] = wp[p * 3 + 1] + o[1]; wp[i * 3 + 2] = wp[p * 3 + 2] + o[2];
    }
  }
  pos(b: number): Vec { return [this.wp[b * 3], this.wp[b * 3 + 1], this.wp[b * 3 + 2]]; }
  dir(b: number, v: Vec): Vec { return qrot(this.wq, b * 4, v); }
  private local(b: number, parent: number) { // world q1 → local of b under parent; writes q
    const w = this.wq, p = parent * 4; q2[0] = -w[p]; q2[1] = -w[p + 1]; q2[2] = -w[p + 2]; q2[3] = w[p + 3];
    qmul(q0, q2, q1); this.q.set(q0, b * 4); this.wq.set(q1, b * 4);
  }
  private ik(root: number, mid: number, end: number, parent: number, T: Vec, a: number, b: number, pole: Vec, knee: boolean) {
    const S = this.pos(root); let d: Vec = [T[0] - S[0], T[1] - S[1], T[2] - S[2]];
    let D = Math.hypot(d[0], d[1], d[2]); d = norm(d); D = clamp(D, Math.abs(a - b) + 0.02, (a + b) * 0.9985);
    const ca = clamp((a * a + D * D - b * b) / (2 * a * D), -1, 1), sa = Math.sqrt(1 - ca * ca), p = orth(pole, d);
    const u: Vec = [d[0] * ca + p[0] * sa, d[1] * ca + p[1] * sa, d[2] * ca + p[2] * sa];
    const y: Vec = [-u[0], -u[1], -u[2]], z = orth(knee ? p : [-p[0], -p[1], -p[2]], y), x = cross(y, z);
    qbasis(q1, x, y, z); this.local(root, parent);
    const E: Vec = [S[0] + u[0] * a, S[1] + u[1] * a, S[2] + u[2] * a];
    this.wp.set(E, mid * 3);
    const R: Vec = [S[0] + d[0] * D, S[1] + d[1] * D, S[2] + d[2] * D], f = norm([R[0] - E[0], R[1] - E[1], R[2] - E[2]]);
    const y2: Vec = [-f[0], -f[1], -f[2]]; qbasis(q1, x, y2, cross(x, y2)); this.local(mid, root);
    this.wp.set(R, end * 3);
  }
  // ───────────────────────────────────────── legs
  /** plant a foot. x,z = ankle over the ground (metres·k), yaw = toe-out, pitch > 0 = heel up (pivot at the ball), < 0 = toes up (pivot at the heel) */
  foot(s: number, x: number, z: number, o: { y?: number; yaw?: number; pitch?: number; knee?: number; roll?: number; toe?: number; pole?: Vec; plantar?: number } = {}) {
    const r = this.rig, L = LFX(s), th = B.thighL + L, sh = B.shinL + L, ft = B.footL + L, toe = B.toeL + L;
    const yaw = (o.yaw ?? r.posture.toeOut) * s, pitch = o.pitch ?? 0, y = o.y ?? 0;
    const pv = pitch >= 0 ? r.footFwd : -r.heelBack; // pivot along the foot
    const cp = Math.cos(pitch), sp = Math.sin(pitch), h = r.ankleH;
    // ankle relative to the pivot in the foot's own vertical plane
    const fz = -pv, ay = h * cp - fz * sp, az = h * sp + fz * cp + pv;
    const cy = Math.cos(yaw), sy = Math.sin(yaw);
    const T: Vec = [x * s + sy * az, y + ay, z + cy * az];
    const ky = yaw + (o.knee ?? 0) * s; this.fk(th, th + 1);
    this.ik(th, sh, ft, 0, T, r.thigh, r.shin, o.pole ? [o.pole[0] * s, o.pole[1], o.pole[2]] : [Math.sin(ky), 0.12, Math.cos(ky)], true);
    qeul(q1, pitch, yaw, (o.roll ?? 0) * s); this.local(ft, sh);
    this.set(toe, o.toe ?? (pitch > 0 ? -Math.min(pitch, 0.9) * 0.85 : 0));
  }
  /** free leg by angles: flex (forward +), abduct, twist (out +), knee, ankle (toes down +) */
  legFK(s: number, flex: number, abd: number, twist: number, knee: number, ankle = 0) {
    const L = LFX(s); this.set(B.thighL + L, -flex, twist * s, abd * s); this.set(B.shinL + L, knee); this.set(B.footL + L, ankle); this.set(B.toeL + L, 0);
  }
  // ───────────────────────────────────────── arms
  /** free arm by angles: flex forward +, abduct outward +, twist (inward rotation +), elbow flexion +, forearm pronation + (palm back), wrist */
  armFK(s: number, flex: number, abd: number, twist: number, elbow: number, pron = 0, wx = 0, wz = 0) {
    const L = SFX(s); this.add(B.clavL + L, 0, 0, Math.max(0, abd - 0.9) * 0.35 * s);
    // abduct in the frontal plane, then flex, twist about the arm
    qeul(q1, -flex, 0, abd * s); qeul(q2, 0, -twist * s, 0); qmul(q0, q1, q2); this.q.set(q0, (B.upArmL + L) * 4);
    this.set(B.foreArmL + L, -elbow); this.set(B.foreTwistL + L, 0, -pron * 0.5 * s, 0);
    qeul(q1, 0, -pron * s, 0); qeul(q2, wx, 0, wz * s); qmul(q0, q1, q2); this.q.set(q0, (B.handL + L) * 4);
  }
  fingers(s: number, index: number, rest: number, thumb = 0.2) {
    const L = SFX(s); this.set(B.index1L + L, 0, 0, -index * 0.55 * s); this.set(B.index2L + L, 0, 0, -index * 0.8 * s); this.set(B.fing1L + L, 0, 0, -rest * 0.55 * s); this.set(B.fing2L + L, 0, 0, -rest * 0.8 * s);
    this.set(B.thumb1L + L, thumb * 0.55, 0, -thumb * 0.5 * s); this.set(B.thumb2L + L, thumb * 0.8, 0, -thumb * 0.25 * s);
  }
  grip(s: number, a = 1) { this.fingers(s, 1.75 * a, 1.85 * a, 1.15 * a); }
  /** IK arm. Call after fk() of the trunk. */
  hand(s: number, h: Hand) {
    const L = SFX(s), cl = B.clavL + L, ua = B.upArmL + L, fa = B.foreArmL + L, ha = B.handL + L, r = this.rig, frame = h.frame ?? 'chest';
    const base = frame === 'chest' ? B.spine3 : frame === 'head' ? B.head : 0, U = frame === 'model' ? this.k : this.arm;
    const X = (v: Vec): Vec => (frame === 'model' ? [v[0] * s, v[1], v[2]] : this.dir(base, [v[0] * s, v[1], v[2]]));
    const o: Vec = frame === 'model' ? [0, 0, 0] : frame === 'chest' ? this.shoulderMid() : this.pos(base);
    const gx = frame === 'hips' && h.p[0] > 0.3 ? this.rig.posture.girth : 0, gz = frame === 'hips' && h.p[0] < 0.15 ? Math.sign(h.p[2]) * this.rig.posture.girth * 0.8 : 0;
    const v = X([(h.p[0] + gx) * U, h.p[1] * U, (h.p[2] + gz) * U]), T: Vec = [o[0] + v[0], o[1] + v[1], o[2] + v[2]];
    // the shoulder girdle follows a reaching / raised hand
    const S0 = this.pos(ua), dx = this.dirInv(B.spine3, [T[0] - S0[0], T[1] - S0[1], T[2] - S0[2]]), D = Math.hypot(dx[0], dx[1], dx[2]);
    const up = clamp(dx[1] / this.arm + 0.15, 0, 1), fw = clamp(dx[2] / this.arm - 0.35, 0, 0.7) * ss(0.7, 1, D / this.arm);
    this.add(cl, 0, -fw * 0.45 * s, up * 0.42 * s); this.fk(cl, ua + 1);
    this.ik(ua, fa, ha, cl, T, r.upperArm, r.foreArm, X(h.pole ?? [0.45, -1, -0.5]), false);
    if (h.f || h.t) {
      const f = norm(X(h.f ?? [0, -1, 0])), y: Vec = [-f[0], -f[1], -f[2]], z = orth(X(h.t ?? [0, 0, 1]), y);
      qbasis(q1, cross(y, z), y, z); this.local(ha, fa);
    } else this.set(ha, 0, 0, 0);
    // share the forearm twist
    const qi = ha * 4, w = this.q[qi + 3], ty = this.q[qi + 1], l = Math.hypot(ty, w) || 1, tw = 2 * Math.atan2(ty / l, w / l), t2 = Math.atan2(Math.sin(tw), Math.cos(tw));
    this.set(B.foreTwistL + L, 0, t2 * 0.5, 0);
    if (h.curl !== undefined) { if (typeof h.curl === 'number') this.fingers(s, h.curl, h.curl, h.curl * 0.6); else this.fingers(s, h.curl[0], h.curl[1], h.curl[2]); }
  }
  shoulderMid(): Vec { const a = this.pos(B.upArmL), b = this.pos(B.upArmR); return [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, (a[2] + b[2]) / 2]; }
  dirInv(b: number, v: Vec): Vec { const w = this.wq, i = b * 4; q2[0] = -w[i]; q2[1] = -w[i + 1]; q2[2] = -w[i + 2]; q2[3] = w[i + 3]; return qrot(q2, 0, v); }
  setProp(x: number, y: number, z: number, rx = 0, ry = 0, rz = 0) { this.prop = [x, y, z]; this.set(B.prop, rx, ry, rz); }
  /** prop oriented so that its +Y axis runs along a→b (points in model space), origin at a */
  propAlong(a: Vec, b: Vec, zh: Vec = [0, 0, 1]) { const y = norm([b[0] - a[0], b[1] - a[1], b[2] - a[2]]), z = orth(zh, y); qbasis(q1, cross(y, z), y, z); this.prop = a; this.q.set(q1, B.prop * 4); }

  write(out: PoseData) { for (let i = 0; i < NB * 4; i++) out[i] = this.q[i]; for (let c = 0; c < 3; c++) { out[NB * 4 + c] = this.hips[c]; out[NB * 4 + 3 + c] = this.prop[c]; } }
}

/** Pose → skinning matrices (3x4 row major, bind pose of the fitted rig → posed). Also the world matrices if wanted. */
export class Skinner {
  wq = new Float64Array(NB * 4); wp = new Float64Array(NB * 3); bq = new Float64Array(NB * 4);
  constructor(public rig: Rig) { for (let i = 0; i < NB; i++) { this.bq[i * 4 + 2] = Math.sin(rig.bindRot[i] / 2); this.bq[i * 4 + 3] = Math.cos(rig.bindRot[i] / 2); } }
  /** fill world rotation + position of all bones. Fixes helper bones first (they halve their driver's bend, measured from the bind pose). */
  world(p: PoseData) {
    const { wq, wp, rig, bq } = this, N4 = NB * 4;
    for (let h = 0; h < HELPERS.length; h++) {
      const [hb, d] = HELPERS[h], pa = PARENT[hb];
      // rest-relative rotation of the driver in the parent frame: r = Bp^-1 Bd ; Q = q r^-1 ; half = slerp(1,Q,.5) r
      const a = (rig.bindRot[d] - rig.bindRot[pa]) / 2, rz = Math.sin(a), rw = Math.cos(a);
      const x = p[d * 4], y = p[d * 4 + 1], z = p[d * 4 + 2], w = p[d * 4 + 3];
      let Qx = x * rw - y * rz, Qy = y * rw + x * rz, Qz = z * rw - w * rz, Qw = w * rw + z * rz;
      if (Qw < 0) { Qx = -Qx; Qy = -Qy; Qz = -Qz; Qw = -Qw; }
      Qw += 1; const l = 1 / Math.hypot(Qx, Qy, Qz, Qw); Qx *= l; Qy *= l; Qz *= l; Qw *= l;
      p[hb * 4] = Qx * rw + Qy * rz; p[hb * 4 + 1] = Qy * rw - Qx * rz; p[hb * 4 + 2] = Qz * rw + Qw * rz; p[hb * 4 + 3] = Qw * rw - Qz * rz;
    }
    for (let i = 0; i < NB; i++) {
      const pa = PARENT[i], i4 = i * 4, i3 = i * 3;
      if (pa < 0) { const o = i === 0 ? N4 : N4 + 3; wq[i4] = p[i4]; wq[i4 + 1] = p[i4 + 1]; wq[i4 + 2] = p[i4 + 2]; wq[i4 + 3] = p[i4 + 3]; wp[i3] = p[o]; wp[i3 + 1] = p[o + 1]; wp[i3 + 2] = p[o + 2]; continue; }
      qmul(wq, wq, p, pa * 4, i4, i4);
      const x = wq[pa * 4], y = wq[pa * 4 + 1], z = wq[pa * 4 + 2], w = wq[pa * 4 + 3], vx = rig.offset[i3], vy = rig.offset[i3 + 1], vz = rig.offset[i3 + 2];
      const tx = 2 * (y * vz - z * vy), ty = 2 * (z * vx - x * vz), tz = 2 * (x * vy - y * vx);
      wp[i3] = wp[pa * 3] + vx + w * tx + y * tz - z * ty; wp[i3 + 1] = wp[pa * 3 + 1] + vy + w * ty + z * tx - x * tz; wp[i3 + 2] = wp[pa * 3 + 2] + vz + w * tz + x * ty - y * tx;
    }
    void bq;
  }
  /** skin matrices into `out` at offset (12 floats per bone: rows) */
  matrices(p: PoseData, out: Float32Array | Float64Array, off = 0) {
    this.world(p); const { wq, wp, rig } = this;
    for (let i = 0; i < NB; i++) {
      const i4 = i * 4, h = -rig.bindRot[i] / 2, bz = Math.sin(h), bw = Math.cos(h), ax = wq[i4], ay = wq[i4 + 1], az = wq[i4 + 2], aw = wq[i4 + 3];
      const x = ax * bw + ay * bz, y = ay * bw - ax * bz, z = az * bw + aw * bz, w = aw * bw - az * bz;
      const jx = rig.joint[i * 3], jy = rig.joint[i * 3 + 1], jz = rig.joint[i * 3 + 2];
      const m0 = 1 - 2 * (y * y + z * z), m1 = 2 * (x * y - z * w), m2 = 2 * (x * z + y * w), m4 = 2 * (x * y + z * w), m5 = 1 - 2 * (x * x + z * z), m6 = 2 * (y * z - x * w), m8 = 2 * (x * z - y * w), m9 = 2 * (y * z + x * w), m10 = 1 - 2 * (x * x + y * y);
      const o = off + i * 12;
      out[o] = m0; out[o + 1] = m1; out[o + 2] = m2; out[o + 3] = wp[i * 3] - (m0 * jx + m1 * jy + m2 * jz);
      out[o + 4] = m4; out[o + 5] = m5; out[o + 6] = m6; out[o + 7] = wp[i * 3 + 1] - (m4 * jx + m5 * jy + m6 * jz);
      out[o + 8] = m8; out[o + 9] = m9; out[o + 10] = m10; out[o + 11] = wp[i * 3 + 2] - (m8 * jx + m9 * jy + m10 * jz);
    }
  }
}
/** out = a → b by w (nlerp) for bones in mask (null = all) */
export function blendPose(a: PoseData, b: PoseData, w: number, mask?: Float32Array | null) {
  for (let i = 0; i < NB; i++) {
    const k = mask ? mask[i] * w : w; if (k <= 0) continue;
    const i4 = i * 4; let d = a[i4] * b[i4] + a[i4 + 1] * b[i4 + 1] + a[i4 + 2] * b[i4 + 2] + a[i4 + 3] * b[i4 + 3];
    const s = d < 0 ? -k : k, u = 1 - k; let l = 0;
    for (let c = 0; c < 4; c++) { a[i4 + c] = a[i4 + c] * u + b[i4 + c] * s; l += a[i4 + c] * a[i4 + c]; }
    l = 1 / Math.sqrt(l || 1); for (let c = 0; c < 4; c++) a[i4 + c] *= l;
  }
  const kh = mask ? mask[0] * w : w, kp = mask ? mask[B.prop] * w : w;
  for (let c = 0; c < 3; c++) { const o = NB * 4 + c; a[o] += (b[o] - a[o]) * kh; a[o + 3] += (b[o + 3] - a[o + 3]) * kp; }
}
void ARM_REST;
