// The nude figure as signed-distance fields, male and female. Everything else (clothes, hair) is built around it.
import { ARM_REST, B, BONES, NB, canonJoints, rigFor, type V3 } from '../../src/systems/characters/rig';
import { Table, clamp, column, cone, ellip, mix, smax, smin, sphere, ss, type F } from './sdf';

export type Sex = 'm' | 'f';
const CA = Math.cos(ARM_REST), SA = Math.sin(ARM_REST);

export interface Body {
  sex: Sex; s: number; J: Record<string, V3>;
  /** tables (metres) */
  torsoT: Table; armT: Table; legT: Table;
  torso: F; torsoBare: F; head: F; neck: F;
  /** arm / leg for side +1 (left) or -1 */
  arm: F; leg: F; hand: F; foot: F;
  all: F;
  /** arm frame: [side, -t(along), fwd] for the arm on the side of x */
  armUV(x: number, y: number, z: number): [number, number, number];
  hc: V3; // head centre
}

export function makeBody(sex: Sex): Body {
  const s = sex === 'm' ? 1 : 0.933, M = sex === 'm';
  const J = canonJoints(sex);
  const T = (rows: number[][]) => new Table(rows.map((r) => r.map((v) => v * s)));
  // y, cx, cz, rx, rzF, rzB
  const torsoT = T(M ? [
    [0.83, 0, -0.005, 0.095, 0.075, 0.075], [0.87, 0, -0.005, 0.150, 0.092, 0.098], [0.92, 0, -0.004, 0.166, 0.096, 0.112], [0.97, 0, -0.004, 0.164, 0.096, 0.106],
    [1.03, 0, -0.006, 0.152, 0.098, 0.092], [1.10, 0, -0.008, 0.143, 0.100, 0.082], [1.17, 0, -0.012, 0.147, 0.106, 0.084], [1.25, 0, -0.016, 0.158, 0.117, 0.092],
    [1.32, 0, -0.020, 0.166, 0.121, 0.098], [1.38, 0, -0.022, 0.160, 0.110, 0.096], [1.43, 0, -0.026, 0.132, 0.084, 0.083], [1.47, 0, -0.030, 0.088, 0.062, 0.066], [1.51, 0, -0.028, 0.058, 0.054, 0.054],
  ] : [
    [0.83, 0, -0.005, 0.10, 0.072, 0.078], [0.87, 0, -0.005, 0.168, 0.090, 0.104], [0.92, 0, -0.004, 0.184, 0.098, 0.120], [0.97, 0, -0.004, 0.176, 0.099, 0.112],
    [1.03, 0, -0.006, 0.152, 0.097, 0.088], [1.10, 0, -0.010, 0.128, 0.092, 0.073], [1.16, 0, -0.012, 0.127, 0.094, 0.075], [1.24, 0, -0.018, 0.136, 0.100, 0.083],
    [1.31, 0, -0.022, 0.148, 0.104, 0.088], [1.38, 0, -0.026, 0.142, 0.092, 0.086], [1.43, 0, -0.030, 0.116, 0.070, 0.074], [1.47, 0, -0.032, 0.074, 0.050, 0.056], [1.51, 0, -0.028, 0.049, 0.046, 0.047],
  ]);
  // along the arm from the shoulder joint: t, side, fwd, r side, r fwd, r back
  const armT = T(M ? [
    [0, -0.004, 0, 0.056, 0.056, 0.056], [0.05, 0.000, 0, 0.055, 0.054, 0.056], [0.10, 0.000, 0.002, 0.048, 0.050, 0.050], [0.17, -0.002, 0.003, 0.0425, 0.0465, 0.046],
    [0.24, -0.002, 0, 0.0385, 0.041, 0.040], [0.285, 0, -0.003, 0.039, 0.038, 0.040], [0.325, 0.002, 0.002, 0.0415, 0.043, 0.041], [0.37, 0.001, 0.003, 0.038, 0.042, 0.038],
    [0.43, 0, 0.001, 0.030, 0.035, 0.032], [0.50, 0, 0, 0.0225, 0.0295, 0.0275], [0.545, 0, 0, 0.021, 0.029, 0.027],
  ] : [
    [0, -0.004, 0, 0.048, 0.047, 0.047], [0.05, 0, 0, 0.047, 0.045, 0.047], [0.10, 0, 0.001, 0.041, 0.042, 0.043], [0.17, -0.001, 0.002, 0.0365, 0.040, 0.040],
    [0.24, -0.001, 0, 0.0335, 0.036, 0.036], [0.285, 0, -0.002, 0.0335, 0.034, 0.035], [0.325, 0.001, 0.002, 0.0355, 0.037, 0.035], [0.37, 0, 0.002, 0.033, 0.036, 0.033],
    [0.43, 0, 0.001, 0.027, 0.031, 0.028], [0.50, 0, 0, 0.0205, 0.0265, 0.0245], [0.545, 0, 0, 0.0195, 0.026, 0.0245],
  ]);
  const kx = J.shinL[0] / s, ax = J.footL[0] / s, hx = J.thighL[0] / s;
  const legT = T(M ? [
    [0.06, ax, -0.032, 0.036, 0.040, 0.042], [0.10, ax, -0.030, 0.0365, 0.040, 0.041], [0.16, ax - 0.001, -0.028, 0.037, 0.039, 0.042], [0.24, mix(ax, kx, 0.35), -0.030, 0.046, 0.043, 0.055],
    [0.33, mix(ax, kx, 0.6), -0.028, 0.055, 0.047, 0.067], [0.40, mix(ax, kx, 0.8), -0.018, 0.053, 0.049, 0.062], [0.46, kx, -0.004, 0.051, 0.052, 0.050], [0.50, kx, 0.000, 0.054, 0.056, 0.050],
    [0.56, mix(kx, hx, 0.15), 0.002, 0.060, 0.062, 0.056], [0.66, mix(kx, hx, 0.4), 0.002, 0.071, 0.074, 0.070], [0.77, hx, -0.002, 0.082, 0.084, 0.084], [0.86, hx - 0.006, -0.006, 0.086, 0.086, 0.090], [0.92, hx - 0.01, -0.006, 0.08, 0.08, 0.088],
  ] : [
    [0.06, ax, -0.032, 0.033, 0.036, 0.038], [0.10, ax, -0.030, 0.033, 0.036, 0.037], [0.16, ax - 0.001, -0.028, 0.035, 0.036, 0.040], [0.24, mix(ax, kx, 0.35), -0.030, 0.045, 0.041, 0.055],
    [0.33, mix(ax, kx, 0.6), -0.028, 0.053, 0.045, 0.064], [0.40, mix(ax, kx, 0.8), -0.018, 0.050, 0.047, 0.059], [0.46, kx, -0.004, 0.049, 0.050, 0.049], [0.50, kx, 0.000, 0.052, 0.053, 0.050],
    [0.56, mix(kx, hx, 0.15), 0.002, 0.062, 0.062, 0.057], [0.66, mix(kx, hx, 0.4), 0.002, 0.076, 0.077, 0.073], [0.77, hx, -0.002, 0.091, 0.089, 0.091], [0.86, hx - 0.004, -0.006, 0.095, 0.091, 0.098], [0.92, hx - 0.008, -0.006, 0.088, 0.086, 0.094],
  ]);
  const S = J.upArmL;
  const armUV = (x: number, y: number, z: number): [number, number, number] => {
    const px = Math.abs(x) - S[0], py = y - S[1];
    return [px * CA + py * SA, px * SA - py * CA, z - S[2]];
  };
  const colT = column(torsoT, 2.25), colA = column(armT, 2), colL = column(legT, 2.05);
  const arm: F = (x, y, z) => { const px = Math.abs(x) - S[0], py = y - S[1]; return colA(px * CA + py * SA, px * SA - py * CA, z - S[2]); };
  const kneecap = ellip(kx * s, 0.497 * s, 0.040 * s, 0.028 * s, 0.034 * s, 0.019 * s);
  const leg: F = (x, y, z) => smin(colL(Math.abs(x), y, z), kneecap(Math.abs(x), y, z), 0.045);
  const glute = ellip(0.074 * s, 0.888 * s, (M ? -0.066 : -0.072) * s, (M ? 0.078 : 0.09) * s, (M ? 0.078 : 0.085) * s, (M ? 0.064 : 0.07) * s);
  const pec = M ? ellip(0.075 * s, 1.318 * s, 0.062 * s, 0.078 * s, 0.054 * s, 0.042 * s, 0, 0.25, 0.12) : ellip(0.072 * s, 1.268 * s, 0.060 * s, 0.064 * s, 0.066 * s, 0.062 * s, 0.25, 0.22, 0);
  const lat = M ? ellip(0.118 * s, 1.285 * s, -0.062 * s, 0.056 * s, 0.10 * s, 0.05 * s, 0, 0, -0.12) : ellip(0.095 * s, 1.30 * s, -0.055 * s, 0.045 * s, 0.10 * s, 0.042 * s, 0, 0, -0.12);
  const scap = ellip(0.075 * s, 1.36 * s, -0.093 * s, 0.05 * s, 0.07 * s, 0.026 * s);
  const trap = cone(0.03 * s, 1.515 * s, -0.036 * s, J.upArmL[0] * 0.86, 1.452 * s, -0.028 * s, 0.036 * s, 0.032 * s);
  const collar = M ? cone(0.02 * s, 1.448 * s, 0.040 * s, 0.14 * s, 1.462 * s, 0.006 * s, 0.009 * s, 0.009 * s) : cone(0.02 * s, 1.448 * s, 0.022 * s, 0.13 * s, 1.462 * s, 0.000 * s, 0.007 * s, 0.007 * s);
  const torsoBare: F = (x, y, z) => {
    const a = Math.abs(x);
    let d = colT(x, y, z);
    d = smin(d, trap(a, y, z), 0.045);
    d = smin(d, lat(a, y, z), 0.05);
    d = smin(d, scap(a, y, z), 0.04);
    d = smin(d, glute(a, y, z), 0.035);
    d = smin(d, collar(a, y, z), 0.018);
    // spine furrow, linea alba
    d += 0.005 * s * Math.exp(-((x / 0.014) ** 2)) * ss(0.92, 1.02, y / s) * (1 - ss(1.38, 1.46, y / s)) * (z < 0 ? 1 : 0.35);
    return d;
  };
  const torso: F = (x, y, z) => smin(torsoBare(x, y, z), pec(Math.abs(x), y, z), M ? 0.04 : 0.045);

  // ── head
  const hc: V3 = [0, 1.665 * s, 0.012 * s];
  const H = headSDF(M);
  const hs = s * (M ? 1 : 0.985);
  const head: F = (x, y, z) => H((x - hc[0]) / hs, (y - hc[1]) / hs, (z - hc[2]) / hs) * hs;
  const nk = cone(0, 1.45 * s, -0.036 * s, 0, 1.60 * s, -0.008 * s, (M ? 0.058 : 0.046) * s, (M ? 0.053 : 0.0425) * s);
  const scm = cone(0.062 * s, 1.63 * s, -0.012 * s, 0.014 * s, 1.462 * s, 0.022 * s, 0.012 * s, 0.008 * s);
  const adam = M ? sphere(0, 1.533 * s, 0.036 * s, 0.008 * s) : sphere(0, 1.533 * s, 0.02 * s, 0.004);
  const neck: F = (x, y, z) => smin(smin(nk(x, y, z), scm(Math.abs(x), y, z), 0.02), adam(x, y, z), 0.015);

  // ── hand (arm frame)
  const hk = s * (M ? 1 : 0.95), Lw = (J.handL[0] - S[0]) / SA;
  const HD = handSDF();
  const hand: F = (x, y, z) => { const px = Math.abs(x) - S[0], py = y - S[1]; return HD((px * CA + py * SA) / hk, (px * SA - py * CA - Lw) / hk, (z - S[2]) / hk) * hk; };
  // ── foot
  const FT = footSDF(); const fk = s * (M ? 1 : 0.95);
  const foot: F = (x, y, z) => FT((Math.abs(x) - J.footL[0]) / fk, y / fk, (z - J.footL[2]) / fk) * fk;

  const all: F = (x, y, z) => {
    const hx2 = Math.abs(x);
    let d = torso(x, y, z);
    if (y > 1.33 * s) d = smin(d, neck(x, y, z), 0.035);
    if (y > 1.44 * s) d = smin(d, head(x, y, z), 0.018);
    if (hx2 > 0.05) {
      d = smin(d, arm(x, y, z), 0.045);
      if (hx2 > 0.4) d = smin(d, hand(x, y, z), 0.012);
    }
    if (y < 1.08 * s) {
      d = smin(d, leg(x, y, z), 0.055);
      if (y < 0.2) d = smin(d, foot(x, y, z), 0.022);
    }
    return d;
  };
  return { sex, s, J, torsoT, armT, legT, torso, torsoBare, head, neck, arm, leg, hand, foot, all, armUV, hc };
}

