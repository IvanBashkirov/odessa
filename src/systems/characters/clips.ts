// Every movement, authored as a pose function on the skeleton. `ph` runs 0..1 over the clip.
// Feet are planted by IK and carried back exactly one stride per loop, so locomotion never slides.
import { B, NB, type Rig } from './rig';
import { clamp, keys, mix, Poser, ss, TAU, wob, type Hand, type Vec } from './pose';
import type { ClipInfo, ClipName } from './api';

type Fn = (P: Poser, ph: number) => void;
interface Def { fn: Fn; duration: number; loop: boolean; /** metres per loop per metre of leg */ sf: number; tags: ClipInfo['tags']; seatHeight?: number; prop?: string }
export const CLIPS: Record<ClipName, Def> = {};
const def = (name: string, duration: number, tags: ClipInfo['tags'], fn: Fn, o: Partial<Def> = {}) => { CLIPS[name] = { fn, duration, loop: true, sf: 0, tags, ...o }; };
const sin = Math.sin, cos = Math.cos;

// ════════════════════════════════════════════════════════ standing base
/** relaxed stance; wt −1..1 shifts the weight to the right / left leg (contrapposto) */
function stand(P: Poser, o: { wt?: number; w?: number; drop?: number; fwdL?: number; fwdR?: number; bend?: number; yawL?: number; yawR?: number } = {}) {
  const r = P.rig, k = P.k, wt = o.wt ?? 0, w = (o.w ?? 0.105) * k, a = Math.abs(wt), kn = r.posture.knee;
  P.hips[0] = wt * 0.045 * k; P.hips[1] -= (0.006 + 0.012 * a + (o.drop ?? 0) + kn * 0.14) * k; P.hips[2] = -0.012 * k - kn * 0.12 * k;
  P.hipRot(kn * 0.12, 0, wt * 0.075);
  P.spine(0.0, -wt * 0.085, 0); P.look(0, 0, wt * 0.02);
  P.fk(0, 6);
  const rel = o.bend ?? 0.05;
  P.foot(1, w + (wt < 0 ? 0.035 * a * k : 0), (o.fwdL ?? 0) * k + (wt < 0 ? rel * a * k : 0) - 0.03 * k, { yaw: o.yawL ?? r.posture.toeOut + (wt < 0 ? 0.18 * a : 0) });
  P.foot(-1, w + (wt > 0 ? 0.035 * a * k : 0), (o.fwdR ?? 0) * k + (wt > 0 ? rel * a * k : 0) - 0.03 * k, { yaw: o.yawR ?? r.posture.toeOut + (wt > 0 ? 0.18 * a : 0) });
}
const breathe = (P: Poser, ph: number, n = 2, a = 1) => { const b = sin(TAU * ph * n) * a; P.add(B.spine3, -0.012 * b); P.add(B.clavL, 0, 0, 0.012 * b); P.add(B.clavR, 0, 0, -0.012 * b); P.hips[1] += 0.0012 * b * P.k; };
const hang = (P: Poser, s: number, sway = 0, bend = 0.16) => P.armFK(s, 0.03 + sway, P.rig.posture.armOut, 0.06, bend + P.rig.posture.knee * 0.8, 0.18, 0, -0.05);
/** both arms relaxed */
const arms = (P: Poser, ph = 0) => { hang(P, 1, 0.02 * wob(ph, 1)); hang(P, -1, 0.02 * wob(ph, 2)); };

// frequently used hand poses
const HIP: Hand = { frame: 'hips', p: [0.36, 0.10, 0.02], f: [-0.55, -0.45, 0.62], t: [-0.1, -0.35, -0.95], pole: [1, 0, -0.55], curl: [0.35, 0.45, 0.2] };
const EAR: Hand = { frame: 'head', p: [0.19, 0.045, 0.085], f: [-0.28, 0.93, -0.12], t: [-0.35, 0.1, -0.9], pole: [0.75, -1, 0.05], curl: [1.0, 1.15, 0.6] };
const MOUTH: Hand = { frame: 'head', p: [0.17, -0.10, 0.30], f: [-0.62, 0.68, -0.42], t: [-0.55, -0.1, -0.7], pole: [0.8, -1, 0.1], curl: [0.55, 1.2, 0.7] };
const SCREEN: Hand = { p: [0.20, -0.50, 0.56], f: [-0.45, 0.35, 0.80], t: [-0.45, 0.85, -0.2], pole: [0.5, -1, -0.25], curl: [0.9, 1.0, 0.5] };
const lerpHand = (a: Hand, b: Hand, t: number): Hand => {
  const L = (x?: Vec, y?: Vec): Vec | undefined => (x && y ? [mix(x[0], y[0], t), mix(x[1], y[1], t), mix(x[2], y[2], t)] : t < 0.5 ? x : y);
  const c = (h: Hand): [number, number, number] => (Array.isArray(h.curl) ? h.curl : [h.curl ?? 0.4, h.curl ?? 0.5, (h.curl ?? 0.4) * 0.6]);
  const ca = c(a), cb = c(b);
  return { frame: b.frame, p: L(a.p, b.p)!, f: L(a.f, b.f), t: L(a.t, b.t), pole: L(a.pole ?? [0.45, -1, -0.5], b.pole ?? [0.45, -1, -0.5]), curl: [mix(ca[0], cb[0], t), mix(ca[1], cb[1], t), mix(ca[2], cb[2], t)] };
};
/** resting hand expressed in the chest frame, for blending into gestures */
const REST: Hand = { p: [0.38, -0.97, 0.06], f: [0.0, -1, 0.1], t: [-0.25, 0.1, 1], pole: [0.35, -0.2, -1], curl: [0.4, 0.5, 0.25] };
const LOW: Hand = { p: [0.36, -0.62, 0.42], f: [-0.45, -0.1, 0.9], t: [-0.35, 0.9, 0.2], pole: [0.6, -1, -0.5], curl: [0.45, 0.6, 0.3] };
/** open hand, palm up, offered */
const OFFER: Hand = { p: [0.42, -0.46, 0.52], f: [0.30, 0.10, 0.95], t: [0.95, 0.12, -0.25], pole: [0.35, -1, -0.45], curl: [0.10, 0.28, 0.05] };
const PALMS: Hand = { p: [0.62, -0.42, 0.40], f: [0.62, 0.12, 0.75], t: [0.72, 0.1, -0.6], pole: [0.2, -1, -0.5], curl: [0.06, 0.22, 0.0] };
const POINT: Hand = { p: [0.34, -0.10, 0.82], f: [0.05, 0.08, 1], t: [-0.6, 0.75, 0], pole: [0.7, -1, -0.2], curl: [0.0, 1.7, 0.8] };
const PINCH: Hand = { p: [0.28, -0.14, 0.52], f: [-0.12, 0.88, 0.42], t: [-0.55, 0.25, -0.6], pole: [0.7, -1, -0.25], curl: [0.95, 1.0, 0.95] };
const CHOP: Hand = { p: [0.32, -0.34, 0.60], f: [-0.10, 0.30, 0.95], t: [-0.12, 0.95, -0.25], pole: [0.6, -1, -0.35], curl: [0.05, 0.12, 0.1] };
const HEART: Hand = { p: [-0.02, -0.33, 0.28], f: [-0.88, 0.28, 0.1], t: [-0.1, 0.9, 0.2], pole: [1, -0.7, 0], curl: [0.15, 0.2, 0.1] };
const HEADHOLD: Hand = { frame: 'head', p: [0.24, 0.10, 0.05], f: [-0.55, 0.8, 0.05], t: [-0.4, -0.3, -0.8], pole: [1, -0.35, 0.3], curl: [0.35, 0.4, 0.2] };

/** play a list of hand poses along the loop: [time, pose] with holds */
function gesture(P: Poser, s: number, ph: number, seq: [number, Hand][], beat = 0, bn = 6) {
  ph -= Math.floor(ph);
  let i = seq.length - 1; for (let j = 0; j < seq.length; j++) if (seq[j][0] <= ph) i = j; else break;
  const a = seq[i], b = seq[(i + 1) % seq.length]; let tb = b[0]; if (tb <= a[0]) tb += 1; let p = ph; if (p < a[0]) p += 1;
  const len = tb - a[0], move = Math.min(len, 0.10), u = clamp((p - (tb - move)) / move), e = u * u * u * (u * (u * 6 - 15) + 10);
  // convert head-frame poses by blending in that frame only when both agree; else fade through
  const h = (a[1].frame ?? 'chest') === (b[1].frame ?? 'chest') ? lerpHand(a[1], b[1], e) : { ...(e < 0.5 ? a[1] : b[1]) }; // a copy: the beat below must not move the shared pose
  if (beat) h.p = [h.p[0], h.p[1] + beat * 0.045 * Math.pow(Math.abs(sin(Math.PI * ph * bn)), 3) - beat * 0.02, h.p[2] + beat * 0.02 * sin(TAU * ph * bn * 0.5)];
  P.hand(s, h);
}

// ════════════════════════════════════════════════════════ gait
interface Gait { S: number; duty?: number; w?: number; lift?: number; toeUp?: number; toeOff?: number; sway?: number; yaw?: number; roll?: number; lean?: number; swing?: number; elbow?: number; crouch?: number; toe?: number; bounce?: number; lag?: number; armOut?: number; head?: number; noArm?: (s: number) => boolean; shoulder?: number }
function gait(P: Poser, ph: number, o: Gait) {
  const r = P.rig, k = P.k, L = P.leg, S = o.S * L, D = o.duty ?? 0.62, w = (o.w ?? 0.062) * k, lift = (o.lift ?? 0.045) * k;
  const up = o.toeUp ?? 0.32, off = o.toeOff ?? 0.95, c = (p: number) => cos(TAU * p);
  const foot = (p0: number) => {
    const p = p0 - Math.floor(p0), z0 = S * D * 0.47;
    if (p < D) { const u = p / D; return { z: z0 - S * p, y: 0, pitch: -up * (1 - ss(0, 0.17, u)) + off * Math.pow(ss(0.5, 1.12, u), 1.25), st: 1 }; }
    const v = (p - D) / (1 - D), zA = z0 - S * D, m = -S * (1 - D), v2 = v * v, v3 = v2 * v;
    const z = (2 * v3 - 3 * v2 + 1) * zA + (v3 - 2 * v2 + v) * m + (-2 * v3 + 3 * v2) * z0 + (v3 - v2) * m;
    const p1 = off * Math.pow(ss(0.5, 1.12, 1), 1.25);
    return { z, y: lift * Math.pow(sin(Math.PI * Math.pow(v, 0.8)), 1.3), pitch: mix(p1, -up, ss(0.02, 0.78, v)), st: 0 };
  };
  const f = [foot(ph), foot(ph + 0.5)];
  // hip height: the highest both legs allow
  const max = (r.thigh + r.shin) * (0.993 - (o.crouch ?? 0) - r.posture.knee * 0.13), hz = P.rig.joint[2] + 0;
  const req = f.map((q) => {
    const piv = q.pitch >= 0 ? r.footFwd : -r.heelBack, cp = cos(q.pitch), sp = sin(q.pitch), ay = q.y + r.ankleH * cp + piv * sp, az = q.z + r.ankleH * sp - piv * cp + piv - hz - 0.02 * k;
    return ay + Math.sqrt(Math.max(0.05, max * max - az * az - 0.0015)) + (q.st ? 0 : 0.03 * k);
  });
  const kk = 0.05 * k, h = Math.max(kk - Math.abs(req[0] - req[1]), 0) / kk, hipJ = Math.min(req[0], req[1]) - h * h * kk * 0.25;
  const nom = r.hipY - (o.crouch ?? 0) * L * 0.6 - r.posture.knee * 0.1 * k;
  const h2 = Math.max(kk - Math.abs(hipJ - nom), 0) / kk;
  P.hips[1] = Math.min(hipJ, nom) - h2 * h2 * kk * 0.25 + (r.joint[1] - r.hipY) + (o.bounce ?? 0) * k * sin(TAU * 2 * ph - 0.6);
  P.hips[0] = (o.sway ?? 0.02) * k * sin(TAU * (ph - 0.02)); P.hips[2] = 0.008 * k * cos(TAU * 2 * ph);
  const yaw = (o.yaw ?? 0.10) * c(ph), roll = (o.roll ?? 0.055) * sin(TAU * (ph + 0.0)), lean = o.lean ?? 0.04;
  P.hipRot(lean * 0.35, -yaw, roll);
  P.spine(lean * 0.65 + 0.012 * cos(TAU * 2 * ph), -roll * (1 + (o.shoulder ?? 0.45)), yaw * 2.1);
  P.look(-yaw * 0.95, -lean * 0.8 - 0.012 * cos(TAU * 2 * ph + 0.5) + (o.head ?? 0), roll * 0.35);
  P.fk(0, 6);
  for (const s of [1, -1]) { const q = f[s > 0 ? 0 : 1]; P.foot(s, w, q.z - 0.02 * k, { y: q.y, pitch: q.pitch, yaw: o.toe ?? r.posture.toeOut, toe: q.st ? undefined : -Math.max(0, q.pitch) * 0.35 }); }
  const A = o.swing ?? 0.42, el = o.elbow ?? 0.22, ao = o.armOut ?? r.posture.armOut;
  for (const s of [1, -1]) {
    if (o.noArm?.(s)) continue;
    const q = c(ph + (s > 0 ? 0.5 : 0) - (o.lag ?? 0.03)), fw = (q + 1) / 2, e = c(ph + (s > 0 ? 0.5 : 0) - 0.09);
    P.armFK(s, A * (q * 0.9 + 0.10), ao + 0.04 * (1 - fw), 0.10 + 0.22 * fw * A, el + A * 0.75 * Math.pow((e + 1) / 2, 1.4), 0.22, 0, -0.06);
  }
}
const WALK: Gait = { S: 1.60 };
const loco = (name: string, dur: number, g: Gait, extra?: Fn, prop?: string) => def(name, dur, prop ? ['ground', 'locomotion', 'prop'] : ['ground', 'locomotion'], (P, ph) => { gait(P, ph, g); extra?.(P, ph); }, { sf: g.S, prop });

