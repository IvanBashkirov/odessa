// The cat. European shorthair street cat: long back, deep-ish chest, round head with real cheeks, big ears, tidy paws.
import { cone, decimate, ellip, meshSDF, smin, smax, type F } from '../characters/sdf';
import { CAT, qi, QB, solveQuad, type QBone, type QuadSpec } from '../../src/systems/animals/quad';
import { CAT_CLIPS, type QClip } from '../../src/systems/animals/quadclips';
import { ss, type V3 } from '../../src/systems/animals/math';
import { addRaw, MAT, newGeo, vert, type Geo } from './common';
import { field, type Form } from './prims';

export const QPAR = QB.map((n) => { const k = n.slice(-1); if (n === 'pelvis') return -1; if (n.startsWith('tail')) return n === 'tail0' ? 0 : qi[n] - 1; const m: Record<string, QBone> = { sp1: 'pelvis', sp2: 'sp1', chest: 'sp2', neck1: 'chest', neck2: 'neck1', head: 'neck2', jaw: 'head', earL: 'head', earR: 'head' }; if (m[n]) return qi[m[n]]; const c: Record<string, string> = { arm: 'chest', fore: 'arm', hand: 'fore', thigh: 'pelvis', shin: 'thigh', meta: 'shin', toe: 'meta' }; const q = c[n.slice(0, -1)]; return qi[(q === 'chest' || q === 'pelvis' ? q : q + k) as QBone]; });