/** the eye opening, a small almond tilted up at the outer corner: < 0 inside (head space, a = |x|) */
export const eyeSlit = (a: number, y: number, M: boolean) => {
  const X = (a - 0.0305) / (M ? 0.0108 : 0.0115), Y = (y - 0.0024 - X * 0.0010) / (y > 0.0024 ? (M ? 0.0035 : 0.0043) : (M ? 0.0027 : 0.0031));
  return (Math.abs(X) ** 2.2 + Math.abs(Y) ** 1.8 - 1) * 0.0032;
};
/** head around its centre, 1.78 m male scale. chin y≈-0.112, crown y≈+0.115, face +z */
function headSDF(M: boolean): F {
  const cran = ellip(0, 0.030, -0.014, 0.0755, 0.086, 0.094);
  const fore = ellip(0, 0.030, 0.022, 0.064, 0.060, 0.064);
  const face = ellip(0, -0.028, 0.024, M ? 0.0635 : 0.0585, 0.080, 0.062);
  const jaw = ellip(0, -0.066, 0.026, M ? 0.052 : 0.044, 0.040, 0.050);
  const jawC = cone(M ? 0.050 : 0.041, -0.050, -0.006, 0.020, -0.094, 0.058, 0.014, 0.012);
  const chin = ellip(0, -0.094, 0.063, M ? 0.021 : 0.016, 0.016, 0.016);
  const brow = cone(0.010, 0.0215, 0.0845, 0.045, 0.0205, 0.0645, 0.0075, 0.0075);
  const sock = ellip(0.031, 0.004, 0.0945, 0.0215, 0.0125, 0.0215, 0, 0.35, 0);
  const lid = ellip(0.0305, 0.0020, 0.0645, 0.0165, 0.0120, 0.0150);
  const bridge = cone(0, 0.010, 0.0795, 0, -0.030, 0.0980, 0.0072, M ? 0.0098 : 0.0080);
  const tip = ellip(0, -0.0320, 0.0985, M ? 0.0112 : 0.0092, 0.0088, 0.0105);
  const ala = ellip(M ? 0.0122 : 0.0105, -0.0350, 0.0885, 0.0064, 0.0064, 0.0100, 0, 0.3, 0);
  const cheek = ellip(0.038, -0.021, 0.0505, 0.026, 0.019, 0.023, 0, 0.6, 0);
  const fill = ellip(M ? 0.037 : 0.034, -0.048, 0.034, 0.024, 0.030, 0.030);
  const lipU = ellip(0, -0.0590, 0.0835, 0.0225, 0.0062, 0.0085);
  const lipL = ellip(0, -0.0695, 0.0815, 0.0190, 0.0070, 0.0085);
  const muz = ellip(0, -0.060, 0.066, 0.031, 0.026, 0.022);
  const mouthCut = ellip(0, -0.0638, 0.0945, 0.0225, 0.0022, 0.010);
  const ear = ellip(0.0785, -0.002, -0.013, 0.0085, 0.0320, 0.0190, 0.15, 0.50, 0.12);
  const earIn = ellip(0.0880, 0.002, -0.009, 0.0085, 0.0205, 0.0105, 0.15, 0.50, 0.12);
  const lobe = sphere(0.0735, -0.031, -0.003, 0.0068);
  const temple = ellip(0.084, 0.022, 0.044, 0.018, 0.034, 0.028);
  return (x, y, z) => {
    const a = Math.abs(x);
    let d = smin(cran(x, y, z), fore(x, y, z), 0.03);
    d = smin(d, face(x, y, z), 0.03);
    d = smin(d, jaw(x, y, z), 0.022);
    d = smin(d, jawC(a, y, z), 0.022);
    d = smax(d, -temple(a, y, z), 0.02);
    d = smin(d, chin(x, y, z), 0.018);
    d = smin(d, cheek(a, y, z), M ? 0.034 : 0.04);
    d = smin(d, fill(a, y, z), 0.03);
    d = smin(d, muz(x, y, z), 0.016);
    d = smin(d, brow(a, y, z) + (M ? 0 : 0.0025), M ? 0.016 : 0.022);
    d = smax(d, -sock(a, y, z), 0.014);
    d = smin(d, lid(a, y, z), 0.004);
    if (z > 0.045 && d < 0.01) d += 0.0024 * ss(0.0012, -0.0012, eyeSlit(a, y, M)); // the eye sits back behind its lids
    d = smin(d, smin(smin(bridge(x, y, z), tip(x, y, z), 0.010), ala(a, y, z), 0.009), 0.012);
    d = smin(d, smin(lipU(x, y, z), lipL(x, y, z), 0.003), 0.007);
    d = smax(d, -mouthCut(x, y + a * a * 3, z), 0.003);
    d = smin(d, smax(smin(ear(a, y, z), lobe(a, y, z), 0.008), -earIn(a, y, z), 0.004), 0.008);
    return d;
  };
}

