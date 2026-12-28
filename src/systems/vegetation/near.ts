// Real plant meshes around the player: one instanced mesh per (species, variant, LOD), refilled from the loaded tiles
// when the view moves. They cast no shadows: all tree shade comes from the crown cards (cards.ts).
import * as THREE from 'three';
import type { GameContext } from '@/core/api';
import { SPECIES, FLAG, SP } from './species';
import { plantMaterials, vegUniforms } from './materials';
import type { PlantSet } from './tiles';
import type { GeoOut } from './gen';
import { countDraw } from './meter';

export const RANGE = { lod0: 31, mesh: 105, small0: 14, small: 70, band: 2.5 };

export function toGeometry(g: GeoOut): THREE.BufferGeometry {
  const b = new THREE.BufferGeometry(); b.setAttribute('position', new THREE.BufferAttribute(g.pos, 3)); b.setAttribute('normal', new THREE.BufferAttribute(g.nor, 4, true)); b.setAttribute('uv', new THREE.BufferAttribute(g.uv, 2));
  b.setAttribute('aA', new THREE.BufferAttribute(g.a, 4)); b.setAttribute('aB', new THREE.BufferAttribute(g.b, 4)); b.setAttribute('aC', new THREE.BufferAttribute(g.c, 4, true)); b.setIndex(new THREE.BufferAttribute(g.idx, 1)); return b;
}

class Pool {
  private parent: THREE.Object3D;
  mesh: THREE.Mesh; geo: THREE.InstancedBufferGeometry; n = 0; cap = 0; a!: THREE.InstancedBufferAttribute; b!: THREE.InstancedBufferAttribute;
  constructor(base: THREE.BufferGeometry, mat: THREE.Material, parent: THREE.Object3D, name: string) {
    const g = (this.geo = new THREE.InstancedBufferGeometry()); for (const k of ['position', 'normal', 'uv', 'aA', 'aB', 'aC']) g.setAttribute(k, base.getAttribute(k)); g.setIndex(base.getIndex());
    this.mesh = new THREE.Mesh(g, mat); this.mesh.frustumCulled = false; this.mesh.visible = false; this.mesh.name = name; this.mesh.matrixAutoUpdate = false; this.grow(8); this.parent = parent;
  }
  private grow(c: number) {
    const oa = this.a?.array, ob = this.b?.array; this.cap = c; this.a = new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4).setUsage(THREE.DynamicDrawUsage); this.b = new THREE.InstancedBufferAttribute(new Float32Array(c * 4), 4).setUsage(THREE.DynamicDrawUsage);
    if (oa) { this.a.array.set(oa); this.b.array.set(ob!); this.geo.dispose(); } this.geo.setAttribute('iA', this.a); this.geo.setAttribute('iB', this.b);
  }
  reset() { this.n = 0; }
  push(x: number, y: number, z: number, s: number, rot: number, tint: number, fl: number) {
    if (this.n >= this.cap) this.grow(this.cap * 2); const o = this.n++ * 4, a = this.a.array, b = this.b.array; a[o] = x; a[o + 1] = y; a[o + 2] = z; a[o + 3] = s; b[o] = rot; b[o + 1] = tint; b[o + 2] = 0; b[o + 3] = fl;
  }
  commit() { if (this.n > 0) { if (!this.mesh.parent) this.parent.add(this.mesh); this.mesh.visible = true; } else if (this.mesh.parent) this.mesh.removeFromParent();  this.geo.instanceCount = this.n; if (!this.n) return; for (const t of [this.a, this.b]) { t.clearUpdateRanges(); t.addUpdateRange(0, this.n * 4); t.needsUpdate = true; } }
}

interface Cand { set: PlantSet; i: number; d: number; rad: number; h: number }

