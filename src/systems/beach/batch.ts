// Crowd: any number of kit props as ONE multi-draw object plus ONE that only casts. Every prop is culled on its own and picks its version by
// distance, in the main view and in the near shadow cascades (none of this layer goes into the two far ones).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { WorkerPool } from '@/core/workers';
import type { KitData, Tpl } from './kit';
import { toGeometry, kitMaterial } from './material';

export interface Item { type: string; x: number; y: number; z: number; yaw: number; pitch?: number; roll?: number; a?: readonly number[]; b?: readonly number[]; light?: number; /** uniform scale */ s?: number; glow?: number }
const CELL = 24, vm = new THREE.Matrix4(), vf = new THREE.Frustum(), M = new THREE.Matrix4(), Q = new THREE.Quaternion(), E = new THREE.Euler(0, 0, 0, 'YXZ'), P = new THREE.Vector3(), SC = new THREE.Vector3();
const inside = (p: THREE.Plane[], x: number, y: number, z: number, r: number) => { for (let i = 0; i < 6; i++) { const n = p[i].normal; if (n.x * x + n.y * y + n.z * z + p[i].constant < -r) return false; } return true; };

class Multi extends THREE.BatchedMesh {
  crowd!: Crowd;
  constructor(cap: number, geo: THREE.BufferGeometry, mat: THREE.Material) {
    super(cap, 3, 3, mat); const T = this as any; this.geometry.dispose(); this.geometry = geo; T._geometryInitialized = true; T._multiDrawBytesPerElement = (geo.index!.array as Uint16Array).BYTES_PER_ELEMENT; T._indirectTexture.needsUpdate = true;
    this.boundingSphere = new THREE.Sphere(new THREE.Vector3(), Infinity); this.boundingBox = new THREE.Box3(); this.matrixAutoUpdate = false;
  }
  override raycast() { /* people click on people, not on parasols */ }
  override onBeforeRender(..._a: any[]) { /* see Main, Shade */ }
  override onBeforeShadow(..._a: any[]) { /* see Shade */ }
}
class Main extends Multi { override onBeforeRender(..._a: any[]) { if (_a[2]) this.crowd.list(this, _a[2]); } }
/** Only an orthographic (sun) frustum sees it, never a camera. */
class Shade extends Multi { override intersectsFrustum(f: THREE.Frustum) { return this.crowd.shadows(this, f); } }

let ghost: THREE.Material | null = null;
export class Crowd {
  readonly group = new THREE.Group(); private main: Main; private shade: Shade | null = null; private tint: THREE.DataTexture; private tpls: Tpl[] = []; private index = new Map<string, number>();
  private n = 0; private t: Uint16Array; private at: Float32Array; private cells: { x: number; y: number; z: number; r: number; from: number; to: number }[] = [];
  constructor(private ctx: GameContext, name: string, kit: KitData, private cap: number) {
    for (const [k, v] of Object.entries(kit.tpl)) { this.index.set(k, this.tpls.length); this.tpls.push(v); }
    this.t = new Uint16Array(cap); this.at = new Float32Array(cap * 4);
    this.tint = new THREE.DataTexture(new Uint8Array(256 * Math.ceil(cap * 2 / 256) * 4), 256, Math.ceil(cap * 2 / 256), THREE.RGBAFormat, THREE.UnsignedByteType); this.tint.needsUpdate = true;
    this.main = new Main(cap, toGeometry(kit.main), kitMaterial(ctx, false, this.tint)); this.main.name = name; this.main.crowd = this; this.main.frustumCulled = false; this.main.receiveShadow = true; this.group.add(this.main);
    if (kit.shade.idx.length) {
      if (!ghost) { ghost = new THREE.MeshBasicMaterial({ colorWrite: false, depthWrite: false }); ghost.name = 'beach:shadow'; ctx.gfx.prepMaterial(ghost); }
      const g = new THREE.BufferGeometry(), a = kit.shade; g.setAttribute('position', new THREE.BufferAttribute(a.pos, 3)); g.setIndex(new THREE.BufferAttribute(a.pos.length / 3 < 65536 ? new Uint16Array(a.idx) : a.idx, 1));
      const s = this.shade = new Shade(cap, g, ghost); s.name = name + ':shade'; s.crowd = this; s.castShadow = true; const T = s as any; T._matricesTexture.dispose(); T._matricesTexture = (this.main as any)._matricesTexture; this.group.add(s);
    }
    this.group.name = name; this.group.matrixAutoUpdate = false;
  }
  has(type: string) { return this.index.has(type); }
  get count() { return this.n; }
  /** replace everything */
  set(items: Item[]) {
    const D = this.tint.image.data as Uint8Array, mats = (this.main as any)._matricesTexture, F = mats.image.data as Float32Array, by = new Map<number, Item[]>(); let n = 0, full = 0; this.cells.length = 0;
    for (const it of items) { if (!this.index.has(it.type)) continue; const k = Math.floor(it.x / CELL) * 65536 + Math.floor(it.z / CELL); let l = by.get(k); if (!l) by.set(k, (l = [])); l.push(it); }
    for (const l of by.values()) {
      const from = n, lo = [1e9, 1e9, 1e9], hi = [-1e9, -1e9, -1e9];
      for (const it of l) {
        if (n >= this.cap) { full++; continue; } const i = n++, tp = this.index.get(it.type)!, T = this.tpls[tp], s = it.s ?? 1, r = T.r * s, y = it.y + T.cy * s;
        this.t[i] = tp; this.at.set([it.x, y, it.z, r], i * 4); M.compose(P.set(it.x, it.y, it.z), Q.setFromEuler(E.set(it.pitch ?? 0, it.yaw, it.roll ?? 0)), SC.setScalar(s)).toArray(F, i * 16);
        const a = it.a ?? [255, 255, 255], b = it.b ?? a; D.set([a[0], a[1], a[2], Math.min(255, (it.light ?? 1) * 200), b[0], b[1], b[2], (it.glow ?? 1) * 255], i * 8);
        const c = [it.x, y, it.z]; for (let q = 0; q < 3; q++) { lo[q] = Math.min(lo[q], c[q] - r); hi[q] = Math.max(hi[q], c[q] + r); }
      }
      if (n > from) this.cells.push({ x: (lo[0] + hi[0]) / 2, y: (lo[1] + hi[1]) / 2, z: (lo[2] + hi[2]) / 2, r: Math.hypot(hi[0] - lo[0], hi[1] - lo[1], hi[2] - lo[2]) / 2, from, to: n });
    }
    if (full) console.warn('[beach] crowd full, left out', full); this.n = n; mats.needsUpdate = true; this.tint.needsUpdate = true;
  }
  /** for things that travel: call move() for each after set(), then moved() */
  move(i: number, m: THREE.Matrix4) { m.toArray((this.main as any)._matricesTexture.image.data, i * 16); const e = m.elements, cy = this.tpls[this.t[i]].cy, o = i * 4; this.at[o] = e[12] + e[4] * cy; this.at[o + 1] = e[13] + e[5] * cy; this.at[o + 2] = e[14] + e[6] * cy; }
  moved() { (this.main as any)._matricesTexture.needsUpdate = true; if (this.cells.length !== 1 || this.cells[0].r !== 1e6) this.cells = [{ x: 0, y: 0, z: 0, r: 1e6, from: 0, to: this.n }]; }

