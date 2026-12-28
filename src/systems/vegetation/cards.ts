// All painted tree cards in very few draws. Tiles are cut into cells; every time the view changes a little, the cells in
// sight are copied into one instance buffer (a few hundred kB at most), so a whole district is one draw call and one object.
import * as THREE from 'three';
import type { PlantSet } from './tiles';
import { SPECIES, SP, FLAG } from './species';
import { slotOf } from './impostors';
import { countDraw, countShadow } from './meter';

const F = 8; // floats per instance: x y z scale | rotation tint slot flags
interface Cell { x: number; y: number; z: number; r: number; a: Float32Array; n: number; /** leading trees; shrubs follow */ nt: number }
const quad = { p: new THREE.BufferAttribute(new Float32Array([-1, -1, 0, 1, -1, 0, 1, 1, 0, -1, 1, 0]), 3), uv: new THREE.BufferAttribute(new Float32Array([0, 0, 1, 0, 1, 1, 0, 1]), 2), i: new THREE.BufferAttribute(new Uint16Array([0, 1, 2, 0, 2, 3]), 1) };

class CardMesh {
  readonly mesh: THREE.Mesh; geo!: THREE.InstancedBufferGeometry; buf!: THREE.InstancedInterleavedBuffer; n = 0; private cap = 0;
  constructor(mat: THREE.Material, name: string) { this.alloc(4096); this.mesh = new THREE.Mesh(this.geo, mat); this.mesh.name = name; this.mesh.frustumCulled = false; this.mesh.matrixAutoUpdate = false; this.mesh.updateMatrix(); }
  private alloc(cap: number) {
    const old = this.buf?.array as Float32Array | undefined; this.geo?.dispose(); this.cap = cap; const g = (this.geo = new THREE.InstancedBufferGeometry()); this.buf = new THREE.InstancedInterleavedBuffer(new Float32Array(cap * F), F, 1); this.buf.setUsage(THREE.DynamicDrawUsage); if (old) (this.buf.array as Float32Array).set(old);
    g.setAttribute('position', quad.p); g.setAttribute('normal', quad.p); g.setAttribute('uv', quad.uv); g.setIndex(quad.i); g.setAttribute('iA', new THREE.InterleavedBufferAttribute(this.buf, 4, 0)); g.setAttribute('iB', new THREE.InterleavedBufferAttribute(this.buf, 4, 4)); g.instanceCount = 0; if (this.mesh) this.mesh.geometry = g;
  }
  begin() { this.n = 0; }
  push(c: Cell, n: number) { if (n <= 0) return; if (this.n + n > this.cap) this.alloc(Math.ceil((this.n + n) * 1.6)); (this.buf.array as Float32Array).set(n === c.n ? c.a : c.a.subarray(0, n * F), this.n * F); this.n += n; }
  end() { this.geo.instanceCount = this.n; this.mesh.visible = this.n > 0; if (this.n) { this.buf.clearUpdateRanges(); this.buf.addUpdateRange(0, this.n * F); this.buf.needsUpdate = true; } }
}

const _m = new THREE.Matrix4(), _fr = new THREE.Frustum(), _s = new THREE.Sphere(), _d = new THREE.Vector3();
const NOCAST = new Set<number>([SP.undergrowth, SP.scrub, SP.reed, SP.ivy]);