export class NearPlants {
  readonly group = new THREE.Group();
  private pools = new Map<number, Pool>(); private origin = new THREE.Vector3(1e9, 0, 0);
  private geos: (THREE.BufferGeometry | null)[][][] = []; // species, variant, lod
  private cands: Cand[] = []; private lastFocus = new THREE.Vector3(1e9, 0, 0); private lastPos = new THREE.Vector3(1e9, 0, 0); private lastDir = new THREE.Vector3();
  private mats; private ctx: GameContext; private pit: THREE.InstancedMesh; private grate: THREE.InstancedMesh; dirty = true;
  constructor(ctx: GameContext) {
    this.ctx = ctx; this.group.name = 'veg-near'; ctx.scene.add(this.group); const B = RANGE.band;
    this.mats = {
      l0: plantMaterials(ctx, { name: 'lod0', range: [0, 0, 0, 0] }), l1: plantMaterials(ctx, { name: 'lod1', range: [0, 0, 0, 0] }),
      s0: plantMaterials(ctx, { name: 'small0', range: [0, 0, 0, 0] }), s1: plantMaterials(ctx, { name: 'small1', range: [0, 0, 0, 0] }),
    }; void B; this.setRanges(1);
    [this.pit, this.grate] = makePits(ctx); this.group.add(this.pit, this.grate);
  }
  /** effective radii after quality scaling */
  r = { lod0: 31, mesh: 105, small0: 14, small: 70 };
  setRanges(k: number) {
    const B = RANGE.band, r = this.r; r.lod0 = RANGE.lod0 * k; r.mesh = RANGE.mesh * k; r.small0 = RANGE.small0 * k; r.small = RANGE.small * k;
    this.mats.l0.uRange.value.set(0, 0, r.lod0 - B, r.lod0); this.mats.l1.uRange.value.set(r.lod0 - B, r.lod0, r.mesh - 2 * B, r.mesh);
    this.mats.s0.uRange.value.set(0, 0, r.small0 - 4, r.small0); this.mats.s1.uRange.value.set(r.small0 - 4, r.small0, r.small - 25, r.small); this.dirty = true;
  }
  setGeo(species: number, variant: number, lods: GeoOut[]) { ((this.geos[species] ??= [])[variant] = lods.map(toGeometry)); }
  geo(species: number, variant: number, lod: number) { return this.geos[species]?.[variant]?.[lod] ?? null; }

  private pool(sp: number, va: number, kind: 0 | 1): Pool | null {
    const key = sp * 16 + va * 4 + kind; let p = this.pools.get(key); if (p) return p; const base = this.geo(sp, va, kind); if (!base) return null; const small = SPECIES[sp].cls === 'small';
    const mt = small ? (kind === 0 ? this.mats.s0 : this.mats.s1) : kind === 0 ? this.mats.l0 : this.mats.l1;
    p = new Pool(base, mt.material, this.group, `veg-${SPECIES[sp].name}-${va}-${kind}`); p.mesh.position.copy(this.origin); p.mesh.updateMatrix(); p.mesh.updateMatrixWorld(true);
    const g = p.geo; p.mesh.receiveShadow = true; p.mesh.onBeforeRender = () => countDraw(g);
    this.pools.set(key, p); return p;
  }

  update(sets: Iterable<PlantSet>) {
    const cam = this.ctx.camera, f = cam.position; vegUniforms.uCam.value.copy(f);
    const moved = f.distanceTo(this.lastFocus) > 6; const dir = _d.set(0, 0, -1).applyQuaternion(cam.quaternion);
    if (!this.dirty && !moved && f.distanceTo(this.lastPos) < 1.5 && dir.dot(this.lastDir) > 0.9985) return;
    if (this.dirty || moved) this.gather(sets, f);
    this.dirty = false; this.lastPos.copy(f); this.lastDir.copy(dir); this.fill(f);
  }

