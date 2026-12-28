// Plan of the Opera, in local metres: origin = middle of the facade line, +z toward Rishelievska / the visitor, +x to the visitor's right (east).
// Fitted to OSM way 28850133 and its 27 building:part volumes (max deviation 0.7 m; the real plan is mapped ~1.7° out of square).
import { Frame } from '@/systems/landmarks/kit';

/** world position of the local origin, metres */
export const OX = 8.756, OZ = 320.481, HEADING = 187.02;
/** floor of the terrace (terrain is flattened to this by data/terrain-edits/opera.json) */
export const GROUND = 44.9;
export const makeFrame = (y: number) => new Frame(OX, y, OZ, HEADING);

export const FRONT = 9.93;                    // half width of the straight frontispiece
export const PORT = 6.13, PORT_Z = 7.27, PORT_Z2 = 8.37;    // portico half width, wall front, column-pedestal front
export const ARC_CX = 1.7, ARC_CZ = -27.8, ARC_R = 28.2, ARC_A0 = 17 * Math.PI / 180, ARC_A1 = 89 * Math.PI / 180, ARC_BAYS = 8;
export const WING_X = 32.9, WING_Z0 = -27.5, WING_Z1 = -45.9;
export const PORCH_X = 37.95;
export const PORCH_PIERS = [-28.83, -34.1, -39.35, -44.6], PORCH_PW = 2.36;
export const FLANK_X = 25.5, BACK_Z = -78.35, RIS_X = 9.25, RIS_Z = -79.1;
export const HALL: [number, number][] = [[15.35, -46.9], [15.3, -28.5], [14.6, -23.5], [12.5, -19], [9.1, -15.5], [4.8, -13.4], [0, -12.6]];
export const TOWER_X = 16.7, TOWER_Z0 = -44.9, TOWER_Z1 = -67.4;
// levels
export const L1 = 0.9, S1 = 4.3, L2 = 4.6, S2 = 8.1, L3 = 9.0, S3 = 14.1, CORN = 15.5, PARA = 16.55, UP = 17.5;

export type P2 = [number, number];
export const arcPt = (k: number, r = ARC_R): P2 => { const a = ARC_A0 + (ARC_A1 - ARC_A0) * (k / ARC_BAYS); return [ARC_CX + Math.sin(a) * r, ARC_CZ + Math.cos(a) * r]; };
const mirror = (r: P2[]): P2[] => r.map(([x, z]) => [-x, z] as P2).reverse();
/** right half outline from the front to the back */
export function halfOutline(): P2[] {
  const o: P2[] = [[FRONT, 0]];
  for (let k = 0; k <= ARC_BAYS; k++) o.push(arcPt(k));
  o.push([WING_X, WING_Z0], [WING_X, WING_Z1], [FLANK_X, WING_Z1], [FLANK_X, BACK_Z], [RIS_X, BACK_Z], [RIS_X, RIS_Z]);
  return o;
}
/** closed footprint without the portico and the porches; walking toward -x along the front (mouldings outward) */
export function outline(): number[] { const h = halfOutline(); return [...h.slice().reverse(), ...mirror(h.slice().reverse())].flat(); }
export function outlineStyled(inset: number): number[] { // scaled inward version for roofs
  return offsetRing(outline(), -inset);
}
export function offsetRing(r: number[], d: number): number[] {
  const n = r.length / 2, out: number[] = []; let area = 0; for (let i = 0, j = n - 1; i < n; j = i++) area += r[j * 2] * r[i * 2 + 1] - r[i * 2] * r[j * 2 + 1];
  const s = area > 0 ? 1 : -1;
  for (let i = 0; i < n; i++) {
    const p = (i + n - 1) % n, q = (i + 1) % n; const e1 = [r[i * 2] - r[p * 2], r[i * 2 + 1] - r[p * 2 + 1]], e2 = [r[q * 2] - r[i * 2], r[q * 2 + 1] - r[i * 2 + 1]];
    const l1 = Math.hypot(e1[0], e1[1]) || 1, l2 = Math.hypot(e2[0], e2[1]) || 1; const a = [s * e1[1] / l1, -s * e1[0] / l1], b = [s * e2[1] / l2, -s * e2[0] / l2];
    const dd = Math.max(0.25, 1 + a[0] * b[0] + a[1] * b[1]); out.push(r[i * 2] + (a[0] + b[0]) / dd * d, r[i * 2 + 1] + (a[1] + b[1]) / dd * d);
  }
  return out;
}
/** horseshoe drum ring, dense */
export function hallRing(steps = 6, scale = 1): number[] {
  const half: P2[] = []; const H = HALL.map((p) => [...p] as P2);
  // catmull-rom through the mapped points
  const g = (i: number): P2 => i < 0 ? H[0] : i >= H.length ? [-H[2 * H.length - 2 - i][0], H[2 * H.length - 2 - i][1]] : H[i];
  for (let i = 0; i < H.length - 1; i++) for (let k = 0; k < steps; k++) {
    const t = k / steps, p0 = g(i - 1), p1 = g(i), p2 = g(i + 1), p3 = g(i + 2);
    if (i === 0) { half.push([p1[0] + (p2[0] - p1[0]) * t, p1[1] + (p2[1] - p1[1]) * t]); continue; }
    const f = (a: number, b: number, c: number, d: number) => 0.5 * (2 * b + (c - a) * t + (2 * a - 5 * b + 4 * c - d) * t * t + (3 * b - a - 3 * c + d) * t * t * t);
    half.push([f(i === 1 ? 15.32 : p0[0], p1[0], p2[0], p3[0]), f(i === 1 ? -33 : p0[1], p1[1], p2[1], p3[1])]);
  }
  half.push(H[H.length - 1]);
  const full = [...half, ...half.slice(0, -1).reverse().map(([x, z]) => [-x, z] as P2)];
  return full.flatMap(([x, z]) => [x * scale, -28 + (z + 28) * scale]);
}