loco('walk', 1.06, WALK);
loco('walkBrisk', 0.94, { S: 1.80, swing: 0.58, elbow: 0.32, lean: 0.07, toeOff: 1.05, yaw: 0.13 });
loco('walkStroll', 1.30, { S: 1.36, swing: 0.28, sway: 0.026, roll: 0.065, lean: 0.0, toeUp: 0.26, toeOff: 0.8 });
loco('walkFem', 1.02, { S: 1.46, w: 0.030, sway: 0.028, roll: 0.10, yaw: 0.14, swing: 0.36, lean: 0.01, toe: 0.05, elbow: 0.28, armOut: 0.14, shoulder: 0.2 });
loco('walkHeels', 0.96, { S: 1.30, w: 0.018, sway: 0.028, roll: 0.115, yaw: 0.15, swing: 0.32, lean: 0.0, toe: 0.03, toeUp: 0.12, toeOff: 0.7, elbow: 0.32, armOut: 0.16, shoulder: 0.15 });
loco('walkSwagger', 1.16, { S: 1.52, w: 0.115, sway: 0.045, roll: 0.05, yaw: 0.05, swing: 0.34, lean: 0.03, toe: 0.42, armOut: 0.34, elbow: 0.42, shoulder: 2.4, crouch: 0.012, head: 0.03 });
loco('walkTired', 1.34, { S: 1.10, w: 0.075, lift: 0.026, toeUp: 0.14, toeOff: 0.62, swing: 0.16, lean: 0.12, head: 0.14, sway: 0.028, crouch: 0.012 });
loco('walkElder', 1.30, { S: 0.86, w: 0.080, lift: 0.024, toeUp: 0.10, toeOff: 0.5, swing: 0.16, sway: 0.034, roll: 0.05, lean: 0.03, elbow: 0.42 });
loco('walkHeavy', 1.12, { S: 1.24, w: 0.095, sway: 0.046, roll: 0.075, swing: 0.24, armOut: 0.30, elbow: 0.30, lean: 0.03, toe: 0.26, crouch: 0.010, shoulder: 0.9 });
loco('walkChild', 0.80, { S: 1.52, w: 0.052, bounce: 0.012, swing: 0.55, elbow: 0.4, lift: 0.06, armOut: 0.18 });
loco('skip', 0.72, { S: 2.1, duty: 0.46, w: 0.045, bounce: 0.045, swing: 0.9, elbow: 0.6, lift: 0.11, toeOff: 1.0, armOut: 0.3, lean: 0.05 });
loco('walkCane', 1.44, { S: 0.80, w: 0.082, lift: 0.022, toeUp: 0.10, toeOff: 0.45, sway: 0.032, lean: 0.05, swing: 0.14, elbow: 0.42, noArm: (s) => s < 0 }, (P, ph) => {
  const p = ph - Math.floor(ph), S = 0.80 * P.leg, D = 0.66; // the stick is planted with the opposite (left) leg
  const z = p < D ? 0.30 * P.k - S * p : mix(0.30 * P.k - S * D, 0.30 * P.k, ss(0, 1, (p - D) / (1 - D))), y = p < D ? 0 : 0.05 * P.k * sin(Math.PI * (p - D) / (1 - D));
  caneHand(P, 0.27 * P.k, z, y);
}, 'stick');
/** right hand on a vertical stick whose tip stands at (x, y, z) */
function caneHand(P: Poser, x: number, z: number, y = 0, lean = 0.10) {
  const k = P.k, h = 0.80 * k; // shaft length below the grip
  const ax: Vec = [x, 0, 0]; void ax;
  const sh = P.pos(B.upArmR), top: Vec = [-x * 0.94, y + h * 0.985, z - lean * h * 0.4];
  const tip: Vec = [-x, y, z], up: Vec = [top[0] - tip[0], top[1] - tip[1], top[2] - tip[2]]; void sh;
  // thumb direction = along the shaft (up); wrist sits above/behind the grip
  const f: Vec = [0.12, -0.62, 0.78];
  P.hand(-1, { frame: 'model', p: [-(top[0] - 0.0) / k, (top[1] + 0.055 * k) / k, (top[2] - 0.055 * k) / k], f: [f[0], f[1], f[2]], t: [-up[0] / k, up[1] / k, up[2] / k], pole: [0.5, -0.6, -1], curl: 1.7 });
}
loco('walkBags', 1.10, { S: 1.22, w: 0.085, sway: 0.036, lean: 0.07, crouch: 0.010, noArm: () => true }, (P, ph) => { for (const s of [1, -1]) { const q = cos(TAU * (ph + (s > 0 ? 0.5 : 0))); P.armFK(s, 0.05 + 0.05 * q, 0.20, 0.05, 0.10, 0.0); P.grip(s); P.add(s > 0 ? B.clavL : B.clavR, 0, 0, -0.10 * s); } }, 'marketbags');
loco('walkBag', 1.08, { S: 1.42, sway: 0.024, noArm: (s) => s > 0, swing: 0.36 }, (P, ph) => { const q = cos(TAU * (ph + 0.5)); P.armFK(1, 0.03 + 0.10 * q, 0.13, 0.05, 0.12, 0.05); P.grip(1); P.add(B.spine2, 0, 0, 0.035); }, 'handbag');
loco('walkCase', 1.0, { S: 1.70, noArm: (s) => s < 0, swing: 0.46 }, (P, ph) => { const q = cos(TAU * ph); P.armFK(-1, 0.02 + 0.12 * q, 0.10, 0.05, 0.08, 0.05); P.grip(-1); }, 'briefcase');
loco('walkPush', 1.06, { S: 1.44, noArm: () => true, lean: 0.06, yaw: 0.06, sway: 0.016 }, (P) => pushHands(P), 'stroller');
function pushHands(P: Poser) { const k = P.k, z = 0.42; P.setProp(0, 0, (z + 0.56) * k); for (const s of [1, -1]) P.hand(s, { frame: 'model', p: [0.155, 1.06, z - 0.055], f: [-0.10, -0.42, 0.90], t: [-0.95, 0.1, 0.05], pole: [0.75, -1, -0.45], curl: 1.55 }); P.q.fill(0, B.prop * 4, B.prop * 4 + 3); }
loco('walkTrolley', 1.16, { S: 1.18, noArm: (s) => s < 0, sway: 0.026, lean: 0.06 }, (P, ph) => trolley(P, -0.26, 0.02 * sin(TAU * ph * 2)), 'trolley');
/** right hand holds the handle of a kravchuchka standing / rolling behind */
function trolley(P: Poser, z: number, j: number) {
  const k = P.k, tilt = 0.62, len = 1.03, ax: Vec = [-0.24 * k, 0.085 * k, (z - len * sin(tilt)) * k];
  const hx = ax[0], hy = ax[1] + (len - 0.085) * cos(tilt) * k, hz = ax[2] + (len - 0.085) * sin(tilt) * k;
  // the cart leans toward the walker: +Y of the prop runs from axle to handle; load faces backward-up
  P.setProp(ax[0], 0, ax[2], 0, 0, 0); P.propAlong([ax[0], ax[1] - 0.085 * k * cos(tilt), ax[2] - 0.085 * k * sin(tilt)], [hx, hy, hz], [0, 0.3, -1]);
  P.hand(-1, { frame: 'model', p: [-hx / k, hy / k + 0.075 + j * 0.2, hz / k + 0.02], f: [0, -0.9, -0.42], t: [-0.95, 0.05, 0.1], pole: [0.3, -0.2, -1], curl: 1.7 });
}
loco('walkPhone', 1.18, { S: 1.36, swing: 0.24, noArm: (s) => s < 0, head: 0.42, lean: 0.02 }, (P) => P.hand(-1, SCREEN), 'phone');
loco('walkTalkPhone', 1.10, { S: 1.48, swing: 0.34, noArm: (s) => s < 0 }, (P) => { P.hand(-1, EAR); }, 'phone_talk');
loco('walkSmoke', 1.16, { S: 1.42, swing: 0.3, noArm: (s) => s < 0 }, (P, ph) => { const q = cos(TAU * ph); P.armFK(-1, 0.25 + 0.05 * q, 0.16, 0.25, 1.0, 0.1); P.fingers(-1, 0.25, 0.4, 0.3); }, 'cigarette');
loco('walkShoulder', 1.12, { S: 1.40, noArm: (s) => s < 0, swing: 0.3, shoulder: 0.8 }, (P) => P.hand(-1, { p: [0.40, 0.03, 0.32], f: [-0.25, 0.55, -0.75], t: [-0.9, 0.2, 0.1], pole: [0.8, -0.8, 0.3], curl: 1.5 }));
loco('walkTray', 1.02, { S: 1.52, noArm: (s) => s > 0, swing: 0.34, lean: 0.0 }, (P) => P.hand(1, { p: [0.46, -0.16, 0.42], f: [0.20, 0.10, 0.95], t: [0.95, 0.2, -0.2], pole: [0.3, -1, -0.2], curl: [0.1, 0.15, 0] }), 'tray');
loco('walkDog', 1.10, { S: 1.46, noArm: (s) => s > 0, swing: 0.34 }, (P, ph) => P.hand(1, { p: [0.40, -0.72, 0.42 + 0.02 * sin(TAU * ph * 2)], f: [-0.1, -0.35, 0.95], t: [-0.2, 0.95, 0.3], curl: 1.7 }), 'lead');
loco('march', 0.98, { S: 1.72, swing: 0.85, elbow: 0.15, lean: -0.02, yaw: 0.05, sway: 0.01, roll: 0.02, toeUp: 0.3, armOut: 0.05, shoulder: 0 });
loco('walkArm', 1.12, { S: 1.36, noArm: (s) => s < 0, swing: 0.26, w: 0.045 }, (P) => P.hand(-1, { p: [0.42, -0.60, 0.26], f: [-0.75, 0.1, 0.6], t: [-0.1, 0.95, 0.2], pole: [0.7, -0.9, -0.6], curl: 0.5 })); // couple, arm in arm
loco('jog', 0.76, { S: 2.35, duty: 0.40, w: 0.045, lift: 0.17, toeUp: 0.10, toeOff: 1.0, bounce: 0.030, swing: 0.62, elbow: 1.45, lean: 0.10, yaw: 0.13, crouch: 0.03, armOut: 0.12, lag: 0 });
loco('run', 0.64, { S: 3.25, duty: 0.33, w: 0.030, lift: 0.27, toeUp: 0.05, toeOff: 1.15, bounce: 0.034, swing: 0.95, elbow: 1.55, lean: 0.17, yaw: 0.17, crouch: 0.045, armOut: 0.10, lag: 0 });