  private gather(sets: Iterable<PlantSet>, f: THREE.Vector3) {
    this.lastFocus.copy(f); const R = this.r.mesh + 8, out = this.cands; out.length = 0;
    for (const s of sets) {
      if (f.x < s.minX - R || f.x > s.maxX + R || f.z < s.minZ - R || f.z > s.maxZ + R) continue;
      for (let i = 0; i < s.n; i++) {
        const dx = s.x[i] - f.x, dz = s.z[i] - f.z; if (dx > R || dx < -R || dz > R || dz < -R) continue; const dy = s.y[i] - f.y; const d = Math.sqrt(dx * dx + dz * dz + dy * dy); const inf = SPECIES[s.sp[i]];
        if (d > (inf.cls === 'small' ? this.r.small + 8 : R)) continue; out.push({ set: s, i, d, rad: Math.max(inf.r, inf.h * 0.5) * s.s[i], h: inf.h * s.s[i] });
      }
    }
    out.sort((a, b) => a.d - b.d);
    if (Math.hypot(f.x - this.origin.x, f.z - this.origin.z) > 600) { this.origin.set(Math.round(f.x / 256) * 256, 0, Math.round(f.z / 256) * 256); for (const p of this.pools.values()) { p.mesh.position.copy(this.origin); p.mesh.updateMatrix(); p.mesh.updateMatrixWorld(true); } }
  }

  private fill(f: THREE.Vector3) {
    const cam = this.ctx.camera; cam.updateMatrixWorld(); _m.multiplyMatrices(cam.projectionMatrix, cam.matrixWorldInverse); _fr.setFromProjectionMatrix(_m, cam.coordinateSystem, cam.reversedDepth);
    for (const p of this.pools.values()) p.reset(); const ox = this.origin.x, oz = this.origin.z, cap = this.pit.instanceMatrix.count; let np = 0, ng = 0;
    const road = this.ctx.use<{ groundHeight(x: number, z: number): number }>('roads');
    for (const c of this.cands) {
      const s = c.set, i = c.i, sp = s.sp[i], x = s.x[i], y = s.y[i], z = s.z[i], sc = s.s[i], small = SPECIES[sp].cls === 'small'; const d = Math.hypot(x - f.x, y - f.y, z - f.z);
      const r0 = small ? this.r.small0 : this.r.lod0, r1 = small ? this.r.small : this.r.mesh; const va = s.va[i] % SPECIES[sp].variants;
      _s.center.set(x, y + c.h * 0.5, z); _s.radius = c.rad * 1.15 + 2.5 + d * 0.05;
      if (_fr.intersectsSphere(_s)) {
        if (d < r0 + 2) this.pool(sp, va, 0)?.push(x - ox, y, z - oz, sc, s.rot[i], s.tint[i], s.fl[i]);
        if (d > r0 - RANGE.band - 2 && d < r1 + 2) this.pool(sp, va % 2, 1)?.push(x - ox, y, z - oz, sc, s.rot[i], s.tint[i], s.fl[i]);
        const fl = s.fl[i];
        if (d < 48 && fl & (FLAG.pit | FLAG.grate)) {
          const gy = road ? road.groundHeight(x, z) : y; _q.setFromAxisAngle(_y, s.rot[i]); _m.compose(_v.set(x, (Number.isFinite(gy) ? gy : y) + 0.012, z), _q, _one);
          if (fl & FLAG.grate) { if (ng < cap) this.grate.setMatrixAt(ng++, _m); } else if (np < cap) this.pit.setMatrixAt(np++, _m);
        }
      }
    }
    for (const p of this.pools.values()) p.commit();
    for (const [m, n] of [[this.pit, np], [this.grate, ng]] as const) { m.count = n; m.visible = n > 0; m.instanceMatrix.needsUpdate = true; }
  }
  get stats() { let i0 = 0, i1 = 0, pools = 0, ti = 0; for (const p of this.pools.values()) if (p.n) { pools++; if (p.mesh.name.endsWith('-0')) i0 += p.n; else i1 += p.n; ti += p.n * (p.geo.index!.count / 3); } return { lod0: i0, lod1: i1, pools, meshTris: ti, cands: this.cands.length }; }
}

