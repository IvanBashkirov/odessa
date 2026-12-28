// Paving strips between the footway and the facade (public/data/buildings/a): part of the chunk's own mesh, no extra objects.
import { APRON_LIFT, APRON_MATS, type Apron } from './format';
import { LY, type Mat, type V3 } from './kit/buf';

/** the tint the roads layer gives the same paving (roads/mesh.ts TINT), as sRGB */
const MATS: Mat[] = APRON_MATS.map((l) => ({ l: LY[l], c: l === 'paving_tiles' ? [0.73, 0.71, 0.667] : [1, 1, 1], w: 0, g: 0 }));
/** points across the strip: wall foot, middle, footway edge */
export const ROWS = 3;
/** x, z of every ground sample, tile-local metres: section by section, wall first */
export function samples(a: Apron, fn: (x: number, z: number) => void) { const nx = a.n[0] / 1000, nz = a.n[1] / 1000; for (let i = 0; i < a.p.length; i += 3) for (let r = 0; r < ROWS; r++) { const d = r === 0 ? -0.06 : (a.p[i + 2] / 100) * (r / (ROWS - 1)); fn(a.p[i] / 100 + nx * d, a.p[i + 1] / 100 + nz * d); } }
export function buildAprons(list: Apron[], ground: ArrayLike<number>, ox: number, oz: number, quad: (a: V3, b: V3, c: V3, d: V3, m: Mat, uv: [number, number, number, number, number, number, number, number], ao: [number, number, number, number]) => void) {
  let g = 0; for (const a of list) { const P: V3[] = [], D: number[] = []; samples(a, (x, z) => P.push([x + ox, ground[g++] + APRON_LIFT, z + oz])); let s = 0; const n = P.length / ROWS; for (let i = 0; i < n; i++) { if (i) s += Math.hypot(P[i * ROWS][0] - P[(i - 1) * ROWS][0], P[i * ROWS][2] - P[(i - 1) * ROWS][2]); D.push(s); }
    for (let i = 0; i + 1 < n; i++) for (let r = 0; r + 1 < ROWS; r++) { const w0 = a.p[i * 3 + 2] / 100, w1 = a.p[i * 3 + 5] / 100, t0 = r / (ROWS - 1), t1 = (r + 1) / (ROWS - 1), A = P[i * ROWS + r], B = P[(i + 1) * ROWS + r], C = P[(i + 1) * ROWS + r + 1], E = P[i * ROWS + r + 1]; const k0 = r ? 1 : 0.62; /* A, B along the wall, C, E along the footway: this order faces up */ quad(A, B, C, E, MATS[a.m], [w0 * t0, D[i], w1 * t0, D[i + 1], w1 * t1, D[i + 1], w0 * t1, D[i]], [k0, k0, 1, 1]); } }
}
