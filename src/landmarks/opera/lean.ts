// The Opera from across the square: the same drawing (building.ts) made with a thriftier chisel, so nothing shifts when the two swap.
// Beyond ~35 m a centimetre is less than half a pixel: small blocks keep only the faces that show, turned work gets fewer sides,
// columns and balusters are plain, the figures come from opera-sculpture-mid.glb. The same shell casts the building's shadow at every distance.
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { Mason, landmarkMaterial, type Frame } from '@/systems/landmarks/kit';
import { C, warmGlass, type Spots } from './facade';

const SAME: Record<string, string> = { brass: 'gold', bronze: 'iron', wood: 'paint', granite: 'stone' }; // told apart by colour alone at this distance
export class Lean extends Mason {
  /** finished stretches as typed arrays, by material: joining those is a memory copy, not a loop over every vertex */
  parts = new Map<string, THREE.BufferGeometry[]>();
  take(ctx: GameContext) { warmGlass(this); for (const name of this['buckets'].keys()) { const g = this.bucketGeometry(name, landmarkMaterial(ctx, name).repeat); if (!g) continue; const l = this.parts.get(name); if (l) l.push(g); else this.parts.set(name, [g]); } this['buckets'].clear(); super.mat('stone'); }
  override mat(name: string, color?: THREE.ColorRepresentation): this { return super.mat(SAME[name] ?? name, color); }
  override box(x0: number, y0: number, z0: number, x1: number, y1: number, z1: number, skip = 'b'): this {
    const a = Math.abs(x1 - x0), h = Math.abs(y1 - y0), d = Math.abs(z1 - z0);
    if (d <= 0.12 && d <= a && d <= h) return super.box(x0, y0, z0, x1, y1, z1, 'tbnwe');          // glazing bars, panels
    if (a < 0.6 && h < 0.4 && d < 0.6) return super.box(x0, y0, z0, x1, y1, z1, a < 0.3 ? 'tnwe' : 'tn'); // dentils; modillions keep their sides
    return super.box(x0, y0, z0, x1, y1, z1, skip);
  }
  override block(cx: number, y0: number, cz: number, w: number, h: number, d: number, _bevel = 0, bottom = false): this { return super.box(cx - w / 2, y0, cz - d / 2, cx + w / 2, y0 + h, cz + d / 2, bottom ? '' : 'b'); }
  override lathe(p: [number, number][], segs = 24, o: Parameters<Mason['lathe']>[2] = {}): this {
    let r = 0; for (const q of p) r = Math.max(r, q[0]); const full = r > 1.5 ? 28 : r > 0.5 ? 12 : r > 0.15 ? 7 : 5;
    return super.lathe(p, Math.min(segs, o.phi0 === undefined ? full : Math.max(5, full >> 1)), o);
  }
  override tube(p: [number, number, number][], r: number | number[], segs = 8, _caps = true): this { return super.tube(p, r, Math.min(3, segs), false); }
  override ellipsoid(cx: number, cy: number, cz: number, rx: number, ry: number, rz: number, _s = 12, _r = 8): this { return super.ellipsoid(cx, cy, cz, rx, ry, rz, 8, 5); }
}

/** columns, balusters and urns, plain */
export function* leanParts(b: Lean, sp: Spots): Generator<void> {
  b.mat('stone', C.trim); const turn = (p: [number, number][], n: number) => Mason.prototype.lathe.call(b, p, n); let k = 0;
  const each = (ms: THREE.Matrix4[], every: number, fn: () => void) => (function* () { for (const m of ms) { b.at(m, fn); if (!(++k % every)) yield; } })();
  b.color(0xe6dbc0); yield* each(sp.tuscan, 24, () => { b.box(-0.3, 0, -0.3, 0.3, 0.12, 0.3); turn([[0.27, 0.12], [0.22, 0.22], [0.185, 2.55], [0.27, 2.68]], 8); b.box(-0.29, 2.68, -0.29, 0.29, 2.8, 0.29, 't'); });
  b.color(C.trim); yield* each(sp.ionic, 24, () => { b.box(-0.31, 0, -0.31, 0.31, 0.09, 0.31); turn([[0.29, 0.09], [0.23, 0.27], [0.222, 2.6], [0.195, 4.02]], 8); b.box(-0.36, 3.97, -0.24, 0.36, 4.2, 0.24, 't'); b.box(-0.28, 4.2, -0.26, 0.28, 4.25, 0.26, 't'); });
  yield* each(sp.corinthian, 4, () => { b.box(-0.5, 0, -0.5, 0.5, 0.2, 0.5); turn([[0.49, 0.2], [0.37, 0.42], [0.36, 2.4], [0.31, 6.05], [0.35, 6.12], [0.36, 6.45], [0.52, 6.78]], 14); b.box(-0.5, 6.78, -0.5, 0.5, 6.9, 0.5, 't'); });
  yield* each(sp.baluster, 60, () => turn([[0.072, 0], [0.05, 0.1], [0.08, 0.28], [0.04, 0.57], [0.075, 0.7]], 3));
  yield* each(sp.urn, 12, () => turn([[0.3, 0], [0.24, 0.14], [0.1, 0.3], [0.36, 0.62], [0.4, 0.82], [0.24, 1.0], [0.3, 1.1], [0.1, 1.3], [0, 1.52]], 8));
}