// ════════════════════════════════════════════════════════ idles
def('idle', 7.0, ['ground'], (P, ph) => { const [w, yw, pt] = keys(ph, [[0, 0.75, 0.05, 0], [0.30, 0.75, 0.35, 0.02], [0.42, -0.6, 0.1, 0], [0.62, -0.7, -0.35, 0.03], [0.82, -0.6, -0.05, 0], [0.92, 0.7, 0, 0]]); P.look(yw, pt); stand(P, { wt: w }); breathe(P, ph, 3); arms(P, ph); });
def('idleLook', 8.0, ['ground'], (P, ph) => { const [y, p, t, w] = keys(ph, [[0, 0.75, -0.02, 0.18, 0.5], [0.22, 0.75, 0, 0.18, 0.6], [0.34, 0.05, 0.10, 0, 0.3], [0.5, -0.8, -0.05, -0.2, -0.5], [0.72, -0.85, 0, -0.2, -0.6], [0.86, 0, 0.05, 0, 0]]); P.spine(0, 0, t); P.look(y, p); stand(P, { wt: w }); breathe(P, ph, 3); arms(P, ph); });
def('idleAkimbo', 6.0, ['ground'], (P, ph) => { P.look(0.35 * wob(ph, 3), -0.04 + 0.05 * wob(ph, 5)); stand(P, { wt: 0.65 + 0.2 * sin(TAU * ph), w: 0.13 }); breathe(P, ph, 2); P.fk(0, 6); for (const s of [1, -1]) P.hand(s, HIP); });
def('idleOneHip', 6.4, ['ground'], (P, ph) => { P.look(0.3 * wob(ph, 7), 0.02, 0.06); stand(P, { wt: 0.95 + 0.1 * sin(TAU * ph), w: 0.08 }); breathe(P, ph, 2); P.fk(0, 6); P.hand(1, HIP); hang(P, -1, 0.05); });
def('idleCrossed', 6.0, ['ground'], (P, ph) => { P.spine(0.03); P.look(0.25 * wob(ph, 2), 0.02); stand(P, { wt: -0.5 + 0.2 * sin(TAU * ph), w: 0.12 }); breathe(P, ph, 2); P.fk(0, 6);
  P.hand(1, { p: [-0.08, -0.40, 0.36], f: [-0.95, 0.20, -0.05], t: [0.1, 0.9, 0.3], pole: [1, -0.9, -0.1], curl: [0.3, 0.4, 0.2] }); P.hand(-1, { p: [0.0, -0.47, 0.46], f: [-0.95, 0.25, -0.35], t: [0.05, 0.9, 0.3], pole: [1, -0.9, -0.1], curl: [0.3, 0.35, 0.2] }); });
def('idleBehind', 7.0, ['ground'], (P, ph) => { P.spine(-0.04); P.look(0.4 * wob(ph, 4), 0.04); stand(P, { wt: 0.3 * sin(TAU * ph), w: 0.10 }); breathe(P, ph, 3); P.fk(0, 6); P.hand(1, { frame: 'hips', p: [0.06, 0.06, -0.33], f: [-0.85, -0.5, 0], t: [0.35, -0.6, -0.5], pole: [0.8, 0, -0.8], curl: 0.6 }); P.hand(-1, { frame: 'hips', p: [0.09, 0.0, -0.36], f: [-0.8, -0.6, 0], t: [0.35, -0.6, -0.5], pole: [0.8, 0, -0.8], curl: 0.6 }); });
def('idlePockets', 6.6, ['ground'], (P, ph) => { P.spine(0.06); P.look(0.35 * wob(ph, 9), 0.03); stand(P, { wt: 0.6 * sin(TAU * ph + 1), w: 0.115 }); breathe(P, ph, 2); P.fk(0, 6); for (const s of [1, -1]) { P.hand(s, { frame: 'hips', p: [0.375, -0.02, 0.05], f: [-0.22, -0.9, 0.35], t: [-0.25, 0.3, 0.9], pole: [0.9, 0, -1], curl: 0.5 }); P.add(s > 0 ? B.clavL : B.clavR, 0, 0, 0.07 * s); } });
def('idlePhone', 6.0, ['ground'], (P, ph) => { P.spine(0.09); P.look(-0.12, 0.42 + 0.03 * wob(ph, 2)); stand(P, { wt: 0.8 }); breathe(P, ph, 2); P.fk(0, 6); P.hand(-1, { ...SCREEN, p: [0.12, -0.46, 0.50] }); const [u] = keys(ph, [[0, 0], [0.2, 1], [0.7, 1], [0.8, 0]]); P.hand(1, lerpHand(REST, { p: [0.10, -0.46, 0.55], f: [-0.75, 0.45, 0.45], t: [-0.1, 0.8, -0.4], curl: [0.4 + 0.25 * sin(TAU * ph * 9), 1.2, 0.5], pole: [0.8, -1, -0.2] }, u)); }, { prop: 'phone' });
def('idleElder', 7.0, ['ground'], (P, ph) => { P.look(0.35 * wob(ph, 3), 0.02); stand(P, { wt: 0.4 * sin(TAU * ph), w: 0.11 }); breathe(P, ph, 3); P.fk(0, 6); P.hand(1, { frame: 'hips', p: [0.07, 0.12, 0.40], f: [-0.9, -0.25, 0.1], t: [0, 0.8, 0.5], pole: [0.9, -0.5, -0.5], curl: 0.6 }); P.hand(-1, { frame: 'hips', p: [0.06, 0.13, 0.44], f: [-0.9, -0.3, 0.0], t: [0, 0.8, 0.5], pole: [0.9, -0.5, -0.5], curl: 0.7 }); });
def('idleCane', 7.0, ['ground'], (P, ph) => { P.spine(0.05); P.look(0.4 * wob(ph, 6), 0.0); stand(P, { wt: -0.45 + 0.1 * sin(TAU * ph), w: 0.11 }); breathe(P, ph, 3); P.fk(0, 6); hang(P, 1); caneHand(P, 0.24 * P.k, 0.14 * P.k); }, { prop: 'stick' });
def('idleTrolley', 7.0, ['ground'], (P, ph) => { P.look(0.4 * wob(ph, 5), 0.0); stand(P, { wt: 0.5 }); breathe(P, ph, 3); P.fk(0, 6); hang(P, 1); P.setProp(-0.30 * P.k, 0, -0.02 * P.k, 0, 0, 0); P.hand(-1, { frame: 'model', p: [0.28, 1.09, -0.055], f: [0, -0.62, 0.78], t: [-1, 0, 0], pole: [0.8, -0.2, -1], curl: 1.7 }); }, { prop: 'trolley' });
def('idleStroller', 6.0, ['ground'], (P, ph) => { P.spine(0.10); const j = 0.035 * sin(TAU * ph * 3); P.look(0.12 * wob(ph, 4), 0.28); stand(P, { wt: 0.5 * sin(TAU * ph) }); breathe(P, ph, 2); P.fk(0, 6); P.setProp(0, 0, (0.98 + j) * P.k); for (const s of [1, -1]) P.hand(s, { frame: 'model', p: [0.155, 1.06, 0.365 + j], f: [-0.10, -0.42, 0.90], t: [-0.95, 0.1, 0.05], pole: [0.75, -1, -0.45], curl: 1.55 }); }, { prop: 'stroller' });
def('idleBags', 6.0, ['ground'], (P, ph) => { P.spine(0.05); P.look(0.4 * wob(ph, 3), 0); stand(P, { wt: 0.3 * sin(TAU * ph), w: 0.12 }); breathe(P, ph, 2); for (const s of [1, -1]) { P.armFK(s, 0.04, 0.20, 0.05, 0.10); P.grip(s); P.add(s > 0 ? B.clavL : B.clavR, 0, 0, -0.10 * s); } }, { prop: 'marketbags' });
def('idleBroom', 6.0, ['ground'], (P, ph) => { P.spine(0.10); P.look(0.4 * wob(ph, 8), 0.05); stand(P, { wt: 0.8 }); breathe(P, ph, 2); P.fk(0, 6); const k = P.k; P.propAlong([-0.10 * k, 0, 0.36 * k], [-0.06 * k, 1.5 * k, 0.26 * k]); P.hand(-1, { frame: 'model', p: [0.10, 1.29, 0.20], f: [-0.8, -0.1, 0.6], t: [-0.1, 0.95, -0.1], pole: [1, -0.6, 0], curl: 1.6 }); P.hand(1, { frame: 'model', p: [-0.02, 1.19, 0.21], f: [-0.8, -0.1, 0.5], t: [-0.1, 0.95, -0.1], pole: [1, -0.6, 0], curl: 1.6 }); }, { prop: 'broom' });
def('idleTram', 5.0, ['ground', 'rail'], (P, ph) => railPose(P, ph, 0.4), {}); // waiting, slight sway
def('leanWall', 7.0, ['ground', 'wall'], (P, ph) => { const k = P.k; // back to the wall plane z = −0.22, one sole on it
  P.hips = [0, P.rig.joint[1] - 0.045 * k, -0.075 * k]; P.hipRot(-0.10); P.spine(0.05); P.look(0.45 * wob(ph, 2), 0.10); P.fk(0, 6); breathe(P, ph, 3); P.fk(0, 6); P.foot(1, 0.10 * k, 0.13 * k, { yaw: 0.2 });
  P.foot(-1, 0.10 * k, -0.125 * k, { y: 0.30 * k, pitch: 1.25, yaw: 0.05, toe: -0.3 }); for (const s of [1, -1]) P.hand(s, { frame: 'hips', p: [0.375, -0.02, 0.05], f: [-0.22, -0.9, 0.35], t: [-0.25, 0.3, 0.9], pole: [0.9, 0, -1], curl: 0.5 }); });
def('leanRail', 7.0, ['ground', 'rail'], (P, ph) => { const k = P.k; P.hips = [0.03 * k, P.rig.joint[1] - 0.06 * k, -0.20 * k]; P.hipRot(0.35, 0, 0.05); P.spine(0.42); P.look(0.4 * wob(ph, 5), -0.55); P.fk(0, 6); breathe(P, ph, 3); P.fk(0, 6); P.foot(1, 0.09 * k, -0.10 * k); P.foot(-1, 0.10 * k, -0.34 * k, { pitch: 0.5 }); for (const s of [1, -1]) P.hand(s, { frame: 'model', p: [0.06, 1.07, 0.36], f: [-0.9, -0.15, 0.3], t: [0, 0.8, 0.5], pole: [1, -0.35, 0], curl: 0.5 }); });

// ════════════════════════════════════════════════════════ talking with the hands
const talkBase = (P: Poser, ph: number, o: { wt?: number; lean?: number; nod?: number; yaw?: number; seed?: number; seated?: boolean } = {}) => { const sd = o.seed ?? 1; P.spine((o.lean ?? 0.02) + 0.03 * wob(ph, sd + 3, 2), 0.03 * wob(ph, sd), 0.10 * wob(ph, sd + 1)); P.look((o.yaw ?? 0) + 0.16 * wob(ph, sd + 2, 2), 0.02 + (o.nod ?? 0.05) * wob(ph, sd + 5, 5), 0.08 * wob(ph, sd + 4, 2)); if (!o.seated) stand(P, { wt: o.wt ?? 0.6 * wob(ph, sd + 6), w: 0.115 }); breathe(P, ph, 4); P.fk(0, 6); };
def('talk', 9.0, ['ground', 'gesture'], (P, ph) => { talkBase(P, ph); gesture(P, -1, ph, [[0, LOW], [0.10, OFFER], [0.28, PALMS], [0.40, PINCH], [0.62, OFFER], [0.78, CHOP], [0.92, LOW]], 1, 14); gesture(P, 1, ph + 0.02, [[0, LOW], [0.28, PALMS], [0.42, LOW], [0.66, HIP], [0.70, LOW], [0.80, OFFER], [0.93, LOW]], 0.7, 12); });
def('talkCalm', 8.0, ['ground', 'gesture'], (P, ph) => { talkBase(P, ph, { seed: 4, wt: 0.6 }); gesture(P, -1, ph, [[0, REST], [0.12, OFFER], [0.40, LOW], [0.62, OFFER], [0.80, REST]], 0.6, 10); hang(P, 1, 0.03 * wob(ph, 2)); });
def('listen', 7.0, ['ground', 'gesture'], (P, ph) => { P.look(0.10, 0.04 + 0.09 * Math.pow(Math.max(0, sin(TAU * ph * 3)), 4), 0.10); stand(P, { wt: -0.8, w: 0.11 }); breathe(P, ph, 3); P.fk(0, 6); const c: Hand = { frame: 'head', p: [0.02, -0.33, 0.24], f: [-0.25, 0.92, -0.1], t: [-0.5, -0.1, -0.8], pole: [0.6, -1, 0.3], curl: [0.4, 1.1, 0.4] }; P.hand(-1, c); P.hand(1, { p: [-0.10, -0.56, 0.36], f: [-0.95, 0.15, 0], t: [0.1, 0.9, 0.3], pole: [1, -0.8, 0], curl: 0.5 }); });
def('argue', 6.0, ['ground', 'gesture'], (P, ph) => { talkBase(P, ph, { lean: 0.10, nod: 0.12, seed: 8, wt: 0.3 * sin(TAU * ph) }); gesture(P, -1, ph, [[0, POINT], [0.22, CHOP], [0.42, PALMS], [0.56, HEADHOLD], [0.70, POINT], [0.86, PINCH]], 1.8, 12); gesture(P, 1, ph, [[0, HIP], [0.40, HIP], [0.42, PALMS], [0.58, CHOP], [0.74, HIP]], 1.0, 9); });
def('explain', 7.0, ['ground', 'gesture'], (P, ph) => { talkBase(P, ph, { lean: 0.05, nod: 0.08, seed: 12 }); gesture(P, -1, ph, [[0, PINCH], [0.30, CHOP], [0.55, OFFER], [0.80, PINCH]], 1.5, 14); gesture(P, 1, ph, [[0, LOW], [0.34, CHOP], [0.55, OFFER], [0.82, LOW]], 1, 12); });
def('shrug', 3.2, ['ground', 'gesture'], (P, ph) => { // «а шо я?» — palms up, shoulders to the ears, brow aside, held a beat
  const [u, h, n] = keys(ph, [[0, 0, 0, 0], [0.10, -0.08, 0, 0], [0.26, 1, 1, 0], [0.36, 0.95, 0.9, 1], [0.60, 1, 1, 1], [0.80, 0.05, 0, 0]]);
  P.spine(-0.05 * u, 0.03 * u); P.look(0.22 * u, -0.05 * u + 0.04 * n * sin(ph * 40), 0.26 * h); stand(P, { wt: 0.3, drop: 0.012 * Math.max(0, u), w: 0.12 }); P.add(B.clavL, 0, 0, 0.42 * Math.max(0, h)); P.add(B.clavR, 0, 0, -0.42 * Math.max(0, h)); P.fk(0, 6);
  const S: Hand = { p: [0.60, -0.50, 0.36], f: [0.66, 0.16, 0.66], t: [0.70, 0.1, -0.68], pole: [0.0, -1, -0.35], curl: [0.04, 0.18, 0.0] };
  for (const s of [1, -1]) P.hand(s, lerpHand(REST, S, clamp(u))); });
