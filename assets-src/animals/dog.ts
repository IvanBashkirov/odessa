// The yard dog (дворняга): lean, deep chest, tucked belly, straight muzzle, ears that fold at the tip, a sabre tail.
import { cone, ellip } from '../characters/sdf';
import { DOG, qi, QB, type QBone } from '../../src/systems/animals/quad';
import { DOG_CLIPS } from '../../src/systems/animals/quadclips';
import type { V3 } from '../../src/systems/animals/math';
import { buildQuad, ear, QPAR } from './cat';
import type { Form } from './prims';
function dogForm(): Form {
  const p: Form['prims'] = [], c: Form['cuts'] = []; const add = (b: QBone, f: any, k = 0.045) => p.push({ b: qi[b], f, k });
  add('chest', ellip(0, 0.428, 0.135, 0.088, 0.122, 0.135, 0.12), 0.06); add('chest', ellip(0, 0.42, 0.225, 0.062, 0.08, 0.055), 0.06); add('sp2', ellip(0, 0.445, 0.0, 0.082, 0.1, 0.125), 0.08); add('sp1', ellip(0, 0.462, -0.125, 0.072, 0.076, 0.12), 0.08);
  add('pelvis', ellip(0, 0.465, -0.25, 0.072, 0.074, 0.11), 0.07); add('pelvis', ellip(0, 0.475, -0.325, 0.045, 0.045, 0.045), 0.05);
  add('neck1', cone(0, 0.482, 0.2, 0, 0.56, 0.275, 0.077, 0.062), 0.06); add('neck2', cone(0, 0.56, 0.275, 0, 0.635, 0.335, 0.062, 0.056), 0.05);
  add('head', ellip(0, 0.665, 0.362, 0.061, 0.055, 0.07), 0.035); add('head', ellip(0, 0.65, 0.395, 0.052, 0.042, 0.055), 0.03); add('head', cone(0, 0.65, 0.415, 0, 0.638, 0.5, 0.036, 0.0245), 0.028); add('head', ellip(0, 0.633, 0.5, 0.0245, 0.021, 0.027), 0.02);
  add('head', ellip(0, 0.6505, 0.5235, 0.0125, 0.0095, 0.0085), 0.006); add('jaw', cone(0, 0.619, 0.41, 0, 0.6165, 0.486, 0.0215, 0.0145), 0.007);
  for (const s of [1, -1]) { c.push({ b: qi.head, f: ellip(s * 0.034, 0.667, 0.418, 0.0115, 0.009, 0.0085, 0, s * 0.7, s * 0.12), k: 0.006 }); add('head', ellip(s * 0.025, 0.68, 0.41, 0.014, 0.008, 0.014), 0.018);
    add(s > 0 ? 'earL' : 'earR', ear([s * 0.041, 0.695, 0.352], [s * 0.066, 0.77, 0.356], 0.031, [s * 0.5, 0.1, 0.85], 0.0055, 0.3), 0.012); add(s > 0 ? 'earL' : 'earR', ellip(s * 0.066, 0.757, 0.374, 0.0165, 0.006, 0.022, 0.7, s * 0.35, 0), 0.012); }
  for (let i = 0; i < 7; i++) { const a = DOG.tail[i], b = DOG.tail[i + 1], r = [0.028, 0.025, 0.026, 0.027, 0.026, 0.023, 0.018, 0.009]; add(QB[qi.tail0 + i], cone(a[0], a[1], a[2] + (i ? 0 : 0.03), b[0], b[1], b[2], r[i], r[i + 1]), i ? 0.01 : 0.04); }
  for (const [k, s] of [['L', 1], ['R', -1]] as const) {
    const m = (v: V3): V3 => [v[0] * s, v[1], v[2]], S = m(DOG.shoulder), E = m(DOG.elbow), W = m(DOG.wrist), H = m(DOG.hip), N = m(DOG.knee), O = m(DOG.hock); const B = (n: string) => (n + k) as QBone;
    add(B('arm'), ellip(s * 0.058, 0.41, 0.18, 0.034, 0.092, 0.056, -0.3), 0.04); add(B('arm'), cone(...S, ...E, 0.038, 0.029), 0.03); add(B('fore'), cone(...E, ...W, 0.0265, 0.0175), 0.02); add(B('hand'), cone(...W, s * 0.064, 0.036, 0.182, 0.0175, 0.019), 0.014); add(B('hand'), ellip(s * 0.064, 0.021, 0.203, 0.026, 0.021, 0.034), 0.014);
    add(B('thigh'), ellip(s * 0.058, 0.395, -0.25, 0.037, 0.098, 0.082, 0.45), 0.04); add(B('thigh'), cone(...H, ...N, 0.05, 0.035), 0.03); add(B('shin'), cone(...N, ...O, 0.033, 0.016), 0.022); add(B('meta'), cone(...O, s * 0.062, 0.033, -0.338, 0.0165, 0.0165), 0.012); add(B('toe'), ellip(s * 0.062, 0.02, -0.318, 0.0235, 0.02, 0.033), 0.014);
    for (const t of [-1.5, -0.5, 0.5, 1.5]) { add(B('hand'), ellip(s * 0.064 + t * 0.0118, 0.0145, 0.228 - Math.abs(t) * 0.005, 0.0075, 0.0125, 0.0125), 0.005); add(B('toe'), ellip(s * 0.062 + t * 0.0108, 0.014, -0.294 - Math.abs(t) * 0.005, 0.007, 0.012, 0.0115), 0.005); }
  }
  return { prims: p, cuts: c, parent: QPAR, scale: 2.1, soft: (b) => { const n = QB[b]; return n.startsWith('tail') ? 0.02 : /arm|thigh/.test(n) ? 0.026 : /fore|hand|shin|meta|toe/.test(n) ? 0.012 : /ear|jaw/.test(n) ? 0.006 : 0.03; } };
}
export const buildDogs = (only?: string[]) => buildQuad('dog', DOG, dogForm(), DOG_CLIPS, [['stand', null, 0], ['sit', 'sit', 0], ['lie', 'doze', 0], ['side', 'side', 0]], only);
