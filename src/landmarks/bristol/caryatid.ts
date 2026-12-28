// Caryatid of the Bristol's doorway: a woman in a long pleated dress, one arm raised to the cushion on her head, the other holding the cloth at her hip. 1.9 m with cushion, facing +z.
import { S, folds, head, type Bounds, type Sdf } from '@/systems/landmarks/kit';
const L = S.limb;
export function caryatid(): { f: Sdf; bounds: Bounds } {
  const skirt = S.relief(S.loft([{ y: 0.0, x: 0.01, z: 0.02, rx: 0.225, rz: 0.19 }, { y: 0.35, x: 0.01, z: 0.03, rx: 0.19, rz: 0.165 }, { y: 0.62, x: 0.0, z: 0.03, rx: 0.185, rz: 0.155 }, { y: 0.86, x: 0, z: 0.0, rx: 0.19, rz: 0.15 }, { y: 1.0, rx: 0.15, rz: 0.115 }, { y: 1.06, rx: 0.128, rz: 0.1 }]), folds(0.026, 15, 0.7));
  const knee = S.union(0.05, L([0.085, 0.86, 0.04], [0.1, 0.5, 0.15], 0.1, 0.075), L([0.1, 0.5, 0.15], [0.11, 0.1, 0.09], 0.072, 0.05));
  const over = S.relief(S.loft([{ y: 0.9, x: 0, z: 0.005, rx: 0.215, rz: 0.17 }, { y: 1.05, rx: 0.16, rz: 0.125 }, { y: 1.12, rx: 0.14, rz: 0.11 }]), folds(0.022, 13, 1.4));
  const torso = S.relief(S.loft([{ y: 1.04, rx: 0.125, rz: 0.098 }, { y: 1.18, z: 0.01, rx: 0.15, rz: 0.11 }, { y: 1.3, z: 0.01, rx: 0.17, rz: 0.115 }, { y: 1.39, rx: 0.165, rz: 0.095 }, { y: 1.44, rx: 0.08, rz: 0.07 }]), folds(0.007, 22, 3));
  const bust = S.union(0.03, S.ellipsoid([-0.075, 1.27, 0.095], [0.066, 0.064, 0.06]), S.ellipsoid([0.075, 1.27, 0.095], [0.066, 0.064, 0.06]));
  const arms = S.union(0.02, S.sphere([-0.18, 1.37, 0], 0.06), L([-0.18, 1.37, 0], [-0.33, 1.56, 0.05], 0.052, 0.043), L([-0.33, 1.56, 0.05], [-0.17, 1.74, 0.08], 0.04, 0.027), S.ellipsoid([-0.14, 1.765, 0.085], [0.045, 0.024, 0.035]), S.sphere([0.18, 1.37, 0], 0.06), L([0.18, 1.37, 0], [0.27, 1.14, 0.0], 0.052, 0.043), L([0.27, 1.14, 0], [0.21, 0.95, 0.13], 0.041, 0.028), S.ellipsoid([0.2, 0.92, 0.15], [0.032, 0.045, 0.035]));
  const cloth = S.relief(L([0.21, 0.9, 0.14], [0.25, 0.12, 0.08], 0.04, 0.075), (x, _y, z) => 0.014 * Math.sin(x * 80 + z * 60));
  const f = S.union(0.018, S.union(0.03, skirt, knee), over, S.union(0.03, torso, bust), arms, cloth, L([0, 1.41, 0], [0, 1.53, 0.01], 0.052, 0.047), head([0, 1.62, 0.02], 0.96, { hair: 'curly', turn: 0.15 }), S.loft([{ y: 1.755, z: 0, rx: 0.1, rz: 0.1 }, { y: 1.79, z: 0, rx: 0.15, rz: 0.14 }, { y: 1.86, z: 0, rx: 0.15, rz: 0.14 }]), S.box([0, 0.0, 0.02], [0.25, 0.035, 0.22], 0.01));
  return { f, bounds: { min: [-0.42, -0.05, -0.24], max: [0.42, 1.9, 0.32] } };
}