/** All figures as one mesh: they never move and are always seen together from here. */
export function leanFigures(src: Map<string, THREE.BufferGeometry>, sp: Spots, mat: THREE.Material, low = false): THREE.Mesh | null {
  const geos = { get: (n: string) => src.get(low ? n + '_l' : n) };
  let nv = 0, ni = 0; for (const [n, ms] of sp.sculpt) { const g = geos.get(n); if (g) { nv += g.attributes.position.count * ms.length; ni += g.index!.count * ms.length; } } if (!nv) return null;
  const P = new Float32Array(nv * 3), N = new Float32Array(nv * 3), K = new Float32Array(nv * 3), I = new Uint32Array(ni), v = new THREE.Vector3(), nm = new THREE.Matrix3(); let a = 0, b = 0;
  for (const [n, ms] of sp.sculpt) { const g = geos.get(n); if (!g) continue; const p = g.attributes.position, q = g.attributes.normal, c = g.attributes.color, ix = g.index!;
    for (const m of ms) { nm.getNormalMatrix(m); const flip = m.determinant() < 0;
      for (let i = 0; i < p.count; i++) { v.fromBufferAttribute(p, i).applyMatrix4(m).toArray(P, (a + i) * 3); v.fromBufferAttribute(q, i).applyMatrix3(nm).normalize().toArray(N, (a + i) * 3); v.fromBufferAttribute(c, i).toArray(K, (a + i) * 3); }
      for (let i = 0; i < ix.count; i += 3) { I[b++] = a + ix.getX(i); I[b++] = a + ix.getX(i + (flip ? 2 : 1)); I[b++] = a + ix.getX(i + (flip ? 1 : 2)); }
      a += p.count; } }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.BufferAttribute(P, 3)); g.setAttribute('normal', new THREE.BufferAttribute(N, 3)); g.setAttribute('color', new THREE.BufferAttribute(K, 3)); g.setIndex(new THREE.BufferAttribute(I, 1)); g.computeBoundingSphere();
  const o = new THREE.Mesh(g, mat); o.name = 'figures'; return o;
}

/** One mesh per material, one material per step. */
export function* leanMeshes(ctx: GameContext, b: Lean, f: Frame): Generator<void, THREE.Group> {
  const o = new THREE.Group(); f.matrix.decompose(o.position, o.quaternion, o.scale);
  b.take(ctx);
  for (const [name, l] of b.parts) { yield; const g = new THREE.BufferGeometry(), nv = l.reduce((a, q) => a + q.attributes.position.count, 0), ni = l.reduce((a, q) => a + q.index!.count, 0);
    for (const [k, w] of [['position', 3], ['normal', 3], ['uv', 2], ['color', 3]] as const) { const A = new Float32Array(nv * w); let at = 0; for (const q of l) { A.set(q.attributes[k].array as Float32Array, at); at += q.attributes[k].array.length; } g.setAttribute(k, new THREE.BufferAttribute(A, w)); }
    const I = new Uint32Array(ni); let v = 0, i = 0; for (const q of l) { const ix = q.index!.array; for (let j = 0; j < ix.length; j++) I[i++] = ix[j] + v; v += q.attributes.position.count; } g.setIndex(new THREE.BufferAttribute(I, 1));
    const box = new THREE.Box3(); for (const q of l) box.union(q.boundingBox!); g.boundingBox = box; g.boundingSphere = box.getBoundingSphere(new THREE.Sphere());
    const m = new THREE.Mesh(g, landmarkMaterial(ctx, name).mat); m.name = 'opera-mid:' + name; m.receiveShadow = true; o.add(m); }
  return o;
}
/** Shadow stand-ins that share the shell's vertices; the loader welds them and throws them away. */
export function casters(o: THREE.Group): THREE.Group {
  const s = new THREE.Group(); s.position.copy(o.position); s.quaternion.copy(o.quaternion); s.userData.shadow = 'proxy';
  for (const c of o.children as THREE.Mesh[]) { if (!/stone|plaster|tin|figures/.test(c.name)) continue; const g = new THREE.BufferGeometry(); g.setAttribute('position', c.geometry.attributes.position); g.setIndex(c.geometry.index); const m = new THREE.Mesh(g, c.material); m.name = 'opera-shade'; m.castShadow = true; s.add(m); }
  return s;
}