def('laugh', 3.6, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0.3], [0.2, 1], [0.7, 0.9], [0.9, 0.35]]), j = sin(TAU * ph * 13) * u; P.spine(-0.10 * u + 0.035 * j); P.look(0.1, -0.22 * u + 0.03 * j, 0.08); stand(P, { wt: 0.5, drop: 0.006 * j }); P.add(B.clavL, 0, 0, 0.05 * j); P.add(B.clavR, 0, 0, -0.05 * j); P.fk(0, 6); P.hand(-1, lerpHand(REST, { p: [0.05, -0.62, 0.30], f: [-0.9, -0.15, 0.1], t: [0, 0.85, 0.35], pole: [1, -0.6, 0], curl: 0.3 }, clamp(u + 0.2))); hang(P, 1, 0.08 * u); });
def('greet', 2.6, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0], [0.22, 1], [0.7, 1], [0.92, 0]]); P.look(0, -0.03); stand(P, { wt: 0.4 }); P.fk(0, 6); P.hand(-1, lerpHand(REST, { p: [0.52, 0.10, 0.36], f: [0.12 + 0.35 * sin(TAU * ph * 5) * u, 0.95, 0.1], t: [-0.95, 0.1, -0.1], pole: [0.7, -1, 0], curl: [0.05, 0.1, 0] }, u)); hang(P, 1); });
def('wave', 2.0, ['ground', 'gesture'], (P, ph) => { P.look(0, -0.08); stand(P, { wt: 0.5, w: 0.11 }); P.fk(0, 6); const a = sin(TAU * ph * 2); P.hand(-1, { p: [0.52 + 0.08 * a, 0.72, 0.18], f: [0.40 * a, 0.95, 0.05], t: [-0.95, 0.35 * a, -0.05], pole: [1, -0.4, 0], curl: [0.05, 0.1, 0] }); hang(P, 1); });
def('point', 3.4, ['ground', 'gesture'], (P, ph) => { const [u, y] = keys(ph, [[0, 0, 0], [0.18, 1, 0.45], [0.55, 1, 0.5], [0.66, 1, -0.2], [0.85, 0, 0]]); P.spine(0.03 * u, 0, -0.18 * u); P.look(-y, -0.03); stand(P, { wt: 0.5 }); P.fk(0, 6); P.hand(-1, lerpHand(REST, { p: [0.62, 0.0, 0.78], f: [0.5, 0.05, 0.85], t: [-0.5, 0.85, 0.2], pole: [0.7, -1, 0], curl: [0, 1.7, 0.7] }, u)); hang(P, 1); });
def('beckon', 2.6, ['ground', 'gesture'], (P, ph) => { const a = 0.5 - 0.5 * cos(TAU * ph * 3); P.spine(0.05); P.look(-0.05, -0.02, 0.05); stand(P, { wt: 0.5 }); P.fk(0, 6); P.hand(-1, { p: [0.38, -0.22, 0.62], f: [0.05, 0.75 - 0.4 * a, 0.6 - 0.7 * a], t: [-0.85, 0.2, 0.2], pole: [0.5, -1, -0.2], curl: [0.2 + 1.0 * a, 0.3 + 1.0 * a, 0.2] }); P.hand(1, HIP); });
def('cheer', 2.0, ['ground', 'gesture'], (P, ph) => { const a = Math.abs(sin(TAU * ph)), j = Math.max(0, sin(TAU * ph * 2)); P.look(0, -0.2); stand(P, { w: 0.13, drop: 0.05 * (1 - j) }); P.hips[1] += 0.02 * j; P.fk(0, 6); for (const s of [1, -1]) P.hand(s, { p: [0.50, 0.66 + 0.12 * a, 0.16], f: [0.12, 0.95, 0.1], t: [-0.8, 0, -0.5], pole: [1, -0.2, 0], curl: 1.6 }); });
def('clap', 1.0, ['ground', 'gesture'], (P, ph) => { const a = 0.5 + 0.5 * cos(TAU * ph * 2); P.look(0.05, 0.0); stand(P, { wt: 0.4 }); P.fk(0, 6); for (const s of [1, -1]) P.hand(s, { p: [0.05 + 0.13 * a, -0.34, 0.60], f: [-0.10 + 0.1 * a, 0.6, 0.75], t: [-0.15, 0.75, -0.6], pole: [0.8, -1, 0], curl: [0.05, 0.1, 0] }); });
def('phoneCall', 8.0, ['ground', 'gesture'], (P, ph) => { talkBase(P, ph, { seed: 16, wt: 0.7 * sin(TAU * ph) }); P.look(0, 0, -0.10); P.fk(0, 6); P.hand(-1, EAR); gesture(P, 1, ph, [[0, REST], [0.15, OFFER], [0.35, PALMS], [0.50, REST], [0.66, PINCH], [0.82, REST]], 0.9, 11); }, { prop: 'phone_talk' });
def('takePhoto', 6.0, ['ground', 'gesture'], (P, ph) => { const [d] = keys(ph, [[0, 0], [0.35, 0], [0.45, 1], [0.7, 1], [0.85, 0]]); P.spine(0.03 - 0.06 * d); P.look(0, -0.04, 0.05 * d); stand(P, { wt: 0.4, w: 0.13, drop: 0.03 * d }); P.fk(0, 6); P.hand(-1, { p: [0.13, -0.02, 0.62], f: [-0.45, 0.80, 0.35], t: [-0.85, -0.45, 0.1], pole: [0.9, -1, 0], curl: [0.8, 0.9, 0.5] }); P.hand(1, { p: [0.13, -0.03, 0.62], f: [-0.45, 0.80, 0.35], t: [-0.8, -0.5, 0.1], pole: [0.9, -1, 0], curl: [0.8, 0.9, 0.5] }); }, { prop: 'phone' });
def('selfie', 5.0, ['ground', 'gesture'], (P, ph) => { P.spine(-0.03, 0.08); P.look(-0.3 + 0.12 * sin(TAU * ph), -0.14, 0.18 + 0.06 * sin(TAU * ph * 2)); stand(P, { wt: 0.9, w: 0.07 }); P.fk(0, 6); P.hand(-1, { p: [0.42, 0.32, 0.86], f: [-0.10, 0.75, 0.55], t: [-0.8, 0.2, -0.5], pole: [0.8, -1, 0], curl: [0.8, 0.9, 0.5] }); P.hand(1, HIP); }, { prop: 'phone' });

// ════════════════════════════════════════════════════════ habits: smoke, seeds, drink
const O3: Vec = [0, 0, 0];
/** the head as seen from the chest, however far the trunk leans */
const headAt = (P: Poser): Vec => { const h = P.pos(B.head), m = P.shoulderMid(); return P.dirInv(B.spine3, [h[0] - m[0], h[1] - m[1], h[2] - m[2]]) as Vec; };
const smokeArm = (P: Poser, ph: number, low: Hand) => { const [u, w] = keys(ph, [[0, 0, 0], [0.16, 1, 0.2], [0.30, 1, 1], [0.44, 0, 0]]); void w; const M: Hand = { frame: 'chest', p: [0.13, 0.235, 0.27], f: [-0.50, 0.80, -0.30], t: [-0.55, -0.35, -0.7], pole: [0.8, -1, 0.1], curl: [0.12, 0.45, 0.5] }; const h = headAt(P), m = O3; M.p = [0.15, (h[1] - m[1]) / P.arm - 0.12, (h[2] - m[2]) / P.arm + 0.31]; P.hand(-1, lerpHand(low, M, u)); };
def('smoke', 9.0, ['ground', 'gesture'], (P, ph) => { const [hd] = keys(ph, [[0, 0], [0.3, 0.03], [0.46, -0.20], [0.60, -0.12], [0.75, 0]]); P.spine(0.03); P.look(0.25 * wob(ph, 3), hd); stand(P, { wt: 0.7, w: 0.115 }); breathe(P, ph, 3); P.fk(0, 6); smokeArm(P, ph, { p: [0.36, -0.72, 0.30], f: [0.1, -0.55, 0.8], t: [-0.6, 0.6, 0.4], pole: [0.6, -0.8, -0.8], curl: [0.12, 0.4, 0.4] }); P.hand(1, { frame: 'hips', p: [0.375, -0.02, 0.05], f: [-0.22, -0.9, 0.35], t: [-0.25, 0.3, 0.9], pole: [0.9, 0, -1], curl: 0.5 }); }, { prop: 'cigarette' });
const seedArms = (P: Poser, ph: number, n = 3) => { const q = ph * n - Math.floor(ph * n), [u] = keys(q, [[0, 0], [0.22, 0], [0.42, 1], [0.54, 1], [0.76, 0]]); const h = headAt(P), m = O3; const M: Hand = { p: [0.10, (h[1] - m[1]) / P.arm - 0.11, (h[2] - m[2]) / P.arm + 0.29], f: [-0.50, 0.80, -0.38], t: [-0.6, -0.15, -0.6], pole: [0.8, -1, 0.15], curl: [0.9, 1.25, 0.95] }; P.hand(1, { p: [0.10, -0.46, 0.44], f: [-0.45, 0.10, 0.85], t: [-0.25, 0.95, 0.1], pole: [0.6, -1, -0.3], curl: 1.45 }); P.hand(-1, lerpHand({ p: [0.02, -0.36, 0.47], f: [-0.45, -0.45, 0.65], t: [-0.6, 0.3, 0.2], pole: [0.8, -1, -0.1], curl: [0.9, 1.2, 0.9] }, M, u)); return q; };
def('eatSeeds', 6.0, ['ground', 'gesture'], (P, ph) => { const q = ph * 3 - Math.floor(ph * 3), sp = Math.max(0, 1 - Math.abs(q - 0.90) / 0.05); P.spine(0.05); P.look(0.18 * wob(ph, 2) + 0.12 * sp, 0.10 + 0.10 * sp); stand(P, { wt: 0.7 }); breathe(P, ph, 2); P.fk(0, 6); seedArms(P, ph); }, { prop: 'seeds' });
def('drink', 7.0, ['ground', 'gesture'], (P, ph) => { const [u, t] = keys(ph, [[0, 0, 0], [0.18, 1, 0], [0.24, 1, 1], [0.40, 1, 1], [0.46, 1, 0], [0.62, 0, 0]]); P.spine(-0.04 * t); P.look(0.2 * wob(ph, 5) * (1 - u), 0.02 - 0.20 * t); stand(P, { wt: 0.6 }); breathe(P, ph, 2); P.fk(0, 6); const h = headAt(P), m = O3; P.hand(-1, lerpHand({ p: [0.26, -0.44, 0.52], f: [-0.45, 0.05, 0.9], t: [0, 1, 0], curl: 1.35 }, { p: [0.21, (h[1] - m[1]) / P.arm - 0.02 + 0.05 * t, (h[2] - m[2]) / P.arm + 0.38], f: [-0.75, 0.05, 0.12], t: [-0.1, 1 - 0.55 * t, -0.9 * t - 0.15], pole: [1, -0.8, 0.1], curl: 1.35 }, u)); hang(P, 1); }, { prop: 'coffee' });
def('eatIceCream', 5.0, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0], [0.2, 1], [0.45, 1], [0.7, 0]]); P.look(0.15 * wob(ph, 5) * (1 - u), 0.08 + 0.10 * u); stand(P, { wt: 0.7 }); breathe(P, ph, 2); P.fk(0, 6); const h = headAt(P), m = O3; P.hand(-1, { p: [0.18, mix(-0.28, (h[1] - m[1]) / P.arm - 0.14, u), mix(0.52, (h[2] - m[2]) / P.arm + 0.36, u)], f: [-0.7, 0.15, 0.5], t: [0, 1, -0.15], pole: [0.8, -1, 0], curl: 1.4 }); hang(P, 1); }, { prop: 'icecream' });
def('readPaper', 9.0, ['ground', 'gesture'], (P, ph) => { P.spine(0.05); P.look(0.10 * sin(TAU * ph * 4), 0.22); stand(P, { wt: 0.5 }); breathe(P, ph, 3); P.fk(0, 6); paper(P); }, { prop: 'newspaper' });
function paper(P: Poser) { const m = P.shoulderMid(), a = P.arm, c: Vec = [m[0], m[1] - 0.30 * a, m[2] + 0.66 * a]; P.setProp(c[0], c[1] + 0.05 * a, c[2] + 0.02 * a, -0.35); for (const s of [1, -1]) P.hand(s, { frame: 'chest', p: [0.52, -0.37, 0.58], f: [-0.10, 0.45, 0.85], t: [-0.85, 0.4, -0.1], pole: [0.5, -1, -0.2], curl: [1.2, 1.3, 0.7] }); }

