// Sculpted figures of the ensemble. Metres, standing on y = 0, facing +z. Right hand of the figure = -x side.
import { S, folds, head, smin, type Sdf, type V3, type Bounds } from '@/systems/landmarks/kit';

const L = S.limb;
/** The Duke: Roman toga, laurel wreath, scroll in the left hand, open right hand toward the port. 1.86 m */
export function duke(): { f: Sdf; bounds: Bounds } {
  const legs = S.union(0.04, L([-0.1, 0.92, 0], [-0.12, 0.5, 0.05], 0.095, 0.066), L([-0.12, 0.5, 0.05], [-0.13, 0.08, 0.0], 0.062, 0.04), L([0.1, 0.92, 0], [0.12, 0.5, -0.02], 0.095, 0.07), L([0.12, 0.5, -0.02], [0.14, 0.08, -0.1], 0.062, 0.042),
    S.ellipsoid([-0.14, 0.045, 0.06], [0.05, 0.045, 0.13]), S.ellipsoid([0.17, 0.045, -0.04], [0.05, 0.045, 0.13]));
  // tunic + toga skirt to mid-calf, heavier on his left
  const skirt = S.relief(S.loft([{ y: 0.3, x: 0.02, z: -0.02, rx: 0.235, rz: 0.2 }, { y: 0.6, x: 0.02, z: 0, rx: 0.235, rz: 0.195 }, { y: 0.98, x: 0.01, rx: 0.205, rz: 0.165 }, { y: 1.12, rx: 0.19, rz: 0.15 }]), folds(0.022, 7, 1.1, 0.3, 1.1));
  const torso = S.loft([{ y: 1.0, rx: 0.19, rz: 0.145 }, { y: 1.22, z: 0.01, rx: 0.205, rz: 0.15 }, { y: 1.4, rx: 0.225, rz: 0.135 }, { y: 1.5, rx: 0.17, rz: 0.1 }, { y: 1.56, rx: 0.07, rz: 0.07 }]);
  // the diagonal swag from the left shoulder to the right hip, and the mass hanging from the left arm
  const swag: Sdf[] = [0, 1, 2, 3].map((i) => S.union(0.03, L([0.2, 1.47 - i * 0.03, 0.05], [0.02, 1.2 - i * 0.05, 0.17 - i * 0.004], 0.042, 0.036), L([0.02, 1.2 - i * 0.05, 0.17 - i * 0.004], [-0.2, 0.96 - i * 0.055, 0.07], 0.036, 0.045)));
  const back = S.relief(S.loft([{ y: 0.42, x: 0.06, z: -0.12, rx: 0.2, rz: 0.1 }, { y: 1.0, x: 0.04, z: -0.09, rx: 0.2, rz: 0.1 }, { y: 1.46, x: 0.09, z: -0.05, rx: 0.17, rz: 0.1 }]), folds(0.018, 8, 1.6));
  const hang = S.relief(S.loft([{ y: 0.45, x: 0.34, z: 0.06, rx: 0.06, rz: 0.1 }, { y: 0.8, x: 0.33, z: 0.07, rx: 0.075, rz: 0.12 }, { y: 1.12, x: 0.29, z: 0.07, rx: 0.085, rz: 0.12 }]), (x, y, z) => 0.016 * Math.sin(z * 60 + y * 5));
  // left arm bent, holding the scroll
  const armL = S.union(0.03, L([0.21, 1.45, 0], [0.285, 1.16, 0.0], 0.068, 0.056), L([0.285, 1.16, 0.0], [0.24, 1.1, 0.24], 0.055, 0.034), S.ellipsoid([0.235, 1.1, 0.28], [0.035, 0.04, 0.045]));
  const scroll = S.union(0.004, L([0.235, 1.01, 0.33], [0.235, 1.26, 0.25], 0.03));
  // right arm lowered forward, open palm: the gesture that gives the city to the sea
  const armR = S.union(0.03, L([-0.21, 1.45, 0], [-0.3, 1.17, 0.05], 0.068, 0.052), L([-0.3, 1.17, 0.05], [-0.37, 1.05, 0.29], 0.05, 0.032), S.ellipsoid([-0.385, 1.035, 0.36], [0.036, 0.018, 0.06]), L([-0.4, 1.03, 0.39], [-0.415, 1.025, 0.45], 0.012, 0.009), L([-0.375, 1.03, 0.4], [-0.38, 1.02, 0.465], 0.012, 0.009), L([-0.352, 1.035, 0.35], [-0.325, 1.045, 0.39], 0.012, 0.009));
  const sleeve = L([-0.2, 1.46, 0], [-0.275, 1.24, 0.03], 0.085, 0.08);
  const body = S.union(0.035, skirt, torso, back, hang, sleeve), cloth = S.union(0.022, body, ...swag);
  const hd = head([0, 1.725, 0.02], 0.98, { hair: 'curly', turn: 0.12 }), neck = L([0, 1.5, -0.005], [0, 1.64, 0.01], 0.06, 0.055);
  const wreath: Sdf = (x, y, z) => { const dx = x, dz = z - 0.005, r = Math.hypot(dx, dz) - 0.097, a = Math.atan2(dx, dz), Y = y - 1.785 - dz * -0.18; return (Math.hypot(r, Y * 0.8) - 0.013 - 0.007 * Math.sin(a * 16)) * 0.7; };
  const f = S.union(0.02, legs, cloth, armL, armR, neck, S.union(0.008, hd, wreath), S.union(0.01, scroll));
  return { f, bounds: { min: [-0.5, 0, -0.32], max: [0.46, 1.9, 0.54] } };
}