/** left hand in the arm frame: a = side (+ = back of the hand), t = along from the wrist, b = forward (+ = thumb side). Relaxed curl toward the palm (−a). */
export const FINGERS = {
  // [b, t0, len1, len2, r]
  index: [0.027, 0.088, 0.040, 0.036, 0.0088], middle: [0.008, 0.092, 0.044, 0.040, 0.0090], ring: [-0.0105, 0.089, 0.041, 0.037, 0.0085], little: [-0.028, 0.082, 0.032, 0.029, 0.0076],
};
function handSDF(): F {
  const palm = (a: number, t: number, b: number) => {
    const w = mix(0.029, 0.041, ss(0.0, 0.07, t)), th = mix(0.018, 0.0135, ss(0.01, 0.09, t));
    const qx = Math.abs(a + 0.002) / th, qz = Math.abs(b - 0.0005) / w, qt = Math.abs(t - 0.045) / 0.055;
    const f = Math.pow(Math.pow(qx, 2.4) + Math.pow(qz, 2.8) + Math.pow(qt, 3.2), 1 / 2.6);
    return f < 0.2 ? -0.011 : (f - 1) * Math.min(th * 1.2, 0.02);
  };
  const parts: F[] = [];
  for (const [b, t0, l1, l2, r] of Object.values(FINGERS)) {
    const spread = b * 0.06;
    parts.push(cone(-0.001, t0 - 0.012, b, -0.004, t0 + l1, b + spread, r * 1.08, r * 0.98));
    parts.push(cone(-0.004, t0 + l1, b + spread, -0.013, t0 + l1 + l2, b + spread * 1.6, r * 0.98, r * 0.80));
  }
  const th1 = cone(-0.008, 0.016, 0.018, -0.013, 0.058, 0.046, 0.0155, 0.0112);
  const th2 = cone(-0.013, 0.058, 0.046, -0.018, 0.094, 0.057, 0.0112, 0.0085);
  const web = ellip(-0.008, 0.045, 0.030, 0.010, 0.03, 0.016);
  const heel = ellip(-0.010, 0.022, -0.018, 0.012, 0.024, 0.014);
  const wrist = cone(0, -0.03, 0, 0, 0.018, 0, 0.0225, 0.021);
  return (a, t, b) => {
    let d = smin(palm(a, t, b), wrist(a * 1.12, t, b * 0.88), 0.022);
    let fi = 1;
    for (let i = 0; i < parts.length; i += 2) { const q = smin(parts[i](a, t, b), parts[i + 1](a, t, b), 0.0005); fi = smin(fi, q, 0.0022); }
    d = smin(d, fi, 0.009);
    d = smin(d, heel(a, t, b), 0.012);
    d = smin(d, smin(smin(th1(a, t, b), th2(a, t, b), 0.001), web(a, t, b), 0.014), 0.012);
    return d;
  };
}