// ════════════════════════════════════════════════════════ the squat (на кортах): heels flat, knees out, weight between the feet
function squat(P: Poser, ph: number, o: { sway?: number } = {}) {
  const r = P.rig, k = P.k, br = sin(TAU * ph);
  P.hips = [0.006 * k * br, (0.235 + 0.004 * br) * k + (r.joint[1] - r.hipY) , -0.185 * k]; P.hipRot(0.42, 0, 0); P.spine(0.62 + (o.sway ?? 0) * br, 0, 0); P.look(0.0, -0.86); P.fk(0, 6);
  for (const s of [1, -1]) P.foot(s, 0.165 * k, -0.015 * k, { yaw: 0.52, knee: 0.10, pole: [0.62, 0.35, 1] });
}
/** forearms rest on the knees, hands hang */
function kneeRest(P: Poser, s: number, dx = 0) { const L = s > 0 ? B.shinL : B.shinR, kn = P.pos(L), k = P.k; P.hand(s, { frame: 'model', p: [(kn[0] * s - (0.10 + dx) * k) / k, (kn[1] + 0.035 * k) / k, (kn[2] + 0.17 * k) / k], f: [-0.25, -0.75, 0.55], t: [-0.65, 0.35, 0.35], pole: [1, 0.15, -0.7], curl: [0.45, 0.7, 0.3] }); }
def('squat', 6.0, ['ground'], (P, ph) => { P.look(0.38 * wob(ph, 4), 0.05 * wob(ph, 2)); squat(P, ph); kneeRest(P, 1, 0.02); kneeRest(P, -1, 0.02); });
def('squatSeeds', 6.0, ['ground', 'gesture'], (P, ph) => { const q = ph * 3 - Math.floor(ph * 3), sp = Math.max(0, 1 - Math.abs(q - 0.90) / 0.05); P.look(0.2 * wob(ph, 4) + 0.15 * sp, 0.12 * sp); squat(P, ph); const m = P.shoulderMid(); void m; seedArms(P, ph); }, { prop: 'seeds' });
def('squatSmoke', 8.0, ['ground', 'gesture'], (P, ph) => { P.look(0.3 * wob(ph, 6), 0); squat(P, ph); kneeRest(P, 1); smokeArm(P, ph, { p: [0.20, -0.42, 0.62], f: [-0.2, -0.6, 0.7], t: [-0.6, 0.5, 0.2], pole: [0.8, -0.7, -0.4], curl: [0.12, 0.4, 0.4] }); }, { prop: 'cigarette' });
def('squatTalk', 7.0, ['ground', 'gesture'], (P, ph) => { P.look(0.3 * wob(ph, 7, 2), 0.06 * wob(ph, 3, 5)); squat(P, ph, { sway: 0.03 }); kneeRest(P, 1); gesture(P, -1, ph, [[0, { ...OFFER, p: [0.42, -0.30, 0.60] }], [0.35, { ...PALMS, p: [0.6, -0.3, 0.5] }], [0.6, { ...CHOP, p: [0.32, -0.25, 0.62] }], [0.85, { ...OFFER, p: [0.42, -0.30, 0.60] }]], 1, 12); });

// ════════════════════════════════════════════════════════ sitting
const SEAT = 0.45;
function sit(P: Poser, o: { h?: number; lean?: number; back?: number; feet?: number; w?: number; cross?: boolean; ankles?: boolean; slouch?: number; wide?: number } = {}) {
  const r = P.rig, k = P.k, h = (o.h ?? SEAT) + 0.088 * k; // seat surface + flesh
  P.hips = [0, h + (r.joint[1] - r.hipY) * 0.9, (-(o.back ?? 0.30)) * k]; P.hipRot((o.lean ?? 0) * 0.5 - 0.10 - (o.slouch ?? 0) * 0.25); P.spine((o.lean ?? 0) * 0.7 + 0.10 + (o.slouch ?? 0) * 0.5); P.look(0, -(o.lean ?? 0) * 0.85 - 0.02); P.fk(0, 6);
  const w = (o.w ?? 0.11) * k, f = (o.feet ?? 0.16) * k, hi = P.pos(B.thighL)[1], kneeH = r.shin + r.ankleH;
  const y = Math.max(0, hi - kneeH - 0.10 * k) > 0.06 ? hi - kneeH - 0.05 * k : 0; // children's feet dangle
  if (o.cross) { // right leg over left
    P.foot(1, w * 0.55, f - 0.02 * k, { y, yaw: 0.05, pole: [0, 0.4, 1] });
    const kn = P.pos(B.shinL); P.foot(-1, -0.075 * k, kn[2] + 0.13 * k, { y: kn[1] - 0.245 * k, pitch: 0.55, yaw: 0.1, pole: [-0.35, 1.0, 1], toe: 0 });
  } else if (o.ankles) { P.foot(1, 0.02 * k, f + 0.12 * k, { y, yaw: 0.1, pitch: -0.25, pole: [0.25, 0.8, 1] }); P.foot(-1, 0.03 * k, f + 0.17 * k, { y: y + 0.05 * k, pitch: -0.35, yaw: 0.2, pole: [0.25, 0.8, 1] }); }
  else for (const s of [1, -1]) P.foot(s, w + (o.wide ?? 0) * 0.5 * k, f + (s > 0 ? 0.02 : -0.03) * k, { y, yaw: 0.12 + (o.wide ?? 0), pole: [0.10 + (o.wide ?? 0) * 1.4, 0.5, 1] });
}
/** hands on the thighs */
const lap = (P: Poser, s: number, u = 0.62, inw = 0.0) => { const h = P.pos(s > 0 ? B.thighL : B.thighR), n = P.pos(s > 0 ? B.shinL : B.shinR), k = P.k; P.hand(s, { frame: 'model', p: [(mix(h[0], n[0], u) * s - inw * k) / k, (mix(h[1], n[1], u) + 0.10 * k) / k, (mix(h[2], n[2], u) - 0.03 * k) / k], f: [-0.15, -0.25, 0.95], t: [-0.95, 0.1, 0.1], pole: [0.8, -0.4, -1], curl: [0.35, 0.4, 0.2] }); };
const SIT = { seatHeight: SEAT };
def('sit', 7.0, ['seat'], (P, ph) => { P.look(0.4 * wob(ph, 3), 0.02); sit(P); breathe(P, ph, 3); lap(P, 1); lap(P, -1); }, SIT);
def('sitCrossed', 7.0, ['seat'], (P, ph) => { P.look(0.35 * wob(ph, 5), 0.0); sit(P, { cross: true }); breathe(P, ph, 3); lap(P, 1, 0.55, 0.05); lap(P, -1, 0.62, 0.04); }, SIT);
def('sitForward', 7.0, ['seat'], (P, ph) => { P.look(0.3 * wob(ph, 8), 0.10); sit(P, { lean: 0.62, wide: 0.22, back: 0.26 }); breathe(P, ph, 3); for (const s of [1, -1]) { const kn = P.pos(s > 0 ? B.shinL : B.shinR), k = P.k; P.hand(s, { frame: 'model', p: [0.035, kn[1] / k + 0.03, kn[2] / k + 0.11], f: [-0.75, -0.35, 0.4], t: [-0.1, 0.85, 0.3], pole: [1, 0, -0.5], curl: 0.8 }); } }, SIT);
def('sitRelaxed', 8.0, ['seat'], (P, ph) => { P.look(0.35 * wob(ph, 2), -0.02); sit(P, { slouch: 0.55, back: 0.20, ankles: true }); breathe(P, ph, 3); P.fk(0, 6); P.hand(1, { p: [0.80, -0.30, -0.22], f: [0.6, -0.55, 0.2], t: [0, 0.6, 0.7], pole: [0.4, -0.3, -1], curl: 0.3 }); lap(P, -1, 0.5); }, SIT);
def('sitElder', 8.0, ['seat'], (P, ph) => { P.look(0.35 * wob(ph, 3), 0.0); sit(P, { wide: 0.05, back: 0.29 }); breathe(P, ph, 3); for (const s of [1, -1]) P.hand(s, { frame: 'hips', p: [0.07, 0.05, 0.50], f: [-0.85, -0.1, 0.35], t: [0, 0.85, 0.3], pole: [1, -0.5, -0.4], curl: 0.6 }); }, SIT);
def('sitTalk', 8.0, ['seat', 'gesture'], (P, ph) => { talkBase(P, ph, { seed: 21, seated: true, lean: 0.08 }); sit(P, { lean: 0.05 }); lap(P, 1); gesture(P, -1, ph, [[0, OFFER], [0.25, PALMS], [0.45, CHOP], [0.65, PINCH], [0.85, LOW]], 1, 13); }, SIT);
def('sitPhone', 7.0, ['seat'], (P, ph) => { P.look(-0.05, 0.42); sit(P, { cross: true, slouch: 0.3 }); breathe(P, ph, 2); P.hand(-1, { ...SCREEN, p: [0.12, -0.48, 0.48] }); P.hand(1, { p: [0.10, -0.50, 0.50], f: [-0.75, 0.35, 0.5], t: [-0.1, 0.8, -0.4], curl: [0.4 + 0.2 * sin(TAU * ph * 8), 1.2, 0.5], pole: [0.8, -1, -0.2] }); }, { ...SIT, prop: 'phone' });
def('sitPaper', 9.0, ['seat'], (P, ph) => { P.look(0.10 * sin(TAU * ph * 4), 0.22); sit(P, { cross: true }); breathe(P, ph, 3); paper(P); }, { ...SIT, prop: 'newspaper' });
def('sitSeeds', 6.0, ['seat', 'gesture'], (P, ph) => { P.look(0.2 * wob(ph, 5), 0.08); sit(P, { slouch: 0.2 }); breathe(P, ph, 2); P.fk(0, 6); seedArms(P, ph); }, { ...SIT, prop: 'seeds' });
def('sitDrink', 7.0, ['seat', 'gesture'], (P, ph) => { const [u, t] = keys(ph, [[0, 0, 0], [0.16, 1, 0], [0.22, 1, 1], [0.34, 1, 1], [0.40, 1, 0], [0.56, 0, 0]]); P.look(0.3 * wob(ph, 5) * (1 - u), -0.18 * t); sit(P, { cross: true }); const h = headAt(P), m = O3; lap(P, 1); P.hand(-1, lerpHand({ p: [0.26, -0.52, 0.52], f: [-0.45, 0.05, 0.9], t: [0, 1, 0], curl: 1.35 }, { p: [0.21, (h[1] - m[1]) / P.arm - 0.02, (h[2] - m[2]) / P.arm + 0.38], f: [-0.75, 0.05, 0.12], t: [-0.1, 1 - 0.55 * t, -0.9 * t - 0.15], pole: [1, -0.8, 0.1], curl: 1.35 }, u)); }, { ...SIT, prop: 'coffee' });
def('chess', 12.0, ['seat', 'gesture'], (P, ph) => { const [u, x] = keys(ph, [[0, 0, 0], [0.55, 0, 0], [0.63, 1, 0], [0.67, 0.85, 0.4], [0.72, 1, 1], [0.80, 0, 1], [0.95, 0, 0]]); P.look(0.10 * wob(ph, 3) * (1 - u), 0.30); sit(P, { lean: 0.45, back: 0.24, wide: 0.12 }); breathe(P, ph, 4); P.fk(0, 6); const k = P.k; P.setProp(0, 0, 0); const chin: Hand = { frame: 'model', p: [0.09, 0.98, 0.20], f: [-0.3, 0.9, -0.15], t: [-0.5, -0.1, -0.8], pole: [0.5, -1, 0.4], curl: [0.6, 1.3, 0.5] }; void k; const h = P.pos(B.head); chin.p = [0.035, (h[1] - 0.17 * k) / k, (h[2] + 0.13 * k) / k]; P.hand(1, chin); P.hand(-1, lerpHand({ frame: 'model', p: [0.17, 0.79, 0.24], f: [-0.8, -0.1, 0.5], t: [0, 0.8, 0.4], pole: [1, -0.3, -0.3], curl: 0.6 }, { frame: 'model', p: [0.02 - 0.07 * x, 0.90 - 0.02 * u, 0.42 + 0.08 * x], f: [-0.2, -0.8, 0.55], t: [-0.6, 0.2, 0.6], pole: [1, 0.2, -0.2], curl: [0.8, 0.9, 0.9] }, u)); }, { ...SIT, prop: 'chessboard' });
def('drive', 6.0, ['vehicle', 'seat'], (P, ph) => { const a = 0.10 * wob(ph, 2); P.look(0.2 * wob(ph, 4), 0); sit(P, { h: 0.32, slouch: 0.35, back: 0.30, feet: 0.36 }); breathe(P, ph, 2); P.fk(0, 6); for (const s of [1, -1]) { const th = s * 0.95 + a, R = 0.185; P.hand(s, { frame: 'model', p: [R * sin(th) * s, 0.78 + R * cos(th) * 0.92, 0.235 + 0.10 * cos(th) * 0.4 - 0.05], f: [-0.25, 0.25, 0.9], t: [-0.4, 0.9, 0.1], pole: [0.7, -1, -0.2], curl: 1.6 }); } }, { seatHeight: 0.32 });
def('tramDrive', 7.0, ['vehicle', 'seat'], (P, ph) => { P.look(0.35 * wob(ph, 4), 0.03); sit(P, { h: 0.48, back: 0.28, feet: 0.24 }); breathe(P, ph, 2); P.fk(0, 6); P.hand(-1, { frame: 'model', p: [0.24, 0.93, 0.30 + 0.05 * ss(0.4, 0.5, ph) * ss(0.9, 0.8, ph)], f: [-0.2, -0.25, 0.95], t: [-0.9, 0.3, 0], pole: [0.8, -1, -0.4], curl: 1.4 }); P.hand(1, { frame: 'model', p: [0.22, 0.90, 0.28], f: [-0.15, -0.1, 0.95], t: [-0.95, 0.1, 0], pole: [0.8, -1, -0.4], curl: 0.4 }); }, { seatHeight: 0.48 });
def('cycle', 1.05, ['vehicle', 'prop'], (P, ph) => { const k = P.k, a = TAU * ph; P.hips = [0.006 * k * sin(a), 1.0 * k + (P.rig.joint[1] - P.rig.hipY) + 0.035 * k - 0.0, -0.20 * k]; P.hipRot(0.35, 0, 0.03 * sin(a)); P.spine(0.38, -0.03 * sin(a)); P.look(0.05 * sin(a * 1), -0.62); P.fk(0, 6); for (const s of [1, -1]) { const q = a + (s > 0 ? 0 : Math.PI); P.foot(s, 0.105 * k, (0.17 * sin(q) - 0.10) * k, { y: (0.29 + 0.17 * cos(q) - 0.0) * k, pitch: 0.25 + 0.18 * sin(q + 0.6), yaw: 0.02, toe: 0 }); P.hand(s, { frame: 'model', p: [0.27, 1.085, 0.155], f: [0.05, -0.30, 0.95], t: [-0.95, 0.05, 0.15], pole: [0.8, -0.8, -0.4], curl: 1.6 }); } P.setProp(0, 0, 0); }, { prop: 'bicycle' });