/** Standing draped classical figure for niches and attics. */
export function classical(o: { female?: boolean; armR?: 'down' | 'up' | 'hip'; attr?: 'caduceus' | 'cornucopia' | 'sheaf' | 'none'; seated?: boolean; hat?: boolean; nude?: boolean }): { f: Sdf; bounds: Bounds } {
  const p: Sdf[] = [], hipW = o.female ? 0.2 : 0.17, sh = o.female ? 0.185 : 0.225;
  if (o.seated) {
    p.push(S.relief(S.loft([{ y: 0, z: 0.34, rx: 0.2, rz: 0.14 }, { y: 0.45, z: 0.32, rx: 0.19, rz: 0.15 }]), folds(0.02, 8, 0.8)), S.relief(S.union(0.05, L([-0.1, 0.5, 0], [-0.13, 0.5, 0.36], 0.12, 0.095), L([0.1, 0.5, 0], [0.13, 0.5, 0.36], 0.12, 0.095)), (x) => 0.01 * Math.sin(x * 50)));
  } else if (o.nude) {
    p.push(L([-0.09, 0.9, 0], [-0.1, 0.48, 0.02], 0.095, 0.062), L([-0.1, 0.48, 0.02], [-0.1, 0.07, -0.01], 0.06, 0.037), L([0.09, 0.9, 0], [0.13, 0.5, 0.07], 0.095, 0.062), L([0.13, 0.5, 0.07], [0.15, 0.07, 0.0], 0.06, 0.037), S.ellipsoid([-0.1, 0.04, 0.05], [0.045, 0.04, 0.12]), S.ellipsoid([0.16, 0.04, 0.06], [0.045, 0.04, 0.12]));
    p.push(S.relief(S.loft([{ y: 0.25, x: -0.14, z: -0.13, rx: 0.12, rz: 0.06 }, { y: 1.3, x: -0.05, z: -0.13, rx: 0.2, rz: 0.06 }]), (x, y) => 0.015 * Math.sin(x * 55 + y * 4)), S.loft([{ y: 0.8, rx: 0.17, rz: 0.13 }, { y: 0.95, rx: 0.17, rz: 0.13 }]));
  } else p.push(S.relief(S.loft([{ y: 0, z: 0, rx: 0.25, rz: 0.22 }, { y: 0.5, z: 0.02, rx: 0.205, rz: 0.18 }, { y: 0.92, rx: hipW, rz: 0.15 }]), folds(0.022, 9, 0.5)));
  const y = o.seated ? -0.4 : 0;
  p.push(S.relief(S.loft([{ y: 0.88 + y, rx: hipW, rz: 0.145 }, { y: 1.08 + y, rx: 0.15, rz: 0.115 }, { y: 1.3 + y, z: 0.01, rx: sh * 0.92, rz: 0.13 }, { y: 1.42 + y, rx: sh, rz: 0.1 }, { y: 1.5 + y, rx: 0.07, rz: 0.06 }]), o.nude ? () => 0 : folds(0.009, 8, 2)));
  if (o.female) p.push(S.mirrorX(S.ellipsoid([0.075, 1.27 + y, 0.095], [0.06, 0.06, 0.055])));
  const up = o.armR === 'up', eR: V3 = up ? [-0.36, 1.5 + y, 0.08] : o.armR === 'hip' ? [-0.38, 1.18 + y, -0.02] : [-0.29, 1.14 + y, 0.02], hR: V3 = up ? [-0.33, 1.78 + y, 0.12] : o.armR === 'hip' ? [-0.2, 0.98 + y, 0.08] : [-0.3, 0.9 + y, 0.16];
  p.push(L([-sh, 1.4 + y, 0], eR, 0.058, 0.045), L(eR, hR, 0.044, 0.03), S.sphere(hR, 0.04));
  const eL: V3 = [0.3, 1.13 + y, 0.0], hL: V3 = [0.25, 1.05 + y, 0.23];
  p.push(L([sh, 1.4 + y, 0], eL, 0.058, 0.045), L(eL, hL, 0.044, 0.03), S.sphere(hL, 0.04));
  if (o.attr === 'cornucopia') p.push(L([0.24, 0.85 + y, 0.22], [0.3, 1.25 + y, 0.16], 0.03, 0.085), S.sphere([0.3, 1.34 + y, 0.16], 0.1));
  if (o.attr === 'sheaf') p.push(L([0.25, 0.95 + y, 0.24], [0.3, 1.5 + y, 0.14], 0.03, 0.07));
  if (o.attr === 'caduceus') p.push(L([0.25, 0.75, 0.24], [0.27, 1.45, 0.2], 0.014), S.ellipsoid([0.27, 1.42, 0.2], [0.09, 0.03, 0.015]), S.ellipsoid([0.262, 1.2, 0.215], [0.035, 0.06, 0.025]));
  p.push(L([0, 1.46 + y, 0], [0, 1.58 + y, 0.01], 0.05, 0.045));
  const body: Sdf = (x, Y, z) => { let d = p[0](x, Y, z); for (let i = 1; i < p.length; i++) d = smin(d, p[i](x, Y, z), 0.03); return d; };
  let f = S.union(0.015, body, head([0, 1.67 + y, 0.02], 0.93, { hair: o.female ? 'long' : 'curly' }));
  if (o.hat) f = S.union(0.01, f, S.ellipsoid([0, 1.74, 0], [0.14, 0.02, 0.13]), S.ellipsoid([0, 1.76, 0], [0.09, 0.06, 0.09]));
  return { f, bounds: { min: [-0.48, 0, -0.3], max: [0.46, (up ? 1.95 : 1.88) + y, 0.56] } };
}

