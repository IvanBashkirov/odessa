import type { G } from '../geo';
import { L } from '../geo';
export interface FountainRec { x: number; y: number; z: number; r: number; s: number }
/** Kinds of water in the glass mesh, told apart by fx (material.ts): still surface, falling curtain, jet, splash. */
const SURF = 0.1, FALL = 0.35, JET = 0.6, SPLASH = 0.9, TAU = Math.PI * 2;
/** Round granite basin, a bowl on a stem when large enough, curtain, jets. All water is in the chunk's glass mesh (no extra draw), sorted back to front by hand: surface, splash, curtain, jets. */
export function fountain(g: G, f: FountainRec, lod: number) {
  const n = lod ? 16 : 32, r = Math.max(1.2, Math.min(9, f.r)), k = f.s % 3, stone = ['#B7AC9C', '#8A5048', '#9A948A'][k], W = 0.43; g.aoH = 0; g.push().move(f.x, f.y, f.z);
  g.mat(L.granite, stone, 0.5); g.lathe([[r + 0.12, -0.3], [r + 0.12, 0.12], [r + 0.02, 0.18], [r, 0.42], [r + 0.1, 0.48], [r + 0.1, 0.56], [r - 0.28, 0.56], [r - 0.3, 0.1]], n, { sh: [0.6, 0.8, 0.9, 0.9, 1, 1, 1, 0.6] });
  if (lod) { g.mat(L.plain, '#3E6468', 0.12); g.push().move(0, W, 0); g.lathe([[r - 0.28, 0], [0, 0.001]], n); g.pop(); } else { g.mat(L.granite, '#4C6A68', 0.8); g.push().move(0, 0.12, 0); g.lathe([[r - 0.29, 0], [0, 0.001]], n); g.pop(); }
  const bowl = r > 2, h = Math.min(1.9, 0.7 + r * 0.25), br = r * 0.36, r0 = br + 0.05, land = br + 0.33;
  if (bowl) { g.mat(L.granite, stone, 0.5); g.lathe([[0.42, 0.1], [0.42, 0.3], [0.3, 0.6], [0.2, h * 0.7], [0.3, h - 0.18], [br, h], [br + 0.03, h + 0.08], [br - 0.12, h + 0.06], [0, h - 0.04]], n, { smooth: false }); }
  if (!lod) {
    const water = (c: string, rough: number, a: number) => g.st({ l: L.plain, c, r: rough, to: 'glass', a });
    /** u = distance outward from the ring where the water lands */
    const surface = (rad: number, y: number, ring: number) => { water('#33595B', 0.06, 0.85); const m = 48, c = g.v(0, y, 0, 0, 1, 0, -ring, 0, 1, SURF), I = Array.from({ length: m }, (_, i) => { const a = (i / m) * TAU; return g.v(Math.cos(a) * rad, y, Math.sin(a) * rad, 0, 1, 0, rad - ring, 0, 1, SURF); }); for (let i = 0; i < m; i++) g.tri(c, I[(i + 1) % m], I[i]); };
    /** surface of revolution seen from both sides; u = metres along the rim, v = 0..1 down (across) */
    const band = (P: (t: number) => [number, number], nv: number, sway: number, up: boolean, cx = 0, cz = 0, m = 40) => { const ids: number[] = [], len = P(0)[0] * TAU; for (let j = 0; j <= nv; j++) for (let i = 0; i <= m; i++) { const a = (i / m) * TAU, [q, y] = P(j / nv), c = Math.cos(a), s = Math.sin(a); ids.push(g.v(cx + c * q, y, cz + s * q, up ? 0 : c, up ? 1 : 0.15, up ? 0 : s, (i / m) * len, j / nv, 1, sway)); } for (let j = 0; j < nv; j++) for (let i = 0; i < m; i++) { const A = ids[j * (m + 1) + i], B = ids[j * (m + 1) + i + 1], C = ids[(j + 1) * (m + 1) + i + 1], D = ids[(j + 1) * (m + 1) + i]; g.tri(A, B, C); g.tri(A, C, D); g.tri(A, C, B); g.tri(A, D, C); } };
    const foam = (x: number, z: number, y: number, q: number) => { water('#EDF5F4', 0.6, 0.8); band((t) => [q * (0.25 + 0.75 * t), y], 1, SPLASH, true, x, z, 10); };
    /** thin arc of water; the shader turns it towards the camera (the normal carries the tangent) */
    const jet = (a: number, from: number, reach: number, y0: number, y1: number, top: number) => { water('#EDF5F4', 0.25, 0.8); const m = 12, c = Math.cos(a), s = Math.sin(a), I: number[] = []; for (let i = 0; i <= m; i++) { const t = i / m, d = from + reach * t, y = y0 + (y1 - y0) * t + 4 * top * t * (1 - t), dy = y1 - y0 + 4 * top * (1 - 2 * t); for (const u of [0, 1]) I.push(g.v(c * d, y, s * d, c * reach, dy, s * reach, u, t, 1, JET)); } for (let i = 0; i < m; i++) { const A = I[i * 2], B = I[i * 2 + 1], C = I[i * 2 + 3], D = I[i * 2 + 2]; g.tri(A, B, C); g.tri(A, C, D); g.tri(A, C, B); g.tri(A, D, C); } };
    surface(r - 0.29, W, bowl ? land : 0.42);
    if (bowl) {
      water('#EDF5F4', 0.6, 0.8); band((t) => [land - 0.2 + t * 0.5, W + 0.012], 1, SPLASH, true); band((t) => [land - 0.03 + t * 0.12, W + t * 0.14], 1, SPLASH, false);
      surface(br - 0.1, h + 0.062, 0.3); water('#E8F2F2', 0.25, 0.8); band((t) => [r0 + (land - r0) * Math.sqrt(t), h + 0.08 - (h + 0.08 - W) * t], 8, FALL, false);
      const q = Math.min(0.34, br * 0.45); for (let i = 0; i < 6; i++) jet((i / 6) * TAU + 0.3, 0.02, q, h + 0.06, h + 0.06, 0.55); jet(0, 0, 0.05, h + 0.06, h + 0.06, 0.95);
      if (r > 2.6) for (let i = 0; i < 10; i++) { const a = ((i + 0.5) / 10) * TAU, d = land + 0.42; if (d > r * 0.74) break; foam(Math.cos(a) * d, Math.sin(a) * d, W + 0.014, 0.16); jet(a, r * 0.86, d - r * 0.86, W, W, 0.9); }
    } else { for (let i = 0; i < 6; i++) { const a = (i / 6) * TAU; foam(Math.cos(a) * 0.45, Math.sin(a) * 0.45, W + 0.012, 0.13); } for (let i = 0; i < 6; i++) jet((i / 6) * TAU, 0.03, 0.42, W, W, 1.05); jet(0, 0, 0.05, W, W, 1.4); }
  }
  g.pop();
}