// ════════════════════════════════════════════════════════ trades
def('sell', 9.0, ['ground', 'gesture'], (P, ph) => { talkBase(P, ph, { lean: 0.08, seed: 31, wt: 0.4 * sin(TAU * ph) }); const BECK: Hand = { p: [0.42, -0.16, 0.64], f: [0.05, 0.6, 0.6], t: [-0.85, 0.2, 0.2], pole: [0.5, -1, -0.2], curl: [0.5 + 0.5 * sin(TAU * ph * 12), 0.6 + 0.5 * sin(TAU * ph * 12), 0.2] }; const GOODS: Hand = { p: [0.30, -0.66, 0.66], f: [-0.1, -0.55, 0.85], t: [-0.8, 0.3, 0.2], curl: 0.7 }; gesture(P, -1, ph, [[0, BECK], [0.24, GOODS], [0.44, OFFER], [0.62, PALMS], [0.80, BECK]], 0.7, 9); gesture(P, 1, ph, [[0, HIP], [0.26, HIP], [0.28, GOODS], [0.48, OFFER], [0.64, PALMS], [0.80, HIP]], 0.6, 9); });
def('weigh', 7.0, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0], [0.15, 0], [0.30, 1], [0.55, 1], [0.72, 0]]); P.spine(0.16 - 0.06 * u); P.look(0.05, 0.32 - 0.15 * u); stand(P, { wt: 0.4 }); breathe(P, ph, 2); P.fk(0, 6); for (const s of [1, -1]) P.hand(s, lerpHand({ p: [0.24, -0.72, 0.66], f: [-0.2, -0.5, 0.85], t: [-0.5, 0.7, 0.2], curl: 0.8 }, { p: [0.30, -0.42 + 0.02 * sin(TAU * ph * 6) * s, 0.66], f: [0.05, 0.1, 0.95], t: [0.75, 0.5, -0.1], curl: 0.5 }, u)); });
def('handOver', 4.0, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0], [0.30, 1], [0.60, 1], [0.85, 0]]); P.spine(0.12 * u); P.look(0, 0.05 + 0.06 * u); stand(P, { wt: 0.3 }); P.fk(0, 6); P.hand(-1, lerpHand(LOW, { p: [0.24, -0.38, 0.88], f: [0, 0.05, 1], t: [0.5, 0.8, 0], curl: 0.7 }, u)); P.hand(1, LOW); });
def('sweep', 2.4, ['ground', 'prop'], (P, ph) => { const a = sin(TAU * ph), b = cos(TAU * ph), k = P.k; P.spine(0.30, 0, 0.26 * a); P.look(0.22 * a, 0.22); stand(P, { wt: 0.35 * a, w: 0.16, fwdL: 0.10, fwdR: -0.06, drop: 0.03 }); const tip: Vec = [(0.42 * a) * k, Math.max(0, -b) * 0.05 * k, (0.62 + 0.05 * b) * k], top: Vec = [(-0.16 + 0.06 * a) * k, 1.46 * k, 0.16 * k]; P.fk(0, 6); P.propAlong(tip, top); const d = (u: number): Vec => [mix(tip[0], top[0], u) / k, mix(tip[1], top[1], u) / k, mix(tip[2], top[2], u) / k], ax: Vec = [(top[0] - tip[0]), top[1] - tip[1], top[2] - tip[2]]; const g1 = d(0.88), g2 = d(0.56); P.hand(-1, { frame: 'model', p: [-g1[0] + 0.04, g1[1] + 0.03, g1[2] - 0.075], f: [-0.55, -0.1, 0.8], t: [-ax[0], ax[1], ax[2]], pole: [1, -0.3, -0.3], curl: 1.7 }); P.hand(1, { frame: 'model', p: [g2[0] + 0.055, g2[1] + 0.02, g2[2] - 0.075], f: [-0.45, -0.25, 0.85], t: [ax[0], ax[1], ax[2]], pole: [1, -0.5, -0.4], curl: 1.7 }); }, { prop: 'broom' });
const rodHands = (P: Poser, el: number, y = -0.45, z = 0.5) => { P.hand(-1, { p: [0.20, y, z], f: [-0.45, -0.35 + el * 0.2, 0.75], t: [-0.1, 0.45 + el, 0.85], pole: [0.6, -1, -0.3], curl: 1.7 }); };
def('fishWait', 9.0, ['ground', 'prop'], (P, ph) => { P.spine(0.05); P.look(0.12 * wob(ph, 4), 0.10); stand(P, { wt: 0.6 + 0.3 * sin(TAU * ph), w: 0.13 }); breathe(P, ph, 3); P.fk(0, 6); rodHands(P, 0.02 * wob(ph, 2)); hang(P, 1); }, { prop: 'rod' });
def('fishReel', 3.0, ['ground', 'prop'], (P, ph) => { const a = TAU * ph * 4; P.spine(-0.04); P.look(0, 0.08); stand(P, { w: 0.15, fwdL: 0.08, fwdR: -0.08, drop: 0.02 }); P.fk(0, 6); rodHands(P, 0.35 + 0.08 * sin(TAU * ph), -0.40, 0.45); P.hand(1, { p: [-0.02 + 0.03 * cos(a), -0.52 + 0.07 * sin(a), 0.60 + 0.05 * cos(a)], f: [-0.85, 0.1, 0.35], t: [0, 0.6, 0.6], pole: [1, -0.8, 0], curl: 1.3 }); }, { prop: 'rod' });
def('fishCast', 2.6, ['ground', 'prop'], (P, ph) => { const [u, sp] = keys(ph, [[0, 0, 0], [0.30, 1, -0.10], [0.42, 1, -0.12], [0.54, -0.35, 0.16], [0.75, 0, 0.05], [0.95, 0, 0]]); P.spine(sp, 0, -0.35 * Math.max(0, u)); P.look(0.2 * Math.max(0, u), -0.05); stand(P, { w: 0.15, wt: -0.5 * u, fwdL: 0.16, fwdR: -0.12, drop: 0.02 }); P.fk(0, 6); P.hand(-1, lerpHand({ p: [0.20, -0.45, 0.5], f: [-0.45, -0.35, 0.75], t: [-0.1, 0.45, 0.85], pole: [0.6, -1, -0.3], curl: 1.7 }, { p: [0.40, 0.30, 0.02], f: [-0.2, 0.75, -0.2], t: [0.1, 0.25, -0.95], pole: [0.9, -0.6, 0.3], curl: 1.7 }, clamp(u, -0.2, 1))); hang(P, 1, 0.3 * u); }, { prop: 'rod', loop: false });
def('serve', 4.5, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0], [0.25, 1], [0.6, 1], [0.85, 0]]); P.spine(0.28 * u); P.look(-0.1, 0.05 + 0.1 * u); stand(P, { wt: 0.2 }); P.fk(0, 6); P.hand(1, { p: [0.46, -0.16, 0.42], f: [0.20, 0.10, 0.95], t: [0.95, 0.2, -0.2], pole: [0.3, -1, -0.2], curl: [0.1, 0.15, 0] }); P.hand(-1, lerpHand(LOW, { p: [0.22, -0.62, 0.78], f: [0, -0.4, 0.9], t: [-0.6, 0.6, 0], curl: 0.9 }, u)); }, { prop: 'tray' });
def('idleTray', 6.0, ['ground', 'prop'], (P, ph) => { P.look(0.3 * wob(ph, 5), 0); stand(P, { wt: 0.4 }); breathe(P, ph, 2); P.fk(0, 6); P.hand(1, { p: [0.46, -0.16, 0.42], f: [0.20, 0.10, 0.95], t: [0.95, 0.2, -0.2], pole: [0.3, -1, -0.2], curl: [0.1, 0.15, 0] }); P.hand(-1, { frame: 'hips', p: [0.09, 0.0, -0.36], f: [-0.8, -0.6, 0], t: [0.35, -0.6, -0.5], pole: [0.8, 0, -0.8], curl: 0.6 }); }, { prop: 'tray' });
def('directTraffic', 5.0, ['ground', 'gesture'], (P, ph) => { const [a, b] = keys(ph, [[0, 0, 1], [0.3, 0, 1], [0.45, 1, 0], [0.8, 1, 0]]); P.look(0.4 * (a - b), 0); stand(P, { w: 0.11 }); P.fk(0, 6); P.hand(1, lerpHand(REST, { p: [0.95, 0.02, 0.10], f: [1, 0.1, 0.1], t: [0, 1, 0], pole: [0, -1, -0.3], curl: [0.05, 0.1, 0] }, a)); P.hand(-1, lerpHand(REST, { p: [0.36, 0.55, 0.40], f: [0, 1, 0.1], t: [-1, 0, 0], pole: [1, -0.7, 0], curl: [0.05, 0.1, 0] }, b)); });
def('salute', 3.0, ['ground', 'gesture'], (P, ph) => { const [u] = keys(ph, [[0, 0], [0.18, 1], [0.7, 1], [0.88, 0]]); P.spine(-0.05); stand(P, { w: 0.055, yawL: 0.35, yawR: 0.35 }); P.fk(0, 6); P.armFK(1, 0, 0.05, 0, 0.05); P.hand(-1, lerpHand(REST, { p: [0.33, 0.33, 0.20], f: [-0.75, 0.6, -0.1], t: [-0.4, -0.75, 0.4], pole: [1, -0.4, 0.1], curl: [0.02, 0.05, 0.1] }, u)); });