/** foot: origin under the ankle joint; x>0 = outside (little toe), z forward, sole at y=0 */
function footSDF(): F {
  const heel = ellip(0, 0.034, -0.036, 0.031, 0.036, 0.036);
  const mid = cone(-0.002, 0.052, 0.012, -0.006, 0.030, 0.110, 0.036, 0.022);
  const ball = ellip(0, 0.022, 0.118, 0.045, 0.021, 0.044);
  const out = cone(0.014, 0.022, -0.02, 0.026, 0.017, 0.105, 0.022, 0.018);
  const ank = cone(0, 0.10, -0.004, 0, 0.06, -0.004, 0.033, 0.034);
  const mal = cone(-0.034, 0.088, -0.002, 0.034, 0.080, -0.010, 0.011, 0.011);
  const toes: F[] = [
    cone(-0.026, 0.017, 0.142, -0.022, 0.014, 0.186, 0.0145, 0.0125),
    cone(-0.006, 0.015, 0.148, -0.004, 0.010, 0.184, 0.0095, 0.0085),
    cone(0.010, 0.014, 0.144, 0.011, 0.0095, 0.177, 0.0088, 0.0080),
    cone(0.024, 0.013, 0.138, 0.024, 0.009, 0.166, 0.0083, 0.0076),
    cone(0.036, 0.012, 0.128, 0.035, 0.0085, 0.152, 0.0080, 0.0072)];
  return (x, y, z) => {
    let d = smin(heel(x, y, z), mid(x, y, z), 0.035);
    d = smin(d, ball(x, y, z), 0.03); d = smin(d, out(x, y, z), 0.02); d = smin(d, ank(x, y, z), 0.03); d = smin(d, mal(x, y, z), 0.014);
    let t = 1; for (const f of toes) t = smin(t, f(x, y, z), 0.002);
    d = smin(d, t, 0.008);
    return smax(d, -y + 0.001, 0.004);
  };
}