export class CardField {
  private cells = new Map<string, Cell[]>(); private view: CardMesh; private cast: CardMesh | null = null; private pos = new THREE.Vector3(1e9, 0, 0); private dir = new THREE.Vector3(); private castPos = new THREE.Vector3(1e9, 0, 0); private ends = [0, 0, 0]; private stale = true; private castStale = true;
  /** `far`: thinned backdrop, hidden below `hide()` metres */
  constructor(parent: THREE.Object3D, mat: THREE.Material, depth: THREE.Material | null, private cell: number, private o: { name: string; range: () => number; hide?: () => number; shrubs: number }) {
    this.view = new CardMesh(mat, o.name); this.view.mesh.receiveShadow = true; this.view.mesh.onBeforeRender = () => countDraw(this.view.geo); parent.add(this.view.mesh);
    if (depth) {
      const c = (this.cast = new CardMesh(mat, o.name + '-cast')), m = c.mesh; m.castShadow = true; m.customDepthMaterial = depth; const all = () => { c.geo.instanceCount = c.n; };
      m.onBeforeRender = () => { c.geo.instanceCount = 0; }; m.onAfterRender = all;
      m.onBeforeShadow = (_r, _o, _c, sc) => { const r = (sc as THREE.OrthographicCamera).right; c.geo.instanceCount = this.ends[r <= 130 ? 0 : r <= 270 ? 1 : 2]; countShadow(c.geo); }; m.onAfterShadow = all; parent.add(m);
    }
  }
  add(set: PlantSet) {
    const C = this.cell, by = new Map<number, number[]>();
    for (let i = 0; i < set.nTrees; i++) { if (!slotOf[set.sp[i]].n) continue; const k = (Math.floor(set.x[i] / C) + 2000) * 4096 + Math.floor(set.z[i] / C) + 2000; let l = by.get(k); if (!l) by.set(k, (l = [])); l.push(i); }
    const out: Cell[] = []; const key = (i: number) => (SPECIES[set.sp[i]].cls === 'tree' ? 0 : NOCAST.has(set.sp[i]) ? 2 : 1) + (Math.imul(i + 1, 2654435761) >>> 0) / 4294967296;
    for (const l of by.values()) {
      const ks = new Map(l.map((i) => [i, key(i)])); l.sort((p, q) => ks.get(p)! - ks.get(q)!); const a = new Float32Array(l.length * F); let nt = 0, x0 = 1e9, x1 = -1e9, y0 = 1e9, y1 = -1e9, z0 = 1e9, z1 = -1e9;
      l.forEach((i, j) => { const o = j * F, so = slotOf[set.sp[i]]; a[o] = set.x[i]; a[o + 1] = set.y[i]; a[o + 2] = set.z[i]; a[o + 3] = set.s[i]; a[o + 4] = set.rot[i]; a[o + 5] = set.tint[i]; a[o + 6] = so.first + (set.va[i] % so.n); a[o + 7] = set.fl[i]; if (ks.get(i)! < 1) nt++; x0 = Math.min(x0, a[o]); x1 = Math.max(x1, a[o]); y0 = Math.min(y0, a[o + 1]); y1 = Math.max(y1, a[o + 1]); z0 = Math.min(z0, a[o + 2]); z1 = Math.max(z1, a[o + 2]); });
      out.push({ x: (x0 + x1) / 2, y: (y0 + y1) / 2 + 8, z: (z0 + z1) / 2, r: Math.hypot(x1 - x0, y1 - y0, z1 - z0) / 2 + 16, a, n: l.length, nt });
    }
    this.cells.set(set.key, out); this.stale = this.castStale = true;
  }
  remove(key: string) { if (this.cells.delete(key)) this.stale = this.castStale = true; }
  update(cam: THREE.PerspectiveCamera, altitude: number) {
    const f = cam.position, dir = _d.set(0, 0, -1).applyQuaternion(cam.quaternion), far = !!this.o.hide, turned = dir.dot(this.dir) < 0.9985, moved = f.distanceTo(this.pos) > (far ? 40 : 10);
    if (this.stale || turned || moved) {
      this.stale = false; this.pos.copy(f); this.dir.copy(dir); cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_m, cam.coordinateSystem, cam.reversedDepth);
      const R = this.o.range(), H = this.o.hide?.() ?? 0, low = 0.4 + 0.6 * Math.min(1, Math.max(0, (altitude - 15) / 75)), v = this.view; v.begin();
      for (const l of this.cells.values()) for (const c of l) {
        const d = Math.hypot(c.x - f.x, c.z - f.z), dn = d - c.r; if (dn > R || d + c.r < H) continue; _s.center.set(c.x, c.y, c.z); _s.radius = c.r + 4 + Math.max(0, dn) * 0.08; if (!_fr.intersectsSphere(_s)) continue;
        // from the street the far city is a strip of haze between houses: a thinner backdrop does
        v.push(c, far ? Math.ceil(c.n * (dn > 8500 ? 0.35 : dn > 5000 ? 0.6 : 1) * low) : dn > this.o.shrubs ? c.nt : c.n);
      }
      v.end();
    }
    const c = this.cast; if (!c || (!this.castStale && f.distanceTo(this.castPos) < 24)) return; this.castStale = false; this.castPos.copy(f); c.begin();
    // three rings, nearest first: cascades c0/c1 draw the first (a low sun throws shade 100 m), c2 two, c3 all
    [230, 470, 820].forEach((R, ring) => { const R0 = ring ? [230, 470][ring - 1] : -1; for (const l of this.cells.values()) for (const q of l) { const dn = Math.max(0, Math.hypot(q.x - f.x, q.z - f.z) - q.r); if (dn <= R0 || dn > R) continue; let n = q.nt; if (!ring && dn < 70) while (n < q.n && !NOCAST.has(SLOT_SPECIES[q.a[n * F + 6]])) n++; c.push(q, n); } this.ends[ring] = c.n; });
    c.end();
  }
  setVisible(v: boolean) { this.view.mesh.visible = v && this.view.n > 0; }
  get counts() { return { cards: this.view.n, casters: this.ends.slice() }; }
}
const SLOT_SPECIES: number[] = []; for (const s of SPECIES) for (let i = 0; i < slotOf[s.id].n; i++) SLOT_SPECIES[slotOf[s.id].first + i] = s.id;
void FLAG;
