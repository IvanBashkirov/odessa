// Paints the props texture array (16 tileable layers, albedo multiplier + alpha, and normal + roughness offset).
// Runs in the worker. Everything is white-based: vertex colour gives the paint. All noise is periodic so layers tile.
import { L, REP } from './geo';

export const TEX_SIZE = 512;
export const TEX_LAYERS = 16;

function hash(x: number, y: number, s: number) {
  let h = Math.imul(x | 0, 374761393) ^ Math.imul(y | 0, 668265263) ^ Math.imul(s | 0, 2147483647 ^ 0x5bd1e995);
  h = Math.imul(h ^ (h >>> 13), 1274126177); return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
/** periodic value noise, p cells per tile */
function vn(u: number, v: number, px: number, py: number, s: number) {
  const x = u * px, y = v * py, xi = Math.floor(x), yi = Math.floor(y);
  let fx = x - xi, fy = y - yi; fx = fx * fx * (3 - 2 * fx); fy = fy * fy * (3 - 2 * fy);
  const w = (a: number, p: number) => ((a % p) + p) % p;
  const x0 = w(xi, px), x1 = w(xi + 1, px), y0 = w(yi, py), y1 = w(yi + 1, py);
  const a = hash(x0, y0, s), b = hash(x1, y0, s), c = hash(x0, y1, s), d = hash(x1, y1, s);
  return (a + (b - a) * fx) * (1 - fy) + (c + (d - c) * fx) * fy;
}
function fbm(u: number, v: number, p: number, s: number, oct = 4, py = p) {
  let a = 0.5, t = 0, n = 0; for (let i = 0; i < oct; i++) { t += a * vn(u, v, p << i, py << i, s + i * 17); n += a; a *= 0.5; } return t / n;
}
const ss = (a: number, b: number, x: number) => { const t = Math.min(1, Math.max(0, (x - a) / (b - a))); return t * t * (3 - 2 * t); };

/** h in metres; r,g,b multipliers 0..1 (sRGB); a alpha; q roughness offset -1..1 */
interface P { h: number; r: number; g: number; b: number; a: number; q: number }
type Fn = (u: number, v: number, o: P) => void;
const grey = (o: P, k: number) => { o.r = o.g = o.b = k; };

function bricks(u: number, v: number, nx: number, ny: number, mu: number, mv: number, seed: number, wob: number) {
  v += (fbm(u, v, 8, seed + 3, 2) - 0.5) * wob; u += (fbm(u, v, 8, seed + 5, 2) - 0.5) * wob;
  const y = v * ny, row = Math.floor(y), fy = y - row;
  const x = u * nx + (((row % 2) + 2) % 2) * 0.5, col = Math.floor(x), fx = x - col;
  const e = Math.min(ss(0, mu, fx) * ss(0, mu, 1 - fx), ss(0, mv, fy) * ss(0, mv, 1 - fy));
  return { e, id: hash(((col % nx) + nx) % nx, ((row % ny) + ny) % ny, seed), fx, fy };
}

const fns: Record<number, Fn> = {
  [L.plain]: (u, v, o) => { const n = fbm(u, v, 5, 1, 4), b = vn(u, v, 6, 90, 5); grey(o, 0.93 + (n - 0.5) * 0.1 + (b - 0.5) * 0.03); o.h = n * 0.0015; },
  [L.concrete]: (u, v, o) => {
    const n = fbm(u, v, 4, 11, 5), f = fbm(u, v, 48, 12, 2), st = fbm(u, v, 9, 13, 3, 2);
    const pit = ss(0.8, 0.9, vn(u, v, 70, 70, 14)) * ss(0.4, 0.7, vn(u, v, 9, 9, 15));
    let k = 0.86 + (n - 0.5) * 0.24 + (f - 0.5) * 0.1 - pit * 0.12 - ss(0.55, 0.85, st) * 0.1;
    k = Math.min(1, k); o.r = k; o.g = k * 0.985; o.b = k * 0.955; o.h = n * 0.004 + f * 0.0012 - pit * 0.005; o.q = 0.05;
  },
  [L.limestone]: (u, v, o) => { // ракушняк: shelly porous sawn blocks, thick smeared mortar
    const b = bricks(u, v, 4, 8, 0.07, 0.12, 21, 0.012), sh = fbm(u, v, 40, 22, 3), pores = ss(0.62, 0.8, vn(u, v, 110, 110, 23)) * 0.7 + ss(0.7, 0.9, vn(u, v, 50, 40, 24)) * 0.6;
    const lam = vn(u, v, 6, 64, 25), m = 1 - b.e;
    const k = 0.8 + b.id * 0.16 + (sh - 0.5) * 0.16 + (lam - 0.5) * 0.08 - pores * 0.2;
    const mk = 0.8 + (sh - 0.5) * 0.12;
    o.r = k * (1 - m) + mk * m; o.g = (k * (0.975 + b.id * 0.02)) * (1 - m) + mk * 0.98 * m; o.b = k * (0.9 + b.id * 0.07) * (1 - m) + mk * 0.95 * m;
    o.h = b.e * (0.012 + b.id * 0.006) + sh * 0.005 - pores * 0.006; o.q = 0.08;
  },
  [L.brick]: (u, v, o) => {
    const b = bricks(u, v, 4, 13, 0.05, 0.14, 31, 0.006), n = fbm(u, v, 30, 32, 3), m = 1 - b.e, k = 0.74 + b.id * 0.24 + (n - 0.5) * 0.2;
    o.r = k * (1 - m) + 0.9 * m; o.g = k * (0.96 + b.id * 0.05) * (1 - m) + 1.0 * m; o.b = k * (1 - m) + 1.0 * m; o.h = b.e * 0.007 + n * 0.002;
  },
  [L.wood]: (u, v, o) => {
    const w = (fbm(u, v, 3, 41, 3) - 0.5) * 0.12, g = vn(u * 1, v + w, 3, 60, 42), f = vn(u, v + w, 6, 200, 43), c = ss(0.86, 0.95, vn(u, v, 4, 40, 44));
    const k = 0.84 + (g - 0.5) * 0.26 + (f - 0.5) * 0.14 - c * 0.3; o.r = k; o.g = k * 0.98; o.b = k * 0.95; o.h = g * 0.0025 + f * 0.0012 - c * 0.004;
  },
  [L.paint]: (u, v, o) => { // painted steel: brush strokes, a few chips with rust bleeding
    const n = fbm(u, v, 5, 51, 4), br = vn(u, v, 70, 7, 52), chip = 0.55 * ss(0.86, 0.9, fbm(u, v, 30, 53, 4) + (n - 0.5) * 0.4);
    const bleed = ss(0.66, 0.95, fbm(u, v, 22, 53, 4) + (vn(u, v, 40, 3, 54) - 0.5) * 0.25 + (n - 0.5) * 0.3) * 0.22;
    const k = 0.93 + (n - 0.5) * 0.12 + (br - 0.5) * 0.05;
    o.r = k * (1 - chip) * (1 - bleed * 0.35) + 0.62 * chip; o.g = k * (1 - chip) * (1 - bleed * 0.6) + 0.45 * chip; o.b = k * (1 - chip) * (1 - bleed * 0.8) + 0.36 * chip;
    o.h = br * 0.0008 - chip * 0.0012; o.q = chip * 0.35 - 0.05;
  },
  [L.corrugated]: (u, v, o) => { // профнастил: trapezoid ribs, 8 per metre
    const x = (u * 8) % 1, t = ss(0.08, 0.2, x) * (1 - ss(0.55, 0.67, x)), n = fbm(u, v, 5, 61, 4), d = vn(u, v, 24, 3, 62);
    const seam = ss(0.985, 1, u) ; const chip = 0.45 * ss(0.8, 0.88, fbm(u, v, 26, 63, 4));
    const k = 0.84 + t * 0.12 + (n - 0.5) * 0.12 + (d - 0.5) * 0.06 - seam * 0.3;
    o.r = k * (1 - chip) + 0.5 * chip; o.g = k * (1 - chip) + 0.34 * chip; o.b = k * (1 - chip) + 0.24 * chip; o.h = t * 0.02; o.q = chip * 0.3;
  },
  [L.chain]: (u, v, o) => { // рабица
    const a = Math.abs((((u + v) * 8) % 1) - 0.5), b = Math.abs((((u - v + 4) * 8) % 1) - 0.5), w = 0.075;
    const m = Math.max(1 - ss(w * 0.6, w * 1.4, a), 1 - ss(w * 0.6, w * 1.4, b)); o.a = m; grey(o, 0.85 + 0.15 * vn(u, v, 8, 8, 71)); o.h = m * 0.002;
  },
  [L.fabric]: (u, v, o) => { const n = fbm(u, v, 4, 81, 3), t = (vn(u, v, 128, 128, 82) - 0.5) * 0.08; grey(o, 0.95 + (n - 0.5) * 0.08 + t); o.h = t * 0.004 + n * 0.004; o.q = 0.1; },
  [L.granite]: (u, v, o) => { const s = vn(u, v, 120, 120, 91), s2 = vn(u, v, 64, 64, 92), n = fbm(u, v, 5, 93, 3); const k = 0.86 + (s - 0.5) * 0.3 + (s2 > 0.72 ? -0.2 : 0) + (n - 0.5) * 0.1; o.r = k; o.g = k * 0.97; o.b = k * 0.96; o.h = (s - 0.5) * 0.0008; },
  [L.rust]: (u, v, o) => { const n = fbm(u, v, 6, 101, 5), s = fbm(u, v, 24, 102, 3); const k = 0.72 + (n - 0.5) * 0.5 + (s - 0.5) * 0.25; o.r = k * 1.05; o.g = k * (0.8 + n * 0.2); o.b = k * (0.66 + n * 0.25); o.h = s * 0.002; o.q = 0.1; },
  [L.plaster]: (u, v, o) => { // lime-washed render. Whole: the fallen patches are geometry (barriers.ts `decay`), because a tile repeats
    const n = fbm(u, v, 3, 111, 5);
    const f = fbm(u, v, 30, 114, 3), stain = ss(0.5, 0.85, fbm(u, v, 14, 115, 3, 2)) * 0.12, k = 0.93 + (f - 0.5) * 0.1 + (n - 0.5) * 0.06 - stain * 0.6;
    o.r = k; o.g = k; o.b = k * 0.99; o.h = n * 0.006 + f * 0.003;
  },
  [L.slate]: (u, v, o) => { const x = u * 7, w = 0.5 + 0.5 * Math.cos(x * Math.PI * 2), n = fbm(u, v, 6, 121, 4), l = ss(0.62, 0.75, fbm(u, v, 9, 122, 4)); const k = 0.76 + w * 0.14 + (n - 0.5) * 0.2; o.r = k * (1 - l * 0.15); o.g = k * (1 - l * 0.04); o.b = k * (1 - l * 0.3); o.h = w * 0.025; },
  [L.pickets]: (u, v, o) => { const a = Math.abs(((u * 8) % 1) - 0.5), rail = Math.max(1 - ss(0.012, 0.02, Math.abs(v - 0.12)), 1 - ss(0.012, 0.02, Math.abs(v - 0.88))); const m = Math.max(1 - ss(0.07, 0.1, a), rail); o.a = m; grey(o, 0.95); },
  [L.po2]: (u, v, o) => { // far version of the diamond panel (4 × 2 m drawn into v 0..0.5, repeated twice)
    const x = u * 9, y = ((v * 2) % 1) * 5; const r = (cx: number, cy: number) => 1 - (Math.abs(x - cx) + Math.abs(y - cy)) * 2;
    let h = 0; const xi = Math.floor(x), yi = Math.floor(y); for (let j = -1; j <= 1; j++) for (let i = -1; i <= 1; i++) { h = Math.max(h, r(xi + i + 0.5, yi + j + 0.5), r(xi + i, yi + j)); }
    const edge = ss(0.03, 0.05, u) * ss(0.03, 0.05, 1 - u) * ss(0.2, 0.3, y) * ss(0.2, 0.3, 5 - y), n = fbm(u, v, 6, 141, 5), st = ss(0.5, 0.9, fbm(u, v, 24, 142, 3, 2));
    const k = 0.84 + (n - 0.5) * 0.24 - st * 0.14; o.r = k; o.g = k * 0.985; o.b = k * 0.955; o.h = h * edge * 0.06 + (1 - edge) * 0.05;
  },
  [L.melon]: (u, v, o) => { const w = (fbm(u, v, 5, 151, 3) - 0.5) * 0.1, s = Math.abs((((u + w) * 5) % 1 + 1) % 1 - 0.5) * 2, d = ss(0.42, 0.6, s + (vn(u, v, 40, 40, 152) - 0.5) * 0.35); o.r = 0.34 + d * 0.5; o.g = 0.5 + d * 0.48; o.b = 0.3 + d * 0.3; o.q = -0.4; o.h = 0; },
};

export function paintLayers(from: number, to: number): { albedo: Uint8Array<ArrayBuffer>; nrm: Uint8Array<ArrayBuffer> } {
  const S = TEX_SIZE, N = S * S, albedo = new Uint8Array(N * 4 * (to - from)), nrm = new Uint8Array(N * 4 * (to - from));
  const h = new Float32Array(N), q = new Float32Array(N), o: P = { h: 0, r: 1, g: 1, b: 1, a: 1, q: 0 };
  for (let l = from; l < to; l++) {
    const fn = fns[l], base = (l - from) * N * 4;
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      o.h = 0; o.a = 1; o.q = 0; fn((x + 0.5) / S, (y + 0.5) / S, o);
      const i = y * S + x, k = base + i * 4; h[i] = o.h; q[i] = o.q;
      albedo[k] = Math.max(0, Math.min(255, o.r * 255)); albedo[k + 1] = Math.max(0, Math.min(255, o.g * 255)); albedo[k + 2] = Math.max(0, Math.min(255, o.b * 255)); albedo[k + 3] = Math.max(0, Math.min(255, o.a * 255));
    }
    const px = REP[l] / S; // metres per texel
    for (let y = 0; y < S; y++) for (let x = 0; x < S; x++) {
      const dx = (h[y * S + ((x + 1) % S)] - h[y * S + ((x + S - 1) % S)]) / (2 * px), dy = (h[((y + 1) % S) * S + x] - h[((y + S - 1) % S) * S + x]) / (2 * px);
      const n = Math.hypot(dx, dy, 1), k = base + (y * S + x) * 4;
      nrm[k] = (-dx / n * 0.5 + 0.5) * 255; nrm[k + 1] = (-dy / n * 0.5 + 0.5) * 255; nrm[k + 2] = (1 / n * 0.5 + 0.5) * 255; nrm[k + 3] = (q[y * S + x] * 0.5 + 0.5) * 255;
    }
  }
  return { albedo, nrm };
}
