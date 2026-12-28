// Boulders and tetrapods: instanced, only the nearest ones are kept in the buffers.
import * as THREE from 'three';
import { mulberry32 } from '@/shared/rng';
import type { CoastMaterials } from './materials';
import { fittingModels, type Boulder, type Fitting } from './structures';
import { CAST, makeBatch } from './batch';

function boulderGeo(seed: number, detail: number): THREE.BufferGeometry {
  const g = new THREE.IcosahedronGeometry(0.62, detail), p = g.attributes.position as THREE.BufferAttribute, r = mulberry32(seed);
  const planes = Array.from({ length: 9 }, () => { const v = new THREE.Vector3(r() - 0.5, (r() - 0.5) * 0.9, r() - 0.5).normalize(); return { v, d: 0.36 + r() * 0.17 }; }), q = new THREE.Vector3();
  const sx = 1 + r() * 0.35, sy = 0.68 + r() * 0.2;
  for (let i = 0; i < p.count; i++) { q.fromBufferAttribute(p, i); for (const { v, d } of planes) { const k = q.dot(v) - d; if (k > 0) q.addScaledVector(v, -k); } p.setXYZ(i, q.x * sx, q.y * sy, q.z); }
  g.computeVertexNormals(); // soft facets: half face normal, half radial
  const nn = g.attributes.normal as THREE.BufferAttribute, nv = new THREE.Vector3();
  for (let i = 0; i < p.count; i++) { nv.fromBufferAttribute(nn, i); q.fromBufferAttribute(p, i); q.y *= 1.6; nv.lerp(q.normalize(), 0.35).normalize(); nn.setXYZ(i, nv.x, nv.y, nv.z); }
  return finish(g, [0xd6cab0, 0xc4baa6, 0xccb994][seed % 3], 0.62);
}
function tetraGeo(): THREE.BufferGeometry {
  // four blunt legs of a tetrapod
  const dirs = [new THREE.Vector3(0, 1, 0), ...[0, 1, 2].map((i) => new THREE.Vector3(Math.cos(i * 2.0944) * 0.943, -0.333, Math.sin(i * 2.0944) * 0.943))], pos: number[] = [], nor: number[] = [], q = new THREE.Quaternion(), up = new THREE.Vector3(0, 1, 0), v = new THREE.Vector3(), n = new THREE.Vector3(), S = 7;
  const push = (a: number[], N: THREE.Vector3) => { pos.push(...a); nor.push(N.x, N.y, N.z); };
  for (const d of dirs) {
    q.setFromUnitVectors(up, d); const P = (i: number, r: number, y: number) => { const t = (i / S) * Math.PI * 2; v.set(Math.cos(t) * r, y, Math.sin(t) * r).applyQuaternion(q); return [v.x, v.y, v.z]; }, N = (i: number) => { const t = (i / S) * Math.PI * 2; return n.set(Math.cos(t), 0.15, Math.sin(t)).applyQuaternion(q).normalize().clone(); };
    for (let i = 0; i < S; i++) { const a = P(i, 0.36, 0), b = P(i + 1, 0.36, 0), c = P(i + 1, 0.23, 0.92), e = P(i, 0.23, 0.92), t = v.set(0, 0.95, 0).applyQuaternion(q).toArray(); push(a, N(i)); push(e, N(i)); push(b, N(i + 1)); push(b, N(i + 1)); push(e, N(i)); push(c, N(i + 1)); push(e, d); push(t, d); push(c, d); }
  }
  const g = new THREE.BufferGeometry(); g.setAttribute('position', new THREE.Float32BufferAttribute(pos, 3)); g.setAttribute('normal', new THREE.Float32BufferAttribute(nor, 3)); return finish(g, 0xb0aa9b, 0.5);
}
function finish(g: THREE.BufferGeometry, hex: number, ao: number) {
  const p = g.attributes.position as THREE.BufferAttribute, c = new THREE.Color(hex), col: number[] = [], uv: number[] = [];
  for (let i = 0; i < p.count; i++) { const k = ao + (1 - ao) * Math.min(1, Math.max(0, p.getY(i) / 0.5 + 0.55)); col.push(c.r * k, c.g * k, c.b * k); uv.push((p.getX(i) + p.getY(i) * 0.7) * 0.5, (p.getZ(i) + p.getY(i) * 0.7) * 0.5); }
  if (!g.index) for (let i = 0; i < p.count; i += 3) { // per-face box mapping: no stretched streaks
    const a = new THREE.Vector3().fromBufferAttribute(p, i), n = new THREE.Vector3().fromBufferAttribute(p, i + 1).sub(a).cross(new THREE.Vector3().fromBufferAttribute(p, i + 2).sub(a)), ax = Math.abs(n.x), ay = Math.abs(n.y), az = Math.abs(n.z);
    for (let j = i; j < i + 3; j++) { const u = ax > ay && ax > az ? p.getZ(j) : p.getX(j), w = ay >= ax && ay >= az ? p.getZ(j) : p.getY(j); uv[j * 2] = u * 0.6; uv[j * 2 + 1] = w * 0.6; }
  }
  g.setAttribute('color', new THREE.Float32BufferAttribute(col, 3)); g.setAttribute('uv', new THREE.Float32BufferAttribute(uv, 2)); return g;
}

