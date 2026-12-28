// BatchedMesh with the shadow rule of this layer: one scene object per material, culled per piece in the main view and in every cascade,
// and left out of cascades that are too coarse for it.
import * as THREE from 'three';
import type { MB } from './mesh';

/** cascade widths: c0 36 m, c1 124 m, c2 400 m, c3 1040 m */
export const CAST = { none: 0, c0: 60, c1: 200, c2: 500 };
export function makeBatch(name: string, mat: THREE.Material, instances: number, geos: Iterable<THREE.BufferGeometry>, cast: number): THREE.BatchedMesh {
  let nv = 0, ni = 0; for (const g of geos) { nv += g.attributes.position.count; ni += g.index?.count ?? 0; }
  const m = new THREE.BatchedMesh(Math.max(1, instances), Math.max(3, nv), Math.max(3, ni), mat), proto = THREE.BatchedMesh.prototype as any;
  m.name = name; m.sortObjects = false; m.frustumCulled = false; m.matrixAutoUpdate = false; m.receiveShadow = true; m.castShadow = cast > 0;
  m.onBeforeShadow = function (this: any, r: any, o: any, c: any, sc: any, g: any, dm: any, grp: any) {
    if (sc.right - sc.left > cast) { this._multiDrawCount = 0; return; }
    proto.onBeforeShadow.call(this, r, o, c, sc, g, dm, grp);
  } as any;
  return m;
}
export interface Piece { mb: MB; x: number; z: number; r: number }
/** cut merged geometry into square cells by triangle */
export function split(src: MB, cell: number, make: () => MB): Piece[] {
  const out = new Map<string, { p: Piece; remap: Map<string, Map<number, number>> }>();
  for (const [k, b] of src.bufs) for (let i = 0; i < b.i.length; i += 3) {
    const a = b.i[i] * 3, ix = Math.floor(b.p[a] / cell), iz = Math.floor(b.p[a + 2] / cell), key = ix + '_' + iz;
    let o = out.get(key); if (!o) out.set(key, (o = { p: { x: (ix + 0.5) * cell, z: (iz + 0.5) * cell, r: cell * 0.71, mb: make() }, remap: new Map() }));
    let rm = o.remap.get(k); if (!rm) o.remap.set(k, (rm = new Map())); o.p.mb.mat(k); const d = o.p.mb.bufs.get(k)!;
    for (let j = 0; j < 3; j++) { const v = b.i[i + j]; let n = rm.get(v); if (n === undefined) { n = d.p.length / 3; rm.set(v, n); for (let q = 0; q < 3; q++) { d.p.push(b.p[v * 3 + q]); d.n.push(b.n[v * 3 + q]); d.c.push(b.c[v * 3 + q]); } d.u.push(b.u[v * 2], b.u[v * 2 + 1]); } d.i.push(n); }
  }
  return [...out.values()].map((o) => o.p);
}
