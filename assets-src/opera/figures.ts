import { Sculpt, V3, add, sub, mul, mix, norm, cross, len } from './sdf';

export interface Pose {
  sex?: 'f' | 'm' | 'c'; pelvis?: V3; chest?: V3; head?: V3; face?: V3; side?: V3; hipSide?: V3;
  elL: V3; haL: V3; elR: V3; haR: V3; knL?: V3; ftL?: V3; knR?: V3; ftR?: V3; toeL?: V3; toeR?: V3;
  hair?: 'bun' | 'short' | 'curls' | 'long' | 'bird' | 'none'; wreath?: boolean; beard?: boolean;
  /** long robe: hem centre + radii */
  robe?: { hem: V3; r: [number, number]; folds?: number; amp?: number; phase?: number; top?: [number, number] } | null;
  tunic?: { hem: V3; r: [number, number] } | null;
  sash?: boolean; noLegs?: boolean;
}
export function figure(S: Sculpt, p: Pose) {
  const f = p.sex === 'f', c = p.sex === 'c';
  const pel = p.pelvis ?? [0, 0.95, 0], che = p.chest ?? [0, 1.3, 0.01], hd = p.head ?? add(che, [0, 0.37, 0.03]);
  const X = norm(p.side ?? [1, 0, 0]), HX = norm(p.hipSide ?? X), up = norm(sub(che, pel)), F = norm(cross(X, up));
  const sw = c ? 0.15 : f ? 0.165 : 0.2, hw = f ? 0.1 : 0.09, m = f ? 0.88 : c ? 1.0 : 1.08;
  const shc = add(che, mul(up, 0.11)), shL = add(shc, mul(X, sw)), shR = add(shc, mul(X, -sw));
  // torso
  S.ell(add(che, mul(up, 0.02)), [f ? 0.145 : 0.175, 0.17, f ? 0.105 : 0.125], 0.04, up, F);
  S.ell(mix(pel, che, 0.45), [f ? 0.115 : 0.14, 0.17, c ? 0.13 : 0.095], 0.05, up, F);
  S.ell(add(pel, mul(up, 0.02)), [f ? 0.165 : 0.155, 0.13, f ? 0.125 : 0.115], 0.05, up, F);
  if (f) for (const s of [-1, 1]) S.ell(add(add(che, mul(X, s * 0.068)), add(mul(F, 0.085), mul(up, -0.01))), [0.058, 0.058, 0.055], 0.025);
  else if (!c) for (const s of [-1, 1]) S.ell(add(add(che, mul(X, s * 0.075)), add(mul(F, 0.085), mul(up, 0.03))), [0.085, 0.06, 0.05], 0.025, up, F);
  // neck, head
  const face = norm(p.face ?? F); S.cap(add(shc, mul(up, 0.01)), sub(hd, mul(face, 0.02)), f ? 0.055 : 0.068, f ? 0.048 : 0.06, 0.03);
  for (const s of [shL, shR]) S.cap(add(shc, mul(up, 0.05)), s, 0.05 * m, 0.062 * m, 0.04);
  headAt(S, hd, face, p);
  // arms
  for (const [s, e, h] of [[shL, p.elL, p.haL], [shR, p.elR, p.haR]] as V3[][]) {
    S.ell(s, [0.07 * m, 0.07 * m, 0.07 * m], 0.03);
    S.cap(s, e, 0.052 * m, 0.04 * m, 0.02); S.ell(mix(s, e, 0.42), [0.056 * m, 0.11, 0.056 * m], 0.02, norm(sub(e, s)));
    S.cap(e, h, 0.043 * m, 0.027 * m, 0.015);
    const d = norm(sub(h, e)); S.ell(add(h, mul(d, 0.05)), [0.032, 0.07, 0.022], 0.015, d, X);
  }
  if (!p.noLegs) {
    const hL = add(pel, mul(HX, hw)), hR = add(pel, mul(HX, -hw));
    const kL = p.knL ?? add(hL, [0.01, -0.45, 0.05]), kR = p.knR ?? add(hR, [-0.01, -0.45, 0.02]);
    const aL = p.ftL ?? [kL[0] + 0.02, pel[1] - 0.88, kL[2] - 0.05], aR = p.ftR ?? [kR[0] - 0.02, pel[1] - 0.88, kR[2] - 0.05];
    for (const [h, k, a, t] of [[hL, kL, aL, p.toeL], [hR, kR, aR, p.toeR]] as (V3 | undefined)[][]) {
      S.cap(h!, k!, 0.09 * m, 0.058 * m, 0.03); S.ell(mix(h!, k!, 0.35), [0.095 * m, 0.17, 0.1 * m], 0.03, norm(sub(k!, h!)));
      S.cap(k!, a!, 0.055 * m, 0.036 * m, 0.02); S.ell(mix(k!, a!, 0.3), [0.058 * m, 0.13, 0.062 * m], 0.02, norm(sub(a!, k!)));
      S.cap(a!, t ?? add(a!, [0, -0.04, 0.14]), 0.04, 0.028, 0.02);
    }
  }
  if (p.robe) {
    const w = mix(pel, che, 0.42);
    S.cloth(w, p.robe.hem, p.robe.top ?? [0.135, 0.115], p.robe.r, p.robe.folds ?? 9, p.robe.amp ?? 0.045, 0.025, p.robe.phase ?? 0);
    S.cloth(add(che, mul(up, 0.1)), sub(w, mul(up, 0.07)), [0.15, 0.115], [0.155, 0.135], 11, 0.014, 0.02, 2);
    S.torus(w, 0.128, 0.02, up, 0.01);
  }
  if (p.tunic) { const w = mix(pel, che, 0.35); S.cloth(w, p.tunic.hem, [0.15, 0.12], p.tunic.r, 10, 0.03, 0.025, 1); S.torus(w, 0.135, 0.018, up, 0.01); }
  if (p.sash) { // himation from left shoulder to right hip
    const a = add(shL, mul(F, 0.03)), b = add(add(pel, mul(X, -0.15)), mul(F, 0.05)), mid = add(mix(a, b, 0.5), mul(F, 0.13));
    S.scarf([add(shL, mul(F, -0.12)), add(shL, mul(up, 0.05)), mid, b], 0.085, 0.022, F, 9, 0.016);
    S.scarf([add(shL, mul(F, -0.1)), add(add(che, mul(F, -0.17)), mul(up, -0.25)), add(add(pel, mul(F, -0.2)), mul(up, -0.45))], 0.15, 0.025, F, 11, 0.02);
  }
  return { shL, shR, X, F, up };
}
export function headAt(S: Sculpt, at: V3, face: V3, p: HeadOpts) { S.at(add(at, [0, 0.012, 0]), 0, 1.13, false, () => headIn(S, [0, 0, 0], face, p)); }
type HeadOpts = { sex?: string; hair?: string; wreath?: boolean; beard?: boolean };
function headIn(S: Sculpt, hd: V3, face: V3, p: HeadOpts) {
  const f = p.sex === 'f', U0: V3 = Math.abs(face[1]) > 0.9 ? [0, 0, -1] : [0, 1, 0]; const R = norm(cross(U0, face)), U = cross(face, R);
  const q = (r: number, u: number, d: number): V3 => add(hd, add(mul(R, r), add(mul(U, u), mul(face, d))));
  S.ell(q(0, 0.025, -0.012), [0.074, 0.09, 0.09], 0.02, U, face);
  S.ell(q(0, -0.025, 0.026), [0.06, 0.085, 0.056], 0.03, U, face); for (const s of [-1, 1]) S.ell(q(s * 0.033, -0.015, 0.055), [0.024, 0.026, 0.02], 0.015, U, face);
  if (p.hair === 'bird') { S.cap(q(0, 0.0, 0.07), q(0, -0.035, 0.22), 0.035, 0.006, 0.015); for (let i = -2; i <= 2; i++) S.cap(q(0, 0.09, -0.02 + i * 0.03), q(0, 0.2 - Math.abs(i) * 0.02, -0.05 + i * 0.055), 0.018, 0.008, 0.01); return; }
  S.cap(q(0, 0.018, 0.078), q(0, -0.022, 0.1), 0.008, 0.0135, 0.008);               // nose
  S.cap(q(-0.036, 0.026, 0.066), q(0.036, 0.026, 0.066), 0.0125, 0.0125, 0.01);     // brow
  for (const s of [-1, 1]) S.ell(q(s * 0.027, 0.007, 0.08), [0.014, 0.008, 0.007], 0.007, U, face, 's');
  S.cap(q(-0.015, -0.052, 0.079), q(0.015, -0.052, 0.079), 0.0085, 0.0085, 0.006); S.ell(q(0, -0.09, 0.066), [0.02, 0.018, 0.018], 0.012);
  if (p.beard) { S.ell(q(0, -0.105, 0.045), [0.052, 0.06, 0.045], 0.015, U, face); for (let i = -2; i <= 2; i++) S.cap(q(i * 0.02, -0.08, 0.075), q(i * 0.014, -0.155 + Math.abs(i) * 0.015, 0.06), 0.015, 0.009, 0.006); }
  const hair = p.hair ?? (f ? 'bun' : 'short');
  if (hair !== 'none') {
    S.ell(q(0, 0.05, -0.03), [0.084, 0.085, 0.094], 0.008, U, face);
    const n = hair === 'curls' ? 26 : 16;
    for (let i = 0; i < n; i++) { const a = (i / n) * Math.PI * 2, lo = i % 2; if (Math.sin(a) > 0.35 && lo) continue; const ca = Math.cos(a), sa = Math.sin(a); S.ell(q(ca * 0.082, 0.055 + lo * -0.04 + Math.max(0, sa) * 0.03, -0.02 + sa * 0.086), [0.021, 0.022, 0.021], 0.006); }
    if (hair === 'bun') { S.ell(q(0, 0.045, -0.13), [0.042, 0.042, 0.048], 0.01); S.torus(q(0, 0.06, -0.03), 0.087, 0.011, norm(add(U, mul(face, -0.25))), 0.004); }
    if (hair === 'long') for (const s of [-1, 0, 1]) S.cap(q(s * 0.05, 0.02, -0.09), q(s * 0.07, -0.19, -0.1), 0.035, 0.018, 0.02);
  }
  if (p.wreath) for (let i = 0; i < 14; i++) { const a = (i / 14) * Math.PI * 2; const c = q(Math.cos(a) * 0.088, 0.062 + 0.018 * Math.sin(a) * -1, -0.03 + Math.sin(a) * 0.098); S.ell(c, [0.012, 0.03, 0.017], 0.004, norm(add(U, mul(R, -Math.sin(a) * 0.8)))); }
}