  list(m: Main, cam: THREE.Camera) {
    vm.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); vf.setFromProjectionMatrix(vm, cam.coordinateSystem, (cam as any).reversedDepth); const pl = vf.planes, eye = this.ctx.camera.position, k = Math.max(0.6, this.ctx.settings.viewScale), T = m as any;
    const S = T._multiDrawStarts as Int32Array, C = T._multiDrawCounts as Int32Array, id = T._indirectTexture.image.data as Uint32Array, bytes = T._multiDrawBytesPerElement as number, A = this.at; let n = 0, dirty = false;
    for (const c of this.cells) { const cd = Math.hypot(c.x - eye.x, c.y - eye.y, c.z - eye.z) - c.r; if (cd > 500 * k && c.r < 1e5) continue; if (!inside(pl, c.x, c.y, c.z, c.r)) continue;
      for (let i = c.from; i < c.to; i++) { const o = i * 4, x = A[o], y = A[o + 1], z = A[o + 2], d = Math.hypot(x - eye.x, y - eye.y, z - eye.z) / k, t = this.tpls[this.t[i]], L = t.to.length; if (d > t.to[L - 1] || !inside(pl, x, y, z, A[o + 3])) continue;
        let q = 0; while (d > t.to[q]) q++; if (!t.count[q]) continue; S[n] = t.start[q] * bytes; C[n] = t.count[q]; if (id[n] !== i) { id[n] = i; dirty = true; } n++; } }
    T._multiDrawCount = n; if (dirty) T._indirectTexture.needsUpdate = true;
  }
  shadows(m: Shade, f: THREE.Frustum): boolean {
    const a = f.planes[0], b = f.planes[1]; if (a.normal.dot(b.normal) > -0.9999 || (a.constant + b.constant) / 2 > 100) return false; // a camera, or cascade 2 / 3
    const eye = this.ctx.camera.position, T = m as any, S = T._multiDrawStarts as Int32Array, C = T._multiDrawCounts as Int32Array, id = T._indirectTexture.image.data as Uint32Array, bytes = T._multiDrawBytesPerElement as number, A = this.at; let n = 0, dirty = false;
    for (const c of this.cells) { if (!inside(f.planes, c.x, c.y, c.z, c.r)) continue;
      for (let i = c.from; i < c.to; i++) { const t = this.tpls[this.t[i]]; if (!t.cast) continue; const o = i * 4, x = A[o], y = A[o + 1], z = A[o + 2]; if (Math.hypot(x - eye.x, y - eye.y, z - eye.z) > t.castTo || !inside(f.planes, x, y, z, A[o + 3])) continue;
        S[n] = t.cast[0] * bytes; C[n] = t.cast[1]; if (id[n] !== i) { id[n] = i; dirty = true; } n++; } }
    T._multiDrawCount = n; if (dirty) T._indirectTexture.needsUpdate = true; return n > 0;
  }
  dispose() { this.group.removeFromParent(); if (this.shade) { this.shade.geometry.dispose(); this.shade.dispose(); } this.main.geometry.dispose(); (this.main.material as THREE.Material).dispose(); this.main.dispose(); this.tint.dispose(); }
}
let kit: Promise<KitData> | null = null;
/** the whole kit, built once off the main thread */
export const loadKit = () => (kit ??= new WorkerPool<null, KitData>(() => new Worker(new URL('./kit.worker.ts', import.meta.url), { type: 'module' }), 1).run(null));