/** Pushkin: bust with curls and whiskers on a draped base. 0 = bottom of the bust, ≈ 1.05 m tall (over life size). */
export function pushkin(): { f: Sdf; bounds: Bounds } {
  const chest = S.relief(S.loft([{ y: 0, rx: 0.14, rz: 0.12 }, { y: 0.1, rx: 0.2, rz: 0.15 }, { y: 0.32, rx: 0.36, rz: 0.19 }, { y: 0.45, rx: 0.33, rz: 0.17 }, { y: 0.54, rx: 0.13, rz: 0.12 }]), (x, y, z) => (z > 0 ? 0.012 * Math.sin((x + y * 0.8) * 38) : 0));
  const lap = S.mirrorX(L([0.17, 0.5, 0.05], [0.03, 0.2, 0.185], 0.05, 0.03)), collar = S.mirrorX(L([0.11, 0.58, -0.02], [0.05, 0.5, 0.12], 0.05, 0.035)), tie = S.ellipsoid([0, 0.5, 0.13], [0.06, 0.045, 0.04]);
  return { f: S.union(0.025, chest, lap, collar, tie, L([0, 0.5, 0], [0, 0.68, 0.03], 0.09, 0.085), head([0, 0.83, 0.06], 1.42, { hair: 'curly', whiskers: true, turn: 0.1 })), bounds: { min: [-0.42, 0, -0.25], max: [0.42, 1.08, 0.36] } };
}

