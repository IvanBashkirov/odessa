// Tiny affine math for baking animal poses (dependency-free: used by the browser runtime and by assets-src/animals).
export type V3 = [number, number, number];
/** 3×4 affine, row-major: [r00 r01 r02 tx | r10 r11 r12 ty | r20 r21 r22 tz] */
export type M = Float64Array;
export const D = Math.PI / 180;
export const clamp = (v: number, a = 0, b = 1) => (v < a ? a : v > b ? b : v);
export const mix = (a: number, b: number, t: number) => a + (b - a) * t;
export const ss = (a: number, b: number, v: number) => { const t = clamp((v - a) / (b - a)); return t * t * (3 - 2 * t); };
export const TAU = Math.PI * 2;
export const wave = (t: number, ph = 0) => Math.sin((t + ph) * TAU);
export const add = (a: V3, b: V3): V3 => [a[0] + b[0], a[1] + b[1], a[2] + b[2]];
export const sub = (a: V3, b: V3): V3 => [a[0] - b[0], a[1] - b[1], a[2] - b[2]];
export const mul = (a: V3, k: number): V3 => [a[0] * k, a[1] * k, a[2] * k];
export const dot = (a: V3, b: V3) => a[0] * b[0] + a[1] * b[1] + a[2] * b[2];
export const cross = (a: V3, b: V3): V3 => [a[1] * b[2] - a[2] * b[1], a[2] * b[0] - a[0] * b[2], a[0] * b[1] - a[1] * b[0]];
export const len = (a: V3) => Math.hypot(a[0], a[1], a[2]);
export const norm = (a: V3): V3 => { const l = len(a) || 1e-9; return [a[0] / l, a[1] / l, a[2] / l]; };
export const lerp3 = (a: V3, b: V3, t: number): V3 => [mix(a[0], b[0], t), mix(a[1], b[1], t), mix(a[2], b[2], t)];

export const ident = (): M => Float64Array.of(1, 0, 0, 0, 0, 1, 0, 0, 0, 0, 1, 0);
export function mm(a: M, b: M): M {
  const o = new Float64Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 4; c++) o[r * 4 + c] = a[r * 4] * b[c] + a[r * 4 + 1] * b[4 + c] + a[r * 4 + 2] * b[8 + c] + (c === 3 ? a[r * 4 + 3] : 0);
  return o;
}
export const tr = (v: V3): M => Float64Array.of(1, 0, 0, v[0], 0, 1, 0, v[1], 0, 0, 1, v[2]);
/** pitch: + = nose up (forward is +Z), yaw: + = toward +X, roll: + = +X side goes up; degrees. Applied yaw·pitch·roll */
export function rot(p: number, y = 0, r = 0): M {
  const cp = Math.cos(-p * D), sp = Math.sin(-p * D), cy = Math.cos(y * D), sy = Math.sin(y * D), cr = Math.cos(r * D), sr = Math.sin(r * D);
  const Y = Float64Array.of(cy, 0, sy, 0, 0, 1, 0, 0, -sy, 0, cy, 0), P = Float64Array.of(1, 0, 0, 0, 0, cp, -sp, 0, 0, sp, cp, 0), R = Float64Array.of(cr, -sr, 0, 0, sr, cr, 0, 0, 0, 0, 1, 0);
  return mm(mm(Y, P), R);
}
export const ap = (m: M, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2] + m[3], m[4] * v[0] + m[5] * v[1] + m[6] * v[2] + m[7], m[8] * v[0] + m[9] * v[1] + m[10] * v[2] + m[11]];
export const dir = (m: M, v: V3): V3 => [m[0] * v[0] + m[1] * v[1] + m[2] * v[2], m[4] * v[0] + m[5] * v[1] + m[6] * v[2], m[8] * v[0] + m[9] * v[1] + m[10] * v[2]];
/** general inverse of the affine */
export function inv(m: M): M {
  const [a, b, c, , d, e, f, , g, h, i] = m;
  const A = e * i - f * h, B = f * g - d * i, C = d * h - e * g, det = a * A + b * B + c * C || 1e-12;
  const o = Float64Array.of(A / det, (c * h - b * i) / det, (b * f - c * e) / det, 0, B / det, (a * i - c * g) / det, (c * d - a * f) / det, 0, C / det, (b * g - a * h) / det, (a * e - b * d) / det, 0);
  const t = dir(o, [m[3], m[7], m[11]]); o[3] = -t[0]; o[7] = -t[1]; o[11] = -t[2]; return o;
}
/** rotation taking the frame (d0, pole0) onto (d1, pole1); poles are orthogonalised */
export function aim(d0: V3, p0: V3, d1: V3, p1: V3): M {
  const fr = (d: V3, p: V3) => { const z = norm(d); let x = cross(p, z); if (len(x) < 1e-6) x = cross([0.3, 0.9, 0.1], z); x = norm(x); return [x, cross(z, x), z]; };
  const a = fr(d0, p0), b = fr(d1, p1), o = new Float64Array(12);
  for (let r = 0; r < 3; r++) for (let c = 0; c < 3; c++) o[r * 4 + c] = b[0][r] * a[0][c] + b[1][r] * a[1][c] + b[2][r] * a[2][c];
  return o;
}
/** middle joint of a two-bone chain a→?→c with lengths l1, l2 bending toward pole */
export function knee(a: V3, c: V3, l1: number, l2: number, pole: V3): { k: V3; c: V3 } {
  let d = sub(c, a), L = len(d); const max = (l1 + l2) * 0.998, min = Math.abs(l1 - l2) * 1.02 + 1e-4;
  if (L > max) { d = mul(d, max / L); L = max; } else if (L < min) { d = mul(norm(d), min); L = min; }
  const u = norm(d), x = (l1 * l1 - l2 * l2 + L * L) / (2 * L), h = Math.sqrt(Math.max(0, l1 * l1 - x * x));
  let p = sub(pole, mul(u, dot(pole, u))); if (len(p) < 1e-6) p = [0, 1, 0]; p = norm(p);
  return { k: add(add(a, mul(u, x)), mul(p, h)), c: add(a, d) };
}
