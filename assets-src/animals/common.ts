// Shared sculpting helpers: SDF → decimated, skinned, coloured vertex buffers.
import { meshSDF, decimate, clamp, type F, type Raw } from '../characters/sdf';
import { inv, ap, dir, type M, type V3 } from '../../src/systems/animals/math';

/** surface ids understood by src/systems/animals/material.ts */
export const MAT = { coat: 0, eye: 1, nose: 2, inner: 3, whisker: 4, plain: 5, tag: 6, wing: 7 } as const;
export interface Geo { name: string; pos: number[]; nor: number[]; /** rgb tint, a = AO */ col: number[]; si: number[]; sw: number[]; /** mat, head weight, eye lid offset (signed), spare */ misc: number[]; idx: number[]; lod: number; species: string }
export const newGeo = (species: string, name: string, lod: number): Geo => ({ species, name, lod, pos: [], nor: [], col: [], si: [], sw: [], misc: [], idx: [] });
export type Weights = (x: number, y: number, z: number) => [number, number][];
export interface Paint { mat: number; col: V3 }

export function top4(w: [number, number][]) {
  w = w.filter((q) => q[1] > 0.004).sort((a, b) => b[1] - a[1]).slice(0, 4); const s = w.reduce((a, q) => a + q[1], 0) || 1; const si = [0, 0, 0, 0], sw = [0, 0, 0, 0]; let t = 0;
  w.forEach(([b, v], i) => { si[i] = b; sw[i] = Math.round((v / s) * 255); t += sw[i]; }); sw[0] += 255 - t; return { si, sw };
}
export function skinAt(m: M[], si: number[], sw: number[]): M { const o = new Float64Array(12); for (let k = 0; k < 4; k++) if (sw[k]) for (let c = 0; c < 12; c++) o[c] += (m[si[k]][c] * sw[k]) / 255; return o; }
/** ambient occlusion of a point from an SDF */
export function occ(f: F, x: number, y: number, z: number, n: V3, s: number) { let a = 0, t = 0; for (const [h, w] of [[0.15, 0.7], [0.4, 1], [0.9, 1], [1.8, 0.8]]) { const d = h * s; a += w * clamp(f(x + n[0] * d, y + n[1] * d, z + n[2] * d) / d); t += w; } return clamp(0.22 + 0.82 * (a / t)); }
export interface SculptOpts { f: F; lo: V3; hi: V3; h: number; tris: number; zones?: { in: (x: number, y: number, z: number) => boolean; tris: number }[]; weights: Weights; paint?: (x: number, y: number, z: number, n: V3) => Paint; head?: (x: number, y: number, z: number) => number; ao: number; aoF?: F; /** posed sculpt: matrices bind → pose; the mesh is written back to bind space */ pose?: M[]; bindOf?: (x: number, y: number, z: number) => { w: [number, number][] } }
export function sculpt(g: Geo, o: SculptOpts) {
  const m = decimate(meshSDF(o.f, o.lo, o.hi, o.h), o.tris, o.zones); addRaw(g, m, o); return m;
}
export function addRaw(g: Geo, m: Raw, o: Omit<SculptOpts, 'lo' | 'hi' | 'h' | 'tris'>) {
  const base = g.pos.length / 3, n = m.pos.length / 3;
  for (let i = 0; i < n; i++) {
    let p: V3 = [m.pos[i * 3], m.pos[i * 3 + 1], m.pos[i * 3 + 2]], q: V3 = [m.nor[i * 3], m.nor[i * 3 + 1], m.nor[i * 3 + 2]]; const ao = occ(o.aoF ?? o.f, p[0], p[1], p[2], q, o.ao);
    const { si, sw } = top4(o.bindOf ? o.bindOf(...p).w : o.weights(...p));
    if (o.pose) { const I = inv(skinAt(o.pose, si, sw)); p = ap(I, p); q = dir(I, q); const l = Math.hypot(...q) || 1; q = [q[0] / l, q[1] / l, q[2] / l]; }
    const pt = o.paint?.(p[0], p[1], p[2], q) ?? { mat: MAT.coat, col: [1, 1, 1] as V3 };
    g.pos.push(...p); g.nor.push(...q); g.col.push(...pt.col.map((v) => Math.round(clamp(v) * 255)), Math.round(ao * 255)); g.si.push(...si); g.sw.push(...sw); g.misc.push(pt.mat, Math.round(clamp(o.head?.(...p) ?? 0) * 255), 128, 0);
  }
  for (const v of m.idx) g.idx.push(base + v);
}
/** a hand-made vertex */
export function vert(g: Geo, p: V3, n: V3, col: V3, ao: number, w: [number, number][], mat: number, head = 0, lid = 0) { const { si, sw } = top4(w); g.pos.push(...p); g.nor.push(...n); g.col.push(...col.map((v) => Math.round(clamp(v) * 255)), Math.round(ao * 255)); g.si.push(...si); g.sw.push(...sw); g.misc.push(mat, Math.round(clamp(head) * 255), Math.round(clamp(lid / 0.02, -1, 1) * 127) + 128, 0); return g.pos.length / 3 - 1; }