// ─────────────────────────────────────────────────────────── skin weights
export interface WeightOpts { skirt?: boolean; bone?: string; stiffTop?: number }
const bi = (x: number): [number, number, number] => [(1 - x) * (1 - x), 2 * x * (1 - x), x * x];

export function weightFn(body: Body): (x: number, y: number, z: number, o?: WeightOpts) => [number, number][] {
  const { s, J, sex } = body, rig = rigFor(sex, 'adult');
  const Lu = rig.upperArm, Lf = rig.foreArm, w = new Float64Array(NB);
  const hipY = J.thighL[1], kneeY = J.shinL[1], ankY = J.footL[1], toeZ = J.toeL[2];
  const hk = s * (sex === 'm' ? 1 : 0.95);
  return (x, y, z, o = {}) => {
    w.fill(0);
    if (o.bone) return [[B[o.bone as keyof typeof B], 1]];
    const L = x >= 0 ? 'L' : 'R', bn = (n: string) => B[(n + L) as keyof typeof B];
    const ax = Math.abs(x);
    // ── arm share
    const [as, at] = body.armUV(x, y, z);
    let arm = 0;
    if (y > 0.75 * s && ax > 0.06) {
      const dA = body.arm(x, y, z), dT = body.torsoBare(x, y, z);
      arm = ss(-0.055 * s, 0.075 * s, at + as * 0.25) * ss(-0.045 * s, 0.05 * s, dT - dA);
      if (at > 0.2 * s && dA < dT) arm = Math.max(arm, ss(0.16 * s, 0.24 * s, at) * ss(0, 0.04, dT - dA));
    }
    const [r0, r1, r2] = bi(arm);
    w[bn('shoulderH')] = r1;
    if (r2 > 0) {
      const [e0, e1, e2] = bi(ss(Lu - 0.05 * s, Lu + 0.05 * s, at));
      w[bn('upArm')] = r2 * e0; w[bn('elbowH')] = r2 * e1;
      const u = (at - Lu) / Lf;
      const tw = ss(0.12, 0.62, u), ha = ss(0.70, 1.06, u);
      const f = r2 * e2;
      w[bn('foreArm')] = f * (1 - tw); w[bn('foreTwist')] = f * tw * (1 - ha);
      const h = f * tw * ha;
      if (h > 0) {
        // fingers: nearest digit
        const t = (at - Lu - Lf) / hk, b = (z - J.upArmL[2]) / hk, a = as / hk;
        const dTh = Math.min(seg(a, t, b, -0.008, 0.03, 0.026, -0.013, 0.058, 0.046) - 0.004, seg(a, t, b, -0.013, 0.058, 0.046, -0.018, 0.094, 0.057));
        const inPalm = Math.hypot(Math.max(0, t - 0.075), Math.max(0, Math.abs(b) - 0.03));
        const isTh = b > 0.02 && t < 0.115 ? ss(-0.010, 0.012, Math.min(0.03, inPalm + (b - 0.024)) - Math.max(0, dTh - 0.012) * 1.5) * ss(0.012, 0.034, t) * (t > 0.075 && b < 0.04 ? 0 : 1) : 0;
        const tt = isTh * ss(0.050, 0.068, t);
        const fk = ss(0.078, 0.100, t) * (1 - isTh), ix = ss(0.0155, 0.0195, b);
        const f2 = ss(0.120, 0.144, t);
        w[bn('hand')] = h * (1 - fk) * (1 - isTh);
        w[bn('thumb1')] = h * isTh * (1 - tt / (isTh || 1)); w[bn('thumb2')] = h * tt;
        w[bn('index1')] = h * fk * ix * (1 - f2); w[bn('index2')] = h * fk * ix * f2;
        w[bn('fing1')] = h * fk * (1 - ix) * (1 - f2); w[bn('fing2')] = h * fk * (1 - ix) * f2;
      }
    }
    // ── torso share
    const cl = ss(0.02, 0.13 * s, ax) * ss(1.34 * s, 1.43 * s, y) * (1 - ss(1.50 * s, 1.56 * s, y)) * 0.85;
    let core = r0;
    w[bn('clav')] = core * cl; core *= 1 - cl;
    // ── leg share
    let leg = 0;
    if (y < 1.05 * s) {
      const c = (hipY - y) + (z - J.thighL[2]) * (z > 0 ? 0.25 : 0.55);
      leg = o.skirt ? ss(-0.03 * s, 0.17 * s, c) : ss(-0.06 * s, 0.095 * s, c);
    }
    const [l0, l1, l2] = bi(leg);
    if (leg > 0) {
      const wide = o.skirt ? mix(0.05, 0.13, ss(hipY, kneeY, y)) : mix(0.035, 0.012, ss(0.86 * s, 0.76 * s, y));
      const lr = ss(-wide, wide, x), sides: [string, number][] = [['L', lr], ['R', 1 - lr]];
      for (const [S, q] of sides) {
        if (q <= 0) continue;
        const g = core * q, bb = (n: string) => B[(n + S) as keyof typeof B];
        w[bb('hipH')] += g * l1;
        const kz = o.skirt ? 0.10 * s : 0.058 * s;
        const [k0, k1, k2] = bi(ss(kneeY + kz, kneeY - kz, y));
        w[bb('thigh')] += g * l2 * k0; w[bb('kneeH')] += g * l2 * k1;
        const sh = g * l2 * k2, ft = o.skirt ? 0 : ss(ankY + 0.035 * s, ankY - 0.02 * s, y - Math.max(0, z - J.footL[2] - 0.03) * 0.4);
        w[bb('shin')] += sh * (1 - ft);
        const toe = ss(toeZ - 0.014, toeZ + 0.016, z);
        w[bb('foot')] += sh * ft * (1 - toe); w[bb('toe')] += sh * ft * toe;
      }
      core *= l0;
    }
    // ── spine
    const js = ['hips', 'spine1', 'spine2', 'spine3', 'neck', 'head'], hw = [0, 0.05, 0.06, 0.07, 0.035, 0.03];
    let rest = core;
    for (let i = 5; i > 0; i--) {
      const yy = y - (i >= 4 ? (z - J.neck[2]) * -0.35 : 0); // the chin belongs to the head, the nape to the neck
      const q = ss(J[js[i]][1] - hw[i] * s, J[js[i]][1] + hw[i] * s, yy);
      w[B[js[i] as 'hips']] += rest * q; rest *= 1 - q;
    }
    w[0] += rest;
    // top 4
    const r: [number, number][] = [];
    for (let i = 0; i < NB; i++) if (w[i] > 0.002) r.push([i, w[i]]);
    r.sort((p, q) => q[1] - p[1]); r.length = Math.min(r.length, 4);
    const sum = r.reduce((p, q) => p + q[1], 0) || 1;
    return r.map(([b, v]) => [b, v / sum]);
  };
}
function seg(x: number, y: number, z: number, ax: number, ay: number, az: number, bx: number, by: number, bz: number) {
  const dx = bx - ax, dy = by - ay, dz = bz - az, t = clamp(((x - ax) * dx + (y - ay) * dy + (z - az) * dz) / (dx * dx + dy * dy + dz * dz));
  return Math.hypot(x - ax - dx * t, y - ay - dy * t, z - az - dz * t);
}
void BONES;