/** Recumbent lion on its plinth, head turned to its left; length ≈ 1.75 m along +z, base at y=0. */
export function lion(): { f: Sdf; bounds: Bounds } {
  const body = S.union(0.12, S.ellipsoid([0, 0.36, -0.45], [0.24, 0.27, 0.36]), S.ellipsoid([0, 0.38, 0.0], [0.21, 0.23, 0.45]), S.ellipsoid([0, 0.45, 0.36], [0.24, 0.3, 0.28]));
  const legs = S.union(0.05, S.mirrorX(L([0.17, 0.1, 0.35], [0.17, 0.08, 0.86], 0.095, 0.075)), S.mirrorX(S.ellipsoid([0.17, 0.075, 0.9], [0.085, 0.075, 0.11])), S.mirrorX(S.ellipsoid([0.23, 0.22, -0.45], [0.11, 0.2, 0.25])), S.mirrorX(L([0.27, 0.07, -0.4], [0.28, 0.06, -0.05], 0.07, 0.06)));
  const c = Math.cos(0.45), n = Math.sin(0.45);
  const hd = S.union(0.05, S.ellipsoid([0, 0, 0], [0.14, 0.15, 0.16]), S.ellipsoid([0, -0.05, 0.14], [0.085, 0.075, 0.1]), S.ellipsoid([0, -0.115, 0.12], [0.06, 0.035, 0.075]), S.mirrorX(S.ellipsoid([0.045, -0.045, 0.2], [0.045, 0.04, 0.045])), S.ellipsoid([0, 0.0, 0.225], [0.035, 0.025, 0.025]), S.mirrorX(S.ellipsoid([0.06, 0.06, 0.12], [0.035, 0.02, 0.03])), S.mirrorX(S.sphere([0.12, 0.13, -0.02], 0.045)));
  const face = S.cut(hd, S.mirrorX(S.sphere([0.06, 0.03, 0.15], 0.018)), 0.015);
  const mane = S.relief(S.union(0.08, S.ellipsoid([0, -0.02, -0.12], [0.24, 0.27, 0.18]), S.ellipsoid([0, -0.24, -0.1], [0.23, 0.25, 0.22])), (x, y, z) => 0.0095 * Math.sin(Math.atan2(x, y) * 11 + Math.hypot(x, y, z) * 20 + Math.sin(z * 30) * 0.6));
  const hm = S.union(0.03, mane, face);
  const headed: Sdf = (x, y, z) => { const X = x, Z = z - 0.55, Y = y - 0.86; return hm(X * c - Z * n, Y, X * n + Z * c); };
  const tail = S.union(0.03, L([0.05, 0.25, -0.78], [0.3, 0.07, -0.7], 0.035, 0.03), L([0.3, 0.07, -0.7], [0.4, 0.06, -0.3], 0.03, 0.028), S.sphere([0.41, 0.07, -0.24], 0.055));
  return { f: S.union(0.04, body, legs, headed, tail), bounds: { min: [-0.42, 0, -0.88], max: [0.5, 1.18, 1.05] } };
}