// ════════════════════════════════════════════════════════ music, dance
def('playAccordion', 3.6, ['ground', 'gesture'], (P, ph) => { const o = 0.5 - 0.5 * cos(TAU * ph), k = P.k; P.spine(-0.03, 0.05 * sin(TAU * ph)); P.look(0.25 * sin(TAU * ph + 0.5), 0.05, 0.15 * sin(TAU * ph)); stand(P, { wt: 0.4 * sin(TAU * ph), w: 0.12 }); accordion(P, ph, o); void k; }, { prop: 'accordion' });
/** the prop bone carries the left-hand box: it must ride with the chest, then open sideways */
function accordion(P: Poser, ph: number, o: number) {
  P.fk(0, 6); const r = P.rig, ch = B.spine3, k = P.k, w = P.wq, op = (0.02 + 0.24 * o) * k, tilt = 0.22 * o;
  // chest motion as a rigid transform applied to the bind pose, plus an offset
  const j: Vec = [r.joint[ch * 3], r.joint[ch * 3 + 1], r.joint[ch * 3 + 2]], c = P.pos(ch), ob = P.dir(ch, [op - j[0], 0.03 * o * k - j[1], -0.02 * o * k - j[2]]);
  P.prop = [c[0] + ob[0], c[1] + ob[1], c[2] + ob[2]]; for (let i = 0; i < 4; i++) P.q[B.prop * 4 + i] = w[ch * 4 + i]; P.add(B.prop, 0, 0, -tilt * 0.4);
  const cx = (x: number, y: number, z: number): Vec => { const m = P.shoulderMid(), v = P.dir(ch, [x * k, y * k - j[1], z * k - j[2]]), q: Vec = [c[0] + v[0] - m[0], c[1] + v[1] - m[1], c[2] + v[2] - m[2]]; const l = invDir(P, ch, q); return [l[0] / P.arm, l[1] / P.arm, l[2] / P.arm]; };
  const bs = r.id[0] === 'm' ? 1 : 0.933, run = sin(TAU * ph * 4);
  const R = cx(-0.262 * bs, (1.24 + 0.05 * run) * bs, 0.21 * bs), Lh = cx((0.20 + 0.0) * bs, 1.19 * bs, 0.215 * bs);
  P.hand(-1, { p: [-R[0], R[1], R[2]], f: [-0.45, -0.55, 0.65], t: [-0.35, 0.8, 0.2], pole: [1, -0.6, -0.2], curl: [0.5 + 0.35 * sin(TAU * ph * 9), 0.6 + 0.35 * sin(TAU * ph * 7 + 1), 0.4] });
  P.hand(1, { p: [Lh[0] + op / P.arm + 0.01, Lh[1], Lh[2]], f: [-0.55, 0.2, 0.75], t: [-0.1, 0.9, -0.2], pole: [1, -0.5, -0.3], curl: 0.8 });
}
function invDir(P: Poser, b: number, v: Vec): Vec { const x = P.dir(b, [1, 0, 0]), y = P.dir(b, [0, 1, 0]), z = P.dir(b, [0, 0, 1]); return [v[0] * x[0] + v[1] * x[1] + v[2] * x[2], v[0] * y[0] + v[1] * y[1] + v[2] * y[2], v[0] * z[0] + v[1] * z[1] + v[2] * z[2]]; }
const guitarArms = (P: Poser, ph: number) => { const st = sin(TAU * ph * 4), ch = Math.floor(ph * 4) % 2; P.hand(-1, { p: [0.10, -0.60 + 0.06 * st, 0.50], f: [-0.75, -0.45, 0.25], t: [-0.35, 0.5, 0.45], pole: [1, -0.5, -0.3], curl: [0.5, 0.7, 0.4] }); P.hand(1, { p: [0.62 - 0.06 * ch, -0.27 - 0.025 * ch, 0.52], f: [-0.55, 0.62, 0.0], t: [-0.25, 0.35, -0.85], pole: [0.5, -1, 0], curl: [1.2, 1.3, 0.5] }); };
def('playGuitar', 4.0, ['ground', 'gesture'], (P, ph) => { P.spine(0.06, 0.03 * sin(TAU * ph)); P.look(0.35 + 0.1 * sin(TAU * ph * 2), 0.20, 0.08 * sin(TAU * ph)); stand(P, { wt: 0.5 * sin(TAU * ph), w: 0.12 }); P.fk(0, 6); guitarArms(P, ph); }, { prop: 'guitar' });
def('sitGuitar', 4.0, ['seat', 'gesture'], (P, ph) => { P.look(0.35, 0.22, 0.08 * sin(TAU * ph)); sit(P, { lean: 0.12, back: 0.25 }); guitarArms(P, ph); }, { ...SIT, prop: 'guitar' });
def('playViolin', 3.0, ['ground', 'gesture'], (P, ph) => { const b = sin(TAU * ph); P.spine(0.0, 0.05 * b, 0.06 * b); P.look(0.55, 0.14, 0.14); stand(P, { wt: 0.45 * b, w: 0.10 }); P.fk(0, 6); P.hand(1, { p: [0.60, 0.05, 0.66], f: [-0.35, 0.75, 0.2], t: [-0.6, -0.1, -0.6], pole: [0.2, -1, 0.2], curl: [1.1, 1.2, 0.3] }); P.hand(-1, { p: [0.24 + 0.17 * b, -0.02 - 0.10 * b, 0.54 + 0.06 * b], f: [-0.45, -0.5, 0.6], t: [-0.86, 0.32, 0.36], pole: [1, -0.3, -0.1], curl: [1.0, 1.2, 0.8] }); }, { prop: 'violin' });
def('dance', 2.0, ['ground', 'gesture'], (P, ph) => { const a = sin(TAU * ph), b = Math.abs(sin(TAU * ph)), c = sin(TAU * ph * 2); P.spine(0.03, -0.14 * a, 0.22 * a); P.look(-0.1 * a, -0.02 + 0.05 * c, 0.10 * a); stand(P, { wt: a, w: 0.13, drop: 0.035 * (1 - b) + 0.01 }); P.fk(0, 6); P.hand(1, { p: [0.50 + 0.05 * c, -0.26 + 0.20 * a, 0.46], f: [0.1, 0.55, 0.6], t: [-0.7, 0.4, -0.2], pole: [1, -0.8, 0], curl: 0.8 }); P.hand(-1, { p: [0.50 - 0.05 * c, -0.26 - 0.20 * a, 0.46], f: [0.1, 0.55, 0.6], t: [-0.7, 0.4, -0.2], pole: [1, -0.8, 0], curl: 0.8 }); });
def('danceArmsUp', 2.0, ['ground', 'gesture'], (P, ph) => { const a = sin(TAU * ph), c = sin(TAU * ph * 2); P.spine(-0.04, -0.18 * a, 0.12 * a); P.look(-0.15 * a, -0.10); stand(P, { wt: a, w: 0.09, drop: 0.02 + 0.015 * c }); P.fk(0, 6); for (const s of [1, -1]) P.hand(s, { p: [0.36 + 0.10 * a * s, 0.62 + 0.06 * c, 0.20], f: [-0.3 + 0.5 * a * s, 0.9, 0.1], t: [-0.6, 0.2, -0.6], pole: [1, -0.2, 0.1], curl: 0.35 }); });
def('waltz', 2.4, ['ground', 'gesture'], (P, ph) => { const a = sin(TAU * ph), c = cos(TAU * ph); P.spine(-0.05, 0.05 * a); P.look(0.4, -0.05, -0.06); stand(P, { wt: 0.8 * a, w: 0.07, fwdL: 0.12 * c, fwdR: -0.12 * c, drop: 0.012 }); P.fk(0, 6); P.hand(1, { p: [0.86, 0.0, 0.38], f: [0.3, 0.55, 0.7], t: [-0.4, 0.6, -0.6], pole: [0.5, -1, 0], curl: 0.8 }); P.hand(-1, { p: [0.30, -0.20, 0.62], f: [-0.7, 0.1, 0.6], t: [-0.1, 0.95, 0.1], pole: [1, -0.6, 0], curl: 0.3 }); });

// ════════════════════════════════════════════════════════ jump, fall, ride
def('jump', 0.9, ['ground'], (P, ph) => { const [dr, up, arm] = keys(ph * 0.999, [[0, 0.02, 0, 0], [0.20, 0.17, 0, -0.7], [0.36, 0, 0.6, 1.4], [0.55, 0.03, 1, 1.2], [0.80, 0.05, 0.3, 0.6], [0.99, 0.10, 0, 0.2]]); const k = P.k; P.spine(0.25 * dr * 4 - 0.05 * up); P.look(0, -0.15 * dr * 4); P.hips[1] -= dr * k; P.hips[2] = -dr * 0.35 * k; P.hipRot(dr * 1.2); P.fk(0, 6); for (const s of [1, -1]) { P.foot(s, 0.10 * k, (-0.03 + (s > 0 ? 0.10 : -0.10) * up) * k, { y: up * (s > 0 ? 0.12 : 0.05) * k, pitch: 0.75 * up }); P.armFK(s, arm * 0.9, 0.15 + 0.15 * up, 0, 0.4 + 0.5 * up); } }, { loop: false });
// up onto a kerb, wall or boat: reach, press down, knee over, stand
def('climb', 1.1, ['ground'], (P, ph) => { const [dr, arm, el, kn] = keys(ph * 0.999, [[0, 0.03, 0.4, 0.3, 0], [0.22, 0.02, 2.3, 0.35, 0.15], [0.45, 0.10, 1.35, 1.1, 0.8], [0.70, 0.16, 0.55, 0.35, 1], [0.99, 0.02, 0.05, 0.2, 0]]), k = P.k; P.spine(0.30 * kn + 0.05); P.look(0, 0.15 * kn); P.hips[1] -= dr * k; P.hipRot(0.35 * kn); P.fk(0, 6); P.foot(-1, 0.11 * k, (-0.03 + 0.26 * kn) * k, { y: 0.34 * kn * k }); P.foot(1, 0.10 * k, (-0.03 - 0.10 * kn) * k, { y: 0.03 * kn * k, pitch: 0.8 * kn }); for (const s of [1, -1]) P.armFK(s, arm, 0.16, 0.1, el, 0.6, -0.5 * kn); }, { loop: false });
def('fall', 1.2, ['ground'], (P, ph) => { const a = sin(TAU * ph), k = P.k; P.spine(0.12); P.look(0, 0.15); P.hips[1] -= 0.04 * k; P.fk(0, 6); P.foot(1, 0.12 * k, 0.12 * k, { y: 0.14 * k, pitch: 0.5 }); P.foot(-1, 0.12 * k, -0.14 * k, { y: 0.05 * k, pitch: 0.8 }); for (const s of [1, -1]) P.armFK(s, 0.35 + 0.15 * a * s, 1.05 + 0.12 * a, 0, 0.7); });
def('land', 0.55, ['ground'], (P, ph) => { const [d] = keys(ph * 0.999, [[0, 0.10], [0.25, 0.24], [0.99, 0.0]]), k = P.k; P.spine(d * 1.8); P.look(0, -d * 1.6); P.hips[1] -= d * k; P.hips[2] = -d * 0.4 * k; P.hipRot(d * 1.4); P.fk(0, 6); for (const s of [1, -1]) { P.foot(s, 0.13 * k, (s > 0 ? 0.06 : -0.08) * k); P.armFK(s, 0.4 * d * 4, 0.2 + d, 0, 0.35 + d); } }, { loop: false });
function railPose(P: Poser, ph: number, amp = 1) { const a = amp * wob(ph, 2), b = amp * wob(ph, 5); P.spine(0.02 * b, 0.05 * a); P.look(0.3 * wob(ph, 3), 0); stand(P, { wt: 0.5 * a, w: 0.15 }); breathe(P, ph, 2); arms(P, ph); }
def('tramHold', 5.0, ['ground', 'rail'], (P, ph) => { railPose(P, ph, 1); P.fk(0, 6); const k = P.k; P.hand(-1, { frame: 'model', p: [0.20, 1.92 / k, 0.16], f: [-0.2, 0.95, 0.1], t: [-0.9, 0.1, -0.3], pole: [1, -0.4, 0.3], curl: 1.7 }); });
def('tramPole', 5.0, ['ground', 'rail'], (P, ph) => { railPose(P, ph, 1); P.fk(0, 6); P.hand(-1, { frame: 'model', p: [0.22, 1.36, 0.36], f: [-0.45, 0.2, 0.75], t: [0, 1, 0], pole: [0.8, -1, 0], curl: 1.7 }); });