/** Square tree pits (kerb stones + soil) and cast-iron grates. */
function makePits(ctx: GameContext): [THREE.InstancedMesh, THREE.InstancedMesh] {
  const col = (g: THREE.BufferGeometry, hex: number, k = 1) => { const c = new THREE.Color(hex).multiplyScalar(k), n = g.getAttribute('position').count, a = new Float32Array(n * 3); for (let i = 0; i < n; i++) c.toArray(a, i * 3); g.setAttribute('color', new THREE.BufferAttribute(a, 3)); g.deleteAttribute('uv'); return g.index ? g.toNonIndexed() : g; };
  const merge = (l: THREE.BufferGeometry[]) => { const o = new THREE.BufferGeometry(); for (const k of ['position', 'normal', 'color']) { const t = l.map((g) => g.getAttribute(k).array as Float32Array); const a = new Float32Array(t.reduce((s, x) => s + x.length, 0)); let p = 0; for (const x of t) { a.set(x, p); p += x.length; } o.setAttribute(k, new THREE.BufferAttribute(a, 3)); } return o; };
  const box = (w: number, h: number, d: number, x: number, y: number, z: number, c: number, k = 1) => col(new THREE.BoxGeometry(w, h, d).translate(x, y, z), c, k);
  const W = 1.3; const soil = (c: number) => { const g = new THREE.PlaneGeometry(W, W, 3, 3).rotateX(-Math.PI / 2); const p = g.getAttribute('position'); for (let i = 0; i < p.count; i++) { const x = p.getX(i), z = p.getZ(i), e = 1 - Math.max(Math.abs(x), Math.abs(z)) / (W / 2); p.setY(i, 0.012 + 0.05 * Math.min(1, e * 2.5) + 0.018 * Math.sin(x * 13 + z * 7)); } g.computeVertexNormals(); return col(g, c); };
  const kerb = [box(W + 0.16, 0.11, 0.09, 0, 0.02, W / 2 + 0.035, 0xa9a398), box(W + 0.16, 0.11, 0.09, 0, 0.02, -W / 2 - 0.035, 0x9f998e), box(0.09, 0.11, W, W / 2 + 0.035, 0.02, 0, 0xa49e93), box(0.09, 0.11, W, -W / 2 - 0.035, 0.02, 0, 0x9c968b)];
  const pitG = merge([soil(0x6d5a44), ...kerb]);
  const iron: THREE.BufferGeometry[] = [soil(0x3f362b)]; const I = 0x2b3230;
  for (const s of [-1, 1]) { iron.push(box(W, 0.035, 0.05, 0, 0.075, s * W / 2, I), box(0.05, 0.035, W, s * W / 2, 0.075, 0, I)); }
  for (let k = 0; k < 28; k++) { const a = (k / 28) * Math.PI * 2, r0 = 0.44, m = Math.max(Math.abs(Math.cos(a)), Math.abs(Math.sin(a))), r1 = W / 2 / m; const g = new THREE.PlaneGeometry(r1 - r0, 0.036).rotateX(-Math.PI / 2).translate((r0 + r1) / 2, 0.088, 0).rotateY(-a); iron.push(col(g, I, 0.9 + (k % 3) * 0.1)); }
  for (const r of [0.44, 0.62]) { const g = new THREE.RingGeometry(r - 0.022, r + 0.022, 24).rotateX(-Math.PI / 2).translate(0, 0.091, 0); iron.push(col(g, I)); }
  const grG = merge(iron); const mk = (g: THREE.BufferGeometry, rough: number, metal: number) => { const m = new THREE.InstancedMesh(g, ctx.gfx.prepMaterial(new THREE.MeshStandardMaterial({ vertexColors: true, roughness: rough, metalness: metal })), 400); m.frustumCulled = false; m.receiveShadow = true; m.count = 0; m.visible = false; return m; };
  return [mk(pitG, 0.95, 0), mk(grG, 0.7, 0.25)];
}

const _d = new THREE.Vector3(), _m = new THREE.Matrix4(), _fr = new THREE.Frustum(), _s = new THREE.Sphere(), _q = new THREE.Quaternion(), _y = new THREE.Vector3(0, 1, 0), _v = new THREE.Vector3(), _one = new THREE.Vector3(1, 1, 1);