/** big cat or horse; body axis +z. */
export function beast(S: Sculpt, o: { horse?: boolean; phase?: number; headUp?: number; noNeck?: boolean; rear?: number }) {
  const h = !!o.horse, ph = o.phase ?? 0, H = h ? 1.02 : 0.74, L = h ? 0.56 : 0.58, w = h ? 0.2 : 0.155, re = o.rear ?? 0;
  const chest: V3 = [0, H + re * 0.45, L], hip: V3 = [0, H + (h ? 0.03 : -0.01), -L];
  S.cap(chest, hip, w * 1.08, w * 0.98, 0.05); S.ell(mix(chest, hip, 0.0), [w * 1.05, w * 1.3, w * 1.35], 0.06); S.ell(hip, [w * 1.05, w * 1.18, w * 1.35], 0.06);
  S.ell(add(mix(chest, hip, 0.5), [0, -0.04, 0]), [w * 1.05, w * 1.02, 0.4], 0.06);
  if (!o.noNeck) {
    const nb = add(chest, [0, 0.1, 0.1]);
    if (h) {
      const hd = add(chest, [0, 0.62, 0.42]); S.cap(nb, hd, 0.17, 0.09, 0.05); S.cap(hd, add(hd, [0, -0.2, 0.3]), 0.09, 0.055, 0.03); S.ell(add(hd, [0, -0.06, 0.08]), [0.075, 0.1, 0.12], 0.03);
      for (const s of [-1, 1]) S.cap(add(hd, [s * 0.045, 0.06, -0.02]), add(hd, [s * 0.055, 0.17, 0]), 0.025, 0.006, 0.01);
      for (let i = 0; i < 8; i++) { const c = mix(add(nb, [0, 0.12, -0.12]), add(hd, [0, 0.08, -0.05]), i / 7); S.cap(c, add(c, [0.02 * (i % 2 ? 1 : -1), -0.06, -0.12]), 0.035, 0.015, 0.012); }
    } else {
      const hd = add(chest, [0.03 * Math.sin(ph), 0.2 + (o.headUp ?? 0), 0.4]); S.cap(nb, hd, 0.135, 0.105, 0.05);
      S.ell(hd, [0.105, 0.1, 0.115], 0.03); S.ell(add(hd, [0, -0.02, 0.1]), [0.062, 0.045, 0.075], 0.025); S.ell(add(hd, [0, -0.085, 0.075]), [0.045, 0.028, 0.065], 0.012);
      S.ell(add(hd, [0, -0.055, 0.14]), [0.035, 0.014, 0.05], 0.006, undefined, undefined, 's'); S.ell(add(hd, [0, 0.0, 0.17]), [0.022, 0.016, 0.014], 0.008);
      for (const s of [-1, 1]) { S.ell(add(hd, [s * 0.072, 0.092, -0.02]), [0.035, 0.036, 0.018], 0.01); S.ell(add(hd, [s * 0.045, 0.03, 0.105]), [0.017, 0.012, 0.012], 0.006, undefined, undefined, 's'); S.cap(add(hd, [s * 0.02, 0.05, 0.1]), add(hd, [s * 0.075, 0.055, 0.07]), 0.014, 0.012, 0.01); }
    }
  }
  // legs: stride by phase
  const lr = h ? 1 : 1.15;
  const leg = (x: number, zf: number, front: boolean, a: number) => {
    const y0 = front ? chest[1] : hip[1], top: V3 = [x, y0 - 0.02, zf]; const s = Math.sin(a), lift = Math.max(0, Math.cos(a)) * 0.13 + (front ? re * 0.75 : 0);
    const kne: V3 = [x * 1.05, y0 * 0.55 + lift * 0.7 + (front ? re * 0.1 : 0), zf + s * 0.17 + (front ? 0.05 + re * 0.3 : 0.1)];
    const ank: V3 = [x, 0.13 + lift + (front ? re * 0.25 : 0), zf + s * 0.36 + (front ? re * 0.1 : -0.1)]; const toe: V3 = [x, 0.045 + lift + (front ? re * 0.15 : 0), ank[2] + (h ? 0.05 : 0.11)];
    S.cap(top, kne, (front ? 0.11 : 0.135) * lr * (h ? 1.05 : 0.9), 0.06 * lr, 0.04); S.cap(kne, ank, 0.058 * lr, 0.038 * lr, 0.02); S.cap(ank, toe, 0.042 * lr, h ? 0.055 : 0.05, 0.015);
    if (h) S.disc(add(toe, [0, -0.0, 0.0]), 0.062, 0.035, [0, 1, 0.2]); else S.ell(add(toe, [0, -0.005, 0.02]), [0.062, 0.038, 0.075], 0.015);
  };
  leg(w * 0.72, L, true, ph); leg(-w * 0.72, L, true, ph + 2.6); leg(w * 0.75, -L, false, ph + 2.9); leg(-w * 0.75, -L, false, ph + 0.2);
  // tail
  if (h) S.tube([add(hip, [0, 0.12, -0.2]), add(hip, [0.02, 0.02, -0.4]), add(hip, [0.05, -0.35, -0.5]), add(hip, [0.02, -0.62, -0.44])], [0.04, 0.065, 0.07, 0.02], 0.03);
  else S.tube([add(hip, [0, 0.08, -0.2]), add(hip, [0.03, 0.0, -0.42]), add(hip, [0.08, -0.2, -0.6]), add(hip, [0.05, -0.28, -0.78]), add(hip, [-0.02, -0.16, -0.9])], [0.036, 0.032, 0.028, 0.026, 0.032], 0.02);
}
export { add, sub, mul, mix, norm, cross, len };