const MAXB = 330, MAXT = 170;
export class StoneField {
  mesh: THREE.BatchedMesh | null = null; private b: Boulder[] = []; private t: Boulder[] = []; private geo: number[][] = []; private mats: CoastMaterials; private shown = 0;
  constructor(mats: CoastMaterials) { this.mats = mats; }
  set(b: Boulder[], t: Boulder[]) {
    this.b = b; this.t = t; if (this.mesh) return;
    const g = [0, 1, 2].map((v) => [2, 1, 0].map((d) => boulderGeo(31 + v * 7, d))).concat([[tetraGeo()]]);
    this.mesh = makeBatch('coast-stones', this.mats.get('concrete').mat, MAXB + MAXT, g.flat(), CAST.c1);
    this.geo = g.map((l) => l.map((x) => this.mesh!.addGeometry(x))); for (let i = 0; i < MAXB + MAXT; i++) { this.mesh.addInstance(this.geo[0][0]); this.mesh.setVisibleAt(i, false); }
  }
  refresh(x: number, z: number, scale: number) {
    const m = this.mesh; if (!m) return; const M = new THREE.Matrix4(), q = new THREE.Quaternion(), e = new THREE.Euler(), p = new THREE.Vector3(), s = new THREE.Vector3(); let n = 0;
    const put = (src: Boulder[], R: number, max: number, tetra: boolean) => {
      const near: { b: Boulder; d: number }[] = []; for (const b of src) { const d = Math.hypot(b.x - x, b.z - z); if (d < R) near.push({ b, d }); }
      near.sort((a, b) => a.d - b.d); if (near.length > max) near.length = max;
      for (const { b, d } of near) { e.set(Math.sin(b.r * 3) * (tetra ? 1.6 : 0.5), b.r, Math.cos(b.r * 5) * (tetra ? 1.2 : 0.4)); m.setGeometryIdAt(n, tetra ? this.geo[3][0] : this.geo[b.v][d < 32 ? 0 : d < 75 ? 1 : 2]); m.setMatrixAt(n, M.compose(p.set(b.x, b.y, b.z), q.setFromEuler(e), s.setScalar(b.s))); m.setVisibleAt(n++, true); }
    };
    put(this.b, 130 * scale, MAXB, false); put(this.t, 260 * scale, MAXT, true);
    for (let i = n; i < this.shown; i++) m.setVisibleAt(i, false); this.shown = n; m.visible = n > 0;
  }
}

/** tyres and bollards along the quays: the nearest few hundred out of thousands */
const MAXF = 360;
export class Fittings {
  mesh: THREE.BatchedMesh | null = null; private all: Fitting[] = []; private geo: number[] = []; private shown = 0; private mats: CoastMaterials;
  constructor(mats: CoastMaterials) { this.mats = mats; }
  set(all: Fitting[]) {
    this.all = all; if (this.mesh) return; const g = fittingModels().map((m) => this.mats.geoms(m).get('paint')!), m = (this.mesh = makeBatch('coast-fittings', this.mats.get('paint').mat, MAXF, g, CAST.c0));
    this.geo = g.map((x) => m.addGeometry(x)); for (let i = 0; i < MAXF; i++) { m.addInstance(this.geo[0]); m.setVisibleAt(i, false); }
  }
  refresh(x: number, z: number, scale: number) {
    const m = this.mesh; if (!m) return; const M = new THREE.Matrix4(); let n = 0;
    for (const R of [70, 150]) for (const f of this.all) { const d = Math.hypot(f.x - x, f.z - z) / scale; if (d >= R || (R > 70 && d < 70) || n >= MAXF) continue; m.setGeometryIdAt(n, this.geo[f.k]); m.setMatrixAt(n, M.makeRotationY(f.ry).setPosition(f.x, f.y, f.z)); m.setVisibleAt(n++, true); }
    for (let i = n; i < this.shown; i++) m.setVisibleAt(i, false); this.shown = n; m.visible = n > 0;
  }
}