/** thin cupped ear in head space: base centre b, tip t, half width w, opening toward o */
export function ear(b: V3, t: V3, w: number, o: V3, th: number, round = 0): F {
  const H = Math.hypot(t[0] - b[0], t[1] - b[1], t[2] - b[2]), u: V3 = [(t[0] - b[0]) / H, (t[1] - b[1]) / H, (t[2] - b[2]) / H];
  let d = o[0] * u[0] + o[1] * u[1] + o[2] * u[2]; let n: V3 = [o[0] - u[0] * d, o[1] - u[1] * d, o[2] - u[2] * d]; const l = Math.hypot(...n); n = [n[0] / l, n[1] / l, n[2] / l]; const s: V3 = [u[1] * n[2] - u[2] * n[1], u[2] * n[0] - u[0] * n[2], u[0] * n[1] - u[1] * n[0]];
  const horn = (x: number, y: number, z: number, g: number) => { const px = x - b[0], py = y - b[1], pz = z - b[2], a = px * u[0] + py * u[1] + pz * u[2], q = px * s[0] + py * s[1] + pz * s[2], r = px * n[0] + py * n[1] + pz * n[2]; const T = Math.min(1.02, Math.max(-0.4, a / H)), wd = w * (1 - Math.pow(Math.max(0, T), 1.35 + round)) * 1 + 0.0012 - g; const e = Math.hypot(q, r * 1.35) - Math.max(0.0004, wd); return Math.max(e * 0.8, a - H + g, -a - H * 0.22); };
  return (x, y, z) => { const out = horn(x, y, z, 0); const zz = (x - b[0]) * n[0] + (y - b[1]) * n[1] + (z - b[2]) * n[2]; const inn = horn(x - n[0] * w * 0.34, y - n[1] * w * 0.34, z - n[2] * w * 0.34, th); return zz > -w ? smax(out, -inn, 0.002) : out; };
}
function catForm(): Form {
  const p: Form['prims'] = [], c: Form['cuts'] = []; const add = (b: QBone, f: F, k = 0.02) => p.push({ b: qi[b], f, k });
  // trunk
  add('chest', ellip(0, 0.2, 0.068, 0.0465, 0.057, 0.064), 0.03); add('chest', ellip(0, 0.19, 0.118, 0.034, 0.04, 0.032), 0.03);
  add('sp2', ellip(0, 0.2, 0.012, 0.0475, 0.053, 0.062), 0.04); add('sp1', ellip(0, 0.201, -0.052, 0.0445, 0.047, 0.06), 0.04);
  add('pelvis', ellip(0, 0.207, -0.118, 0.043, 0.045, 0.058), 0.04); add('pelvis', ellip(0, 0.213, -0.155, 0.026, 0.025, 0.026), 0.03);
  add('neck1', cone(0, 0.214, 0.118, 0, 0.246, 0.155, 0.041, 0.036), 0.03); add('neck2', cone(0, 0.246, 0.155, 0, 0.283, 0.193, 0.036, 0.034), 0.03);
  // head: skull, cheeks, brow, muzzle pads, chin
  add('head', ellip(0, 0.303, 0.21, 0.0425, 0.0375, 0.0415), 0.022); add('head', ellip(0, 0.29, 0.236, 0.031, 0.024, 0.026), 0.016);
  for (const s of [1, -1]) { add('head', ellip(s * 0.027, 0.289, 0.219, 0.021, 0.0215, 0.024), 0.014); add('head', ellip(s * 0.0085, 0.2838, 0.2575, 0.0108, 0.0088, 0.0105), 0.007); }
  add('head', cone(0, 0.312, 0.237, 0, 0.2945, 0.262, 0.0125, 0.0066), 0.012); add('jaw', ellip(0, 0.2742, 0.249, 0.0115, 0.0068, 0.0135), 0.007);
  add('head', ellip(0, 0.2925, 0.268, 0.0054, 0.0038, 0.0036), 0.003);
  for (const s of [1, -1]) { c.push({ b: qi.head, f: ellip(s * 0.0205, 0.3035, 0.2525, 0.0106, 0.0078, 0.007, 0, s * 0.46, s * 0.24), k: 0.004 }); add(s > 0 ? 'earL' : 'earR', ear([s * 0.0268, 0.325, 0.207], [s * 0.0395, 0.374, 0.2], 0.0232, [s * 0.42, 0.1, 0.9], 0.0028), 0.008); }
  c.push({ b: qi.head, f: ellip(0, 0.2795, 0.2675, 0.0006, 0.0075, 0.004), k: 0.0025 });
  // tail
  for (let i = 0; i < 7; i++) { const a = CAT.tail[i], b = CAT.tail[i + 1], r = [0.0165, 0.0142, 0.0132, 0.0126, 0.012, 0.0112, 0.0098, 0.0072]; add(QB[qi.tail0 + i], cone(a[0], a[1], a[2] + (i ? 0 : 0.02), b[0], b[1], b[2], r[i], r[i + 1]), i ? 0.004 : 0.022); }
  for (const [k, s] of [['L', 1], ['R', -1]] as const) {
    const m = (v: V3): V3 => [v[0] * s, v[1], v[2]]; const S = m(CAT.shoulder), E = m(CAT.elbow), W = m(CAT.wrist), H = m(CAT.hip), N = m(CAT.knee), O = m(CAT.hock);
    add(('arm' + k) as QBone, ellip(s * 0.032, 0.178, 0.1, 0.0195, 0.046, 0.031, -0.35), 0.022); add(('arm' + k) as QBone, cone(...S, ...E, 0.02, 0.0165), 0.018); add(('fore' + k) as QBone, cone(...E, ...W, 0.0158, 0.0112), 0.012);
    add(('hand' + k) as QBone, cone(...W, s * 0.034, 0.017, 0.106, 0.0114, 0.0125), 0.008); add(('hand' + k) as QBone, ellip(s * 0.034, 0.0125, 0.1145, 0.0152, 0.0125, 0.0195), 0.009);
    for (const t of [-1.5, -0.5, 0.5, 1.5]) add(('hand' + k) as QBone, ellip(s * 0.034 + t * 0.0068, 0.0088, 0.1285 - Math.abs(t) * 0.0032, 0.0044, 0.0074, 0.0074), 0.0035);
    add(('thigh' + k) as QBone, ellip(s * 0.031, 0.178, -0.12, 0.0215, 0.05, 0.043, 0.42), 0.022); add(('thigh' + k) as QBone, cone(...H, ...N, 0.027, 0.0205), 0.018); add(('shin' + k) as QBone, cone(...N, ...O, 0.0192, 0.0104), 0.014);
    add(('meta' + k) as QBone, cone(...O, s * 0.034, 0.016, -0.149, 0.0102, 0.0112), 0.008); add(('toe' + k) as QBone, ellip(s * 0.034, 0.0118, -0.139, 0.0138, 0.0118, 0.021), 0.009);
    for (const t of [-1.5, -0.5, 0.5, 1.5]) add(('toe' + k) as QBone, ellip(s * 0.034 + t * 0.0063, 0.0084, -0.1235 - Math.abs(t) * 0.003, 0.0041, 0.007, 0.0068), 0.0035);
  }
  return { prims: p, cuts: c, parent: QPAR, scale: 1, soft: (b) => { const n = QB[b]; return n.startsWith('tail') ? 0.01 : /arm|thigh/.test(n) ? 0.012 : /fore|hand|shin|meta|toe/.test(n) ? 0.006 : /ear|jaw/.test(n) ? 0.003 : 0.014; } };
}
export const headOf = (x: number, y: number, z: number) => ss(0.13, 0.2, z + (y - 0.27) * 0.55) * ss(0.225, 0.262, y);
export const headOfDog = (x: number, y: number, z: number) => ss(0.24, 0.36, z + (y - 0.6) * 0.5) * ss(0.52, 0.6, y);
/** a glossy eye: a shallow dome with local (u, v) in the colour channel; lid = signed height so a blink can fold it shut */
export function eye(g: Geo, c: V3, ru: number, rv: number, dome: number, yaw: number, tilt: number, bone: number, nu: number, nv: number) {
  const cy = Math.cos(yaw), sy = Math.sin(yaw), ct = Math.cos(tilt), st = Math.sin(tilt); const U: V3 = [cy * ct, st, -sy * ct], V: V3 = [-cy * st, ct, sy * st], N: V3 = [sy, 0, cy]; const id: number[][] = [];
  for (let j = 0; j <= nv; j++) { id[j] = []; for (let i = 0; i <= nu; i++) { const a = (i / nu) * Math.PI * 2, r = j / nv, u = Math.cos(a) * r, v = Math.sin(a) * r, h = Math.sqrt(1 - r * r * 0.96); const vv = v * rv * (1 - 0.16 * Math.abs(u) * Math.sign(v)); const P = [0, 1, 2].map((k) => c[k] + U[k] * u * ru + V[k] * vv + N[k] * dome * h) as V3; const n = [0, 1, 2].map((k) => U[k] * u * 0.8 + V[k] * v * 0.8 + N[k] * h) as V3; const l = Math.hypot(...n); id[j][i] = vert(g, P, n.map((q) => q / l) as V3, [u * 0.5 + 0.5, v * 0.5 + 0.5, 0], 1, [[bone, 1]], MAT.eye, 1, V[1] * vv); } }
  for (let j = 0; j < nv; j++) for (let i = 0; i < nu; i++) { const a = id[j][i], b = id[j][i + 1], d = id[j + 1][i], e = id[j + 1][i + 1]; if (j) g.idx.push(a, d, b); g.idx.push(b, d, e); }
}
export function buildCats(only?: string[]) { return buildQuad('cat', CAT, catForm(), CAT_CLIPS, [['stand', null, 0], ['sit', 'sit', 0], ['loaf', 'loaf', 0], ['lie', 'lie', 0], ['curl', 'curl', 0], ['side', 'side', 0], ['groom', 'groom', 0]], only); }
export function buildQuad(species: string, S: QuadSpec, form: Form, clips: QClip[], variants: [string, string | null, number][], only?: string[]): Geo[] {
  const out: Geo[] = [], cat = species === 'cat', K = cat ? 1 : 2.15;
  for (const [name, clip, t] of variants) {
    if (only && !only.includes(name)) continue; const t0 = Date.now();
    const pose = clip ? solveQuad(S, clips.find((c) => c.name === clip)!.fn(t)).m : undefined; const fl = field(form, pose); if (pose) { const f0 = fl.f; fl.f = (x, y, z) => smax(f0(x, y, z), -y, 0.004 * K); }
    let lo: V3 = cat ? [-0.08, -0.01, -0.49] : [-0.14, -0.02, -0.72], hi: V3 = cat ? [0.08, 0.41, 0.3] : [0.14, 0.86, 0.56];
    if (pose) { lo = [9, 9, 9]; hi = [-9, -9, -9]; for (const pr of form.prims) { const J: V3[] = [[0, 0, 0]]; void J; } for (let b = 0; b < QB.length; b++) { const m = pose[b], c = centre(S, b); const q = [0, 1, 2].map((r) => m[r * 4] * c[0] + m[r * 4 + 1] * c[1] + m[r * 4 + 2] * c[2] + m[r * 4 + 3]); for (let r = 0; r < 3; r++) { lo[r] = Math.min(lo[r], q[r] - 0.085 * K); hi[r] = Math.max(hi[r], q[r] + 0.085 * K); } } }
    const raw = meshSDF(fl.f, lo, hi, 0.0031 * (cat ? 1 : 1.9)); const HI = pose ? pose[qi.head] : null; const Hinv = HI;
    const inHead = (x: number, y: number, z: number) => { if (!Hinv) return cat ? z > 0.17 && y > 0.255 : z > 0.29 && y > 0.58; const w = fl.weights(x, y, z)[0]; return w && (w[0] === qi.head || w[0] === qi.jaw || w[0] === qi.earL || w[0] === qi.earR) || false; };
    const isHead = new Map<string, boolean>(); const ih = (x: number, y: number, z: number) => { const k = x + '_' + y + '_' + z; let v = isHead.get(k); if (v === undefined) isHead.set(k, (v = inHead(x, y, z))); return v; };
    for (const [lod, body, head] of [[0, 2300, 1350], [1, 640, 420], [2, 150, 90]] as const) {
      const g = newGeo(species, name, lod); const m = decimate(raw, body, [{ in: ih, tris: head }]);
      addRaw(g, m, { f: fl.f, h: 0.003, weights: fl.weights, ao: 0.03 * K, pose, head: cat ? headOf : headOfDog, paint: () => {
        return { mat: MAT.coat, col: [1, 1, 1] }; } } as any);
      if (lod < 2) for (const s of [1, -1]) if (!cat) eye(g, [s * 0.0345, 0.668, 0.4235], 0.0108, 0.0088, 0.0068, s * 0.7, s * 0.12, qi.head, lod ? 8 : 12, lod ? 2 : 3); else eye(g, [s * 0.0196, 0.3028, 0.2462], 0.0098, 0.0078, 0.0052, s * 0.46, s * 0.24, qi.head, lod ? 8 : 14, lod ? 2 : 4);
      if (cat && lod === 0) for (const s of [1, -1]) for (let i = 0; i < 6; i++) { const r = Math.floor(i / 3), q = (i % 3) - 1, a: V3 = [s * (0.0125 + r * 0.003), 0.2855 + q * 0.003 + r * 0.001, 0.2625 - r * 0.005]; const d: V3 = [s * 0.046, 0.006 * q - 0.002 + r * 0.007, 0.006 - r * 0.012]; const w = 0.00034; const n: V3 = [0, 0.5, 0.86]; const A = vert(g, [a[0], a[1] + w, a[2]], n, [1, 1, 1], 1, [[qi.head, 1]], MAT.whisker, 1), B = vert(g, [a[0], a[1] - w, a[2]], n, [1, 1, 1], 1, [[qi.head, 1]], MAT.whisker, 1), M1 = vert(g, [a[0] + d[0] * 0.55, a[1] + d[1] * 0.55 + 0.002, a[2] + d[2] * 0.55], n, [1, 1, 1], 1, [[qi.head, 1]], MAT.whisker, 1), M2 = vert(g, [a[0] + d[0] * 0.55, a[1] + d[1] * 0.55 + 0.002 - w * 1.4, a[2] + d[2] * 0.55], n, [1, 1, 1], 1, [[qi.head, 1]], MAT.whisker, 1), T = vert(g, [a[0] + d[0], a[1] + d[1] - 0.004, a[2] + d[2]], n, [1, 1, 1], 1, [[qi.head, 1]], MAT.whisker, 1); g.idx.push(A, B, M1, B, M2, M1, M1, M2, T, A, M1, B, B, M1, M2, M1, T, M2); }
      out.push(g);
    }
    console.log(species, name, out.slice(-3).map((g) => g.idx.length / 3).join('/'), 'tris', Date.now() - t0, 'ms');
  }
  return out;
}
function centre(CAT: QuadSpec, b: number): V3 { const n = QB[b]; if (n.startsWith('tail')) { const a = CAT.tail[b - qi.tail0], c = CAT.tail[b - qi.tail0 + 1]; return [0, a[1], (a[2] + c[2]) / 2]; } const m: Record<string, V3> = { pelvis: CAT.pelvis, sp1: CAT.sp1, sp2: CAT.sp2, chest: CAT.chest, neck1: CAT.neck1, neck2: CAT.neck2, head: [0, CAT.head[1] + 0.03, CAT.head[2] + (CAT.name === 'cat' ? 0.035 : 0.09)], jaw: CAT.jaw, earL: [CAT.ear[0], CAT.ear[1] + 0.03, CAT.ear[2]], earR: [-CAT.ear[0], CAT.ear[1] + 0.03, CAT.ear[2]] }; if (m[n]) return m[n]; const s = n.endsWith('L') ? 1 : -1; const k: Record<string, V3> = { arm: CAT.shoulder, fore: CAT.elbow, hand: CAT.fpaw, thigh: CAT.hip, shin: CAT.knee, meta: CAT.hock, toe: CAT.hpaw }; const v = k[n.slice(0, -1)]; return [v[0] * s, v[1], v[2]]; }
void smin;
