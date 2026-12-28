// Bronze people and beasts of the centre, as signed-distance sculptures. Metres, y = 0 on the ground, facing +z; the figure's right hand is −x.
import { S, head, folds, smin, type Sdf, type V3, type Bounds } from '@/systems/landmarks/kit';
const L = S.limb, E = S.ellipsoid;
type Fig = { f: Sdf; bounds: Bounds };
const chain = (k: number, p: V3[], r: number[]): Sdf => { const s = p.slice(1).map((q, i) => L(p[i], q, r[i], r[i + 1])); return s.length > 1 ? S.union(k, ...s) : s[0]; };
const shoe = (x: number, y: number, z: number, a = 0): Sdf => L([x, y, z - 0.03], [x + Math.sin(a) * 0.17, y - 0.012, z + Math.cos(a) * 0.17], 0.048, 0.04);

/** Utyosov: at ease on the bench, right leg over left, left arm lying along the back rest... seat plane y = 0.47, sits at x = 0 */
export function utyosov(): Fig {
  const hip = 0.58, torso = S.loft([{ y: 0.5, z: -0.06, rx: 0.2, rz: 0.15 }, { y: 0.72, z: -0.07, rx: 0.195, rz: 0.15 }, { y: 0.95, z: -0.1, rx: 0.225, rz: 0.15 }, { y: 1.06, z: -0.11, rx: 0.215, rz: 0.115 }, { y: 1.13, z: -0.1, rx: 0.08, rz: 0.075 }]);
  const jacket = S.relief(S.union(0.04, torso, E([0, 0.56, 0.02], [0.215, 0.11, 0.17])), (x, y, z) => 0.006 * Math.sin(y * 38 + x * 14) + (z > 0 && Math.abs(x) < 0.02 && y < 0.95 ? -0.012 : 0));
  const legL = S.union(0.03, chain(0.04, [[0.1, hip, 0], [0.12, hip - 0.03, 0.42], [0.12, 0.1, 0.44]], [0.098, 0.07, 0.05]), shoe(0.12, 0.05, 0.46, 0.15));
  const legR = S.union(0.03, chain(0.04, [[-0.09, hip + 0.03, 0], [0.06, hip + 0.09, 0.44], [0.26, 0.33, 0.5]], [0.098, 0.074, 0.05]), L([0.27, 0.28, 0.5], [0.36, 0.24, 0.62], 0.046, 0.036));
  const armR = S.union(0.025, chain(0.03, [[-0.21, 1.02, -0.1], [-0.46, 0.97, -0.2], [-0.72, 0.93, -0.17]], [0.066, 0.055, 0.042]), E([-0.79, 0.93, -0.15], [0.055, 0.022, 0.035]));
  const armL = S.union(0.025, chain(0.03, [[0.21, 1.02, -0.08], [0.28, 0.76, 0.02], [0.12, 0.69, 0.22]], [0.066, 0.055, 0.04]), E([0.08, 0.69, 0.25], [0.045, 0.026, 0.045]));
  const lapels = S.mirrorX(L([0.1, 1.05, 0.0], [0.02, 0.8, 0.085], 0.035, 0.02)), tie = L([0, 1.05, 0.02], [0, 0.88, 0.085], 0.022, 0.026);
  const f = S.union(0.03, jacket, legL, legR, armR, armL), hd = head([0, 1.29, -0.065], 1.0, { hair: 'short', turn: -0.35 });
  const body: Sdf = S.relief(f, (_x, y, z) => (y < 0.62 && z > 0.1 ? 0.004 * Math.sin(z * 46 + y * 30) : 0));
  return { f: S.union(0.012, body, lapels, tie, S.union(0.03, L([0, 1.08, -0.1], [0, 1.2, -0.08], 0.06, 0.055), hd)), bounds: { min: [-0.9, 0, -0.34], max: [0.46, 1.46, 0.72] } };
}
/** Utochkin on the stair head: cap, breeches, right arm drawn back with the paper aeroplane */
export function utochkin(): Fig {
  const legs = S.union(0.03, chain(0.04, [[-0.09, 0.9, 0], [-0.12, 0.48, -0.06], [-0.13, 0.08, -0.2]], [0.105, 0.075, 0.045]), chain(0.04, [[0.09, 0.9, 0], [0.12, 0.5, 0.14], [0.13, 0.08, 0.12]], [0.105, 0.078, 0.045]), shoe(-0.13, 0.05, -0.19, -0.3), shoe(0.13, 0.05, 0.13, 0.1), S.mirrorX(E([0.12, 0.62, 0.03], [0.105, 0.16, 0.12])));
  const torso = S.relief(S.loft([{ y: 0.74, z: 0.01, rx: 0.225, rz: 0.18 }, { y: 0.86, z: 0.01, rx: 0.205, rz: 0.16 }, { y: 1.06, z: 0.01, rx: 0.18, rz: 0.14 }, { y: 1.32, z: 0.02, rx: 0.225, rz: 0.15 }, { y: 1.42, z: 0.02, rx: 0.21, rz: 0.105 }, { y: 1.49, z: 0.02, rx: 0.075, rz: 0.07 }]), (x, y, z) => (z > 0.04 && Math.abs(x - 0.02) < 0.011 && y < 1.2 ? -0.012 : 0) + (Math.abs(y - 1.04) < 0.022 ? 0.012 : 0) + 0.005 * Math.sin(y * 34 + x * 11)), trim = S.union(0.004, S.mirrorX(L([0.1, 1.44, 0.09], [0.02, 1.2, 0.165], 0.03, 0.018)), S.mirrorX(E([0.12, 0.9, 0.155], [0.055, 0.02, 0.02])), E([0.02, 1.04, 0.165], [0.026, 0.024, 0.012]), L([-0.05, 1.47, 0.09], [0.05, 1.47, 0.09], 0.022), S.mirrorX(E([0.12, 0.47, 0.03], [0.075, 0.03, 0.085])));
  const armR = S.union(0.02, chain(0.03, [[-0.2, 1.4, 0], [-0.44, 1.5, -0.08], [-0.42, 1.76, 0.02]], [0.062, 0.05, 0.036]), S.sphere([-0.42, 1.8, 0.04], 0.042)), armL = S.union(0.02, chain(0.03, [[0.2, 1.38, 0.02], [0.36, 1.18, 0.12], [0.42, 1.22, 0.36]], [0.062, 0.05, 0.034]), E([0.43, 1.24, 0.41], [0.03, 0.03, 0.055]));
  const cap = S.union(0.01, E([0, 1.76, 0.03], [0.115, 0.05, 0.12]), E([0, 1.735, 0.14], [0.075, 0.014, 0.065]));
  return { f: S.union(0.018, S.union(0.008, S.union(0.02, legs, torso), trim), armR, armL, L([0, 1.45, 0.02], [0, 1.56, 0.03], 0.055, 0.05), S.union(0.01, head([0, 1.655, 0.045], 0.96, { hair: 'short', turn: 0 }), cap)), bounds: { min: [-0.56, 0, -0.3], max: [0.52, 1.9, 0.52] } };
}
/** big cat standing in stride, head up; body length 1.7 m. `mane` makes him the lion. +z is forward */
export function bigCat(mane: boolean): Fig {
  const leg = (x: number, z0: number, z1: number, z2: number, hind: boolean): Sdf => S.union(0.05, chain(0.05, hind ? [[x * 0.8, 0.82, z0], [x, 0.52, z0 + 0.1], [x, 0.3, z1 - 0.08], [x, 0.09, z2]] : [[x * 0.8, 0.8, z0], [x, 0.44, z1], [x, 0.09, z2]], hind ? [0.17, 0.115, 0.06, 0.055] : [0.13, 0.08, 0.062]), E([x, 0.06, z2 + 0.06], [0.078, 0.06, 0.11]));
  const trunk = S.union(0.14, E([0, 0.86, -0.52], [0.17, 0.2, 0.3]), E([0, 0.85, -0.08], [0.16, 0.18, 0.46]), E([0, 0.86, 0.36], [0.19, 0.25, 0.28]));
  // head built at the origin, then placed: broad flat brow, long square muzzle, heavy chin, small round ears set wide
  const hy = mane ? 1.17 : 1.12, hz = mane ? 0.84 : 0.86, k = mane ? 1.22 : 1.12, neck = L([0, 0.96, 0.4], [0, hy - 0.05, hz - 0.12], 0.19, 0.145);
  const raw = S.union(0.04, E([0, 0.015, 0], [0.125, 0.115, 0.14]), S.box([0, -0.035, 0.15], [0.058, 0.045, 0.09], 0.035), E([0, -0.095, 0.13], [0.05, 0.03, 0.08]), S.mirrorX(E([0.036, -0.045, 0.215], [0.036, 0.034, 0.034])), S.mirrorX(E([0.085, -0.02, 0.05], [0.045, 0.06, 0.08])), S.mirrorX(E([0.05, 0.062, 0.105], [0.036, 0.018, 0.034])), L([0, 0.05, 0.11], [0, 0.0, 0.225], 0.03, 0.026)), ears = S.mirrorX(S.cut(E([0.105, 0.105, -0.02], [0.036, 0.042, 0.02]), E([0.108, 0.108, 0.004], [0.022, 0.028, 0.014]), 0.008));
  const detail = S.cut(S.cut(S.union(0.015, raw, E([0, 0.0, 0.246], [0.03, 0.019, 0.014]), ears), S.mirrorX(E([0.056, 0.036, 0.135], [0.018, 0.011, 0.014])), 0.008), L([-0.05, -0.08, 0.2], [0.05, -0.08, 0.2], 0.007), 0.008), face = S.move(S.union(0.004, detail, S.mirrorX(S.sphere([0.053, 0.036, 0.122], 0.013))), [0, hy, hz], 0, k);
  const parts: Sdf[] = [trunk, neck, leg(0.13, 0.4, 0.42, 0.6, false), leg(-0.13, 0.36, 0.3, 0.16, false), leg(0.13, -0.55, -0.62, -0.42, true), leg(-0.13, -0.6, -0.82, -0.86, true), chain(0.03, [[0, 0.92, -0.78], [0.06, 0.62, -0.96], [0.12, 0.36, -0.96], [0.2, 0.3, -1.06]], [0.045, 0.035, 0.03, 0.03]), S.sphere([0.22, 0.31, -1.1], 0.055)];
  const body: Sdf = (x, y, z) => { let d = parts[0](x, y, z); for (let i = 1; i < parts.length; i++) d = smin(d, parts[i](x, y, z), 0.06); return d; };
  let f = S.union(0.03, body, face);
  if (mane) { const m = S.relief(S.union(0.1, E([0, hy + 0.0, hz - 0.14], [0.235, 0.255, 0.13]), E([0, 0.99, 0.5], [0.235, 0.31, 0.24]), E([0, 0.76, 0.52], [0.13, 0.17, 0.15])), (x, y, z) => { const a = Math.atan2(x, y - hy + 0.02), r = Math.hypot(x, y - hy, z - hz); return 0.011 * Math.sin(a * 13 + Math.sin(r * 14) * 1.6) + 0.007 * Math.sin(a * 23 + r * 19); }); f = S.union(0.02, S.union(0.05, body, m), face); }
  return { f, bounds: { min: [-0.36, 0, -1.2], max: [0.38, 1.62, 1.16] } };
}
/** cub sitting up, 0.55 m */
export function cub(): Fig {
  const f = S.union(0.05, E([0, 0.17, -0.06], [0.12, 0.16, 0.14]), E([0, 0.28, 0.02], [0.095, 0.14, 0.095]), S.mirrorX(L([0.055, 0.26, 0.08], [0.06, 0.04, 0.12], 0.045, 0.035)), S.mirrorX(E([0.11, 0.07, 0.03], [0.05, 0.06, 0.11])), S.union(0.025, S.sphere([0, 0.46, 0.05], 0.092), E([0, 0.435, 0.125], [0.05, 0.04, 0.045]), S.mirrorX(S.sphere([0.075, 0.54, 0.03], 0.035))), chain(0.02, [[0.05, 0.05, -0.18], [0.2, 0.04, -0.12], [0.22, 0.04, 0.05]], [0.03, 0.024, 0.024]));
  return { f, bounds: { min: [-0.2, 0, -0.26], max: [0.28, 0.6, 0.24] } };
}
/** Field marshal Vorontsov: uniform, order sash, cloak falling from the shoulders to the plinth, baton in the right hand. 1.9 m, scaled by the caller */
export function vorontsov(): Fig {
  const legs = S.union(0.03, chain(0.04, [[-0.1, 0.92, 0], [-0.12, 0.5, 0.06], [-0.14, 0.08, 0.05]], [0.1, 0.07, 0.055]), chain(0.04, [[0.1, 0.92, 0], [0.12, 0.5, 0], [0.13, 0.08, -0.06]], [0.1, 0.07, 0.055]), shoe(-0.14, 0.05, 0.07, -0.25), shoe(0.13, 0.05, -0.04, 0.2));
  const coat = S.relief(S.loft([{ y: 0.72, rx: 0.2, rz: 0.17 }, { y: 0.98, rx: 0.17, rz: 0.14 }, { y: 1.12, rx: 0.165, rz: 0.13 }, { y: 1.36, z: 0.02, rx: 0.215, rz: 0.15 }, { y: 1.47, rx: 0.21, rz: 0.11 }, { y: 1.54, rx: 0.085, rz: 0.08 }]), (x, y, z) => (z > 0.05 && Math.abs(x) < 0.05 ? 0.004 * Math.sin(y * 80) : 0));
  const cloak = S.relief(S.loft([{ y: 0.05, x: 0.03, z: -0.17, rx: 0.33, rz: 0.13 }, { y: 0.7, x: 0.02, z: -0.15, rx: 0.3, rz: 0.12 }, { y: 1.2, z: -0.1, rx: 0.27, rz: 0.12 }, { y: 1.47, z: -0.03, rx: 0.235, rz: 0.11 }]), folds(0.026, 11, 0.7, 0.02, 1.4)), drape = S.relief(S.loft([{ y: 0.25, x: 0.33, z: 0.0, rx: 0.08, rz: 0.17 }, { y: 0.9, x: 0.31, z: 0.02, rx: 0.09, rz: 0.17 }, { y: 1.4, x: 0.2, z: 0.0, rx: 0.1, rz: 0.13 }]), (_x, y, z) => 0.018 * Math.sin(z * 48 + y * 4));
  const armR = S.union(0.02, chain(0.03, [[-0.22, 1.42, 0], [-0.33, 1.15, 0.03], [-0.27, 1.05, 0.27]], [0.066, 0.056, 0.04]), S.sphere([-0.265, 1.05, 0.31], 0.045)), armL = S.union(0.02, chain(0.03, [[0.22, 1.42, 0.02], [0.32, 1.14, 0.02], [0.2, 1.02, 0.19]], [0.066, 0.056, 0.042]), S.sphere([0.18, 1.01, 0.22], 0.045));
  const small = S.union(0.004, L([-0.3, 0.98, 0.36], [-0.22, 1.14, 0.24], 0.02), S.mirrorX(E([0.215, 1.475, 0.02], [0.075, 0.028, 0.06])), L([-0.13, 1.42, 0.12], [0.13, 1.02, 0.135], 0.022), L([0.18, 0.95, -0.02], [0.3, 0.3, -0.24], 0.016, 0.012), E([0.09, 1.28, 0.165], [0.034, 0.034, 0.014]), E([-0.09, 1.2, 0.155], [0.03, 0.03, 0.012]));
  return { f: S.union(0.02, legs, S.union(0.03, coat, cloak, drape), armR, armL, small, L([0, 1.5, 0], [0, 1.63, 0.01], 0.065, 0.06), head([0, 1.735, 0.02], 1.0, { hair: 'short', whiskers: true, turn: -0.15 })), bounds: { min: [-0.46, 0, -0.38], max: [0.5, 1.92, 0.44] } };
}
/** mascaron: a woman's face framed by hair and a shell, relief against z = 0, 0.8 m tall */
export function mascaron(): Fig {
  const h = S.move(head([0, 0, 0], 2.2, { hair: 'none' }), [0, 0.02, 0.0]), hair = S.relief(S.union(0.05, S.mirrorX(chain(0.05, [[0.06, 0.26, 0.05], [0.2, 0.14, 0.07], [0.24, -0.12, 0.05], [0.16, -0.32, 0.04]], [0.09, 0.09, 0.075, 0.03]))), (x, y) => 0.012 * Math.sin(x * 70 + y * 45)), shell: Sdf = S.relief(E([0, 0.24, 0.0], [0.3, 0.24, 0.07]), (x, y) => 0.014 * Math.cos(Math.atan2(x, y) * 14));
  return { f: S.union(0.025, h, hair, shell), bounds: { min: [-0.36, -0.42, -0.02], max: [0.36, 0.52, 0.3] } };
}