// ════════════════════════════════════════════════════════ sea and beach. Lying / swimming: origin under the body centre, +Z = head side? no — the head points to −Z, feet to +Z
/** put the whole body horizontal: back on the ground (face up) or belly down */
function lie(P: Poser, up: boolean, y: number) { const r = P.rig; P.hips = [0, y * P.k, up ? -0.02 : 0.02]; P.set(0, up ? -Math.PI / 2 : Math.PI / 2); void r; }
def('sunbatheBack', 10.0, ['ground', 'lying'], (P, ph) => { lie(P, true, 0.105); breathe(P, ph, 3, 1.4); P.look(0.25, 0.05); P.fk(0, 6); P.legFK(1, 0.03, 0.10, 0.45, 0.06, 0.55); P.legFK(-1, 0.72 + 0.03 * sin(TAU * ph), 0.05, 0.05, 1.38 + 0.05 * sin(TAU * ph), 0.0); P.hand(1, { frame: 'head', p: [0.10, 0.06, -0.24], f: [-0.8, 0.5, 0.0], t: [0, -0.4, -0.9], pole: [1, 0.35, 0.0], curl: 0.4 }); P.armFK(-1, -0.02, 0.38, 0, 0.12, 0.9); });
// on a sun bed with the back up: origin on the cushion at the middle of the bed, the back hinged at z = -0.39 and raised 0.58 rad
def('sunbatheRecline', 11.0, ['ground', 'lying'], (P, ph) => { const k = P.k; P.hips = [0, 0.142 * k, -0.39 + 0.17 * k]; P.set(0, -Math.PI / 2); P.add(B.spine1, 0.36); P.add(B.spine2, 0.22); breathe(P, ph, 3, 1.4); P.look(0.30 * wob(ph, 2), 0.10 + 0.05 * wob(ph, 5)); P.fk(0, 6);
  P.legFK(1, 0.02, 0.09, 0.40, 0.05, 0.55); P.legFK(-1, 0.62 + 0.03 * sin(TAU * ph), 0.05, 0.05, 1.20 + 0.05 * sin(TAU * ph), 0.0); P.hand(1, { frame: 'hips', p: [0.10, 0.22, 0.24], f: [-0.95, 0.15, -0.05], t: [0.1, 0.9, 0.3], pole: [1, 0.1, -0.2], curl: 0.35 }); P.armFK(-1, -0.02, 0.36, 0, 0.12, 0.9); });
def('sunbatheFront', 10.0, ['ground', 'lying'], (P, ph) => { lie(P, false, 0.10); P.spine(-0.06); P.look(0.85, -0.10); breathe(P, ph, 3, 1.4); P.fk(0, 6); P.legFK(1, 0, 0.09, 0.2, 0.05, 1.25); const b = keys(ph, [[0, 0], [0.3, 1.2], [0.6, 1.3], [0.85, 0]])[0]; P.legFK(-1, 0, 0.09, 0.2, 0.05 + b, 0.9); for (const s of [1, -1]) P.hand(s, { p: [0.30, 0.38, 0.12], f: [-0.9, 0.2, 0.1], t: [0, 0.9, -0.1], pole: [1, -0.1, 0.05], curl: 0.3 }); });
def('sunbatheProp', 9.0, ['ground', 'lying'], (P, ph) => { const k = P.k; P.hips = [0, 0.17 * k, 0]; P.hipRot(-0.75); P.spine(0.32); P.look(0.3 * wob(ph, 4), 0.18); breathe(P, ph, 3); P.fk(0, 6); P.foot(1, 0.09 * k, 0.78 * k, { pitch: -1.0, pole: [0.1, 1, 0.2], yaw: 0.25 }); P.foot(-1, 0.10 * k, 0.40 * k, { pole: [0.1, 1, 0.3], yaw: 0.15 }); for (const s of [1, -1]) P.hand(s, { frame: 'model', p: [0.24, 0.035, -0.52], f: [0.25, -0.35, -0.9], t: [0.85, 0.1, 0.2], pole: [0.4, 0.2, -1], curl: 0.1 }); });
def('sleepBench', 10.0, ['seat', 'lying'], (P, ph) => { lie(P, true, 0.105); P.hips[1] += SEAT; breathe(P, ph, 3, 2); P.look(0.45, 0.1); P.fk(0, 6); P.legFK(1, 0.55, 0.0, 0.1, 1.05, 0.2); P.legFK(-1, 0.45, 0.05, 0.1, 0.9, 0.25); P.hand(1, { p: [0.0, -0.55, 0.26], f: [-0.9, -0.1, 0.1], t: [0, 0.9, 0], pole: [1, -0.4, 0.2], curl: 0.4 }); P.hand(-1, { p: [0.02, -0.48, 0.32], f: [-0.9, -0.1, 0], t: [0, 0.9, 0], pole: [1, -0.4, 0.2], curl: 0.4 }); }, SIT);
def('sitGround', 8.0, ['ground'], (P, ph) => { const k = P.k; P.hips = [0, 0.135 * k, -0.18 * k]; P.hipRot(-0.12); P.spine(0.34); P.look(0.35 * wob(ph, 3), -0.10); breathe(P, ph, 3); P.fk(0, 6); for (const s of [1, -1]) P.foot(s, 0.08 * k, 0.30 * k, { pole: [0.15, 1, 0.3], yaw: 0.1 }); for (const s of [1, -1]) P.hand(s, { frame: 'model', p: [0.06, 0.40, 0.27], f: [-0.9, -0.2, 0.15], t: [0, 0.8, 0.4], pole: [1, -0.1, -0.2], curl: 0.8 }); });
def('swimCrawl', 1.7, ['water', 'locomotion'], (P, ph) => { // origin at the water surface, body along +Z (head first)
  const k = P.k, a = TAU * ph; P.hips = [0, -0.10 * k, -0.10 * k]; P.set(0, Math.PI / 2 - 0.06, 0, 0); P.add(0, 0, 0.32 * sin(a), 0); P.spine(-0.06, 0, 0.16 * sin(a)); P.look(0.75 * Math.pow(Math.max(0, sin(a + 0.3)), 2), -0.32); P.fk(0, 6);
  for (const s of [1, -1]) { const f = sin(a * 3 + (s > 0 ? 0 : Math.PI)); P.legFK(s, 0.10 + 0.20 * f, 0.03, 0, 0.18 + 0.16 * f, 1.0); const q = ph + (s > 0 ? 0 : 0.5), u = q - Math.floor(q), rec = u > 0.55; const t = rec ? (u - 0.55) / 0.45 : u / 0.55; const fl = rec ? mix(-0.35, 2.95, t) : mix(2.95, -0.35, ss(0, 1, t)); P.armFK(s, fl, rec ? 0.55 * sin(Math.PI * t) + 0.05 : 0.10, 0.2, rec ? 1.35 * sin(Math.PI * t) : 0.75 * sin(Math.PI * t), 0.3); P.fingers(s, 0.05, 0.1, 0.05); } }, { sf: 2.0 });
def('swimBreast', 2.2, ['water', 'locomotion'], (P, ph) => { const [pull, kick, rise] = keys(ph, [[0, 0, 0, 0], [0.22, 0.55, 0, 0.6], [0.38, 1, 0.9, 1], [0.50, 0.35, 1, 0.5], [0.62, 0, 0, 0.05]]), k = P.k; P.hips = [0, (-0.18 + 0.02 * rise) * k, -0.10 * k]; P.set(0, Math.PI / 2 - 0.20 - 0.18 * rise); P.spine(-0.22 - 0.12 * rise); P.look(0, -0.52 - 0.15 * rise); P.fk(0, 6); for (const s of [1, -1]) { P.legFK(s, 0.05 + 0.85 * kick, 0.06 + 0.42 * kick, 0.4 * kick, 0.06 + 1.75 * kick, 0.9 - 0.7 * kick); P.hand(s, lerpHand({ p: [0.10, 0.92, 0.10], f: [0, 1, 0], t: [-0.9, 0, -0.3], pole: [1, 0, 0.3], curl: 0.05 }, { p: [0.28, 0.05, 0.46], f: [-0.5, 0.7, 0.4], t: [-0.8, 0, -0.3], pole: [1, -0.4, 0], curl: 0.1 }, pull)); } }, { sf: 1.5 });
def('treadWater', 3.0, ['water'], (P, ph) => { const a = TAU * ph, k = P.k; P.hips = [0, (-0.60 + 0.015 * sin(a * 2)) * k, 0]; P.hipRot(0.12); P.look(0.35 * wob(ph, 3), -0.08); P.fk(0, 6); for (const s of [1, -1]) { const q = a * 2 + (s > 0 ? 0 : Math.PI); P.legFK(s, 0.65 + 0.35 * sin(q), 0.22, 0.2, 0.95 + 0.4 * cos(q), 0.4); P.hand(s, { p: [0.62 + 0.14 * sin(a * 2), -0.30, 0.42], f: [0.4, -0.05, 0.85], t: [-0.6, 0.55 * cos(a * 2), 0.1], pole: [0.5, -1, 0], curl: 0.05 }); } });
def('wadeStand', 6.0, ['water', 'ground'], (P, ph) => { P.look(0.35 * wob(ph, 4), 0.02); stand(P, { wt: 0.5 * sin(TAU * ph), w: 0.13 }); breathe(P, ph, 2); P.fk(0, 6); for (const s of [1, -1]) P.hand(s, { p: [0.62, -0.66, 0.20 + 0.10 * sin(TAU * ph * 2 + s)], f: [0.4, -0.45, 0.7], t: [-0.6, 0, 0.6], pole: [0.4, -0.5, -1], curl: 0.1 }); });

// ════════════════════════════════════════════════════════ public info
export const CLIP_INFO: Record<ClipName, ClipInfo> = {};
const LEG175 = 0.8307; // thigh+shin of a 1.75 m adult
for (const [name, d] of Object.entries(CLIPS)) { const stride = +(d.sf * LEG175).toFixed(3); CLIP_INFO[name] = { name, duration: d.duration, loop: d.loop, stride, speed: +(stride / d.duration).toFixed(3), tags: d.tags, seatHeight: d.seatHeight, prop: d.prop }; }

const poser = new Poser();
/** Clips that stay in place are posed twice: some aim a hand from where the trunk ended up, and that must not be where the previous caller left it. */
export function samplePose(rig: Rig, clip: ClipName, ph: number, out: Float32Array): void { const cut = clip.indexOf('~'), d = CLIPS[cut < 0 ? clip : clip.slice(0, cut)] ?? CLIPS.idle, t = d.loop ? ph - Math.floor(ph) : clamp(ph, 0, 1); for (let pass = d.sf ? 1 : 0; pass < 2; pass++) { poser.begin(rig); if (!pass) poser.fk(0, NB); if (d.seatHeight && !d.prop) poser.setProp(-0.62 * poser.k, 0, 0.05 * poser.k); d.fn(poser, t); } if (cut > 0) for (const c of clip.slice(cut + 1)) { const s = c === 'L' ? 1 : -1; if (d.seatHeight) poser.armFK(s, -0.10, 0.42, 0, 0.55); else poser.armFK(s, 0.03 + (d.sf ? 0.09 * cos(TAU * (t + (s > 0 ? 0.5 : 0))) : 0), 0.12, 0.05, 0.10, 0.05); poser.grip(s); } poser.write(out); }
const HELD: Record<string, string> = { handbag: 'L', avoska: 'L', marketbag: 'L', marketbags: 'LR', briefcase: 'R' };
/** the clip as played by somebody with a bag in hand: that arm hangs with the bag whatever the clip does with it ('talk' → 'talk~L') */
export function carrying(props: { part: string }[], clip: ClipName): ClipName {
  const i = CLIP_INFO[clip]; if (!i || !props.length || !(i.tags.includes('ground') || i.tags.includes('locomotion') || i.tags.includes('seat')) || i.tags.includes('vehicle') || i.tags.includes('lying') || i.tags.includes('water')) return clip;
  let s = ''; for (const p of props) if (HELD[p.part] && i.prop !== p.part) s += HELD[p.part]; return s ? clip + '~' + s : clip;
}
/** stride in rig units (before the uniform height scale) */
export const rigStride = (rig: Rig, clip: ClipName) => (CLIPS[clip]?.sf ?? 0) * (rig.thigh + rig.shin);
void MOUTH;
