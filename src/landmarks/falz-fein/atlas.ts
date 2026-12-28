// One of the two Atlantes: 1.85 m figure in its own space, bowed under a globe whose centre is at GLOBE (figure units). The other is its mirror image.
import { S, folds, head, type Bounds, type Sdf, type V3 } from '@/systems/landmarks/kit';
const L = S.limb;
export const GLOBE: V3 = [-0.71, 1.96, 0.02], GLOBE_R = 0.55;
export function atlas(): { f: Sdf; bounds: Bounds } {
  const mus = (x: number, y: number, z: number) => { if (z < 0) return 0.006 * Math.cos(x * 26) * Math.max(0, 1 - Math.abs(y - 1.25) * 3); const mid = -0.011 * Math.exp(-((x - (y - 1) * 0.12) ** 2) / 0.0005), rows = 0.007 * Math.cos((y - 1.03) * 78) * Math.exp(-((x - 0.02) ** 2) / 0.008); return y > 0.97 && y < 1.24 ? mid + rows : y < 1.42 && y >= 1.24 ? mid : 0; };
  const torso = S.relief(S.loft([{ y: 0.9, x: 0, z: 0, rx: 0.16, rz: 0.125 }, { y: 1.05, x: 0.015, z: 0.015, rx: 0.145, rz: 0.115 }, { y: 1.22, x: 0.035, z: 0.03, rx: 0.185, rz: 0.14 }, { y: 1.38, x: 0.045, z: 0.02, rx: 0.225, rz: 0.15 }, { y: 1.47, x: 0.05, z: 0, rx: 0.2, rz: 0.125 }, { y: 1.54, x: 0.06, z: 0.0, rx: 0.09, rz: 0.09 }]), mus);
  const pecs = S.union(0.03, S.ellipsoid([-0.05, 1.345, 0.135], [0.1, 0.065, 0.045]), S.ellipsoid([0.145, 1.345, 0.135], [0.1, 0.065, 0.045]), S.ellipsoid([0.05, 1.45, -0.09], [0.2, 0.09, 0.06]));
  const legs = S.union(0.035,
    L([-0.09, 0.9, 0], [-0.13, 0.5, 0.05], 0.108, 0.07), S.ellipsoid([-0.105, 0.72, 0.05], [0.08, 0.17, 0.07]), S.ellipsoid([-0.13, 0.49, 0.085], [0.05, 0.055, 0.04]), L([-0.13, 0.48, 0.03], [-0.15, 0.09, -0.03], 0.064, 0.042), S.ellipsoid([-0.14, 0.35, -0.025], [0.06, 0.12, 0.06]),
    L([0.1, 0.9, 0.02], [0.21, 0.56, 0.24], 0.11, 0.075), S.ellipsoid([0.155, 0.74, 0.17], [0.085, 0.13, 0.08]), S.ellipsoid([0.215, 0.54, 0.285], [0.05, 0.055, 0.045]), L([0.21, 0.54, 0.23], [0.25, 0.1, 0.09], 0.064, 0.042), S.ellipsoid([0.235, 0.38, 0.145], [0.058, 0.12, 0.062]),
    S.ellipsoid([-0.155, 0.045, 0.04], [0.052, 0.045, 0.135]), S.ellipsoid([0.265, 0.045, 0.16], [0.052, 0.045, 0.135]));
  // near arm steadies the globe from the front, far arm reaches over the bowed head
  const armIn = S.union(0.022, S.sphere([-0.15, 1.46, 0.03], 0.088), L([-0.16, 1.46, 0.05], [-0.31, 1.42, 0.31], 0.072, 0.056), S.ellipsoid([-0.235, 1.455, 0.19], [0.055, 0.06, 0.08]), L([-0.31, 1.42, 0.31], [-0.43, 1.69, 0.4], 0.056, 0.036), S.ellipsoid([-0.455, 1.76, 0.41], [0.045, 0.07, 0.03]), ...[0, 1, 2].map((i) => L([-0.48 + i * 0.028, 1.8, 0.405], [-0.53 + i * 0.035, 1.875, 0.385], 0.014, 0.011)));
  const armOut = S.union(0.022, S.sphere([0.25, 1.48, 0.0], 0.09), L([0.26, 1.49, 0], [0.37, 1.8, 0.03], 0.074, 0.058), S.ellipsoid([0.315, 1.65, -0.01], [0.062, 0.09, 0.062]), L([0.37, 1.8, 0.03], [0.06, 2.0, 0.1], 0.056, 0.036), S.ellipsoid([-0.02, 2.04, 0.11], [0.065, 0.032, 0.05]), ...[0, 1, 2].map((i) => L([-0.06, 2.045 - i * 0.012, 0.08 + i * 0.027], [-0.145, 2.05 - i * 0.02, 0.07 + i * 0.03], 0.014, 0.011)));
  const cloth = S.union(0.03, S.relief(S.loft([{ y: 0.6, x: 0.03, z: 0.06, rx: 0.235, rz: 0.19 }, { y: 0.8, x: 0.02, z: 0.03, rx: 0.205, rz: 0.17 }, { y: 0.99, x: 0.005, z: 0.005, rx: 0.178, rz: 0.145 }]), folds(0.022, 9, 2.4)), S.relief(L([-0.17, 1.0, 0.05], [0.18, 0.93, 0.1], 0.045, 0.055), (x, y) => 0.01 * Math.sin(x * 40 + y * 60)), S.relief(L([0.23, 0.95, 0], [0.33, 0.25, -0.06], 0.05, 0.085), (x, _y, z) => 0.016 * Math.sin(x * 70 + z * 50)));
  const neck = L([0.07, 1.5, 0.02], [0.1, 1.61, 0.1], 0.075, 0.066), hd0 = head([0, 0, 0], 1.04, { hair: 'curly', beard: true, turn: 0.35 }), t = 0.62, c = Math.cos(t), s = Math.sin(t);
  const hd: Sdf = (x, y, z) => { const Y = y - 1.68, Z = z - 0.15; return hd0(x - 0.115, Y * c + Z * s, -Y * s + Z * c); };
  const body = S.union(0.035, torso, pecs, legs, neck), f = S.union(0.02, body, armIn, armOut, cloth, hd);
  return { f, bounds: { min: [-0.6, 0, -0.26], max: [0.48, 2.12, 0.52] } };
}
